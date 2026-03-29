package com.autonavigator.service

import com.autonavigator.config.KafkaConfig.Companion.TOPIC_EXTRACTED_WORKFLOWS
import com.autonavigator.config.WorkflowRulesConfig
import com.autonavigator.dto.RawEventDto
import com.autonavigator.stream.CompletedSessionMessage
import com.autonavigator.stream.ExtractedWorkflowMessage
import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.messaging.handler.annotation.Payload
import org.springframework.stereotype.Service
import java.util.*
import java.util.concurrent.ConcurrentHashMap

/**
 * Consumes session updates from KStreams (emitted on every event),
 * scans for product workflows using configurable start/end markers,
 * and emits extracted workflows to Kafka.
 *
 * ── Offset tracking ──
 *
 * KStreams re-emits the FULL accumulated session on every event.
 * To avoid re-extracting the same workflow, we track per-user scan state:
 *
 *   processedUpTo     — events before this index are done, skip them
 *   pendingStartIndex — unresolved start marker from previous scan
 *                        (user started a product flow but hasn't finished yet)
 *
 * On each update we scan only from processedUpTo to end. If we find a WF,
 * we advance processedUpTo past it. If there's an unresolved start,
 * we carry it over for the next update.
 *
 * ── Last start wins ──
 *
 * If user clicked "Оформить кредит", abandoned, then clicked "Оформить ипотеку",
 * the second start overwrites the first. The abandoned flow is ignored.
 *
 * No DB writes — pure stream processor (Kafka in -> Kafka out).
 */
