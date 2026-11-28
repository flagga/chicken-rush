# Chicken Rush

Einmaliges internes Weihnachtsfeier-Spiel: Quiz über Kollegen → Coins → Huhn ausrüsten → gemeinsames Echtzeitrennen.
Spezifikation in [docs/](docs/) (GAME_DESIGN, ARCHITECTURE, GAME_BALANCING, IMPLEMENTATION_PLAN), Umsetzungsstand und vorläufige Annahmen in [docs/IMPLEMENTATION_NOTES.md](docs/IMPLEMENTATION_NOTES.md).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `apps/web` | Vue 3 + Vite + Tailwind SPA, Phaser-Renderer |
| `apps/api` | Laravel 13 (REST, Wirtschaft, Admin, SQLite) |
| `apps/game-server` | Node + Colyseus, autoritativer Rennraum |
| `packages/game-core` | reine TS-Physik, Kollision, Werteberechnung (Client und Server) |
| `packages/protocol` | Zod-Schemata, versionierte Spielkonfiguration, generierte JSON-Schemata für PHP |
| `levels/` | versionierte Level-JSONs |
| `infra/` | Dockerfiles, Caddy, FrankenPHP |

## Voraussetzungen

Node 26 und Docker. PHP/Composer werden **nicht** lokal gebraucht, sie laufen im Container (`scripts/php.sh`).

## Start

```sh
npm ci
cp .env.example .env
# APP_KEY und GAME_SERVICE_SECRET setzen:
#   APP_KEY=base64:$(openssl rand -base64 32)
#   GAME_SERVICE_SECRET=$(openssl rand -hex 32)
```

**Produktionsnaher Stack** (Proxy mit HTTPS/WSS, API, Game-Server, SQLite-Volume):

```sh
docker compose up -d --build
open https://localhost:8443      # Caddy-interne CA → Zertifikatswarnung einmal bestätigen
```

**Entwicklung mit Hot Reload:**

```sh
docker compose -f compose.yaml -f compose.dev.yaml up -d api game   # API :8000, Game :2567 auf localhost
npm run dev:web                                                     # http://localhost:5173
```

Die Physik-Sandbox (`/sandbox`) läuft auch ganz ohne Container: `npm run dev:web`.

## Tests und Checks

```sh
npm run ci                     # ESLint, Typecheck, Schema-Aktualität, Datenvalidierung, Vitest, Build
scripts/php.sh php artisan test
scripts/php.sh vendor/bin/pint --test
```

Nach Änderungen an `packages/protocol/src/*.ts`: `npm run gen:schema` (CI prüft, dass die JSON-Schemata aktuell sind).

## Konfiguration

`packages/protocol/data/game-config.json` ist die einzige Quelle für Preise, Werte, Physik und Itemeffekte. Laravel und der Game-Server laden dieselbe Datei und melden ihren SHA-256 unter `/api/health` bzw. `/game/health`; die Startseite vergleicht beide.
