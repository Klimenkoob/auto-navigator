package com.autonavigator.entity

/**
 * Value object for select dropdown options.
 * Stored as JSON inside SyntheticNode.selectOptions.
 */
data class SelectOption(
    val text: String,
    val value: String
)
