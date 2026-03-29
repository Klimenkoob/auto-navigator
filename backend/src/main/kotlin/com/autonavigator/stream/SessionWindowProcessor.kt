package com.autonavigator.stream

import com.autonavigator.config.KafkaConfig.Companion.TOPIC_COMPLETED_SESSIONS
import com.autonavigator.config.KafkaConfig.Companion.TOPIC_RAW_EVENTS
import com.autonavigator.dto.RawEventDto
import com.fasterxml.jackson.databind.ObjectMapper
import org.apache.kafka.common.serialization.Serdes
import org.apache.kafka.common.utils.Bytes
import org.apache.kafka.streams.KeyValue
import org.apache.kafka.streams.StreamsBuilder
import org.apache.kafka.streams.kstream.*
import org.apache.kafka.streams.state.SessionStore
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import java.time.Duration
import java.util.*

/**
 * Kafka Streams topology: session windowing of raw user events.
 *
 * Groups events by userId, applies a session window with configurable inactivity gap.
 * On every update of the window, emits the FULL accumulated state to completed-sessions.
 *
 * Note: KTable.toStream() emits on every aggregate update (changelog semantics),
 * NOT only when the window closes. suppress(untilWindowCloses) doesn't work here
 * because KStreams advances stream time only on new records — if the user stops
 * clicking, the window never closes.
 *
 * Deduplication is handled downstream by SessionAnalyzerService, which buffers
 * the latest message per userId and processes it only after a real inactivity gap.
 */
@Component
class SessionWindowProcessor(
    private val objectMapper: ObjectMapper,
    @Value("\${autorecord.session-window-gap-minutes:1}") private val sessionGapMinutes: Long,
) {

    private val log = LoggerFactory.getLogger(javaClass)

    @Autowired
    fun buildTopology(builder: StreamsBuilder) {
        log.info("Building session window topology with gap = {} minutes", sessionGapMinutes)

        val sessionGap = Duration.ofMinutes(sessionGapMinutes)

        // 1. Read raw events stream (key = userId, value = JSON of RawEventDto)
        val rawStream: KStream<String, String> = builder.stream(
            TOPIC_RAW_EVENTS,
            Consumed.with(Serdes.String(), Serdes.String())
        )

        // 2. Group by key (userId) and apply session window
        val sessionWindowed: SessionWindowedKStream<String, String> = rawStream
            .groupByKey(Grouped.with(Serdes.String(), Serdes.String()))
            .windowedBy(SessionWindows.ofInactivityGapWithNoGrace(sessionGap))

        // 3. Aggregate: collect full events within each session window
        val aggregated: KTable<Windowed<String>, String> = sessionWindowed.aggregate(
            // Initializer
            {
                objectMapper.writeValueAsString(SessionAccumulator())
            },
            // Aggregator — add each event to the accumulator
            { _: String, eventJson: String, accJson: String ->
                try {
                    val acc = objectMapper.readValue(accJson, SessionAccumulator::class.java)
                    val event = objectMapper.readValue(eventJson, RawEventDto::class.java)

                    acc.eventCount++
                    acc.rawEvents.add(eventJson)

                    if (acc.startUrl == null) acc.startUrl = event.url
                    acc.endUrl = event.url

                    if (acc.firstTimestamp == 0L || event.timestamp < acc.firstTimestamp) {
                        acc.firstTimestamp = event.timestamp
                    }
                    if (event.timestamp > acc.lastTimestamp) {
                        acc.lastTimestamp = event.timestamp
                    }

                    objectMapper.writeValueAsString(acc)
                } catch (e: Exception) {
                    log.error("Error aggregating event: {}", e.message)
                    accJson
                }
            },
            // Session merger — when two session windows merge (new event bridges the gap)
            { _: String, leftJson: String, rightJson: String ->
                try {
                    val left = objectMapper.readValue(leftJson, SessionAccumulator::class.java)
                    val right = objectMapper.readValue(rightJson, SessionAccumulator::class.java)

                    left.rawEvents.addAll(right.rawEvents)
                    left.eventCount += right.eventCount

                    if (left.firstTimestamp == 0L || right.firstTimestamp < left.firstTimestamp) {
                        left.firstTimestamp = right.firstTimestamp
                        left.startUrl = right.startUrl
                    }
                    if (right.lastTimestamp > left.lastTimestamp) {
                        left.lastTimestamp = right.lastTimestamp
                        left.endUrl = right.endUrl
                    }

                    objectMapper.writeValueAsString(left)
                } catch (e: Exception) {
                    log.error("Error merging sessions: {}", e.message)
                    leftJson
                }
            },
            Materialized.`as`<String, String, SessionStore<Bytes, ByteArray>>("session-store")
                .withKeySerde(Serdes.String())
                .withValueSerde(Serdes.String())
        )

        // 4. Emit every update — deduplication happens in SessionAnalyzerService
        aggregated
            .toStream()
            .map { windowedKey, accJson ->
                val userId = windowedKey.key()
                try {
                    val acc = objectMapper.readValue(accJson, SessionAccumulator::class.java)
                    val completedSession = CompletedSessionMessage(
                        userId = userId,
                        sessionStart = acc.firstTimestamp,
                        sessionEnd = acc.lastTimestamp,
                        eventCount = acc.eventCount,
                        startUrl = acc.startUrl,
                        endUrl = acc.endUrl,
                        rawEvents = acc.rawEvents,
                    )
                    KeyValue(userId, objectMapper.writeValueAsString(completedSession))
                } catch (e: Exception) {
                    log.error("Error building session message for user {}: {}", userId, e.message)
                    KeyValue(userId, accJson)
                }
            }
            .to(TOPIC_COMPLETED_SESSIONS, Produced.with(Serdes.String(), Serdes.String()))
    }
}

/**
 * Internal accumulator used during session windowing aggregation.
 */
data class SessionAccumulator(
    val rawEvents: MutableList<String> = mutableListOf(),
    var eventCount: Int = 0,
    var startUrl: String? = null,
    var endUrl: String? = null,
    var firstTimestamp: Long = 0L,
    var lastTimestamp: Long = 0L,
)

/**
 * Message emitted to completed-sessions topic.
 * May be emitted multiple times for the same session (on each event).
 * SessionAnalyzerService handles deduplication.
 */
data class CompletedSessionMessage(
    val userId: String,
    val sessionStart: Long,
    val sessionEnd: Long,
    val eventCount: Int,
    val startUrl: String? = null,
    val endUrl: String? = null,
    val rawEvents: List<String> = emptyList(),
)
