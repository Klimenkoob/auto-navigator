package com.autonavigator.config

import org.springframework.boot.context.properties.ConfigurationProperties

/**
 * Configurable rules for detecting workflow start/end inside a user session.
 *
 * Bound from application.yml -> autorecord.workflow-rules.*
 */
@ConfigurationProperties(prefix = "autorecord.workflow-rules")
data class WorkflowRulesConfig(
    /** Start markers — workflow begins when ANY matches. Last start before end wins. */
    val startMarkers: List<StartMarker> = emptyList(),
    /** Success markers — workflow ends successfully when ANY matches. */
    val successMarkers: List<SuccessMarker> = emptyList(),
    /** If no success within this time from start, the workflow attempt is discarded */
    val timeoutMinutes: Long = 30,
) {
    data class StartMarker(
        val action: String? = null,
        val targetTextContains: String? = null,
    )

    data class SuccessMarker(
        val action: String? = null,
        val targetTextContains: String? = null,
    )
}
