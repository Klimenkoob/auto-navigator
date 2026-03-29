package com.autonavigator.dto

import com.autonavigator.entity.ActionType

/**
 * Lightweight event from the always-on auto-recorder on the frontend.
 * Minimal payload — no workflow context, just raw user action.
 */
data class RawEventDto(
    val userId: String,
    val timestamp: Long,
    val actionType: ActionType,
    val url: String? = null,
    val targetText: String? = null,
    val containerHint: String? = null,
    val cssSelector: String? = null,
    val xpath: String? = null,
    val elementTag: String? = null,
    val value: String? = null,
    val key: String? = null,
    val semanticInfo: SemanticInfoDto? = null,
    val selectOptions: List<SelectOptionDto>? = null
)

data class SelectOptionDto(
    val text: String,
    val value: String
)

/** Batch of raw events from frontend auto-recorder */
data class RawEventsBatchRequest(
    val userId: String,
    val events: List<RawEventDto>
)

/** Response to confirm events received */
data class RawEventsBatchResponse(
    val accepted: Int
)
