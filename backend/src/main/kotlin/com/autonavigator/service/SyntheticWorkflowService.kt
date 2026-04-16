package com.autonavigator.service

import com.autonavigator.dto.RawEventDto
import com.autonavigator.dto.SemanticInfoDto
import com.autonavigator.entity.*
import com.autonavigator.repository.SyntheticNodeRepository
import com.autonavigator.repository.SyntheticWorkflowRepository
import com.autonavigator.stream.ExtractedWorkflowMessage
import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/**
 * Consumes extracted workflows from Kafka and builds/enriches synthetic workflow DAGs.
 *
 * Algorithm:
 * 1. Determine product key from the extracted workflow (start target text, URL)
 * 2. Find or create SyntheticWorkflow for that product key
 * 3. Walk through extracted events, for each:
 *    a. Try to find a matching existing node in the DAG (same action + target + selector + branch)
 *    b. If found: increment hitCount, add parent link if from a new parent (DAG convergence!)
 *    c. If not found: create new node and attach to DAG
 * 4. Detect branch points: when same parent has children with different values for SELECT_CHANGE,
 *    mark the SELECT node as a branch point and set branchCondition on children
 *
 * DAG support:
 *   A node can have multiple parents — this happens when different paths converge to the same
 *   step (e.g. different identification forms all lead to the same "confirm" step).
 *   Instead of creating a duplicate node, we add the new parent as an additional link.
 */
