package com.autonavigator.controller

import com.autonavigator.dto.InterruptAnswer
import com.autonavigator.dto.StepResultDto
import com.autonavigator.service.ReplayService
import org.slf4j.LoggerFactory
import org.springframework.messaging.handler.annotation.MessageMapping
import org.springframework.messaging.simp.SimpMessagingTemplate
import org.springframework.stereotype.Controller

/**
 * WebSocket controller for real-time replay communication.
 *
 * Frontend sends:
 *   /app/replay.stepResult  — result of step execution
 *   /app/replay.answer      — user's answer to interrupt question
 *
 * Backend sends (via SimpMessagingTemplate):
 *   /topic/replay/{sessionId}    — commands to execute steps
 *   /topic/questions/{sessionId} — interrupt questions for user
 */
@Controller
class ReplayWebSocketController(
    private val replayService: ReplayService,
    private val messagingTemplate: SimpMessagingTemplate
) {
    private val log = LoggerFactory.getLogger(javaClass)

    /**
     * Frontend signals it has subscribed to topics and is ready to receive commands.
     */
    @MessageMapping("/replay.ready")
    fun handleSessionReady(payload: Map<String, String>) {
        val sessionId = java.util.UUID.fromString(payload["sessionId"])
        log.info("Session ready signal from frontend: {}", sessionId)
        try {
            replayService.onSessionReady(sessionId)
        } catch (e: Exception) {
            log.error("Error processing session ready for {}: {}", sessionId, e.message, e)
            sendError(sessionId.toString(), e)
        }
    }

    @MessageMapping("/replay.stepResult")
    fun handleStepResult(result: StepResultDto) {
        log.debug("Received step result for session {}: step={}, success={}",
            result.sessionId, result.stepIndex, result.success)
        try {
            replayService.onStepResult(result)
        } catch (e: Exception) {
            log.error("Error processing step result for {}: {}", result.sessionId, e.message, e)
            sendError(result.sessionId.toString(), e)
        }
    }

    @MessageMapping("/replay.answer")
    fun handleInterruptAnswer(answer: InterruptAnswer) {
        log.debug("Received answer for session {}: step={}", answer.sessionId, answer.stepIndex)
        try {
            replayService.onInterruptAnswer(answer)
        } catch (e: Exception) {
            log.error("Error processing answer for {}: {}", answer.sessionId, e.message, e)
            sendError(answer.sessionId.toString(), e)
        }
    }

    /**
     * User performed the step manually and confirmed it's done.
     */
    @MessageMapping("/replay.manualDone")
    fun handleManualStepDone(payload: Map<String, String>) {
        val sessionId = java.util.UUID.fromString(payload["sessionId"])
        log.info("Manual step done signal from frontend: {}", sessionId)
        try {
            replayService.onManualStepDone(sessionId)
        } catch (e: Exception) {
            log.error("Error processing manual done for {}: {}", sessionId, e.message, e)
            sendError(sessionId.toString(), e)
        }
    }

    private fun sendError(sessionId: String, e: Exception) {
        messagingTemplate.convertAndSend(
            "/topic/replay/$sessionId",
            mapOf("type" to "FAILED", "error" to (e.message ?: "Internal error"))
        )
    }
}
