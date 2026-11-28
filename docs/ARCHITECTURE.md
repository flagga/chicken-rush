# Chicken Rush – Technische Architektur

**Ziel:** Schneller, stabiler MVP für ein einmaliges Event mit ca. 25 gleichzeitig spielenden Personen. Laravel plus separater Realtime-Server ist beschlossen; konkrete Bibliotheken und Hosting sind Umsetzungsvorschläge, nicht verifizierte Anbieterzusagen.

## 1. Stack

Vue 3, TypeScript, Vite, Tailwind CSS für UI; Phaser 3 für Rendering, Eingabe, Kamera, Animation und Audio; Node.js/TypeScript + Colyseus für einen autoritativen Rennraum; Laravel für REST, Quiz, Wirtschaft, Administration und persistente Ergebnisse; SQLite mit persistentem Volume. Caddy oder Nginx als Reverse Proxy; Docker Compose; Git. Versionen bei Projektstart kompatibel auswählen und per Lockfiles fixieren. Keine Redis-/Clusterpflicht.

```mermaid
flowchart TD
  B[Browser: Vue + Phaser] -->|HTTPS| P[Reverse Proxy]
  B -->|WSS| P
  P -->|REST + SPA| L[Laravel]
  P -->|WebSocket| G[Colyseus / Node]
  L --> D[(SQLite Volume)]
  G <-->|Internal API + Service Auth| L
  G --> S[Shared TypeScript Physics / Level Data]
  B --> S
```

Das Diagramm zeigt logische Komponenten; Shared Physics wird als Bibliothek in Client und Server eingebunden, nicht als Netzwerkservice. Laravel allein besitzt Schreibzugriff auf SQLite. Game-Server hält laufende Physik im RAM und liefert autoritative Ergebnisse an Laravel. Keine direkte DB-Kopplung zwischen Services.

## 2. Repository

```text
chicken-rush/
  apps/web/                 Vue SPA, Phaser scenes
  apps/api/                 Laravel, migrations, tests
  apps/game-server/         Colyseus room, fixed-step simulation
  packages/game-core/       pure TS physics, collision, item rules
  packages/protocol/        schemas, generated DTOs / constants
  assets/                   source art, sprites, audio, licenses
  levels/                   versioned training and race JSON
  infra/                    proxy config, Dockerfiles, compose
  tests/e2e/                browser and load scenarios
  docs/                     four specification files
```

Use a shared config source for item effects, stat caps and track definitions. Laravel imports/validates versioned JSON; server and client consume same config version/hash. Client cannot choose authoritative values. PHP/TS DTOs checked via schema/contract tests.

## 3. Hosting

Recommended: a single EU-based Docker host behind HTTPS, optionally Cloudflare DNS/proxy or Tunnel, with WSS enabled. Cloudflare Workers/Durable Objects would require adapting the chosen Node/Laravel runtime, so not the default. Cloudflare Containers or another managed container platform only after confirming persistent storage, stable process lifetime, WebSocket upgrade/reconnect, resource limits and costs. No provider capabilities/prices verified for this document. Mittwald or a standard VPS are candidate hosts.

Compose services: `proxy`, `api`, `game`; static Vue build served by proxy or Laravel public directory; optional scheduler process (or use server-side time evaluation, see below). Only proxy exposed publicly. Private service network and secrets via environment. SQLite volume backed up before event, after quiz, after race. HTTPS and WSS same origin, route `/api/` to Laravel, `/game/` to Colyseus including room discovery/upgrade. Verify path prefix handling. Assets hashed and cacheable; never cache private API or session responses. No autoscaling, no rolling deployment during live race. Disable idle suspension if managed hosting. Initial test sizing suggestion 2–4 vCPU, 4 GB RAM; not guaranteed sufficient, benchmark.

## 4. Authentication and access

Player enters name only. Recommended MVP: admin preimports roster, names normalized (case/whitespace), unique; first claim issues random session cookie, HttpOnly/Secure/SameSite=Lax. A second browser cannot claim an already claimed name; admin can reset/reassign session. Same browser can refresh. This is not proof of identity: someone could claim another unused name; if risk unacceptable, add personal codes (not selected by user). Restrict event URL/access at network level if practical. Rate-limit claim and reset; CSRF for state-changing HTTP; escape display names and comments. Admin login uses separate password or existing SSO, role checks and audit log. Never trust a client-supplied player ID.