@Service
class SessionAnalyzerService(
    private val objectMapper: ObjectMapper,
    private val kafkaTemplate: KafkaTemplate<String, String>,
    private val workflowRules: WorkflowRulesConfig,
    @Value("\${autorecord.session-window-gap-minutes:1}") private val sessionGapMinutes: Long,
) {

    private val log = LoggerFactory.getLogger(javaClass)

    /**
     * Per-user scan state. Persists across re-emits of the same session.
     */
    private data class UserScanState(
        var processedUpTo: Int = 0,
        var pendingStartIndex: Int? = null,
        var pendingStartTimestamp: Long = 0,
        var lastUpdateMs: Long = System.currentTimeMillis(),
    )

    private val scanStates = ConcurrentHashMap<String, UserScanState>()

    @KafkaListener(
        topics = ["auto-navigator.completed-sessions"],
        groupId = "session-analyzer",
    )
    fun processSession(@Payload(required = false) messageJson: String?) {
        if (messageJson.isNullOrBlank()) {
            log.debug("Skipping empty/tombstone Kafka message")
            return
        }
        val message = objectMapper.readValue(messageJson, CompletedSessionMessage::class.java)
        val userId = message.userId
        val state = scanStates.getOrPut(userId) { UserScanState() }
        state.lastUpdateMs = System.currentTimeMillis()

        // Parse all raw events
        val allEvents = message.rawEvents.mapNotNull { json ->
            try {
                objectMapper.readValue(json, RawEventDto::class.java)
            } catch (e: Exception) {
                log.warn("Failed to parse raw event: {}", e.message)
                null
            }
        }

        // If processedUpTo is beyond current events size, this is a new session
        // for the same user — reset state
        if (state.processedUpTo > allEvents.size) {
            log.info(
                "New session detected for userId={}: processedUpTo={} > eventsSize={}, resetting state",
                userId, state.processedUpTo, allEvents.size
            )
            state.processedUpTo = 0
            state.pendingStartIndex = null
            state.pendingStartTimestamp = 0
        }

        if (state.processedUpTo >= allEvents.size) {
            return
        }

        log.debug(
            "Scanning session for userId={}: events={}, scanFrom={}, pendingStart={}, events={}",
            userId, allEvents.size, state.processedUpTo, state.pendingStartIndex, allEvents.subList(state.processedUpTo, allEvents.size)
        )


        // Extract workflows starting from offset, carrying over unresolved start
        val result = extractWorkflows(
            events = allEvents,
            rawJsons = message.rawEvents,
            startFrom = state.processedUpTo,
            carriedStartIndex = state.pendingStartIndex,
            carriedStartTimestamp = state.pendingStartTimestamp,
        )


        if (result.workflows.isEmpty()) {
            log.debug("No workflows detected in session for userId={}", message.userId)
            return
        }

        // Emit extracted workflows
        result.workflows.forEach { wf ->
            val wfMessage = ExtractedWorkflowMessage(
                extractedWorkflowId = UUID.randomUUID().toString(),
                sessionId = UUID.randomUUID().toString(),
                userId = userId,
                workflowStart = wf.startTimestamp,
                workflowEnd = wf.endTimestamp,
                eventCount = wf.eventJsons.size,
                startUrl = wf.startUrl,
                endUrl = wf.endUrl,
                startTargetText = wf.startTargetText,
                endTargetText = wf.endTargetText,
                rawEvents = wf.eventJsons,
            )
            kafkaTemplate.send(
                TOPIC_EXTRACTED_WORKFLOWS,
                userId,
                objectMapper.writeValueAsString(wfMessage)
            )
            log.info(
                "Extracted workflow: userId={}, events={}, start='{}', end='{}', duration={}s",
                userId, wf.eventJsons.size, wf.startTargetText, wf.endTargetText,
                (wf.endTimestamp - wf.startTimestamp) / 1000
            )
        }

        // Update scan state
        state.processedUpTo = result.scannedUpTo
        state.pendingStartIndex = result.unresolvedStartIndex
        state.pendingStartTimestamp = result.unresolvedStartTimestamp

        // Cleanup: remove stale states (users inactive > 2x session gap)
        cleanupStaleStates()
    }

    private fun cleanupStaleStates() {
        val ttlMs = sessionGapMinutes * 60 * 1000 * 2
        val now = System.currentTimeMillis()
        scanStates.entries.removeIf { (_, state) -> now - state.lastUpdateMs > ttlMs }
    }

    // ══════════════════════════════════════════════════════════════
    //  Workflow extraction with offset and carried start
    // ══════════════════════════════════════════════════════════════

    private data class ExtractionResult(
        val workflows: List<ExtractedWorkflow>,
        val scannedUpTo: Int,               // advance processedUpTo to this
        val unresolvedStartIndex: Int?,      // carry over to next scan
        val unresolvedStartTimestamp: Long,
    )

    /**
     * Extract workflows scanning from startFrom to end of events list.
     *
     * @param carriedStartIndex  unresolved start from previous scan (user started
     *                           a product flow in events before startFrom)
     */
    private fun extractWorkflows(
        events: List<RawEventDto>,
        rawJsons: List<String>,
        startFrom: Int,
        carriedStartIndex: Int?,
        carriedStartTimestamp: Long,
    ): ExtractionResult {
        val results = mutableListOf<ExtractedWorkflow>()
        val timeoutMs = workflowRules.timeoutMinutes * 60 * 1000

        var lastStartIndex: Int? = carriedStartIndex
        var lastStartTimestamp: Long = carriedStartTimestamp
        var highestProcessedTo = startFrom

        for (i in startFrom until events.size) {
            val event = events[i]

            // Check timeout on pending start
            if (lastStartIndex != null && (event.timestamp - lastStartTimestamp) > timeoutMs) {
                log.debug("Workflow start at index {} timed out, discarding", lastStartIndex)
                lastStartIndex = null
            }

            // Check SUCCESS before START (see comment in success check below)
            if (lastStartIndex != null && matchesSuccessMarker(event)) {
                val startEvent = events[lastStartIndex]
                val workflowEvents = rawJsons.subList(lastStartIndex, i + 1)

                results.add(
                    ExtractedWorkflow(
                        startTimestamp = startEvent.timestamp,
                        endTimestamp = event.timestamp,
                        startUrl = startEvent.url,
                        endUrl = event.url,
                        startTargetText = startEvent.targetText,
                        endTargetText = event.targetText,
                        eventJsons = workflowEvents.toList(),
                    )
                )

                // Advance processedUpTo past the extracted WF
                highestProcessedTo = i + 1
                lastStartIndex = null
                continue
            }

            // Check START marker — last start wins.
            // If user started "Кредит", abandoned, started "Ипотека" —
            // only "Ипотека" counts, "Кредит" start is overwritten.
            if (matchesStartMarker(event)) {
                if (lastStartIndex != null) {
                    log.debug(
                        "Overwriting previous start at index {} ('{}') with new start at index {} ('{}')",
                        lastStartIndex, events[lastStartIndex].targetText, i, event.targetText
                    )
                }
                lastStartIndex = i
                lastStartTimestamp = event.timestamp
                log.debug("Start marker at index {}: '{}'", i, event.targetText)
            }
        }

        // If no WF was found, don't advance processedUpTo —
        // new events might complete the pending start
        return ExtractionResult(
            workflows = results,
            scannedUpTo = highestProcessedTo,
            unresolvedStartIndex = lastStartIndex,
            unresolvedStartTimestamp = lastStartTimestamp,
        )
    }

    private fun matchesStartMarker(event: RawEventDto): Boolean {
        return workflowRules.startMarkers.any { marker ->
            val actionMatch = marker.action?.let {
                event.actionType.name.equals(it, ignoreCase = true)
            } ?: true
            val textMatch = marker.targetTextContains?.let {
                event.targetText?.contains(it, ignoreCase = true) == true
            } ?: true
            actionMatch && textMatch
        }
    }

    private fun matchesSuccessMarker(event: RawEventDto): Boolean {
        return workflowRules.successMarkers.any { marker ->
            val hasAnyCriteria =
                    marker.targetTextContains != null ||
                    marker.action != null
            val actionMatch = marker.action?.let {
                event.actionType.name.equals(it, ignoreCase = true)
            } ?: true
            val textMatch = marker.targetTextContains?.let {
                event.targetText?.contains(it, ignoreCase = true) == true
            } ?: true
            hasAnyCriteria && actionMatch && textMatch
        }
    }

    private data class ExtractedWorkflow(
        val startTimestamp: Long,
        val endTimestamp: Long,
        val startUrl: String?,
        val endUrl: String?,
        val startTargetText: String?,
        val endTargetText: String?,
        val eventJsons: List<String>,
    )
}
