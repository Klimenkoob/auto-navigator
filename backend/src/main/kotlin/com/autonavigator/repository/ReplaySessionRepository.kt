package com.autonavigator.repository

import com.autonavigator.entity.ReplaySession
import com.autonavigator.entity.ReplayStatus
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.stereotype.Repository
import java.util.*

@Repository
interface ReplaySessionRepository : JpaRepository<ReplaySession, UUID> {
    fun findByStatus(status: ReplayStatus): List<ReplaySession>
}