For WebSocket access, Laravel issues short-lived signed join/reconnect ticket with player ID, event ID, race ID and expiry; game server validates signature and room membership. Ticket must not grant admin actions. Session recovery during race must reconnect to same player entity; disallow parallel control from duplicate sockets. Service-to-service API authenticated independently; rotate secret after event.

## 5. Event state machine

```mermaid
stateDiagram-v2
  [*] --> Setup
  Setup --> Questionnaire: admin opens event
  Questionnaire --> Quiz: admin closes roster / opens quiz
  Quiz --> Lobby: admin opens lobby (quiz still available)
  Lobby --> Intro: admin starts and commits snapshot
  Intro --> Racing: synchronized countdown ends
  Racing --> Finished: all finish or 480s elapsed
  Finished --> Published: admin publishes results
```

Shop, training and cosmetics available from Questionnaire through Lobby except Ready players; questionnaire editing stops on submission. Rounds have independent open/closed state and scheduled release timestamps. Evaluate availability on server against UTC time, with Europe/Vienna display, so no cron required for correctness; broadcast/poll for UI. Admin override open/close; pause quiz prevents new mutations and timer release as configured (proposed: schedule adjusted explicitly on resume). Quiz answers once revealed cannot be withdrawn. Race cannot be silently paused by an ordinary quiz pause; emergency abort via admin, reason logged.

Ready is per-player reversible state, not a global event phase. Transactional readiness lock protects quiz submissions, purchases, refunds, equip and profile changes. On Start, atomically freeze all participating loadouts and balances; proposed exclude non-ready unless admin explicitly confirms inclusion. Intro/countdown starts only after game server acknowledges snapshot and clients have had asset preload opportunity. Failed start before countdown can safely return to lobby; after countdown emergency abort requires explicit operator action, no automatic rerun. Race cutoff 480 seconds measured from countdown end on server monotonic clock.

## 6. Data model

Suggested relational schema; timestamps UTC, IDs UUID or integer consistently, monetary values integers, FK constraints enabled.

| Table | Essential fields / constraints |
|---|---|
| events | id, name, state, timezone, scheduled_start, config_version, paused_at |
| admins | id, identity, password_hash/SSO reference, role |
| players | id, event_id, name, normalized_name, status, ready_at, coins_cached; unique(event_id, normalized_name) |
| sessions | id, player_id, token_hash, expires_at, revoked_at |
| chicken_profiles | player_id PK, chicken_name, color, hair_id, cosmetic_ids |
| questions | id, event_id, order, prompt, version, round_id |
| question_options | id, question_id, position, label; unique(question_id, position) |
| personal_answers | player_id, question_id, option_id; unique(player_id, question_id) |
| quiz_rounds | id, event_id, index, opens_at, override_state |
| quiz_assignments | id, question_id, guesser_id, target_id; unique(question_id, guesser_id, target_id), no self |
| quiz_submissions | id, guesser_id, question_id, submitted_at; unique(guesser_id, question_id) |
| quiz_guesses | submission_id, assignment_id unique, option_id, correct |
| coin_ledger | id, player_id, delta, reason, reference, idempotency_key unique, created_at |
| items | id, catalog_version, slot/type, price, effect_config, asset_key |
| inventory | player_id, item_id, quantity, unit_price_paid; unique(player_id,item_id) for fixed catalog prices |
| equipment | player_id, slot, item_id; unique(player_id,slot) |
| attribute_levels | player_id, attribute, level 0–5; unique(player_id,attribute) |
| races | id, event_id, status, level_hash, config_version, start_at, end_at |
| race_entries | race_id, player_id, snapshot_json, ready_at; unique(race_id,player_id) |
| race_results | race_id, player_id, status, finish_ms, checkpoint, progress, rank, telemetry_json; unique(race_id,player_id) |
| audit_log | actor, action, entity, timestamp, metadata (no unnecessary secrets) |

