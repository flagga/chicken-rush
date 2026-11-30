# Deployment auf mittwald

Ein einziges Image (`infra/docker/app.Dockerfile`, Target `prod`) enthält SPA, Laravel (FrankenPHP) und den Game-Server (Node). Es lauscht auf **Port 8080, nur HTTP**; TLS beendet der mittwald-Ingress. Alle Daten (SQLite-Datenbank, generierte Secrets) liegen im Volume `/var/lib/chicken-rush`.

| Pfad | Ziel im Container |
|---|---|
| `/` | SPA (Stall, Orte, Rennen) |
| `/api/*`, `/up` | Laravel |
| `/game/*` | Colyseus (HTTP-Matchmaking und WebSocket) |

Image: **`ghcr.io/flagga/chicken-rush:<commit>`** (Repo: github.com/flagga/chicken-rush).

**Lokal geprüft (2026-11-30):**
- Das `linux/amd64`-Image baut und startet unter Emulation mit leerem Volume sauber.
- Die Datenbank wird angelegt, Secrets werden erzeugt, das Event steht auf „Vorbereitung“.
- Alle Grafiken werden ausgeliefert, und Dev-Tickets sind aus.

## Voraussetzungen

- mittwald-Projekt mit Container-Hosting und die mittwald-CLI `mw` (angemeldet mit `mw login token`).
- Eine Domain oder Subdomain im Projekt.
- Docker Desktop mit `buildx`. Auf Apple Silicon baut es per Emulation, das dauert ein paar Minuten.
- Ein GitHub-Token (classic) mit Scope **`write:packages`** für den Push nach `ghcr.io`.

## 1. Image veröffentlichen

Einmalig anmelden. Das Token wird als Passwort abgefragt, also nicht in die Shell-History tippen:

```sh
docker login ghcr.io -u flagga
```

Veröffentlichen. Das Skript bricht ab, wenn es nicht committete Änderungen gibt; der Tag ist der aktuelle Commit:

```sh
scripts/publish-image.sh flagga
```

Nach dem **ersten** Push ist das Paket privat. Öffentlich stellen: GitHub → *Packages* → `chicken-rush` → *Package settings* → *Change visibility* → **Public**. Danach zieht mittwald es ohne Zugangsdaten.

> Öffentlich heißt: Jeder kann das Image laden und den Programmcode, die Level und die Spielkonfiguration lesen. Secrets, Teilnehmerdaten und `docs/` sind nicht enthalten.

## 2. Stack anlegen

```sh
cd deploy/mittwald
cp .env.example .env      # ausfüllen: IMAGE, APP_URL, ADMIN_PASSWORD (alle drei, sonst kommen sie leer an)
mw stack deploy
```

`mw stack deploy` liest `docker-compose.yml` und `.env` aus diesem Ordner. Die `.env` ist per `.gitignore` von Git ausgeschlossen.

Danach die Domain auf den Container legen. Die Container-ID liefert `mw container list`:

```sh
mw domain virtualhost create --hostname <domain> --path-to-container /:<container-id>:8080/tcp
```

**Ressourcen:** 2 vCPU und 2 GB sind ein Startwert für etwa 25 Spieler, kein gemessener Wert. Lokal braucht der Container im Leerlauf deutlich weniger.

## 3. Prüfen

1. `https://<domain>/dev/status` öffnen. Die Statusseite prüft SPA, API, Game-Server und den **WebSocket-Handshake**.
2. Steht beim Game-Server ein ✅ mit Roundtrip-Zeit, funktioniert das Rennen.

> **Wichtig:** Ob der mittwald-Ingress WebSocket-Upgrades durchlässt, ist in der mittwald-Doku weiterhin nicht beschrieben. Das Rennen braucht WebSockets. Kommt auf der Statusseite kein ✅, bei mittwald nachfragen, bevor das Event darauf geplant wird.

3. `https://<domain>/admin` mit dem `ADMIN_PASSWORD` öffnen.

## 4. Event vorbereiten (im Adminbereich)

1. **Teilnehmer importieren:** die echten Namen, einer pro Zeile.
2. **Fragen prüfen und anpassen:** Das muss vor dem Öffnen passieren. Danach keine stillen Änderungen mehr.
3. **Zeitplan setzen:** Gackerrunden und geplanter Rennstart.
4. **Event öffnen:** Ab jetzt können sich alle über ihr Ei anmelden.
5. **Probelauf mit ein paar Kollegen:** im Adminbereich ein Spaßrennen öffnen und starten; zählt nicht für das Event. Prüfen, ob alle laufen, Treffer sehen und ins Ziel kommen.

Keine Testhühner auf der echten Instanz anlegen. Falls doch nötig: im Adminbereich wieder löschen, bevor das Event geöffnet wird.

## 5. Am Eventtag

- **Backup:** Im Adminbereich lädt „💾 Datenbank-Backup herunterladen“ eine konsistente Kopie, auch während gespielt wird. Mindestens drei Zeitpunkte:
  - vor dem Öffnen des Events,
  - nach der letzten Gackerrunde,
  - direkt nach dem großen Lauf.
- **Keine Deployments während des Events.** Ein neuer Container beendet laufende Rennen.
- **Logs:** `mw container logs <container-id> --output txt --tail 200`

## Wiederherstellen (nur im Notfall)

Ein Backup ersetzt die laufende Datenbank. Was seit dem Backup passiert ist, geht verloren. Vorher das Spiel im Adminbereich pausieren.

```sh
mw container cp chicken-rush-YYYY-MM-DD-HHMM.sqlite <container-id>:/var/lib/chicken-rush/database.sqlite
mw container exec <container-id> 'rm -f /var/lib/chicken-rush/database.sqlite-wal /var/lib/chicken-rush/database.sqlite-shm'
mw container restart <container-id>      # oder im mStudio neu starten
```

Danach auf der Statusseite und im Adminbereich prüfen, ob alles da ist.

## Updates

1. Neues Image pushen: `scripts/publish-image.sh flagga` erzeugt einen neuen Tag.
2. In `deploy/mittwald/.env` den Tag bei `IMAGE` tauschen.
3. `mw stack deploy` erneut ausführen.

Immer feste Tags verwenden, kein `latest`: mittwald zieht `latest` nicht von selbst neu. Die Daten im Volume bleiben erhalten; Datenbank-Migrationen laufen beim Start automatisch.

## Secrets

- **`APP_KEY` und `GAME_SERVICE_SECRET`:** Fehlen sie in der Umgebung, erzeugt der Container sie beim ersten Start und legt sie im Volume ab (`app_key`, `game_service_secret`, Rechte 600). Wer das Volume löscht, verliert alle Sessions und die Datenbank.
- **`ADMIN_PASSWORD`:** Wird es weggelassen, erzeugt der Container eines und schreibt es einmalig ins Log. Besser selbst in `.env` setzen.
- **`ALLOW_DEV_TICKETS=1`:** Das braucht man nur für den alten Multiplayer-Test unter `/dev/race`. Für das Event bleibt es `0`.
