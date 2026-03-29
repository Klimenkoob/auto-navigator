package com.autonavigator.graph

import com.autonavigator.dto.*
import com.autonavigator.entity.*
import com.autonavigator.graph.nodes.AiRecoveryNode
import com.autonavigator.graph.nodes.ExecuteStepNode
import com.autonavigator.graph.nodes.ProcessResultNode
import com.autonavigator.graph.nodes.ResolveValueNode
import com.autonavigator.repository.SyntheticNodeRepository
import com.autonavigator.service.GraphAction
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import java.util.*

@Component
class ReplayGraphBuilder(
    private val resolveValueNode: ResolveValueNode,
    private val executeStepNode: ExecuteStepNode,
    private val processResultNode: ProcessResultNode,
    private val aiRecoveryNode: AiRecoveryNode,
    private val syntheticNodeRepository: SyntheticNodeRepository,
    @Value("\${replay.max-retries}") private val maxRetries: Int
) {
    private val log = LoggerFactory.getLogger(javaClass)

    /**
     * Build replay execution for a synthetic workflow.
     * Only APPROVED nodes are included. The execution walks the DAG,
     * choosing branches based on variable values.
     */
    fun buildAndStart(session: ReplaySession, workflow: SyntheticWorkflow): ReplayGraphExecution {
        // Load root-level approved nodes (nodes with no parents)
        val rootNodes = syntheticNodeRepository
            .findRootNodes(workflow.id)
            .filter { it.moderationStatus == ModerationStatus.APPROVED }

        // Force-load entire DAG while Hibernate session is open.
        // Branch point children are not expanded into the execution queue during init,
        // but they WILL be accessed later (in expandBranch / expandClickBranch)
        // when the user answers a question -- at that point the session is closed.
        // Without this, accessing lazy children outside the transaction throws
        // LazyInitializationException.
        val visited = mutableSetOf<UUID>()
        rootNodes.forEach { forceLoadDag(it, visited) }

        return ReplayGraphExecution(
            sessionId = session.id,
            workflowId = workflow.id,
            rootNodes = rootNodes,
            variables = session.variables.toMutableMap(),
            maxRetries = maxRetries,
            resolveValueNode = resolveValueNode,
            executeStepNode = executeStepNode,
            processResultNode = processResultNode,
            aiRecoveryNode = aiRecoveryNode,
            syntheticNodeRepository = syntheticNodeRepository
        )
    }

    /**
     * Recursively touch all children to force Hibernate lazy loading
     * while the session is still open. DAG-safe with visited set.
     */
    private fun forceLoadDag(node: SyntheticNode, visited: MutableSet<UUID>) {
        if (!visited.add(node.id)) return
        // Touch parentNodes to force load
        node.parentNodes.size
        for (child in node.children) {
            forceLoadDag(child, visited)
        }
    }
}

/**
 * Stateful replay graph execution that walks a synthetic DAG:
 *
 *   READY -> resolve_value -> (need_input?) -> ask_user -> [INTERRUPT]
 *                |
 *                +-- execute_step -> process_result
 *                        |
 *                        +-- SUCCESS -> choose_next_node -> next step
 *                        +-- RETRY (< max) -> execute_step
 *                        +-- FAILED (>= max retries):
 *                              |
 *                              +-- AI Recovery (OpenAI)
 *                              |     +-- SUCCESS -> advance
 *                              |     +-- FAIL ->
 *                              +-- Ask User for manual correction
 *                                    +-- advance
 *
 * DAG traversal:
 * - Walk root nodes sequentially (by stepOrder hint)
 * - At each node, if it has children:
 *   - If it's a branch point: pick the child whose branchCondition matches the variable value
 *   - Otherwise: walk all approved children sequentially
 * - Only APPROVED nodes are traversed
 * - Convergent nodes (multiple parents) are only executed once
 */
