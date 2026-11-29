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
| `assets/` | Grafik-Quellen (PNG pro Körperteil/Item) und Rig-, Animations- und Ausrüstungsdaten, siehe [docs/ASSET_SPEC.md](docs/ASSET_SPEC.md) |
| `levels/` | versionierte Level-JSONs |
| `infra/` | Dockerfile und Caddy-/Startskript für das Einzel-Image |
| `deploy/mittwald/` | Stack-Definition für mittwald |

## Voraussetzungen

Node 26 und Docker. PHP/Composer werden **nicht** lokal gebraucht, sie laufen im Container (`scripts/php.sh`).

## Start

```sh
npm ci
```

**Fertiges Image lokal** (dasselbe Image wie auf mittwald, alles auf einem Port):

```sh
docker compose up -d --build
open http://localhost:8080
```

`APP_KEY` und `GAME_SERVICE_SECRET` sind optional (siehe `.env.example`); fehlen sie, erzeugt der Container sie einmalig im Daten-Volume.

**Entwicklung mit Hot Reload:**

```sh
scripts/php.sh composer install                                   # einmalig, legt apps/api/vendor an
docker compose -f compose.yaml -f compose.dev.yaml up -d          # API + Game-Server auf :8080, Quellen gemountet
npm run dev:web                                                   # http://localhost:5173
```

Die Physik-Sandbox (`/dev/sandbox`) läuft auch ganz ohne Container: `npm run dev:web`.

**Grafiken:** Neue PNGs nach `assets/chicken/textures/` bzw. `assets/level/<welt>/`, dann `npm run assets:build`. Vorschau und Feinjustierung unter `/dev/assets` (auch ohne Container). Anforderungen an die Zeichner: [docs/ASSET_SPEC.md](docs/ASSET_SPEC.md) (Huhn) und [docs/LEVEL_ART_SPEC.md](docs/LEVEL_ART_SPEC.md) (Strecke).

**Strecke:** Leveldaten entstehen im Code (`scripts/levels/`), `npm run levels:build` schreibt `levels/*.json`. Ansehen in der Sandbox, z. B. `/dev/sandbox?level=stall`.

**Spielablauf testen:** `http://localhost:8080/admin` (lokales Passwort `chicken`) → Namen importieren oder Testhühner anlegen → Event öffnen. In einem zweiten Browserfenster/Inkognito unter `http://localhost:8080` mit einem Namen anmelden, Fragebogen ausfüllen; dann im Admin „Teilnehmer einfrieren + Quiz starten“ und Runden öffnen.

**Multiplayer testen:** `http://localhost:8080/dev/race` in mehreren Tabs/Rechnern öffnen, einer setzt „Admin“ und startet. Lasttest mit 25 Bots: `npm run load:race -- --bots 25`.

**Deployment:** siehe [docs/DEPLOYMENT_MITTWALD.md](docs/DEPLOYMENT_MITTWALD.md).

## Tests und Checks

```sh
npm run ci                     # ESLint, Typecheck, Schema-Aktualität, Datenvalidierung, Vitest, Build
scripts/php.sh php artisan test
scripts/php.sh vendor/bin/pint --test
```

Nach Änderungen an `packages/protocol/src/*.ts`: `npm run gen:schema` (CI prüft, dass die JSON-Schemata aktuell sind).

## Konfiguration

`packages/protocol/data/game-config.json` ist die einzige Quelle für Preise, Werte, Physik und Itemeffekte. Laravel und der Game-Server laden dieselbe Datei und melden ihren SHA-256 unter `/api/health` bzw. `/game/health`; die Startseite vergleicht beide.
