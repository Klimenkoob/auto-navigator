package com.autonavigator.config

import org.apache.kafka.clients.admin.NewTopic
import org.apache.kafka.clients.producer.ProducerConfig
import org.apache.kafka.common.serialization.Serdes
import org.apache.kafka.common.serialization.StringSerializer
import org.apache.kafka.streams.StreamsConfig
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.kafka.annotation.EnableKafka
import org.springframework.kafka.annotation.EnableKafkaStreams
import org.springframework.kafka.config.KafkaStreamsConfiguration
import org.springframework.kafka.config.StreamsBuilderFactoryBeanConfigurer
import org.springframework.kafka.config.TopicBuilder
import org.springframework.kafka.core.DefaultKafkaProducerFactory
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.kafka.core.ProducerFactory

/**
 * Kafka configuration: producer for raw events, Kafka Streams for session windowing.
 *
 * Both producer and streams use String serde (JSON as String) for simplicity
 * and compatibility — no custom serde needed.
 */
@Configuration
@EnableKafka
@EnableKafkaStreams
class KafkaConfig(
    @Value("\${spring.kafka.bootstrap-servers}") private val bootstrapServers: String,
    @Value("\${autorecord.kafka.application-id}") private val applicationId: String,
) {

    companion object {
        const val TOPIC_RAW_EVENTS = "auto-navigator.raw-events"
        const val TOPIC_COMPLETED_SESSIONS = "auto-navigator.completed-sessions"
        const val TOPIC_EXTRACTED_WORKFLOWS = "auto-navigator.extracted-workflows"
    }

    // ── Topics ──

    @Bean
    fun rawEventsTopic(): NewTopic =
        TopicBuilder.name(TOPIC_RAW_EVENTS)
            .partitions(6)
            .replicas(1)
            .build()

    @Bean
    fun completedSessionsTopic(): NewTopic =
        TopicBuilder.name(TOPIC_COMPLETED_SESSIONS)
            .partitions(3)
            .replicas(1)
            .build()

    @Bean
    fun extractedWorkflowsTopic(): NewTopic =
        TopicBuilder.name(TOPIC_EXTRACTED_WORKFLOWS)
            .partitions(3)
            .replicas(1)
            .build()

    // ── Producer (String key, String value = JSON) ──

    @Bean
    fun rawEventProducerFactory(): ProducerFactory<String, String> {
        val props = mapOf<String, Any>(
            ProducerConfig.BOOTSTRAP_SERVERS_CONFIG to bootstrapServers,
            ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG to StringSerializer::class.java,
            ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG to StringSerializer::class.java,
            // Batch for throughput — events from thousands of users
            ProducerConfig.BATCH_SIZE_CONFIG to 16384,
            ProducerConfig.LINGER_MS_CONFIG to 50,
            ProducerConfig.COMPRESSION_TYPE_CONFIG to "lz4",
        )
        return DefaultKafkaProducerFactory(props)
    }

    @Bean
    fun rawEventKafkaTemplate(factory: ProducerFactory<String, String>): KafkaTemplate<String, String> =
        KafkaTemplate(factory)

    // ── Kafka Streams config ──

    @Bean(name = ["defaultKafkaStreamsConfig"])
    fun kStreamsConfig(): KafkaStreamsConfiguration {
        val props = mapOf<String, Any>(
            StreamsConfig.APPLICATION_ID_CONFIG to applicationId,
            StreamsConfig.BOOTSTRAP_SERVERS_CONFIG to bootstrapServers,
            StreamsConfig.DEFAULT_KEY_SERDE_CLASS_CONFIG to Serdes.StringSerde::class.java,
            StreamsConfig.DEFAULT_VALUE_SERDE_CLASS_CONFIG to Serdes.StringSerde::class.java,
            // Commit interval — how often state is flushed
            StreamsConfig.COMMIT_INTERVAL_MS_CONFIG to 1000,
        )
        return KafkaStreamsConfiguration(props)
    }

    @Bean
    fun streamsBuilderFactoryBeanConfigurer(): StreamsBuilderFactoryBeanConfigurer =
        StreamsBuilderFactoryBeanConfigurer { fb ->
            fb.setCloseTimeout(10)
        }
}
