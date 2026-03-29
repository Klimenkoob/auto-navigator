# AutoNavigator

Система автоматизации заполнения форм в веб-приложении банка. Автоматически записывает действия тысяч сотрудников, строит синтетическое дерево workflow, модерирует его через админ-панель и воспроизводит автоматически с поддержкой интерактивного диалога и AI-восстановлением при ошибках.

## Архитектура

- **Backend**: Kotlin / Spring Boot 3.3 / Spring AI (OpenAI) / PostgreSQL / Liquibase
- **Streaming**: Apache Kafka + KStreams (session windowing)
- **Frontend**: React / TypeScript / WebSocket (STOMP over SockJS)
- **Запись**: Always-on auto-recording через Kafka pipeline
- **Воспроизведение**: Semantic matching + in-browser action executor + AI recovery

## Быстрый старт

### 1. Требования

- Java 17+
- Node.js 18+
- Docker + Docker Compose (для PostgreSQL и Kafka)
- OpenAI API key (для AI-восстановления шагов)

### 2. Поднять инфраструктуру (PostgreSQL + Kafka)

```bash
cd auto-navigator
docker compose up -d
```

Это поднимет:
- **PostgreSQL** на `localhost:5432` (база `auto_navigator`, user/pass: `postgres/postgres`)
- **Kafka (KRaft)** на `localhost:9092` (без Zookeeper)
- **Kafka UI** на `http://localhost:8090`

### 3. Запустить бэкенд

```bash
cd backend
OPENAI_API_KEY=sk-your-key ./gradlew bootRun
```

Или из IntelliJ: `AutoNavigatorApplication.kt` -> Run.

Бэкенд запустится на `http://localhost:8080`.

### 4. Запустить фронтенд

```bash
cd frontend
npm install
npm start
```

Откроется `http://localhost:3000` с DemoBank и панелью AutoNavigator.

## Конфигурация

### Backend: `application.yml`

| Параметр | Описание | Default |
|----------|----------|---------|
| `spring.datasource.url` | URL базы данных | `jdbc:postgresql://localhost:5432/auto_navigator` |
| `spring.kafka.bootstrap-servers` | Kafka broker | `localhost:9092` |
| `spring.ai.openai.api-key` | OpenAI API key | env `OPENAI_API_KEY` |
| `spring.ai.openai.chat.options.model` | Модель OpenAI | `gpt-5-mini` |
| `websocket.allowed-origins` | Разрешённые origin для WS | `http://localhost:3000` |
| `replay.max-retries` | Попыток перед recovery | `3` |
| `replay.step-timeout-ms` | Таймаут на шаг (мс) | `10000` |
| `autorecord.session-window-gap-minutes` | Окно неактивности KStreams | `5` |
| `autorecord.workflow-rules.timeout-minutes` | Таймаут на WF extraction | `30` |

Переопределить через env vars:

```bash
DB_USERNAME=myuser DB_PASSWORD=mypass OPENAI_API_KEY=sk-xxx KAFKA_BOOTSTRAP_SERVERS=localhost:9092 ./gradlew bootRun
```

### Frontend: `.env`

```
REACT_APP_API_URL=http://localhost:8080/api
REACT_APP_WS_URL=http://localhost:8080/ws
```

---

## Бизнес-логика

### Pipeline обработки событий

```
Browser (auto-recorder)
    |
    v
POST /api/events/batch  -->  Kafka: raw-events
    |
    v  (KStreams session windowing, gap = 5 min)
Kafka: completed-sessions
    |
    v  (SessionAnalyzerService: start/end marker detection)
Kafka: extracted-workflows
    |
    v  (SyntheticWorkflowService: tree merge + hitCount scoring)
PostgreSQL: synthetic_workflows + synthetic_nodes
```

### 1. Авто-запись событий (Auto-recording)

Всегда включённый фоновый рекордер перехватывает все действия пользователя и отправляет батчами в Kafka. **Никакой записи в БД на горячем пути** — только Kafka.

#### KStreams Session Windowing

- События группируются по `userId`
- Session window с configurable gap (default 5 мин)
- При закрытии окна — полная сессия отправляется в `completed-sessions`
- KStreams автоматически мержит окна если пользователь возвращается

### 2. Выделение workflow (Extraction)

`SessionAnalyzerService` — чистый stream processor (Kafka -> Kafka, zero DB):

- **Start marker**: клик по элементу каталога продуктов (configurable: URL pattern + текст)
- **End marker (success)**: URL содержит `/success` или текст содержит "Заявка оформлена"
- **Timeout**: 30 мин (configurable)
- Последний start перед end побеждает (вложенные клики учитываются)

### 3. Синтетическое дерево (Synthetic Tree)

`SyntheticWorkflowService` строит обобщённое дерево из множества extracted workflows:

