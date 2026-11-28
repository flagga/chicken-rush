# Implementation Notes

Arbeitsstand und vorläufige Annahmen, die beim Umsetzen getroffen wurden (IMPLEMENTATION_PLAN §1: „als solche dokumentieren“). Nichts davon ist eine beschlossene Spielregel.

## Stand

- **M0** Monorepo, Docker Compose (Caddy → FrankenPHP/Laravel, Node/Colyseus), SQLite-Volume, Healthchecks, gemeinsame Schemata, CI-Workflow. Offen: CI-Anbieter bestätigen (GitHub-Actions-Datei liegt vor).
  Verifiziert am 2026-11-28 mit `docker compose up`: SPA über HTTPS (Caddy-interne CA), `/api/health` und `/game/health` mit identischem Config-Hash, Colyseus-Matchmaking und WSS-Handshake über `/game`, SQLite-Daten nach `down`/`up` erhalten, `/api`-Antworten mit `Cache-Control: no-store`.
- **M1** Solo-Physik in `packages/game-core`, Phaser-Sandbox unter `/sandbox`, Teststrecke `levels/test-track.json`.

## Technische Entscheidungen

| Thema | Entscheidung | Grund |
|---|---|---|
| Phaser | 3.90.0 (nicht 4.x) | ARCHITECTURE.md nennt Phaser 3; Wechsel wäre eine Architekturänderung |
| TypeScript | 6.0.3 (nicht 7.x) | typescript-eslint unterstützt noch kein TS 7 |
| Game-Server Laufzeit | Node 26 führt `.ts` direkt aus (Type Stripping), kein Build-Schritt | weniger Tooling; erfordert `erasableSyntaxOnly` |
| PHP-Server | FrankenPHP 1.14 / PHP 8.4 statt php-fpm | ein Prozess, kein zweiter Webserver im API-Container |
| Schema-Quelle | Zod → generiertes JSON Schema → opis/json-schema in PHP | eine Quelle; Querprüfungen (eindeutige IDs, ≥2 Items/Slot, steigende Preise) nur in TS/CI |
| Config-Hash | SHA-256 über die Rohbytes der Datei, in PHP und Node identisch | Nachweis, dass API und Game-Server dieselbe Version laden |
| SQLite | WAL, busy_timeout 5000 ms, `IMMEDIATE`-Transaktionen | vermeidet SQLITE_BUSY bei parallelen Quiz/Shop-Schreibzugriffen |

## Vorläufige Werte (nicht in den Specs festgelegt)

| Wert | Vorschlag | Ort |
|---|---|---|
| Collider | 28 × 36 px, Sprite 40 × 44 px unabhängig davon | `physics.collider` |
| Max. Fallgeschwindigkeit | 900 px/s | `physics.maxFallSpeed` |
| Variable Sprunghöhe | Loslassen halbiert Aufwärtsgeschwindigkeit (1 = aus) | `physics.jumpCutMultiplier` |
| Sprint nach Erschöpfung | erst wieder ab 15 % Ausdauer | `physics.sprintRestartFraction` |
| Eis-Steuerung | 20 % der Agilität | `physics.iceControlFactor` |
| Respawn-Verzögerung | 0,4 s (Lesbarkeit, keine Strafzeit) | `physics.respawnDelay` |
| Ausdauer bei Respawn | wird aufgefüllt | `physics.refillStaminaOnRespawn` |
| Flügelschlag vertikal | 120 px/s | `combat.flap.knockbackY` |
| Nitro temporärer Cap | Gesamtmultiplikator max. 1,75 | `specialItems.nitro` |
| Ei/Bombe/Hühnerfaust Rückstoß, Banane Rutschdauer, Gummiseil-Zug, Froster-/Federsturm-Reichweite | siehe `game-config.json` | `specialItems` |
| Sprunghöhe | Impuls `sqrt(2gh) + g·dt/2`, damit der diskrete Scheitel die Zielhöhe trifft | `game-core/player.ts` |
| Spawnpunkte | markieren die Füße (Mitte unten) | Level-Schema |
| Checkpoints | alle verpflichtend, in Reihenfolge; Ziel zählt erst nach dem letzten | Level-Schema |

## Teststrecke (M1)

Abgrund, Sprungstufe, Förderband gegen die Laufrichtung (Standardroute), Eis, hohe Route mit Rückenwind-Förderband (erreichbar erst mit Sprungkraft-Bonus), vertikaler Schacht mit Einwegplattformen, beweglicher Lift über Abgrund, Stacheln, bewegliche Säge, 4 Checkpoints.

`searchRoute` (Beam-Search über die deterministische Simulation) beweist in den Tests, dass das Standardhuhn ohne Ausrüstung das Ziel erreicht und das Replay der gefundenen Eingaben denselben Ziel-Tick ergibt. Das ist auch das Werkzeug, um später die finale Strecke auf Softlocks zu prüfen.

## Bekannte Einschränkungen / offen

- Sprint verbraucht Ausdauer auch, wenn das Huhn gegen eine Wand läuft.
- Die Sandbox ist ein Entwicklerwerkzeug, nicht der Trainings-Screen aus GAME_DESIGN §6 (kommt in M5).
- Spezialitems sind nur konfiguriert, noch nicht simuliert (M2/M6).
- `GAME_SERVICE_SECRET` wird schon verlangt, aber erst ab M2 (Tickets, interne API) genutzt.