Option IDs must belong to question. Target and guesser must belong to same event. A complete questionnaire is exactly ten valid answers. Ledger is source of truth; cached balance updated in same transaction. SQLite WAL, busy timeout, short transactions, bounded retries for contention; no external calls inside DB transactions. Ensure deployment has a single persistent local disk supporting SQLite locking.

## 7. Quiz assignment and rewards

Freeze eligible roster after questionnaire window (admin may extend before freeze); incomplete players cannot be targets. Require at least four eligible players for three distinct other targets. If fewer, stop with clear admin message rather than silently changing rules. Proposed MVP: all participants eligible only if questionnaire submitted before assignment generation. Late participants after freeze handled explicitly by admin, not automatic reshuffle.

Algorithm: shuffle roster using server seed once; for each of 10 questions assign each index three nonzero cyclic offsets. Choose offsets across questions to minimize repeated pairings, then independently shuffle display order. Each question gives each player exactly three distinct targets and exactly three incoming guesses; across 30 assignments balance pair frequencies as closely as possible (for 25 participants each other person once or twice is achievable). Persist assignments, no client randomization. Test odd/even/small rosters. If someone leaves, retain submitted data and frozen targets unless privacy deletion requires admin intervention; no reshuffle that changes answered questions.

Submit all three answers in one transaction. Validate round released, readiness/event, assignment ownership, exactly three unique valid options, and no existing submission. Store guesses, compute correct count from locked personal answers, award +100 each via idempotent ledger; award +200 once when both questions of round completed. Return actual answers only for those targets/question after commit. Retries return prior result, never another reward. Do not send complete personal-answer dataset to clients. Immediate reveal enables social answer sharing; accepted low-security event tradeoff, communicate fair play.

## 8. REST API (suggested)

| Method & path | Purpose |
|---|---|
| POST /api/session/claim | Claim roster name |
| GET /api/me | Session, profile, private coins/build/ready |
| GET /api/event | Event phase, time, round releases |
| GET /api/questionnaire | Questions and own saved status |
| POST /api/questionnaire/submit | Lock all ten answers |
| GET /api/quiz/rounds | Round status and allowed assignments |
| POST /api/quiz/questions/{id}/submit | Three tips, result, coins |
| GET /api/leaderboard/quiz | Public-to-participants correct count/rank |
| GET /api/catalog | Versioned catalog and costs |
| POST /api/shop/buy | Item and quantity, idempotency key |
| POST /api/shop/sell | Item and quantity, unequip if needed (explicit) |
| PUT /api/equipment/{slot} | Equip/unequip owned item |
| POST /api/attributes/{key}/upgrade | Buy next level |
| POST /api/attributes/{key}/refund | Refund last purchased level |
| PUT /api/chicken | Validated appearance and name |
| PUT /api/lobby/ready | Set ready/unready |
| GET /api/lobby | Participant names/readiness, no private builds |
| POST /api/game/ticket | Signed room ticket |
| GET /api/results | Final published ranking |
| GET /api/wrapped/me | Personal statistics |
| GET /api/wrapped/public | Admin-approved aggregate cards |
| GET /api/card/me | Card data for local PNG render |

Admin routes under `/api/admin/`: event CRUD/start/pause/resume, roster import/management/session reset, question CRUD, round overrides, lobby open, race start/abort, stats, publish results, card export. Internal routes under private network `/internal/`: snapshot retrieval, race acknowledgement and idempotent result submission. All mutations authorize state and ownership, return 409 on lock/conflict and 422 for invalid input. Do not trust client-sent prices, balances or correct flags.

## 9. Multiplayer design

One authoritative room, no peer-to-peer. Proposed initial simulation 60 fixed ticks/s, snapshots 15–20 Hz, inputs up to 30–60 Hz; tune after profiling. Use a simple shared deterministic kinematic/AABB collision system rather than trying to run a full browser Phaser scene on Node. Phaser only renders authoritative state and predicts local movement using shared game-core. Static tiles, one-way platforms, moving platforms and hazards defined by versioned level JSON; movement clocks based on server elapsed race time. Keep base physics and collision shapes independent of cosmetic sprites.

