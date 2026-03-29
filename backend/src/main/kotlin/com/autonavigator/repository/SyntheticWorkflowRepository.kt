package com.autonavigator.repository

import com.autonavigator.entity.SyntheticWorkflow
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.*

@Repository
interface SyntheticWorkflowRepository : JpaRepository<SyntheticWorkflow, UUID> {
    fun findByProductKey(productKey: String): SyntheticWorkflow?
}
