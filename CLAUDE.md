# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AutoNavigator is a bank web-app form automation system. It records all user actions, builds a synthetic workflow tree via Kafka stream processing, lets admins moderate nodes, and replays workflows in-browser with WebSocket-driven step execution and AI-assisted error recovery.

## Commands

### Infrastructure

```bash
docker compose up -d      # Start PostgreSQL (5432), Kafka (9092), Kafka UI (8090)
docker compose down -v    # Tear down + remove volumes
```

### Backend (Kotlin / Spring Boot)

```bash
cd backend
OPENAI_API_KEY=sk-your-key ./gradlew bootRun   # Run (port 8080)
./gradlew build                                 # Build + test
./gradlew test                                  # Run tests
./gradlew test --tests "com.autonavigator.*ClassName*"  # Run single test class
./gradlew clean --refresh-dependencies build    # If Gradle dependency issues
```

### Frontend (React / TypeScript)

```bash
cd frontend
npm install
npm start    # Dev server on port 3000
npm run build
```

### Environment

Backend env vars: `OPENAI_API_KEY`, `DB_USERNAME`, `DB_PASSWORD`, `KAFKA_BOOTSTRAP_SERVERS`

Frontend: create `frontend/.env` with `REACT_APP_API_URL` and `REACT_APP_WS_URL` (see README for values).

## Architecture

### Event Pipeline (hot path — no DB writes)

```
Browser useAutoRecorder.ts
  -> POST /api/events/batch
  -> Kafka: auto-navigator.raw-events
  -> KStreams SessionWindowProcessor (5 min gap window, keyed by userId)
  -> Kafka: auto-navigator.completed-sessions
  -> SessionAnalyzerService (start/end marker detection, Kafka->Kafka)
  -> Kafka: auto-navigator.extracted-workflows
  -> SyntheticWorkflowService (tree merge into DB)
```

### Replay Flow

1. `POST /api/replay/start` creates a `ReplaySession` in DB, starts coroutine in `ReplayService`
2. Backend traverses `ReplayGraphBuilder` (APPROVED nodes only), sends `ReplayActionCommand` via STOMP to `/topic/replay/{sessionId}`
3. Frontend `useActionExecutor.ts` finds element using 4-tier semantic matching (targetText → CSS → XPath → fuzzy)
4. On failure ×3: `AiRecoveryNode` sends DOM snapshot to OpenAI; if still failing, prompts user for manual action
5. Frontend sends result back via `/app/replay.stepResult`

### Key Design Decisions

- **Branch points**: `SELECT_CHANGE` nodes create tree branches; children carry `branchCondition`. At replay time, `VariableDetectorService` detects variable slots; user is asked to fill them via `AssistantPanel`.
- **Moderation gate**: a workflow only appears in the public list if `isActive=true` AND there is at least one complete root-to-leaf path of APPROVED nodes (`isModerated` computed flag).
- **KStreams topology** is defined in `SessionWindowProcessor.kt`; Kafka topic config and producer/consumer beans are in `KafkaConfig.kt`.
- **Spring AI** (OpenAI) is used only in `AiRecoveryNode.kt` for DOM analysis during replay failure recovery. Model defaults to `gpt-5-mini`, configurable via `spring.ai.openai.chat.options.model`.
- **Liquibase** migrations live in `backend/src/main/resources/db/changelog/`. Add new changesets as numbered YAML files and reference them from `db.changelog-master.yaml`.

### Frontend Panel Modes

`AutoNavigator.tsx` orchestrates three UI states: `idle` (workflow list), `replaying` (step progress), `waiting_input` (assistant question). The panel is injected at `position: fixed; z-index: 999999` so it overlays the DemoBank app at all times.
