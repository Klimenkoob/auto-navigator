package com.autonavigator.dto

import com.autonavigator.entity.ActionType
import com.autonavigator.entity.ModerationStatus
import com.autonavigator.entity.SelectOption
import java.util.*

// ── Replay: commands to frontend ──

data class StartReplayRequest(
    val syntheticWorkflowId: UUID,
    val variables: Map<String, String> = emptyMap()
)

data class StartReplayResponse(
    val sessionId: UUID,
    val status: String = "RUNNING"
)

data class ReplayActionCommand(
    val sessionId: UUID,
    val stepIndex: Int,
    val actionType: ActionType,
    val url: String? = null,
    val targetText: String? = null,
    val containerHint: String? = null,
    val cssSelector: String? = null,
    val xpath: String? = null,
    val elementTag: String? = null,
    val value: String? = null,
    val key: String? = null,
    val selectOptions: List<SelectOption>? = null
)

data class StepResultDto(
    val sessionId: UUID,
    val stepIndex: Int,
    val success: Boolean,
    val error: String? = null,
    val currentUrl: String? = null,
    val pageElements: List<PageElementDto>? = null
)

data class PageElementDto(
    val tag: String,
    val text: String? = null,
    val ariaLabel: String? = null,
    val placeholder: String? = null,
    val name: String? = null,
    val id: String? = null,
    val type: String? = null,
    val role: String? = null,
    val cssSelector: String? = null,
    val xpath: String? = null,
    val containerText: String? = null,
    val visible: Boolean = true,
    val options: List<SelectOption>? = null
)

data class InterruptQuestion(
    val sessionId: UUID,
    val stepIndex: Int,
    val fieldLabel: String,
    val fieldType: String,
    val question: String,
    val options: List<SelectOption>? = null,
    val placeholder: String? = null
)

data class InterruptAnswer(
    val sessionId: UUID,
    val stepIndex: Int,
    val value: String
)

// ── Synthetic Workflow DTOs ──

data class SyntheticWorkflowDto(
    val id: UUID,
    val productKey: String,
    val name: String,
    val description: String?,
    val sampleCount: Int,
    val isActive: Boolean,
    val isModerated: Boolean,
    val nodeCount: Int,
    val createdAt: String,
)

data class SyntheticNodeDto(
    val id: UUID,
    val parentNodeIds: List<UUID>,
    val actionType: ActionType,
    val targetText: String?,
    val containerHint: String? = null,
    val url: String?,
    val cssSelector: String?,
    val elementTag: String?,
    val value: String?,
    val isVariable: Boolean,
    val variableName: String?,
    val isBranchPoint: Boolean,
    val branchCondition: String?,
    val hitCount: Int,
    val moderationStatus: ModerationStatus,
    val selectOptions: List<SelectOption>? = null,
    val semanticInfo: Map<String, Any?>? = null,
    val children: List<SyntheticNodeDto>,
)

data class UpdateNodeModerationRequest(
    val moderationStatus: ModerationStatus
)

data class UpdateWorkflowActiveRequest(
    val isActive: Boolean
)