@Service
class SyntheticWorkflowService(
    private val syntheticWorkflowRepository: SyntheticWorkflowRepository,
    private val syntheticNodeRepository: SyntheticNodeRepository,
    private val variableDetector: VariableDetectorService,
    private val objectMapper: ObjectMapper,
) {

    private val log = LoggerFactory.getLogger(javaClass)

    @KafkaListener(
        topics = ["auto-navigator.extracted-workflows"],
        groupId = "synthetic-builder",
    )
    @Transactional
    fun onExtractedWorkflow(messageJson: String) {
        try {
            val message = objectMapper.readValue(messageJson, ExtractedWorkflowMessage::class.java)

            log.info(
                "Building synthetic WF: userId={}, events={}, start='{}'",
                message.userId, message.eventCount, message.startTargetText
            )

            // 1. Parse events
            val events = message.rawEvents.mapNotNull { json ->
                try {
                    objectMapper.readValue(json, RawEventDto::class.java)
                } catch (e: Exception) {
                    log.warn("Failed to parse event: {}", e.message)
                    null
                }
            }
            if (events.isEmpty()) return

            // 2. Determine product key
            val productKey = deriveProductKey(message)

            // 3. Find or create synthetic workflow
            val syntheticWf = syntheticWorkflowRepository.findByProductKey(productKey)
                ?: SyntheticWorkflow().apply {
                    this.productKey = productKey
                    this.name = "Synthetic: $productKey"
                    this.sampleCount = 0
                }
            syntheticWf.sampleCount++

            if (syntheticWf.id.toString() == "00000000-0000-0000-0000-000000000000" ||
                !syntheticWorkflowRepository.existsById(syntheticWf.id)) {
                syntheticWorkflowRepository.save(syntheticWf)
            }

            // 4. Walk events and merge into DAG
            mergeEventsIntoDag(syntheticWf, events)

            syntheticWorkflowRepository.save(syntheticWf)

            log.info(
                "Synthetic WF '{}' updated: sampleCount={}, productKey={}",
                syntheticWf.name, syntheticWf.sampleCount, productKey
            )

        } catch (e: Exception) {
            log.error("Failed to process extracted workflow: {}", e.message, e)
        }
    }

    /**
     * Derive a product key from the extracted workflow.
     * Uses the start marker's target text to identify the product.
     * E.g. "Оформить кредит" -> "credit", "Оформить ипотеку" -> "mortgage"
     */
    private fun deriveProductKey(message: ExtractedWorkflowMessage): String {
        val startText = (message.startTargetText ?: "").lowercase()
        val startUrl = (message.startUrl ?: "").lowercase()

        return when {
            startText.contains("кредит") || startUrl.contains("credit") -> "credit"
            startText.contains("ипотек") || startUrl.contains("mortgage") -> "mortgage"
            startText.contains("вклад") || startText.contains("депозит") || startUrl.contains("deposit") -> "deposit"
            startText.contains("карт") || startUrl.contains("card") -> "card"
            else -> {
                // Fallback: use URL path segment or hash of start text
                val pathSegment = startUrl.substringAfterLast("/").substringBefore("?").ifEmpty { null }
                pathSegment ?: startText.take(50).replace(Regex("[^a-zа-я0-9]"), "_").trimEnd('_')
            }
        }
    }

    /**
     * Remove consecutive duplicate events before merging into DAG.
     *
     * Rules:
     *   1. Consecutive CLICKs on the same element -> keep only the first
     *   2. Consecutive INPUTs/KEY_PRESSes into the same field -> keep only the last INPUT
     *      (it has the final value, earlier ones are partial/corrections)
     *   3. CLICK on an input field immediately followed by INPUT on the same field
     *      -> drop the CLICK (it's just a focus event)
     */
    private fun deduplicateEvents(events: List<RawEventDto>): List<RawEventDto> {
        if (events.size <= 1) return events

        val result = mutableListOf<RawEventDto>()

        var i = 0
        while (i < events.size) {
            val current = events[i]
            val currentKey = eventKey(current)

            when (current.actionType) {
                // -- Consecutive CLICKs on the same element -> keep first --
                ActionType.CLICK -> {
                    // Look ahead: if next meaningful event is INPUT/SELECT_CHANGE/KEY_PRESS
                    // on the same field, skip this CLICK (it's just a focus event).
                    // Skip over NAVIGATION events that may sit between CLICK and INPUT.
                    val next = findNextMeaningfulEvent(events, i)
                    if (next != null &&
                        (next.actionType == ActionType.INPUT ||
                         next.actionType == ActionType.SELECT_CHANGE ||
                         next.actionType == ActionType.KEY_PRESS) &&
                        sameField(current, next)
                    ) {
                        i++
                        continue
                    }

                    // Skip consecutive duplicate CLICKs on same element
                    result.add(current)
                    while (i + 1 < events.size &&
                        events[i + 1].actionType == ActionType.CLICK &&
                        eventKey(events[i + 1]) == currentKey
                    ) {
                        i++
                    }
                }

                // -- Consecutive INPUTs on the same field -> keep last --
                ActionType.INPUT -> {
                    var lastInput = current
                    while (i + 1 < events.size && isInputLike(events[i + 1]) && sameField(current, events[i + 1])) {
                        i++
                        if (events[i].actionType == ActionType.INPUT) {
                            lastInput = events[i]
                        }
                    }
                    result.add(lastInput)
                }

                // -- KEY_PRESS: drop if adjacent INPUT on the same field, or promote to INPUT --
                ActionType.KEY_PRESS -> {
                    val next = events.getOrNull(i + 1)
                    if (next != null && next.actionType == ActionType.INPUT && sameField(current, next)) {
                        // Skip — INPUT will capture the result
                    } else if (next != null && next.actionType == ActionType.KEY_PRESS && sameField(current, next)) {
                        // Consecutive KEY_PRESSes on same field — skip, keep last
                    } else {
                        // Orphan KEY_PRESS with no INPUT — promote to INPUT
                        // so it gets treated as a variable field
                        result.add(current.copy(actionType = ActionType.INPUT))
                    }
                }

                else -> result.add(current)
            }

            i++
        }

        val removed = events.size - result.size
        if (removed > 0) {
            log.debug("Deduplicated events: {} -> {} (removed {} duplicates)", events.size, result.size, removed)
        }
        return result
    }

    /**
     * Normalize URL for node matching: keep scheme + host + path + fragment,
     * strip query params (they often contain session tokens that differ between recordings).
     */
    private fun normalizeUrlForMatching(url: String?): String? {
        if (url.isNullOrBlank()) return null
        return try {
            val u = java.net.URI(url)
            // Keep path + fragment (hash) — SPAs use fragments for form steps
            val base = "${u.scheme ?: ""}://${u.host ?: ""}${u.path ?: ""}"
            if (u.fragment != null) "$base#${u.fragment}" else base
        } catch (e: Exception) {
            url.substringBefore("?") // fallback: just strip query string
        }
    }

    /** Identity key for an event: action + target + selector */
    private fun eventKey(e: RawEventDto): String =
        "${e.actionType}|${e.targetText ?: ""}|${e.cssSelector ?: ""}"

    /** Find the next event that is not NAVIGATION, starting from index after [fromIndex]. */
    private fun findNextMeaningfulEvent(events: List<RawEventDto>, fromIndex: Int): RawEventDto? {
        var j = fromIndex + 1
        while (j < events.size && events[j].actionType == ActionType.NAVIGATION) {
            j++
        }
        return events.getOrNull(j)
    }

    /** Check if two events target the same form field */
    private fun sameField(a: RawEventDto, b: RawEventDto): Boolean {
        // By CSS selector (most reliable)
        if (!a.cssSelector.isNullOrBlank() && a.cssSelector == b.cssSelector) return true
        // By name from semanticInfo
        val nameA = a.semanticInfo?.name
        val nameB = b.semanticInfo?.name
        if (!nameA.isNullOrBlank() && nameA == nameB) return true
        // By targetText (label match)
        if (!a.targetText.isNullOrBlank() && a.targetText == b.targetText) return true
        return false
    }

    /** INPUT or KEY_PRESS -- both are "typing" actions */
    private fun isInputLike(e: RawEventDto): Boolean =
        e.actionType == ActionType.INPUT || e.actionType == ActionType.KEY_PRESS

    /**
     * Core algorithm: merge a sequence of events into the synthetic DAG.
     *
     * Walks events in order. At each step, tries to find a matching node
     * in the entire workflow (not just children of current parent).
     * If found with the same parent: increments hitCount.
     * If found but from a different parent: adds new parent link (DAG convergence!).
     * If not found: creates a new node.
     *
     * Branch detection: when a SELECT_CHANGE node has different values across
     * different extracted workflows, it becomes a branch point. Subsequent events
     * are attached under the branch condition matching the select value.
     */
    private fun mergeEventsIntoDag(syntheticWf: SyntheticWorkflow, rawEvents: List<RawEventDto>) {
        val events = deduplicateEvents(rawEvents)
        var currentParent: SyntheticNode? = null
        var currentBranchCondition: String? = null
        var nodeIndex = 0

        for (event in events) {
            // Skip NAVIGATION events in the DAG -- they're not actionable steps
            if (event.actionType == ActionType.NAVIGATION) continue

            // Determine if this creates a branch condition
            val isSelectAction = event.actionType == ActionType.SELECT_CHANGE
            val selectValue = if (isSelectAction) event.value else null

            // Find matching node IN MEMORY among all workflow nodes.
            // Using JPQL query here would return a different Java object for the same entity,
            // causing Hibernate NonUniqueObjectException (two objects with same ID in session).
            //
            // Matching key: actionType + targetText + cssSelector + branchCondition
            //   + containerHint + urlPath + parent
            //
            // URL path is critical for distinguishing "Продолжить" buttons on different
            // form pages — in SPAs, each form step typically has a different URL fragment
            // (e.g. /credit/step1 vs /credit/step2). Without URL, buttons with the same
            // text and containerHint merge into one mega-node.
            //
            // Strict parent-aware: only matches nodes where currentParent is already a parent.
            val eventContainerHint = event.containerHint?.take(500)
            val eventUrlPath = normalizeUrlForMatching(event.url)
            val existingNode = syntheticWf.nodes.find { node ->
                node.actionType == event.actionType
                        && node.targetText == event.targetText?.take(500)
                        && node.cssSelector == event.cssSelector?.take(1000)
                        && node.branchCondition == currentBranchCondition
                        && node.containerHint == eventContainerHint
                        && normalizeUrlForMatching(node.url) == eventUrlPath
                        && (currentParent == null && node.parentNodes.isEmpty()
                            || currentParent != null && node.parentNodes.contains(currentParent))
            }

            if (existingNode != null) {
                // Node exists -- increment hit count (scoring!)
                existingNode.hitCount++

                // Update fields that might have better data from newer recordings
                if (existingNode.xpath == null && event.xpath != null) {
                    existingNode.xpath = event.xpath.take(1000)
                }
                if (existingNode.containerHint == null && event.containerHint != null) {
                    existingNode.containerHint = event.containerHint.take(500)
                }

                currentParent = existingNode

                // If this was a SELECT, subsequent steps branch by its value
                if (isSelectAction && selectValue != null) {
                    existingNode.isBranchPoint = true
                    currentBranchCondition = selectValue
                } else {
                    currentBranchCondition = null
                }
            } else {
                // No match -- create new node
                val newNode = SyntheticNode().apply {
                    this.syntheticWorkflow = syntheticWf
                    this.actionType = event.actionType
                    this.url = event.url?.take(2048)
                    this.targetText = event.targetText?.take(500)
                    this.containerHint = event.containerHint?.take(500)
                    this.cssSelector = event.cssSelector?.take(1000)
                    this.xpath = event.xpath?.take(1000)
                    this.elementTag = event.elementTag?.take(30)
                    this.key = event.key?.take(50)
                    this.hitCount = 1
                    this.branchCondition = currentBranchCondition
                    this.semanticInfo = event.semanticInfo?.let { mapSemanticInfo(it) }
                    this.selectOptions = event.selectOptions?.map { SelectOption(it.text, it.value) }

                    // Variable detection: ALL INPUT nodes are variables.
                    // If user typed into a field during recording, it needs a value during replay.
                    if (event.actionType == ActionType.INPUT) {
                        var varName: String? = null
                        // Try pattern-based detection first (recognizes test data like "Иванов" → last_name)
                        if (event.value != null) {
                            val detection = variableDetector.detect(event.value, event.semanticInfo)
                            if (detection != null) {
                                varName = detection.variableName
                            }
                        }
                        // Fallback: derive variable name from semanticInfo or targetText
                        if (varName == null) {
                            varName = event.semanticInfo?.name
                                ?: event.semanticInfo?.id
                                ?: event.semanticInfo?.labelText?.lowercase()
                                    ?.replace(Regex("[^a-zа-я0-9_]"), "_")
                                    ?.replace(Regex("_+"), "_")
                                    ?.trimEnd('_')
                                ?: event.targetText?.lowercase()
                                    ?.replace(Regex("[^a-zа-я0-9_]"), "_")
                                    ?.replace(Regex("_+"), "_")
                                    ?.trimEnd('_')
                                    ?.take(50)
                                ?: "field_${nodeIndex}"
                        }
                        this.isVariable = true
                        this.variableName = varName
                        this.value = "{$varName}"
                    } else if (isSelectAction) {
                        // SELECT always a variable
                        val varName = event.semanticInfo?.name
                            ?: event.semanticInfo?.id
                            ?: event.semanticInfo?.labelText?.lowercase()
                                ?.replace(Regex("[^a-zа-я0-9_]"), "_")
                                ?.replace(Regex("_+"), "_")
                                ?.trimEnd('_')
                            ?: "select_${nodeIndex}"
                        this.isVariable = true
                        this.variableName = varName
                        this.value = "{$varName}"
                    } else {
                        this.value = event.value?.take(2000)
                    }
                }

                // Attach to parent or to root
                if (currentParent != null) {
                    currentParent.addChild(newNode)
                }
                syntheticWf.addNode(newNode)
                syntheticNodeRepository.save(newNode)

                // Detect CLICK-based branching: if parent now has >1 CLICK children,
                // these represent alternative user paths (e.g. different identification types)
                if (newNode.actionType == ActionType.CLICK && currentParent != null) {
                    val clickChildCount = currentParent.children.count { it.actionType == ActionType.CLICK }
                    if (clickChildCount > 1 && !currentParent.isBranchPoint) {
                        currentParent.isBranchPoint = true
                        log.info("Detected CLICK branch at node {} ('{}'), {} paths",
                            currentParent.id, currentParent.targetText, clickChildCount)
                    }
                }

                currentParent = newNode

                // Branch detection for SELECT
                if (isSelectAction && selectValue != null) {
                    newNode.isBranchPoint = true
                    currentBranchCondition = selectValue
                } else {
                    currentBranchCondition = null
                }
            }

            nodeIndex++
        }
    }

    private fun mapSemanticInfo(dto: SemanticInfoDto): Map<String, Any?> {
        return mapOf(
            "labelText" to dto.labelText,
            "textContent" to dto.textContent,
            "placeholder" to dto.placeholder,
            "title" to dto.title,
            "ariaLabel" to dto.ariaLabel,
            "name" to dto.name,
            "id" to dto.id,
            "type" to dto.type,
            "parentText" to dto.parentText
        ).filterValues { it != null }
    }
}
