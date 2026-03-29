package com.autonavigator.graph.nodes

import com.autonavigator.dto.PageElementDto
import com.autonavigator.dto.ReplayActionCommand
import com.autonavigator.entity.ActionType
import com.autonavigator.entity.SyntheticNode
import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.ai.chat.client.ChatClient
import org.springframework.stereotype.Component
import java.util.*

/**
 * Graph node: AI-powered step recovery.
 *
 * When a step fails multiple times, this node sends the failed step context
 * and current page elements to OpenAI, which analyzes the DOM
 * and returns a corrected action command.
 */
@Component
class AiRecoveryNode(
    chatClientBuilder: ChatClient.Builder,
    private val objectMapper: ObjectMapper
) {
    private val log = LoggerFactory.getLogger(javaClass)
    private val chatClient = chatClientBuilder.build()

    /**
     * Ask AI to figure out the correct action given page elements.
     *
     * @param failedNode    the synthetic node that failed
     * @param pageElements  interactive elements currently on the page
     * @param sessionId     replay session ID
     * @param variables     current resolved variables
     * @return corrected ReplayActionCommand, or null if AI couldn't help
     */
    fun recoverStep(
        failedNode: SyntheticNode,
        pageElements: List<PageElementDto>,
        sessionId: UUID,
        variables: Map<String, String>
    ): ReplayActionCommand? {
        val stepDescription = buildStepDescription(failedNode, variables)
        val elementsDescription = buildElementsDescription(pageElements)

        val systemPrompt = """
            You are an assistant that helps replay recorded browser workflows.
            A step in the workflow has failed because the target element could not be found or interacted with.

            Your task: analyze the list of interactive elements currently on the page and determine
            which element corresponds to the intended action. Return ONLY a JSON object with the corrected action.

            Rules:
            - Match by semantic meaning, not exact text (e.g. "Далее" and "Продолжить" mean the same)
            - Consider element type: buttons for clicks, inputs for typing, selects for dropdowns
            - The page may have re-rendered so selectors/xpaths from recording may be stale
            - Return the BEST matching element's cssSelector and xpath for targeting
            - If no element on the page matches the intent, return {"match": false}

            Response format (strict JSON, no markdown):
            {
              "match": true,
              "actionType": "CLICK|INPUT|SELECT_CHANGE",
              "targetText": "element text",
              "cssSelector": "css selector",
              "xpath": "xpath",
              "elementTag": "BUTTON|INPUT|SELECT|...",
              "value": "value if INPUT/SELECT_CHANGE, null otherwise",
              "reasoning": "brief explanation"
            }
        """.trimIndent()

        val userPrompt = """
            FAILED STEP:
            $stepDescription

            INTERACTIVE ELEMENTS ON PAGE (${pageElements.size} total):
            $elementsDescription
        """.trimIndent()

        return try {
            log.info("Asking AI to recover node {} ({}): '{}'",
                failedNode.id, failedNode.actionType, failedNode.targetText)

            val response = chatClient.prompt()
                .system(systemPrompt)
                .user(userPrompt)
                .call()
                .content() ?: return null

            log.debug("AI recovery response: {}", response)
            parseAiResponse(response, failedNode, sessionId)
        } catch (e: Exception) {
            log.error("AI recovery failed: {}", e.message, e)
            null
        }
    }

    private fun buildStepDescription(node: SyntheticNode, variables: Map<String, String>): String {
        val resolvedValue = node.value?.let { v ->
            var result = v
            val pattern = Regex("\\{(\\w+)}")
            for (match in pattern.findAll(v)) {
                val varName = match.groupValues[1]
                variables[varName]?.let { result = result.replace("{$varName}", it) }
            }
            result
        }

        return """
            Action: ${node.actionType}
            Target text: ${node.targetText ?: "N/A"}
            Element tag: ${node.elementTag ?: "N/A"}
            CSS selector: ${node.cssSelector ?: "N/A"}
            XPath: ${node.xpath ?: "N/A"}
            Container hint: ${node.containerHint ?: "N/A"}
            Value: ${resolvedValue ?: "N/A"}
            URL: ${node.url ?: "N/A"}
        """.trimIndent()
    }

    private fun buildElementsDescription(elements: List<PageElementDto>): String {
        return elements.mapIndexed { i, el ->
            val parts = mutableListOf<String>()
            parts.add("[${i + 1}] <${el.tag}>")
            el.text?.let { parts.add("text=\"$it\"") }
            el.ariaLabel?.let { parts.add("aria-label=\"$it\"") }
            el.placeholder?.let { parts.add("placeholder=\"$it\"") }
            el.name?.let { parts.add("name=\"$it\"") }
            el.id?.let { parts.add("id=\"$it\"") }
            el.type?.let { parts.add("type=\"$it\"") }
            el.role?.let { parts.add("role=\"$it\"") }
            el.cssSelector?.let { parts.add("css=\"$it\"") }
            el.xpath?.let { parts.add("xpath=\"$it\"") }
            el.containerText?.let { parts.add("container=\"$it\"") }
            el.options?.let { opts ->
                if (opts.isNotEmpty()) {
                    parts.add("options=[${opts.joinToString(", ") { "${it.text}(${it.value})" }}]")
                }
            }
            parts.joinToString(" ")
        }.joinToString("\n")
    }

    private fun parseAiResponse(
        response: String,
        originalNode: SyntheticNode,
        sessionId: UUID
    ): ReplayActionCommand? {
        return try {
            val clean = response
                .replace(Regex("```json\\s*"), "")
                .replace(Regex("```\\s*"), "")
                .trim()

            val tree = objectMapper.readTree(clean)

            if (tree.has("match") && !tree["match"].asBoolean()) {
                log.info("AI could not find matching element on page")
                return null
            }

            val actionType = tree["actionType"]?.asText()
                ?.let { ActionType.valueOf(it) }
                ?: originalNode.actionType

            ReplayActionCommand(
                sessionId = sessionId,
                stepIndex = 0, // overridden by caller
                actionType = actionType,
                url = originalNode.url,
                targetText = tree["targetText"]?.asText(),
                containerHint = originalNode.containerHint,
                cssSelector = tree["cssSelector"]?.asText(),
                xpath = tree["xpath"]?.asText(),
                elementTag = tree["elementTag"]?.asText(),
                value = tree["value"]?.asText(),
                key = originalNode.key
            )
        } catch (e: Exception) {
            log.error("Failed to parse AI response: {}", e.message)
            null
        }
    }
}
