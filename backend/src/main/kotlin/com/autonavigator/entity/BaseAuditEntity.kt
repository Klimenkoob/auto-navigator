package com.autonavigator.entity

import jakarta.persistence.Column
import jakarta.persistence.MappedSuperclass
import jakarta.persistence.PrePersist
import jakarta.persistence.PreUpdate
import java.time.OffsetDateTime

/**
 * Auditable base entity — adds createdAt/updatedAt timestamps.
 *
 * Uses @PrePersist/@PreUpdate callbacks instead of Spring's @EntityListeners
 * to stay independent from Spring context in tests.
 */
@MappedSuperclass
abstract class BaseAuditEntity : BaseEntity() {

    @Column(name = "created_at", updatable = false, nullable = false)
    lateinit var createdAt: OffsetDateTime
        protected set

    @Column(name = "updated_at", nullable = false)
    lateinit var updatedAt: OffsetDateTime

    @PrePersist
    fun onPrePersist() {
        val now = OffsetDateTime.now()
        createdAt = now
        updatedAt = now
    }

    @PreUpdate
    fun onPreUpdate() {
        updatedAt = OffsetDateTime.now()
    }
}