- Для каждого продукта (credit, mortgage, deposit, card) — одно дерево
- Новый extracted WF мержится в существующее дерево
- **Matching**: узлы совпадают по `actionType + targetText + cssSelector + branchCondition`
- **hitCount**: при совпадении инкрементируется (скоринг достоверности)
- **Branch points**: SELECT_CHANGE создаёт точки ветвления, дети получают `branchCondition`

### 4. Модерация (Admin Panel)

Каждый узел дерева имеет статус модерации:

| Статус | Значение |
|--------|----------|
| **PENDING** | Не проверен админом |
| **APPROVED** | Одобрен — будет использован при воспроизведении |
| **DECLINED** | Отклонён — НЕ будет использован |
| **DISABLED** | Временно отключён |

Workflow считается **отмодерированным** если есть хотя бы одна полная ветка (от root до leaf) из APPROVED узлов.

У каждого workflow есть генеральный тоггл **ACTIVE/INACTIVE**.

**На сайте (боковая панель)** отображаются только workflow которые:
- `isActive = true`
- `isModerated = true` (есть approved ветка)

### 5. Воспроизведение (Replay)

При запуске воспроизведения:
1. Загружается дерево, **фильтруются только APPROVED узлы**
2. Строится execution queue (обход дерева в глубину)
3. Branch points раскрываются когда пользователь выбирает значение переменной
4. Каждый шаг отправляется на frontend через WebSocket

#### Поиск элементов (Semantic Matching)

Фронтенд ищет элемент в 4 приоритета:
1. **targetText** — точное совпадение текста
2. **CSS-селектор**
3. **XPath**
4. **Fuzzy text** — приблизительное совпадение (порог 0.3)

#### AI-восстановление при ошибках

При 3x FAIL:
1. AI Recovery (OpenAI) — анализ DOM + подбор элемента
2. Запрос у пользователя — ручное действие + "Готово"

### 6. Панель AutoNavigator (GUI)

Панель в правом верхнем углу (`position: fixed`, `z-index: 999999`):

| Режим | Что видит пользователь |
|-------|----------------------|
| **idle** | Список доступных сценариев (модерированные + активные) |
| **replaying** | Прогресс: "Шаг 3: CLICK Продолжить", кнопка "Остановить" |
| **waiting_input** | Вопрос ассистента + поле ввода / кнопки выбора / кнопка "Готово" |

Кнопка **"Админ"** в хедере панели открывает полноэкранную админ-панель.

### 7. Админ-панель

- Список всех синтетических workflow с статусами
- Toggle ACTIVE/INACTIVE для каждого workflow
- Дерево узлов с модерацией:
  - Кнопки одобрить / отклонить / отключить для каждого узла
  - Визуализация branch points и conditions
  - hitCount для каждого узла
  - Bulk "Одобрить все PENDING"

---

## Структура проекта

```
auto-navigator/
├── docker-compose.yml                # PostgreSQL + Kafka (KRaft) + Kafka UI
├── README.md
│
├── backend/
│   ├── build.gradle.kts
│   └── src/main/kotlin/com/autonavigator/
│       ├── entity/
│       │   ├── BaseEntity.kt              # UUID PK, equals/hashCode
│       │   ├── BaseAuditEntity.kt         # + createdAt/updatedAt
│       │   ├── ActionType.kt              # CLICK, INPUT, SELECT_CHANGE, ...
│       │   ├── SelectOption.kt            # Value object for dropdown options
│       │   ├── SyntheticWorkflow.kt       # Workflow tree root (productKey, isActive)
│       │   ├── SyntheticNode.kt           # Tree node (hitCount, moderationStatus, branchCondition)
│       │   └── ReplaySession.kt           # Replay state (currentNodeId, variables)
│       │
│       ├── graph/
│       │   ├── ReplayGraphBuilder.kt      # Tree traversal, approved-only filtering
│       │   └── nodes/
│       │       ├── ResolveValueNode.kt    # Генерация вопросов для переменных
│       │       ├── ExecuteStepNode.kt     # Сборка ReplayActionCommand
│       │       ├── ProcessResultNode.kt   # Оценка результата
│       │       └── AiRecoveryNode.kt      # OpenAI: анализ DOM -> corrected command
│       │
│       ├── stream/
│       │   ├── SessionWindowProcessor.kt  # KStreams session windowing topology
│       │   └── ExtractedWorkflowMessage.kt
│       │
│       ├── service/
│       │   ├── EventProducerService.kt        # Raw events -> Kafka
│       │   ├── SessionAnalyzerService.kt      # Kafka -> Kafka (WF extraction)
│       │   ├── SyntheticWorkflowService.kt    # Kafka -> DB (tree merge)
│       │   ├── ReplayService.kt               # Replay orchestration via WebSocket
│       │   └── VariableDetectorService.kt     # Pattern/context/heuristic detection
│       │
│       ├── controller/
│       │   ├── EventStreamController.kt           # POST /api/events/batch -> Kafka
│       │   ├── SyntheticWorkflowController.kt     # Public + Admin REST API
│       │   ├── ReplayController.kt                # POST /api/replay/*
│       │   └── ReplayWebSocketController.kt       # STOMP @MessageMapping
│       │
│       ├── config/
│       │   ├── KafkaConfig.kt             # Producer, Streams, topics
│       │   └── WorkflowRulesConfig.kt     # Start/end markers config
│       │
│       ├── dto/                           # DTOs for API and Kafka messages
│       ├── repository/                    # JPA repositories
│       └── resources/
│           ├── application.yml
│           └── db/changelog/
│               ├── db.changelog-master.yaml
│               ├── 001-create-tables.yaml
│               ├── 002-add-step-recovery.yaml
│               └── 004-add-synthetic-workflow.yaml
│
└── frontend/src/
    ├── components/
    │   ├── AutoNavigator.tsx       # Главная панель + admin toggle
    │   ├── WorkflowList.tsx        # Список сценариев (moderated + active)
    │   ├── AdminPanel.tsx          # Полноэкранная админ-панель
    │   ├── AssistantPanel.tsx      # Вопросы + ввод + manual action
    │   └── DemoBank.tsx            # Тестовое банковское приложение
    │
    ├── hooks/
    │   ├── useAutoRecorder.ts      # Always-on event streaming -> Kafka
    │   ├── useActionExecutor.ts    # Выполнение команд + collectPageElements
    │   └── useSemanticExtractor.ts # Извлечение семантики из DOM
    │
    ├── services/
    │   ├── api.ts                  # REST клиент (public + admin)
    │   └── websocket.ts            # STOMP клиент
    │
    ├── types/index.ts              # TypeScript интерфейсы
    └── index.tsx                   # Entry point
```

