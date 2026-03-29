package com.autonavigator.service

import com.autonavigator.dto.*
import com.autonavigator.entity.*
import com.autonavigator.graph.ReplayGraphBuilder
import com.autonavigator.graph.ReplayGraphExecution
import com.autonavigator.repository.ReplaySessionRepository
import com.autonavigator.repository.SyntheticWorkflowRepository
import org.slf4j.LoggerFactory
import org.springframework.messaging.simp.SimpMessagingTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.*
import java.util.concurrent.ConcurrentHashMap

@Service
class ReplayService(
    private val syntheticWorkflowRepository: SyntheticWorkflowRepository,
    private val replaySessionRepository: ReplaySessionRepository,
    private val messagingTemplate: SimpMessagingTemplate,
    private val replayGraphBuilder: ReplayGraphBuilder
) {
    private val log = LoggerFactory.getLogger(javaClass)

    // Active graph executions per session
    private val activeGraphs = ConcurrentHashMap<UUID, ReplayGraphExecution>()

    @Transactional
    fun startReplay(request: StartReplayRequest): StartReplayResponse {
        val workflow = syntheticWorkflowRepository.findById(request.syntheticWorkflowId)
            .orElseThrow { IllegalArgumentException("Synthetic workflow not found: ${request.syntheticWorkflowId}") }

        val session = ReplaySession(
            syntheticWorkflow = workflow,
            status = ReplayStatus.RUNNING,
            variables = request.variables.toMutableMap()
        )
        replaySessionRepository.save(session)

        // Build the replay graph (do NOT process first step yet --
        // frontend needs to subscribe to WebSocket first)
        val execution = replayGraphBuilder.buildAndStart(session, workflow)
        activeGraphs[session.id] = execution

        log.info("Started replay session {} for workflow '{}'", session.id, workflow.name)
        return StartReplayResponse(sessionId = session.id)
    }

    /**
     * Stop an active replay session.
     */
    @Transactional
    fun stopReplay(sessionId: UUID) {
        activeGraphs.remove(sessionId)
        updateSessionStatus(sessionId, ReplayStatus.FAILED)
        messagingTemplate.convertAndSend(
            "/topic/replay/$sessionId",
            mapOf("type" to "STOPPED")
        )
        log.info("Replay session {} stopped by user", sessionId)
    }

    /**
     * Called when frontend signals it has subscribed to WebSocket and is ready.
     */
    fun onSessionReady(sessionId: UUID) {
        log.info("Frontend ready for session {}, processing first step", sessionId)
        processNextStep(sessionId)
    }

    /**
     * Called when frontend reports step result.
     */
    fun onStepResult(result: StepResultDto) {
        val execution = activeGraphs[result.sessionId]
            ?: throw IllegalStateException("No active replay for session ${result.sessionId}")

        log.debug("Step {} result: success={}", result.stepIndex, result.success)

        // Feed result into graph and process next
        execution.onStepCompleted(result)
        processNextStep(result.sessionId)
    }

    /**
     * Called when user answers an interrupt question.
     */
    @Transactional
    fun onInterruptAnswer(answer: InterruptAnswer) {
        val execution = activeGraphs[answer.sessionId]
            ?: throw IllegalStateException("No active replay for session ${answer.sessionId}")

        val session = replaySessionRepository.findById(answer.sessionId).orElseThrow()
        session.variables[execution.currentVariableName ?: "unknown"] = answer.value
        session.status = ReplayStatus.RUNNING

        replaySessionRepository.save(session)

        log.debug("Received answer for session {}: {}", answer.sessionId, answer.value)

        // Resume graph with user's answer
        execution.onUserAnswer(answer.value)
        processNextStep(answer.sessionId)
    }

    /**
     * Called when user completes a manual step action.
     */
    fun onManualStepDone(sessionId: UUID) {
        val execution = activeGraphs[sessionId]
            ?: throw IllegalStateException("No active replay for session $sessionId")

        log.info("Manual step done for session {}", sessionId)
        execution.onManualStepDone()
        processNextStep(sessionId)
    }

    private fun processNextStep(sessionId: UUID) {
        val execution = activeGraphs[sessionId] ?: return

        when (val result = execution.getNextAction()) {
            is GraphAction.ExecuteStep -> {
                messagingTemplate.convertAndSend(
                    "/topic/replay/$sessionId",
                    result.command
                )
            }
            is GraphAction.AskUser -> {
                messagingTemplate.convertAndSend(
                    "/topic/questions/$sessionId",
                    result.question
                )
                updateSessionStatus(sessionId, ReplayStatus.WAITING_INPUT)
            }
            is GraphAction.Complete -> {
                updateSessionStatus(sessionId, ReplayStatus.COMPLETED)
                activeGraphs.remove(sessionId)
                messagingTemplate.convertAndSend(
                    "/topic/replay/$sessionId",
                    mapOf("type" to "COMPLETED")
                )
                log.info("Replay session {} completed", sessionId)
            }
            is GraphAction.Failed -> {
                updateSessionStatus(sessionId, ReplayStatus.FAILED)
                activeGraphs.remove(sessionId)
                messagingTemplate.convertAndSend(
                    "/topic/replay/$sessionId",
                    mapOf("type" to "FAILED", "error" to result.error)
                )
                log.error("Replay session {} failed: {}", sessionId, result.error)
            }
        }
    }

    private fun updateSessionStatus(sessionId: UUID, status: ReplayStatus) {
        replaySessionRepository.findById(sessionId).ifPresent { session ->
            session.status = status
            replaySessionRepository.save(session)
        }
    }
}

/**
 * Sealed class representing possible actions from the graph.
 */
sealed class GraphAction {
    data class ExecuteStep(val command: ReplayActionCommand) : GraphAction()
    data class AskUser(val question: InterruptQuestion) : GraphAction()
    data object Complete : GraphAction()
    data class Failed(val error: String) : GraphAction()
}
