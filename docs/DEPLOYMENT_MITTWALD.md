# Deployment auf mittwald

Ein einziges Image (`infra/docker/app.Dockerfile`, Target `prod`) enthält SPA, Laravel (FrankenPHP) und den Game-Server (Node). Es lauscht auf **Port 8080, nur HTTP**. TLS beendet der mittwald-Ingress. Die Daten (SQLite, generierte Secrets) liegen im Volume `/var/lib/chicken-rush`.

| Pfad | Ziel im Container |
|---|---|
| `/` | SPA |
| `/api/*`, `/up` | Laravel |
| `/game/*` | Colyseus (HTTP-Matchmaking + WebSocket) |

## 1. Image bauen (linux/amd64)

mittwald-Container laufen auf `linux/amd64`. Auf einem Mac mit Apple Silicon daher mit Plattform bauen:

```sh
VERSION=$(git rev-parse --short HEAD)
docker buildx build --platform linux/amd64 -f infra/docker/app.Dockerfile --target prod \
  --build-arg VERSION=$VERSION -t <registry>/chicken-rush:$VERSION --push .
```

`<registry>` ist eine Registry, auf die mittwald zugreifen kann (z. B. GitHub Container Registry, Docker Hub oder eine eigene `mittwald/registry`-Instanz). Private Registries werden im mStudio-Projekt unter „Registries“ bzw. mit `mw registry create` hinterlegt.

## 2. Stack anlegen

```sh
cd deploy/mittwald
IMAGE=<registry>/chicken-rush:$VERSION APP_URL=https://<domain> mw stack deploy
```

Danach die Domain auf den Container-Port legen (Container-ID aus `mw container list`):

```sh
mw domain virtualhost create --hostname <domain> --path-to-container /:<container-id>:8080/tcp
```

Ressourcen: 2 vCPU / 2 GB sind ein Startwert für ~25 Spieler, kein gemessener Wert (Lasttest in M9).

## 3. Prüfen

`https://<domain>/` öffnen. Die Statusseite zeigt SPA, API, Game-Server und den **WebSocket-Handshake**.

> **Wichtig:** Ob der mittwald-Ingress WebSocket-Upgrades durchlässt, ist in der mittwald-Dokumentation nicht beschrieben. Das Rennen braucht WebSockets. Die Statusseite ist genau dafür da: Steht dort beim Game-Server ein ✅ mit Roundtrip-Zeit, funktioniert es. Sonst bei mittwald nachfragen, bevor weiter Zeit in das Multiplayer-Rennen fließt.

## Multiplayer-Test mit Kollegen (M2)

Für einen ersten echten Test `ALLOW_DEV_TICKETS=1` setzen (`IMAGE=… APP_URL=… ALLOW_DEV_TICKETS=1 mw stack deploy`). Dann kann jeder mit der URL unter `/race` beitreten; einer wählt „Admin“ und startet. **Danach wieder auf `0` setzen** – für das echte Event stellt Laravel die Tickets aus (M6).

## Secrets

`APP_KEY` und `GAME_SERVICE_SECRET` können als Umgebungsvariablen gesetzt werden. Fehlen sie, erzeugt der Container sie beim ersten Start und speichert sie im Volume (`app_key`, `game_service_secret`, Rechte 600). Wer das Volume löscht, verliert damit auch Sessions.

## Updates

Neues Image mit neuem Tag pushen, `IMAGE` anpassen, `mw stack deploy` erneut ausführen. Feste Tags statt `latest` verwenden: mittwald zieht `latest` nicht automatisch neu. **Keine Deployments während des Events.**

## Backups

mittwald sichert Volumes mit dem Projekt-Backup; für eine garantiert konsistente SQLite-Kopie vor dem Event, nach dem Quiz und nach dem Rennen zusätzlich manuell sichern (Runbook folgt in M9).