## API Endpoints

### REST — Public

```
GET    /api/workflows                           — список модерированных + активных WF
POST   /api/replay/start                        — начать воспроизведение {syntheticWorkflowId, variables}
POST   /api/replay/stop/{sessionId}             — остановить воспроизведение
POST   /api/events/batch                        — батч raw events -> Kafka
```

### REST — Admin

```
GET    /api/admin/workflows                     — все синтетические WF
GET    /api/admin/workflows/{id}/tree           — дерево узлов WF
PUT    /api/admin/workflows/{id}/active         — toggle active/inactive
PUT    /api/admin/nodes/{nodeId}/moderation      — установить статус модерации
POST   /api/admin/workflows/{id}/approve-all    — bulk approve PENDING -> APPROVED
```

### WebSocket (STOMP over SockJS, endpoint `/ws`)

```
Frontend -> Backend:
  /app/replay.ready        — фронт подписался, готов принимать команды
  /app/replay.stepResult   — результат выполнения шага
  /app/replay.answer       — ответ на вопрос ассистента
  /app/replay.manualDone   — пользователь выполнил шаг вручную

Backend -> Frontend:
  /topic/replay/{sessionId}    — команды + сигналы завершения
  /topic/questions/{sessionId} — вопросы для пользователя
```

### Kafka Topics

| Topic | Key | Value | Описание |
|-------|-----|-------|----------|
| `auto-navigator.raw-events` | `userId` | JSON (raw event) | Сырые события от auto-recorder |
| `auto-navigator.completed-sessions` | `userId` | JSON (session events[]) | Завершённые сессии после windowing |
| `auto-navigator.extracted-workflows` | `productKey` | JSON (extracted WF) | Выделенные workflow |

## Модель данных

### Таблицы

```
synthetic_workflows
  id (UUID PK), product_key (UNIQUE), name, description,
  sample_count, is_active (boolean),
  created_at, updated_at

synthetic_nodes
  id (UUID PK), synthetic_workflow_id (FK),
  parent_node_id (FK -> synthetic_nodes, nullable),
  step_order, action_type,
  url, target_text, container_hint, css_selector, xpath,
  element_tag, value, event_key,
  is_variable, variable_name,
  is_branch_point, branch_condition,
  hit_count (int), moderation_status (PENDING|APPROVED|DECLINED|DISABLED),
  semantic_info (JSONB), select_options (JSONB)

replay_sessions
  id (UUID PK), workflow_id (FK -> synthetic_workflows),
  status, current_node_id (UUID),
  variables (JSONB), created_at, updated_at
```

## Troubleshooting

### Docker Compose не поднимается

```bash
docker compose down -v && docker compose up -d
```

### Kafka UI

Открой `http://localhost:8090` чтобы проверить топики и сообщения.

### Gradle не находит зависимости

```bash
./gradlew clean --refresh-dependencies build
```

### WebSocket не коннектится

Проверь `websocket.allowed-origins` в `application.yml` и `REACT_APP_WS_URL` в `.env`.

### AI recovery не работает

Убедись что `OPENAI_API_KEY` задан и валиден.

### БД не создаётся

Убедись что PostgreSQL запущен (`docker compose ps`). Liquibase применит миграции автоматически.

### Фронтенд не видит бэкенд

Проверь CORS-конфиг в `CorsConfig.kt` и что оба сервера запущены (8080 и 3000).

## Лицензия

MIT
