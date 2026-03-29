package com.autonavigator.entity

import jakarta.persistence.*
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes
import java.util.UUID

@Entity
@Table(name = "replay_sessions")
class ReplaySession(

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "workflow_id", nullable = false)
    var syntheticWorkflow: SyntheticWorkflow,

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    var status: ReplayStatus = ReplayStatus.PENDING,

    /** ID of the current SyntheticNode being executed */
    @Column(name = "current_node_id")
    var currentNodeId: UUID? = null,

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    var variables: MutableMap<String, String> = mutableMapOf()

) : BaseAuditEntity()

enum class ReplayStatus {
    PENDING,
    RUNNING,
    WAITING_INPUT,
    COMPLETED,
    FAILED
}
