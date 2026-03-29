package com.autonavigator.repository

import com.autonavigator.entity.ModerationStatus
import com.autonavigator.entity.SyntheticNode
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import org.springframework.stereotype.Repository
import java.util.*

@Repository
interface SyntheticNodeRepository : JpaRepository<SyntheticNode, UUID> {

    /**
     * Get all root-level nodes (no parents) for a synthetic workflow.
     * In DAG model, root nodes are those with empty parentNodes set.
     */
    @Query("""
        SELECT n FROM SyntheticNode n
        WHERE n.syntheticWorkflow.id = :syntheticWorkflowId
          AND n.parentNodes IS EMPTY
    """)
    fun findRootNodes(syntheticWorkflowId: UUID): List<SyntheticNode>

    /**
     * Find a matching node within the workflow by action + target + selector + containerHint + branch condition.
     * containerHint is critical: without it, buttons like "Продолжить" from different forms
     * incorrectly merge into one node.
     */
    @Query("""
        SELECT n FROM SyntheticNode n
        WHERE n.syntheticWorkflow.id = :workflowId
          AND n.actionType = :actionType
          AND (n.targetText = :targetText OR (n.targetText IS NULL AND :targetText IS NULL))
          AND (n.cssSelector = :cssSelector OR (n.cssSelector IS NULL AND :cssSelector IS NULL))
          AND (n.containerHint = :containerHint OR (n.containerHint IS NULL AND :containerHint IS NULL))
          AND (n.branchCondition = :branchCondition OR (n.branchCondition IS NULL AND :branchCondition IS NULL))
    """)
    fun findMatchingNode(
        workflowId: UUID,
        actionType: com.autonavigator.entity.ActionType,
        targetText: String?,
        cssSelector: String?,
        containerHint: String?,
        branchCondition: String?,
    ): SyntheticNode?

    /** Find nodes by workflow and moderation status */
    fun findBySyntheticWorkflowIdAndModerationStatus(
        syntheticWorkflowId: UUID,
        moderationStatus: ModerationStatus
    ): List<SyntheticNode>
}
