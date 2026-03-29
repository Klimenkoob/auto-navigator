package com.autonavigator.entity

import jakarta.persistence.*
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

/**
 * A node in the synthetic workflow DAG (directed acyclic graph).
 *
 * Each node represents a step that was observed across one or more extracted workflows.
 * Nodes form a DAG: a node can have multiple parents (convergent paths from different
 * forms leading to the same step) and multiple children (branch points).
 *
 * hitCount tracks how many real workflows passed through this exact node.
 * Higher hitCount = higher confidence that this node is correct.
 *
 * Matching key: actionType + targetText + cssSelector form the identity
 * of a node. Two steps from different extracted WFs that match on these fields
 * are considered the "same" node and increment hitCount rather than creating duplicates.
 * If a matching node already exists but was reached from a different parent, the new
 * parent is added as an additional link (DAG edge) instead of creating a duplicate node.
 */
@Entity
@Table(
    name = "synthetic_nodes",
    indexes = [
        Index(name = "idx_synthetic_nodes_wf", columnList = "synthetic_workflow_id"),
    ]
)
class SyntheticNode : BaseEntity() {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "synthetic_workflow_id", nullable = false)
    var syntheticWorkflow: SyntheticWorkflow = SyntheticWorkflow()

    /**
     * Parent nodes in the DAG. Empty set = root level node.
     * A node can have multiple parents when different paths converge
     * (e.g. different identification forms all lead to the same "confirm" step).
     */
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
        name = "synthetic_node_parents",
        joinColumns = [JoinColumn(name = "child_node_id")],
        inverseJoinColumns = [JoinColumn(name = "parent_node_id")]
    )
    val parentNodes: MutableSet<SyntheticNode> = mutableSetOf()

    /**
     * Child nodes in the DAG. Inverse side of the parentNodes relationship.
     */
    @ManyToMany(mappedBy = "parentNodes", fetch = FetchType.LAZY)
    val children: MutableSet<SyntheticNode> = mutableSetOf()

    @Enumerated(EnumType.STRING)
    @Column(name = "action_type", nullable = false, length = 30)
    var actionType: ActionType = ActionType.CLICK

    @Column(name = "url", length = 2048)
    var url: String? = null

    @Column(name = "target_text", length = 500)
    var targetText: String? = null

    @Column(name = "container_hint", length = 500)
    var containerHint: String? = null

    @Column(name = "css_selector", length = 1000)
    var cssSelector: String? = null

    @Column(name = "xpath", length = 1000)
    var xpath: String? = null

    @Column(name = "element_tag", length = 30)
    var elementTag: String? = null

    /** For INPUT: the value template. For variables: "{variable_name}" */
    @Column(name = "value", length = 2000)
    var value: String? = null

    @Column(name = "event_key", length = 50)
    var key: String? = null

    @Column(name = "is_variable")
    var isVariable: Boolean = false

    @Column(name = "variable_name", length = 255)
    var variableName: String? = null

    /**
     * True if this node is a branch point — its children represent different paths
     * based on a variable value (e.g. credit type, identification type).
     */
    @Column(name = "is_branch_point")
    var isBranchPoint: Boolean = false

    /**
     * If this node is under a branch point, the condition value that leads here.
     * E.g. parentNode is SELECT "creditType", this node has branchCondition = "education".
     */
    @Column(name = "branch_condition", length = 500)
    var branchCondition: String? = null

    /**
     * How many real extracted workflows passed through this node.
     * Higher = more confidence. Used for scoring and pruning.
     */
    @Column(name = "hit_count", nullable = false)
    var hitCount: Int = 1

    /** Moderation status of this node */
    @Enumerated(EnumType.STRING)
    @Column(name = "moderation_status", nullable = false, length = 30)
    var moderationStatus: ModerationStatus = ModerationStatus.PENDING

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "semantic_info", columnDefinition = "jsonb")
    var semanticInfo: Map<String, Any?>? = null

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "select_options", columnDefinition = "jsonb")
    var selectOptions: List<SelectOption>? = null

    /** Whether this node is a root (has no parents) */
    val isRoot: Boolean get() = parentNodes.isEmpty()

    fun addChild(child: SyntheticNode) {
        children.add(child)
        child.parentNodes.add(this)
        child.syntheticWorkflow = this.syntheticWorkflow
    }

    fun addParent(parent: SyntheticNode) {
        parentNodes.add(parent)
        parent.children.add(this)
    }
}

enum class ModerationStatus {
    /** Not yet reviewed by admin */
    PENDING,
    /** Approved — will be used in replay */
    APPROVED,
    /** Declined — will NOT be used, can be re-reviewed */
    DECLINED,
    /** Disabled — temporarily turned off */
    DISABLED
}
