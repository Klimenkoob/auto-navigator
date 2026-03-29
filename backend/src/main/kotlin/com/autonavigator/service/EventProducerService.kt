package com.autonavigator.service

import com.autonavigator.config.KafkaConfig.Companion.TOPIC_RAW_EVENTS
import com.autonavigator.dto.RawEventDto
import com.fasterxml.jackson.databind.ObjectMapper
import org.apache.kafka.clients.producer.ProducerRecord
import org.slf4j.LoggerFactory
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.stereotype.Service

/**
 * Publishes raw user events to Kafka as JSON strings.
 *
 * Events are keyed by userId — Kafka guarantees ordering per partition,
 * and events from the same user always go to the same partition.
 * Values are serialized to JSON strings for compatibility with KStreams String serde.
 */
@Service
class EventProducerService(
    private val kafkaTemplate: KafkaTemplate<String, String>,
    private val objectMapper: ObjectMapper,
) {

    private val log = LoggerFactory.getLogger(javaClass)

    /**
     * Send a batch of raw events to Kafka.
     * Each event is sent individually with userId as key for correct partitioning.
     */
    fun publishEvents(userId: String, events: List<RawEventDto>) {
        events.forEach { event ->
            val json = objectMapper.writeValueAsString(event)
            val record = ProducerRecord(
                TOPIC_RAW_EVENTS,
                null,              // partition (auto — hashed by key)
                event.timestamp,   // use event timestamp for stream time
                userId,            // key
                json               // value as JSON string
            )
            kafkaTemplate.send(record)
        }

        log.debug("Published {} events for user {} to Kafka", events.size, userId)
    }
}
