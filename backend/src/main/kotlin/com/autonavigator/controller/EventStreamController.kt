package com.autonavigator.controller

import com.autonavigator.dto.RawEventsBatchRequest
import com.autonavigator.dto.RawEventsBatchResponse
import com.autonavigator.service.EventProducerService
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

/**
 * REST endpoint for the always-on auto-recorder on the frontend.
 *
 * Receives batches of raw user events and publishes them to Kafka.
 * No DB write here — events are persisted only when the session is completed
 * (by SessionAnalyzerService after KStreams closes the session window).
 *
 * This keeps the hot path fast: frontend → REST → Kafka (fire and forget).
 */
@RestController
@RequestMapping("/api/events")
class EventStreamController(
    private val eventProducerService: EventProducerService,
) {

    /**
     * POST /api/events/batch — receive a batch of raw events from frontend auto-recorder.
     *
     * Events go ONLY to Kafka for real-time session windowing.
     * DB persistence happens later, when the session window closes.
     */
    @PostMapping("/batch")
    fun receiveBatch(@RequestBody request: RawEventsBatchRequest): ResponseEntity<RawEventsBatchResponse> {
        eventProducerService.publishEvents(request.userId, request.events)
        return ResponseEntity.ok(RawEventsBatchResponse(accepted = request.events.size))
    }
}
