package com.autonavigator.controller

import com.autonavigator.dto.*
import com.autonavigator.service.ReplayService
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

@RestController
@RequestMapping("/api/replay")
class ReplayController(
    private val replayService: ReplayService
) {
    @PostMapping("/start")
    fun startReplay(@RequestBody request: StartReplayRequest): ResponseEntity<StartReplayResponse> {
        return ResponseEntity.ok(replayService.startReplay(request))
    }

    @PostMapping("/stop/{sessionId}")
    fun stopReplay(@PathVariable sessionId: java.util.UUID): ResponseEntity<Void> {
        replayService.stopReplay(sessionId)
        return ResponseEntity.ok().build()
    }
}
