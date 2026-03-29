package com.autonavigator.dto

/**
 * Semantic information about a DOM element, captured during recording.
 * Used by VariableDetectorService and SyntheticWorkflowService.
 */
data class SemanticInfoDto(
    val labelText: String? = null,
    val textContent: String? = null,
    val placeholder: String? = null,
    val title: String? = null,
    val ariaLabel: String? = null,
    val name: String? = null,
    val id: String? = null,
    val type: String? = null,
    val parentText: String? = null
)