Client → server: input sequence, movement axis/buttons, jump/sprint/flap edge events, item slot/use request. Server validates message size, rate, enum, sequence; never accepts position, velocity, finish or coins from client. Server → client: room state, server tick, per-player position/velocity/state/animation, stamina, cooldown, checkpoint, connectivity, item counts (private), rank, events. Reliable ordered WebSocket transport; avoid queue buildup, compact data and bounded input queues. Local client prediction and reconciliation on acknowledged input; interpolate remote players. Server resolves collisions and item hits; no rollback netcode required for MVP. Tie break by server-computed sub-tick goal crossing where feasible; exact ties share rank or stable explicit tie rule (proposal: stable player ID for display only, shared winner if exact tie).

Disconnect: clear input and sprint, freeze player position (proposed temporarily non-blocking/non-targetable to avoid a frozen obstruction), keep entity and inventory, resume on valid ticket. No timer pause; race can finish while disconnected. Rate-limit reconnect. If server crashes mid-race, in-memory state may be lost; persist snapshots and results, but full live crash recovery not MVP. Admin can abort and explicitly authorize a fresh race using original locked loadouts; announce to all.

### Race protocol

1. Admin requests start; Laravel creates race ID and immutable entries in DB, marks start pending.
2. Game server loads authorized snapshot/config/level, verifies hash, creates room, ACKs ready. Laravel commits Intro; clients preload assets and enter room.
3. Server publishes intro and countdown start/end tick. Inputs ignored until start. No more quiz/shop mutations.
4. Simulate, validate checkpoints and finish, stream game events. Finished players noninteractive spectators.
5. At all finished or 480s cutoff, compute final results including DNF; deliver to Laravel with race ID/idempotency key, retry on transient failure. Persist until acknowledged; never declare public results solely from client data.
6. Admin publishes results/Wrapped; clients fetch HTTP results, spectator room eventually closes.

Start/ACK timeout and retry behavior must be tested. For multiple route branches, use checkpoints mapped to common ordered progress segments; DNF rank based on validated progress not raw X coordinate. Crossing mandatory checkpoints is required to finish. Race rank during running approximate until finish.

## 10. Level and asset pipeline

Tiled or custom JSON level editor/export (proposal). Level schema: world bounds, collision rectangles/tiles, one-way surfaces, hazard paths/time phases, checkpoint IDs and spawn coordinates, progress segments/branch mapping, physics zones, finish gate, camera bounds, backgrounds, decorative entities. Validate that all standard-hen mandatory jumps are possible and no route bypasses gates. Training uses same schema and game-core but different map. Preload final assets before start; no intermediate loading screens. Use layer ordering for chicken body, hair, head, body equipment, shoes, accessory, cosmetic overlays, and four animation states; mirror sprite for direction. License manifest for assets/audio. PNG card via Canvas with same-origin/CORS-safe assets; server-side export optional via headless render or generate from approved card data.

## 11. Observability, security, privacy

Structured logs (event/round/race ID, no raw personal responses or tokens), health endpoints for API/game, counters for active connections, tick duration, dropped/queued inputs, latency, memory, errors, ledger conflicts. Admin logs overrides/start/abort/session reset. Basic security: server validation, transactions, signed tickets, CSRF, XSS escaping, rate limiting, least-privilege containers, HTTPS, no debug mode in production. No anti-cheat kernel, no complex identity provider for players. Protect private endpoints and avoid exposing answers in assets or WebSocket broadcasts. Explain data use to staff; voluntary participation; agree deletion deadline, e.g. 7–30 days after event, then remove quiz answers, guesses, exports and backups according to policy. No actual provider, data retention decision or security audit performed yet.

## 12. Tests and operational gates

Unit: rewards, refunds, assignment fairness, stat caps, physics, cooldowns, checkpoint validity. Integration: concurrency/double-submit, readiness lock, authorization, race snapshot, duplicate result ingestion, expired tickets. Browser E2E: full journey, reconnect, no audio permission, different browsers, desktop viewport. Load: 25 real or simulated clients moving/attacking/jumping, 8-minute session, simultaneous quiz/shop mutations, packet delay/jitter; target tick duration below tick budget, no lost rewards/results, smooth client movement under tested network. Run a real multi-person rehearsal. Backup/restore and abort rehearsal. Pin deployment/config and assets before event.
