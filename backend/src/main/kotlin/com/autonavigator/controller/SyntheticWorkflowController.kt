package com.autonavigator.controller

import com.autonavigator.dto.*
import com.autonavigator.entity.ModerationStatus
import com.autonavigator.entity.SyntheticNode
import com.autonavigator.entity.SyntheticWorkflow
import com.autonavigator.repository.SyntheticNodeRepository
import com.autonavigator.repository.SyntheticWorkflowRepository
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*
import java.util.*

/**
 * REST API for synthetic workflows.
 *
 * Public endpoints (for sidebar): only active + moderated workflows.
 * Admin endpoints: all workflows, moderation controls, tree view.
 */
@RestController
@RequestMapping("/api")
class SyntheticWorkflowController(
    private val syntheticWorkflowRepository: SyntheticWorkflowRepository,
    private val syntheticNodeRepository: SyntheticNodeRepository,
) {

    // ══════════════════════════════════════
    //  Public API (sidebar — moderated only)
    // ══════════════════════════════════════

    /** List workflows visible to end users: active AND has at least one approved branch */
    @GetMapping("/workflows")
    fun listActiveWorkflows(): ResponseEntity<List<SyntheticWorkflowDto>> {
        val all = syntheticWorkflowRepository.findAll()
        val moderated = all
            .filter { it.isActive && hasApprovedBranch(it) }
            .map { toDto(it) }
        return ResponseEntity.ok(moderated)
    }

    // ══════════════════════════════════════
    //  Admin API
    // ══════════════════════════════════════

    /** List ALL synthetic workflows (for admin panel) */
    @GetMapping("/admin/workflows")
    fun listAllWorkflows(): ResponseEntity<List<SyntheticWorkflowDto>> {
        val all = syntheticWorkflowRepository.findAll().map { toDto(it) }
        return ResponseEntity.ok(all)
    }

    /** Get full DAG of a synthetic workflow (for admin tree view) */
    @GetMapping("/admin/workflows/{id}/tree")
    fun getWorkflowTree(@PathVariable id: UUID): ResponseEntity<List<SyntheticNodeDto>> {
        val rootNodes = syntheticNodeRepository.findRootNodes(id)
        val visited = mutableSetOf<UUID>()
        val tree = rootNodes.map { toNodeDto(it, visited) }
        return ResponseEntity.ok(tree)
    }

    /** Toggle workflow active/inactive */
    @PutMapping("/admin/workflows/{id}/active")
    fun toggleActive(
        @PathVariable id: UUID,
        @RequestBody request: UpdateWorkflowActiveRequest
    ): ResponseEntity<SyntheticWorkflowDto> {
        val wf = syntheticWorkflowRepository.findById(id)
            .orElseThrow { IllegalArgumentException("Workflow not found: $id") }
        wf.isActive = request.isActive
        syntheticWorkflowRepository.save(wf)
        return ResponseEntity.ok(toDto(wf))
    }

    /** Update moderation status of a single node */
    @PutMapping("/admin/nodes/{nodeId}/moderation")
    fun updateNodeModeration(
        @PathVariable nodeId: UUID,
        @RequestBody request: UpdateNodeModerationRequest
    ): ResponseEntity<Map<String, String>> {
        val node = syntheticNodeRepository.findById(nodeId)
            .orElseThrow { IllegalArgumentException("Node not found: $nodeId") }
        node.moderationStatus = request.moderationStatus
        syntheticNodeRepository.save(node)
        return ResponseEntity.ok(mapOf("status" to "ok"))
    }

    /** Bulk approve all PENDING nodes in a workflow */
    @PostMapping("/admin/workflows/{id}/approve-all")
    fun approveAll(@PathVariable id: UUID): ResponseEntity<Map<String, Int>> {
        val nodes = syntheticNodeRepository.findBySyntheticWorkflowIdAndModerationStatus(
            id, ModerationStatus.PENDING
        )
        nodes.forEach { it.moderationStatus = ModerationStatus.APPROVED }
        syntheticNodeRepository.saveAll(nodes)
        return ResponseEntity.ok(mapOf("approved" to nodes.size))
    }

    // ══════════════════════════════════════
    //  Chat Mode API
    // ══════════════════════════════════════

    /** Stub submit endpoint — called after each step transition (Продолжить / Завершить) */
    @PostMapping("/chat/submit")
    fun chatSubmit(@RequestBody body: Map<String, Any?>): ResponseEntity<Map<String, String>> {
        // Fake submit stub — logs and returns OK
        println("[ChatSubmit] Received submit: step=${body["step"]}, values=${body["values"]}")
        return ResponseEntity.ok(mapOf("status" to "ok", "message" to "Submit received"))
    }

    /** Get workflow DAG for chat mode (APPROVED nodes only) */
    @GetMapping("/chat/workflow/{id}/tree")
    fun getChatWorkflowTree(@PathVariable id: UUID): ResponseEntity<List<SyntheticNodeDto>> {
        val rootNodes = syntheticNodeRepository.findRootNodes(id)
        val visited = mutableSetOf<UUID>()
        val tree = rootNodes
            .filter { it.moderationStatus == ModerationStatus.APPROVED }
            .map { toApprovedNodeDto(it, visited) }
        return ResponseEntity.ok(tree)
    }

    // ══════════════════════════════════════
    //  Helpers
    // ══════════════════════════════════════

    /** A workflow is "moderated" if it has at least one complete branch of approved nodes */
    private fun hasApprovedBranch(wf: SyntheticWorkflow): Boolean {
        val rootNodes = syntheticNodeRepository.findRootNodes(wf.id)
        val visited = mutableSetOf<UUID>()
        return rootNodes.any { hasApprovedPath(it, visited) }
    }

    /** Recursively check if there's a path of all-approved nodes from root to leaf. DAG-safe. */
    private fun hasApprovedPath(node: SyntheticNode, visited: MutableSet<UUID>): Boolean {
        if (!visited.add(node.id)) return false // already visited — prevent DAG cycles
        if (node.moderationStatus != ModerationStatus.APPROVED) return false
        if (node.children.isEmpty()) return true // leaf node, approved -> complete path
        return node.children.any { hasApprovedPath(it, visited) }
    }

    private fun toDto(wf: SyntheticWorkflow): SyntheticWorkflowDto {
        return SyntheticWorkflowDto(
            id = wf.id,
            productKey = wf.productKey,
            name = wf.name,
            description = wf.description,
            sampleCount = wf.sampleCount,
            isActive = wf.isActive,
            isModerated = hasApprovedBranch(wf),
            nodeCount = wf.nodes.size,
            createdAt = wf.createdAt.toString(),
        )
    }

    /**
     * Convert node to DTO, recursively expanding children.
     * Uses visited set to prevent infinite loops in DAG (a node appearing as child of multiple parents).
     */
    private fun toNodeDto(node: SyntheticNode, visited: MutableSet<UUID>): SyntheticNodeDto {
        visited.add(node.id)
        return SyntheticNodeDto(
            id = node.id,
            parentNodeIds = node.parentNodes.map { it.id },

            actionType = node.actionType,
            targetText = node.targetText,
            containerHint = node.containerHint,
            url = node.url,
            cssSelector = node.cssSelector,
            elementTag = node.elementTag,
            value = node.value,
            isVariable = node.isVariable,
            variableName = node.variableName,
            isBranchPoint = node.isBranchPoint,
            branchCondition = node.branchCondition,
            hitCount = node.hitCount,
            moderationStatus = node.moderationStatus,
            selectOptions = node.selectOptions,
            semanticInfo = node.semanticInfo,
            children = node.children
                .sortedByDescending { it.hitCount }
                .filter { it.id !in visited }  // prevent DAG cycles in serialization
                .map { toNodeDto(it, visited) },
        )
    }

    /** Recursively convert to DTO, only including APPROVED nodes. DAG-safe with visited set. */
    private fun toApprovedNodeDto(node: SyntheticNode, visited: MutableSet<UUID>): SyntheticNodeDto {
        visited.add(node.id)
        val approvedChildren = node.children
            .filter { it.moderationStatus == ModerationStatus.APPROVED && it.id !in visited }
            .sortedByDescending { it.hitCount }
            .map { toApprovedNodeDto(it, visited) }
        return SyntheticNodeDto(
            id = node.id,
            parentNodeIds = node.parentNodes.map { it.id },

            actionType = node.actionType,
            targetText = node.targetText,
            containerHint = node.containerHint,
            url = node.url,
            cssSelector = node.cssSelector,
            elementTag = node.elementTag,
            value = node.value,
            isVariable = node.isVariable,
            variableName = node.variableName,
            isBranchPoint = node.isBranchPoint,
            branchCondition = node.branchCondition,
            hitCount = node.hitCount,
            moderationStatus = node.moderationStatus,
            selectOptions = node.selectOptions,
            semanticInfo = node.semanticInfo,
            children = approvedChildren,
        )
    }
}
