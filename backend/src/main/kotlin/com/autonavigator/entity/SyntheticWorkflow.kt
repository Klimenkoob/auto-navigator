package com.autonavigator.entity

import jakarta.persistence.*

/**
 * A synthetic (generalized) workflow built by merging multiple extracted workflows.
 *
 * Unlike Workflow (which is a single recorded sequence), SyntheticWorkflow is a TREE
 * that represents all observed paths through a product flow.
 *
 * sampleCount tracks how many real extracted workflows contributed to this tree.
 */
@Entity
@Table(
    name = "synthetic_workflows",
    indexes = [
        Index(name = "idx_synthetic_wf_product", columnList = "product_key"),
    ]
)
class SyntheticWorkflow : BaseAuditEntity() {

    /** Unique key to match extracted workflows to this synthetic (e.g. "credit", "mortgage") */
    @Column(name = "product_key", nullable = false, unique = true, length = 255)
    var productKey: String = ""

    @Column(name = "name", nullable = false, length = 255)
    var name: String = ""

    @Column(name = "description")
    var description: String? = null

    /** How many real extracted workflows contributed to this tree */
    @Column(name = "sample_count", nullable = false)
    var sampleCount: Int = 0

    /** Global on/off toggle for this workflow (admin sets this) */
    @Column(name = "is_active", nullable = false)
    var isActive: Boolean = false

    @OneToMany(
        mappedBy = "syntheticWorkflow",
        cascade = [CascadeType.ALL],
        orphanRemoval = true,
        fetch = FetchType.LAZY
    )
    val nodes: MutableList<SyntheticNode> = mutableListOf()

    fun addNode(node: SyntheticNode) {
        nodes.add(node)
        node.syntheticWorkflow = this
    }
}
