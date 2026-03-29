package com.autonavigator.graph.nodes

import com.autonavigator.dto.InterruptQuestion
import com.autonavigator.entity.ActionType
import com.autonavigator.entity.SyntheticNode
import org.springframework.stereotype.Component
import java.util.*

/**
 * Graph node: generates a question for the user when a variable needs input.
 * Works with SyntheticNode from the synthetic workflow tree.
 */
@Component
class ResolveValueNode {

    fun generateQuestion(node: SyntheticNode): InterruptQuestion {
        val fieldLabel = node.targetText
            ?: node.semanticInfo?.get("labelText") as? String
            ?: node.semanticInfo?.get("placeholder") as? String
            ?: node.variableName
            ?: "поле"

        val fieldType = resolveFieldType(node)

        val question = when (node.actionType) {
            ActionType.SELECT_CHANGE -> {
                val optionsText = node.selectOptions
                    ?.joinToString(", ") { it.text }
                    ?: ""
                if (optionsText.isNotEmpty()) {
                    "Выберите значение для поля \"$fieldLabel\". Варианты: $optionsText"
                } else {
                    "Какое значение выбрать в поле \"$fieldLabel\"?"
                }
            }
            ActionType.INPUT -> {
                when {
                    fieldType == "email" -> "Укажите адрес электронной почты ($fieldLabel)"
                    fieldType == "tel" -> "Укажите номер телефона ($fieldLabel)"
                    fieldType == "date" -> "Укажите дату для поля \"$fieldLabel\""
                    fieldType == "number" -> "Укажите числовое значение для поля \"$fieldLabel\""
                    else -> "Укажите значение для поля \"$fieldLabel\""
                }
            }
            else -> "Укажите значение для \"$fieldLabel\""
        }

        return InterruptQuestion(
            sessionId = UUID.randomUUID(), // replaced by caller
            stepIndex = 0, // overridden by caller with actual execution index
            fieldLabel = fieldLabel,
            fieldType = fieldType,
            question = question,
            options = node.selectOptions,
            placeholder = node.semanticInfo?.get("placeholder") as? String
        )
    }

    private fun resolveFieldType(node: SyntheticNode): String {
        if (node.actionType == ActionType.SELECT_CHANGE) return "select"
        val inputType = node.semanticInfo?.get("type") as? String
        return when (inputType) {
            "email", "tel", "date", "number", "password" -> inputType
            "checkbox" -> "checkbox"
            "radio" -> "radio"
            else -> "text"
        }
    }
}
