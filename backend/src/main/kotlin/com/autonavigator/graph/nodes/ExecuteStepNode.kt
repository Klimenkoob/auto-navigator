package com.autonavigator.graph.nodes

import com.autonavigator.dto.ReplayActionCommand
import com.autonavigator.entity.SyntheticNode
import org.springframework.stereotype.Component
import java.util.*

/**
 * Graph node: builds a command for frontend to execute a step.
 * Works with SyntheticNode from the synthetic workflow tree.
 */
@Component
class ExecuteStepNode {

    fun buildCommand(
        node: SyntheticNode,
        stepIndex: Int,
        sessionId: UUID,
        variables: Map<String, String>
    ): ReplayActionCommand {
        val resolvedValue = node.value?.let { resolveVariables(it, variables) }

        return ReplayActionCommand(
            sessionId = sessionId,
            stepIndex = stepIndex,
            actionType = node.actionType,
            url = node.url,
            targetText = node.targetText,
            containerHint = node.containerHint,
            cssSelector = node.cssSelector,
            xpath = node.xpath,
            elementTag = node.elementTag,
            value = resolvedValue,
            key = node.key,
            selectOptions = node.selectOptions
        )
    }

    private fun resolveVariables(template: String, variables: Map<String, String>): String {
        var result = template
        val pattern = Regex("\\{(\\w+)}")
        for (match in pattern.findAll(template)) {
            val varName = match.groupValues[1]
            val varValue = variables[varName]
            if (varValue != null) {
                result = result.replace("{$varName}", varValue)
            }
        }
        return result
    }
}
