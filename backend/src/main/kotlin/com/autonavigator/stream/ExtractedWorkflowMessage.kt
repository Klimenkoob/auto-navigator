package com.autonavigator.stream

/**
 * Message emitted to "extracted-workflows" topic when analyzer
 * successfully detects a complete product workflow inside a session.
 *
 * Contains the ordered list of raw events between start marker and success marker.
 * Next phase: synthetic workflow builder will consume these and merge similar flows.
 */
data class ExtractedWorkflowMessage(
    /** Unique ID of this extracted workflow */
    val extractedWorkflowId: String,
    /** Session from which this workflow was extracted */
    val sessionId: String,
    /** User who performed the workflow */
    val userId: String,
    /** Timestamp of the start marker event */
    val workflowStart: Long,
    /** Timestamp of the success marker event */
    val workflowEnd: Long,
    /** Number of events in the workflow (between start and end inclusive) */
    val eventCount: Int,
    /** URL at which the workflow started */
    val startUrl: String? = null,
    /** URL at which the workflow succeeded */
    val endUrl: String? = null,
    /** Text of the clicked element that triggered the start (e.g. "Оформить кредит") */
    val startTargetText: String? = null,
    /** Text of the element that matched the success marker */
    val endTargetText: String? = null,
    /** All raw events (as JSON strings) from start to end inclusive */
    val rawEvents: List<String> = emptyList(),
)
