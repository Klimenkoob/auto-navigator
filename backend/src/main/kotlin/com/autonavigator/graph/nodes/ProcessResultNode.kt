package com.autonavigator.graph.nodes

import com.autonavigator.dto.StepResultDto
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Component

/**
 * Graph node: processes the result of a step execution.
 *
 * Decides whether to advance, retry, or fail.
 */
@Component
class ProcessResultNode {

    private val log = LoggerFactory.getLogger(javaClass)

    fun evaluate(result: StepResultDto, maxRetries: Int, currentRetry: Int): StepOutcome {
        return when {
            result.success -> {
                log.debug("Step {} succeeded", result.stepIndex)
                StepOutcome.SUCCESS
            }
            currentRetry < maxRetries -> {
                log.warn("Step {} failed (retry {}/{}): {}",
                    result.stepIndex, currentRetry + 1, maxRetries, result.error)
                StepOutcome.RETRY
            }
            else -> {
                log.error("Step {} failed permanently: {}", result.stepIndex, result.error)
                StepOutcome.FAILED
            }
        }
    }
}

enum class StepOutcome {
    SUCCESS,
    RETRY,
    FAILED
}