class ReplayGraphExecution(
    val sessionId: UUID,
    private val workflowId: UUID,
    private val rootNodes: List<SyntheticNode>,
    private val variables: MutableMap<String, String>,
    private val maxRetries: Int,
    private val resolveValueNode: ResolveValueNode,
    private val executeStepNode: ExecuteStepNode,
    private val processResultNode: ProcessResultNode,
    private val aiRecoveryNode: AiRecoveryNode,
    private val syntheticNodeRepository: SyntheticNodeRepository
) {
    private val log = LoggerFactory.getLogger(javaClass)

    /**
     * Flattened execution plan: nodes in the order they should be executed.
     * Initially built from root nodes; re-expanded when branch decisions are made.
     */
    private val executionQueue: MutableList<SyntheticNode> = mutableListOf()

    /** Track which nodes have already been added to the execution queue (DAG dedup) */
    private val queuedNodeIds: MutableSet<UUID> = mutableSetOf()

    private var currentStepIndex = 0
    private var retryCount = 0
    var currentVariableName: String? = null
        private set

    private var pendingAction: GraphAction? = null

    /** Node whose CLICK children need to be presented as a choice after it executed */
    private var pendingClickBranchNode: SyntheticNode? = null

    private enum class Phase {
        NORMAL,
        WAITING_STEP_RESULT,
        WAITING_USER_INPUT,
        /** Parent of a CLICK branch just executed; need to ask user which child path */
        WAITING_CLICK_BRANCH_CHOICE,
        RECOVERY_AI_SENT,
        RECOVERY_ASK_USER,
        WAITING_MANUAL_ACTION
    }

    private var phase = Phase.NORMAL

    // Recovery state
    private var lastPageElements: List<PageElementDto> = emptyList()
    private var aiRecoveryCommand: ReplayActionCommand? = null
    private var failedOriginalNode: SyntheticNode? = null

    init {
        // Build initial execution queue from root nodes
        buildExecutionQueue(rootNodes)
    }

    /**
     * Build/rebuild the execution queue starting from a list of sibling nodes.
     * For non-branch-point nodes, recursively expand approved children.
     * For branch-point nodes, expansion is deferred until the variable value is known.
     * DAG-safe: nodes already in queue are skipped.
     */
    private fun buildExecutionQueue(nodes: List<SyntheticNode>) {
        for (node in nodes) {
            if (queuedNodeIds.add(node.id)) {
                executionQueue.add(node)
                expandChildren(node)
            }
        }
    }

    /**
     * Expand children of a node into the execution queue.
     * Branch points are NOT expanded here -- they are expanded after the user selects a value.
     * DAG convergent nodes (already queued) are skipped.
     */
    private fun expandChildren(node: SyntheticNode) {
        if (node.isBranchPoint) {
            // Don't expand yet -- will be expanded when variable value is resolved
            return
        }

        val approvedChildren = node.children
            .filter { it.moderationStatus == ModerationStatus.APPROVED }
            .sortedByDescending { it.hitCount }

        for (child in approvedChildren) {
            if (queuedNodeIds.add(child.id)) {
                executionQueue.add(child)
                expandChildren(child)
            }
        }
    }

    /**
     * When a branch point's variable value becomes known, expand the matching branch.
     */
    private fun expandBranch(branchNode: SyntheticNode, selectedValue: String) {
        val approvedChildren = branchNode.children
            .filter { it.moderationStatus == ModerationStatus.APPROVED }

        // Find the child whose branchCondition matches the selected value
        var matchingChild = approvedChildren.find { it.branchCondition == selectedValue }

        // Fallback: if no exact match, pick the most popular branch.
        // This handles SELECTs like loan term where only some values were recorded
        // but all options lead to the same form flow.
        if (matchingChild == null && approvedChildren.isNotEmpty()) {
            matchingChild = approvedChildren
                .filter { it.branchCondition != null }
                .maxByOrNull { it.hitCount }
            if (matchingChild != null) {
                log.info("No exact branch for '{}' at node {}, falling back to '{}' (hitCount={}). Available: {}",
                    selectedValue, branchNode.id, matchingChild.branchCondition, matchingChild.hitCount,
                    approvedChildren.map { it.branchCondition })
            }
        }

        if (matchingChild != null) {
            // Insert the matching branch's nodes right after the current position in the queue
            val insertIndex = executionQueue.indexOf(branchNode) + 1
            val branchNodes = mutableListOf<SyntheticNode>()
            collectBranchNodes(matchingChild, branchNodes)

            executionQueue.addAll(insertIndex, branchNodes)
            log.info("Expanded branch '{}' after node {} ({} nodes)",
                selectedValue, branchNode.id, branchNodes.size)
        } else {
            log.warn("No branches at all for node {}. Available children: {}",
                branchNode.id, approvedChildren.map { it.branchCondition })
        }
    }

    /**
     * Expand a CLICK-based branch: insert the chosen child and its subtree
     * into the execution queue at the current position.
     */
    private fun expandClickBranch(branchNode: SyntheticNode, chosenChild: SyntheticNode) {
        val branchNodes = mutableListOf<SyntheticNode>()
        collectBranchNodes(chosenChild, branchNodes)
        executionQueue.addAll(currentStepIndex, branchNodes)
        log.info("Expanded CLICK branch '{}' after node {} ({} nodes)",
            chosenChild.targetText, branchNode.id, branchNodes.size)
    }

    /**
     * Collect nodes for a branch expansion. DAG-safe: skips already-queued nodes.
     */
    private fun collectBranchNodes(node: SyntheticNode, result: MutableList<SyntheticNode>) {
        if (!queuedNodeIds.add(node.id)) return  // already in queue, skip (DAG convergence)
        result.add(node)
        if (node.isBranchPoint) {
            // Nested branch point -- will be expanded later when its variable is resolved
            return
        }
        val approvedChildren = node.children
            .filter { it.moderationStatus == ModerationStatus.APPROVED }
            .sortedByDescending { it.hitCount }
        for (child in approvedChildren) {
            collectBranchNodes(child, result)
        }
    }

    fun getNextAction(): GraphAction {
        pendingAction?.let {
            pendingAction = null
            return it
        }

        // After executing a CLICK branch point parent, ask user which child path to take
        if (phase == Phase.WAITING_CLICK_BRANCH_CHOICE) {
            val branchNode = pendingClickBranchNode!!
            val approvedChildren = branchNode.children
                .filter { it.moderationStatus == ModerationStatus.APPROVED }
                .sortedByDescending { it.hitCount }

            if (approvedChildren.size == 1) {
                // Only one approved child -- auto-select without asking
                expandClickBranch(branchNode, approvedChildren[0])
                pendingClickBranchNode = null
                phase = Phase.NORMAL
                return processCurrentStep()
            }

            // Build question with child options using human-readable labels.
            // targetText for CLICK nodes can be garbage (e.g. entire container text),
            // so we derive better labels from containerHint of downstream nodes.
            val options = approvedChildren.map {
                SelectOption(
                    text = describeBranchPath(it),
                    value = it.id.toString()
                )
            }
            val question = InterruptQuestion(
                sessionId = sessionId,
                stepIndex = currentStepIndex,
                fieldLabel = "Выбор действия",
                fieldType = "select",
                question = "Выберите следующее действие:",
                options = options,
                placeholder = null
            )
            currentVariableName = "__click_branch_${branchNode.id}"
            phase = Phase.WAITING_USER_INPUT
            return GraphAction.AskUser(question)
        }

        return processCurrentStep()
    }

    fun onStepCompleted(result: StepResultDto) {
        if (result.pageElements != null) {
            lastPageElements = result.pageElements
        }

        when (phase) {
            Phase.WAITING_STEP_RESULT -> handleNormalStepResult(result)
            Phase.RECOVERY_AI_SENT -> handleAiRecoveryResult(result)
            Phase.WAITING_MANUAL_ACTION -> handleManualActionResult(result)
            else -> {
                log.warn("Unexpected step result in phase {}", phase)
                handleNormalStepResult(result)
            }
        }
    }

    fun onUserAnswer(value: String) {
        if (phase == Phase.WAITING_USER_INPUT) {
            currentVariableName?.let { varName ->
                variables[varName] = value
            }

            // Handle CLICK branch expansion (user chose a child node by its ID)
            if (pendingClickBranchNode != null) {
                val branchNode = pendingClickBranchNode!!
                val chosenChild = branchNode.children.find { it.id.toString() == value }
                if (chosenChild != null) {
                    expandClickBranch(branchNode, chosenChild)
                } else {
                    log.warn("No child with id '{}' found for CLICK branch at node {}", value, branchNode.id)
                }
                pendingClickBranchNode = null
            } else {
                // Handle SELECT branch expansion (user chose a select option value)
                val currentNode = executionQueue.getOrNull(currentStepIndex)
                if (currentNode != null && currentNode.isBranchPoint) {
                    expandBranch(currentNode, value)
                }
            }

            phase = Phase.NORMAL
        }
    }

    fun onManualAction(command: ReplayActionCommand) {
        aiRecoveryCommand = command
        phase = Phase.WAITING_MANUAL_ACTION
    }

    // -- Normal step processing --

    private fun processCurrentStep(): GraphAction {
        if (currentStepIndex >= executionQueue.size) {
            return GraphAction.Complete
        }

        val node = executionQueue[currentStepIndex]
        log.debug("Processing node {}: {} on '{}' (id={})",
            currentStepIndex, node.actionType, node.targetText, node.id)

        // Resolve variables
        if (node.isVariable && node.variableName != null) {
            val resolved = variables[node.variableName]
            if (resolved == null) {
                currentVariableName = node.variableName
                phase = Phase.WAITING_USER_INPUT
                val question = resolveValueNode.generateQuestion(node)
                return GraphAction.AskUser(question.copy(sessionId = sessionId))
            }
        }

        // If it's a SELECT-based branch point with children and the variable IS already resolved,
        // expand the branch now (may happen if variables were pre-supplied).
        // Only for SELECT branches -- CLICK branches are handled post-execution via WAITING_CLICK_BRANCH_CHOICE.
        if (node.isBranchPoint && node.variableName != null) {
            val value = variables[node.variableName]
            if (value != null && !isBranchAlreadyExpanded(node)) {
                val hasConditionedChildren = node.children.any {
                    it.moderationStatus == ModerationStatus.APPROVED && it.branchCondition != null
                }
                if (hasConditionedChildren) {
                    expandBranch(node, value)
                }
            }
        }

        // Execute step
        val command = executeStepNode.buildCommand(node, currentStepIndex, sessionId, variables)
        phase = Phase.WAITING_STEP_RESULT
        return GraphAction.ExecuteStep(command)
    }

    /**
     * Check if a branch point has CLICK children (without branchCondition)
     * that haven't been expanded into the execution queue yet.
     * This detects implicit CLICK-based branching (e.g. identification type selection)
     * which requires user choice, as opposed to SELECT-based branching
     * that resolves automatically by branchCondition match.
     */
    private fun hasUnexpandedClickBranch(node: SyntheticNode): Boolean {
        val approvedChildren = node.children
            .filter { it.moderationStatus == ModerationStatus.APPROVED }

        // CLICK-based branch: children are CLICKs without branchCondition
        val clickChildrenNoBranch = approvedChildren.filter {
            it.branchCondition == null
        }
        if (clickChildrenNoBranch.size <= 1) return false

        // Check if any of these children are already in the execution queue
        return clickChildrenNoBranch.none { it.id in queuedNodeIds }
    }

    /**
     * Build a human-readable description for a CLICK branch option.
     * targetText of CLICK nodes is often garbage (entire container text or emoji),
     * so we look deeper: find the first distinctive containerHint in the subtree
     * or the first variable field label.
     */
    private fun describeBranchPath(node: SyntheticNode): String {
        val ownContainer = node.containerHint
        // Generic containers that don't distinguish branches
        val genericHints = setOf("Персональные данные", ownContainer)

        // Walk subtree to find the first UNIQUE containerHint (one that differs
        // from the node's own container and from generic ones)
        val visited = mutableSetOf<UUID>()
        val hints = mutableListOf<String>()
        fun walk(n: SyntheticNode) {
            if (!visited.add(n.id)) return
            if (hints.size >= 2) return
            val hint = n.containerHint?.takeIf { it.isNotBlank() && it !in genericHints }
            if (hint != null && hint !in hints) hints.add(hint)
            if (n.isVariable && n.targetText != null && hints.isEmpty()) {
                hints.add(n.targetText!!)
            }
            for (child in n.children.filter { it.moderationStatus == ModerationStatus.APPROVED }) {
                walk(child)
            }
        }
        // Start from children, not the node itself — the node's own hint is shared by all siblings
        for (child in node.children.filter { it.moderationStatus == ModerationStatus.APPROVED }) {
            walk(child)
        }

        if (hints.isNotEmpty()) return hints.first()
        // Fallback to targetText if short and meaningful
        val text = node.targetText?.takeIf { it.isNotBlank() && it.length in 4..40 }
        return text ?: node.targetText ?: "Вариант"
    }

    private fun isBranchAlreadyExpanded(branchNode: SyntheticNode): Boolean {
        val idx = executionQueue.indexOf(branchNode)
        if (idx < 0 || idx + 1 >= executionQueue.size) return false
        val nextNode = executionQueue[idx + 1]
        // If the next node is a child of this branch node, it's already expanded
        return nextNode.parentNodes.any { it.id == branchNode.id }
    }

    private fun handleNormalStepResult(result: StepResultDto) {
        if (result.success) {
            val completedNode = executionQueue[currentStepIndex]
            currentStepIndex++
            retryCount = 0

            // Check if this branch point has unexpanded CLICK-based children.
            // This happens when:
            //   - A node is isBranchPoint AND has CLICK children without branchCondition
            //   - Regardless of whether the node is also a variable (e.g. income input
            //     can be both variable AND parent of identification type CLICKs)
            if (completedNode.isBranchPoint && hasUnexpandedClickBranch(completedNode)) {
                pendingClickBranchNode = completedNode
                phase = Phase.WAITING_CLICK_BRANCH_CHOICE
            } else {
                phase = Phase.NORMAL
            }
        } else {
            retryCount++
            if (retryCount >= maxRetries) {
                log.warn("Node {} failed {} times, entering recovery", currentStepIndex, retryCount)
                failedOriginalNode = executionQueue[currentStepIndex]
                enterRecovery()
            } else {
                phase = Phase.NORMAL
            }
        }
    }

    // -- Recovery flow --

    private fun enterRecovery() {
        // In the synthetic DAG model, there's no DB-stored "POSSIBLY_CORRECT" alternative.
        // Go straight to AI recovery.
        tryAiRecovery()
    }

    private fun tryAiRecovery() {
        val failedNode = failedOriginalNode ?: return

        if (lastPageElements.isEmpty()) {
            log.warn("No page elements available for AI recovery, asking user")
            enterAskUser()
            return
        }

        val recoveredCommand = aiRecoveryNode.recoverStep(
            failedNode, lastPageElements, sessionId, variables
        )

        if (recoveredCommand != null) {
            log.info("AI suggested corrected action for node {}", failedNode.id)
            aiRecoveryCommand = recoveredCommand
            phase = Phase.RECOVERY_AI_SENT
            pendingAction = GraphAction.ExecuteStep(recoveredCommand)
        } else {
            log.info("AI could not recover node {}, asking user", failedNode.id)
            enterAskUser()
        }
    }

    private fun handleAiRecoveryResult(result: StepResultDto) {
        if (result.success) {
            log.info("Recovery successful for step {}", currentStepIndex)
            currentStepIndex++
            retryCount = 0
            phase = Phase.NORMAL
        } else {
            log.warn("AI recovery failed for step {}, asking user", currentStepIndex)
            if (result.pageElements != null) {
                lastPageElements = result.pageElements
            }
            enterAskUser()
        }
    }

    private fun enterAskUser() {
        val failedNode = failedOriginalNode ?: return
        phase = Phase.RECOVERY_ASK_USER

        val fieldLabel = failedNode.targetText ?: "step $currentStepIndex"
        val question = InterruptQuestion(
            sessionId = sessionId,
            stepIndex = currentStepIndex,
            fieldLabel = fieldLabel,
            fieldType = "manual_action",
            question = "Не удалось выполнить действие \"${failedNode.actionType}\" " +
                    "на элементе \"$fieldLabel\". Пожалуйста, выполните это действие вручную " +
                    "и нажмите \"Готово\", либо укажите правильный элемент.",
            options = null,
            placeholder = null
        )

        pendingAction = GraphAction.AskUser(question)
    }

    fun onManualStepDone() {
        log.info("User confirmed manual action for step {}", currentStepIndex)
        currentStepIndex++
        retryCount = 0
        phase = Phase.NORMAL
    }

    private fun handleManualActionResult(result: StepResultDto) {
        if (result.success) {
            log.info("Manual correction successful for step {}", currentStepIndex)
            currentStepIndex++
            retryCount = 0
            phase = Phase.NORMAL
        } else {
            log.error("Even manual correction failed for step {}", currentStepIndex)
            pendingAction = GraphAction.Failed(
                "Step $currentStepIndex could not be completed even with manual correction"
            )
            phase = Phase.NORMAL
        }
    }
}
