package com.autonavigator.service

import com.autonavigator.dto.SemanticInfoDto
import org.springframework.stereotype.Service

data class VariableDetection(
    val variableName: String,
    val confidence: Double
)

@Service
class VariableDetectorService {

    companion object {
        private const val CONFIDENCE_THRESHOLD = 0.6

        // Pattern-based detection (highest confidence)
        // IMPORTANT: Order matters! More specific patterns MUST go before broader ones.
        // Date patterns go BEFORE phone because phone regex [0-9()\-\s]{7,} also matches "1990-05-15".
        private val PATTERNS = listOf(
            Regex("[\\w.]+@[\\w.]+\\.[a-z]{2,}") to "email" to 0.95,
            Regex("^\\d{4}-\\d{2}-\\d{2}$") to "date" to 0.95,          // YYYY-MM-DD (HTML5 date input)
            Regex("^\\d{2}[./]\\d{2}[./]\\d{4}$") to "date" to 0.95,   // DD.MM.YYYY / DD/MM/YYYY
            Regex("^\\d{4}\\s?\\d{4}\\s?\\d{4}\\s?\\d{4}$") to "card_number" to 0.95,
            Regex("^\\d{3}-?\\d{3}-?\\d{3}\\s?\\d{2}$") to "snils" to 0.95,
            Regex("^\\d{2}\\s?\\d{2}\\s?\\d{6}$") to "passport_number" to 0.90,
            Regex("^\\+?\\d[\\d()\\-\\s]{6,}$") to "phone" to 0.95,    // Phone LAST among numeric patterns; requires leading digit
        )

        // Context keywords in labels/names → variable name
        // Context keywords in labels/names → variable name
        // IMPORTANT: longer phrases MUST go before shorter ones!
        // LinkedHashMap preserves insertion order, so "дата рождения" is checked before "дата",
        // and "место работы" before "место".
        private val CONTEXT_KEYWORDS = linkedMapOf(
            // ФИО
            "фамилия" to "last_name",
            "отчество" to "middle_name",
            "имя" to "first_name",
            "name" to "name",
            "first" to "first_name",
            "last" to "last_name",
            // Контакты
            "email" to "email",
            "mail" to "email",
            "телефон" to "phone",
            "phone" to "phone",
            "mobile" to "phone",
            "адрес" to "address",
            "address" to "address",
            "город" to "city",
            "city" to "city",
            // Даты
            "дата рождения" to "birth_date",
            "дата выдачи" to "issue_date",
            "birth" to "birth_date",
            "дата" to "date",
            // Паспорт
            "кем выдан" to "issued_by",
            "выдан" to "issued_by",
            "issued" to "issued_by",
            "серия" to "passport_series",
            "номер" to "passport_number",
            "паспорт" to "passport",
            "снилс" to "snils",
            "инн" to "inn",
            // Финансы
            "сумма" to "amount",
            "amount" to "amount",
            "срок" to "term",
            "доход" to "income",
            "income" to "income",
            "цель" to "purpose",
            "purpose" to "purpose",
            // Работа
            "место работы" to "employer",
            "employer" to "employer",
            "должность" to "position",
            "position" to "position",
        )

        // Static values that should NOT be parameterized
        private val STATIC_VALUES = setOf(
            "true", "false", "yes", "no", "да", "нет",
            "submit", "cancel", "ok", "отмена", ""
        )
    }

    fun detect(value: String, semanticInfo: SemanticInfoDto?): VariableDetection? {
        if (value.isBlank() || value.lowercase() in STATIC_VALUES) return null

        // 1. Pattern-based detection
        for ((patternPair, confidence) in PATTERNS) {
            val (pattern, baseVarName) = patternPair
            if (pattern.matches(value.trim())) {
                // Make variable name unique using field context (e.g. "date" → "birth_date" or "issue_date")
                val varName = refineVariableName(baseVarName, semanticInfo)
                return VariableDetection(varName, confidence)
            }
        }

        // 2. Context-based detection for fields without recognizable pattern
        //    (e.g. passport series "4510", income "100000")
        if (semanticInfo != null) {
            val contextTexts = listOfNotNull(
                semanticInfo.labelText,
                semanticInfo.name,
                semanticInfo.placeholder,
                semanticInfo.ariaLabel,
                semanticInfo.id
            ).map { it.lowercase() }

            for ((keyword, varName) in CONTEXT_KEYWORDS) {
                if (contextTexts.any { it.contains(keyword) }) {
                    return VariableDetection(varName, 0.85)
                }
            }
        }

        // 4. Heuristic: if value looks like personal data (mixed case, long enough)
        if (value.length > 3 && value[0].isUpperCase() && value.any { it.isLowerCase() }) {
            val guessedName = semanticInfo?.name
                ?: semanticInfo?.id
                ?: "field_${value.hashCode().toUInt().toString(16).take(6)}"
            return VariableDetection(guessedName, 0.5)
        }

        return null
    }

    /**
     * Refine a generic variable name (like "date") using field context
     * so that two different date fields get unique names (e.g. "birth_date", "issue_date").
     */
    private fun refineVariableName(baseName: String, semanticInfo: SemanticInfoDto?): String {
        if (semanticInfo == null) return baseName

        // Use field name attribute if available (e.g. "birthDate" → "birthDate")
        val fieldName = semanticInfo.name
        if (!fieldName.isNullOrBlank()) return fieldName

        // Use id if available
        val fieldId = semanticInfo.id
        if (!fieldId.isNullOrBlank()) return fieldId

        // Try to derive from label text
        val label = semanticInfo.labelText?.lowercase() ?: return baseName
        for ((keyword, varName) in CONTEXT_KEYWORDS) {
            if (label.contains(keyword)) return varName
        }

        return baseName
    }
}
