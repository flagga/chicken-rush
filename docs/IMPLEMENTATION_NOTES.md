# Implementation Notes

Arbeitsstand und vorläufige Annahmen, die beim Umsetzen getroffen wurden (IMPLEMENTATION_PLAN §1: „als solche dokumentieren“). Nichts davon ist eine beschlossene Spielregel.

## Stand

- **M0** Monorepo, Docker Compose (Caddy → FrankenPHP/Laravel, Node/Colyseus), SQLite-Volume, Healthchecks, gemeinsame Schemata, CI-Workflow. Offen: CI-Anbieter bestätigen (GitHub-Actions-Datei liegt vor).
  Verifiziert am 2026-11-28 mit `docker compose up`: SPA über HTTPS (Caddy-interne CA), `/api/health` und `/game/health` mit identischem Config-Hash, Colyseus-Matchmaking und WSS-Handshake über `/game`, SQLite-Daten nach `down`/`up` erhalten, `/api`-Antworten mit `Cache-Control: no-store`.
- **Deployment** Ein Image für alles (`infra/docker/app.Dockerfile`), Port 8080, HTTP; Anleitung in DEPLOYMENT_MITTWALD.md. Lokal verifiziert am 2026-11-29: leeres Volume ohne Secrets → healthy, Secrets generiert und nach Neustart unverändert, WebSocket über `/game`, stirbt ein Prozess, beendet sich der Container (Exit 1), `docker stop` → Exit 0. Offen: WebSocket durch den mittwald-Ingress (in deren Doku nicht beschrieben).
- **M7 (in Arbeit)** Level-Renderer für die gelieferte Streckengrafik, Stall-Abschnitt als Leveldaten im Code – siehe unten.
- **Grafik-System** Modulares PNG-Huhn mit Knochen, Andockpunkten, Animationen, Farbmasken und Asset-Vorschau – siehe unten. Finale Grafiken kommen extern ([ASSET_SPEC.md](ASSET_SPEC.md)).
- **M6** Lobby, Bereit, Renn-Snapshot, Laravel-Tickets, alle Items, Kamerafahrt, Ergebnisse – siehe unten.
- **M5** Shop, Fitness, Editor, Training – siehe unten.
- **M3/M4** Event, Login, Fragebogen, Quiz, Coins – siehe unten.
- **M1** Solo-Physik in `packages/game-core`, Phaser-Sandbox unter `/sandbox`, Teststrecke `levels/test-track.json`.

## Grafik-System: modulares Huhn (Stand 2026-11-29)

**Entscheidung:** Das Spiel zeichnet keine eigenen Grafiken. Alle Grafiken (Huhn, Items, Umgebung, Effekte, UI) kommen extern als transparente PNGs im Stil des ausgewählten Casual-Cartoon-Huhns; Kenney höchstens als Platzhalter. Was die Zeichner liefern müssen, steht in [ASSET_SPEC.md](ASSET_SPEC.md).

**Umgesetzt:**
- Ein PNG pro Körperteil, alle auf derselben 512×512-Leinwand in der Ruhepose. Daten in `assets/chicken/`: `rig.json` (Knochen, Drehpunkte, Teile, Andockpunkte), `animations.json` (idle, run, jump, fall, glide, hit, celebrate) und `equipment.json` (Vorlagen je Ausrüstungsplatz, Items, Frisuren). Zod-Schemata stehen in `packages/protocol/src/rig.ts`.
- Renderer `apps/web/src/game/rig/ChickenRig.ts`:
  - Weltmatrizen werden selbst berechnet, damit die Zeichenreihenfolge global frei ist (ein Item kann zwischen zwei Körperteilen liegen).
  - Items hängen an Andockpunkten und folgen dem animierten Knochen.
  - `hides` blendet Kamm oder Frisur aus.
  - Augen werden in Animationen getauscht.
  - Federfarbe: Farbmaske, eingefärbt per Multiplikation.
- Atlas: `npm run assets:build` beschneidet und packt alles in `apps/web/public/art/chicken/` (nicht versioniert, wird bei `dev:web`, `build` und im Docker-Build erzeugt; feste Dateinamen, darum unter `/art/` mit Revalidierung statt unter dem dauerhaft gecachten `/assets/`). `npm run check:assets` ist Teil von CI.
- Asset-Vorschau `/dev/assets` mit diesen Funktionen:
  - Ausrüstung kombinieren, Animationen mit Pause, Zeitlupe und Zeitleiste abspielen;
  - Drehpunkte, Versatz, Drehung, Skalierung und z per Maus, Tastatur oder Feld ändern;
  - Ebenen ein- und ausblenden;
  - Andockpunkte, Knochen und Kollisionsbox anzeigen;
  - Federfarben testen;
  - JSON exportieren und importieren (mit Validierung);
  - PNGs zur Vorschau austauschen.
- Spiel, Training, Rennen und Editor nutzen das Rig über die unveränderte `ChickenView`-Schnittstelle; Spielmechanik und Netzcode sind unberührt.

**Platzhalter:** `scripts/assets/make-placeholders.ts` erzeugt schlichte Formen, damit Größe, Drehpunkte und Ebenen testbar sind. Das ist **keine** finale Grafik. Das Skript überschreibt gelieferte PNGs nur mit `--force`.

**QC-Runde 2026-11-30** (Agenten `.claude/agents/qc-*.md`, Berichte zusammengefasst im Chat): Band-Festkleben, Hintergrundkante, Spielflächengröße, Respawn-Punkte (jetzt vom Level-Builder geprüft), knappe Sprünge behoben; Effekte/HUD/UI mit der gelieferten Grafik, 2×-Rendering, Trainingsplatz, Gruben-Verlauf und Gefahren-Leuchten. Balancing: Tempo-Grenze +20 %, Trainings-Preisfaktoren, neue Itempreise (GAME_BALANCING.md), Stall-Eiertunnel, Aquarium-Felsroute und Seeigelfeld, zweiter Krater-Asteroid, Eis-Komet mit Laser, Freistadt +40 Kacheln Dächer, zwei Checkpoints weniger. Bot ohne Ausrüstung: 149,5 s (Summe der Abschnitte).

**Vorläufig:** Darstellungsmaßstab 0,14 (Huhn ca. 56 px hoch bei einer Kollisionsbox von 28×36). Alle Drehpunkte und Animationswerte werden nach Lieferung der echten Grafik in der Vorschau nachgestellt.

## M7 – Strecke: Stall-Abschnitt und Level-Renderer (Stand 2026-11-29)

**Entscheidung (Nutzer):** Die Strecke entsteht im Code, die Grafik wird selbst gezeichnet ([LEVEL_ART_SPEC.md](LEVEL_ART_SPEC.md)).

**Umgesetzt:**
- **Levelformat erweitert** (nur Optik, die Physik ist unverändert):
  - Abschnitte mit Welt-Skin (`regions`, mit Horizont für die Parallax);
  - Objekt-Blöcke (`look`, z. B. Heuballen);
  - Deko mit Ebene (`layer`) und Spiegelung.
- **Grafik-Pipeline:** `scripts/assets/build-level-art.ts` prüft Namen und Maße laut Spezifikation und packt einen Atlas pro Welt. Kachelränder werden nach außen erweitert, damit beim Skalieren keine Nähte entstehen. Hintergründe bleiben einzelne Bilder; ein Manifest sagt dem Spiel, was vorhanden ist. Läuft in `assets:build` und `check:assets`.
- **Renderer** `apps/web/src/game/level/LevelView.ts`, genutzt von Sandbox, Training und Rennen. Er zeichnet:
  - Boden als 9er-Kachelsatz mit Varianten; aneinanderstoßende Blöcke verschmelzen;
  - Bretter, Objekt-Blöcke, Stacheln, Säge, bewegliche Plattformen und Deko;
  - drei Parallax-Ebenen, die am Horizont ausgerichtet sind und zwischen Welten überblenden, mit einem leichten Schleier vor dem Hintergrund für bessere Lesbarkeit;
  - Eis, Förderband, Wasser, Laser, Checkpoints und Ziel aus den gemeinsamen Grafiken, sobald diese vorhanden sind.

  Alles ohne Grafik erscheint als Platzhalter in gleicher Größe.
- **Level-Autorensystem** `scripts/levels/`: `LevelBuilder` arbeitet im 32-px-Raster. Größen von Objekt-Blöcken kommen aus den Grafikregeln, Deko-Größen aus den gelieferten PNGs. `npm run levels:build` schreibt `levels/*.json`; `check:levels` in CI erkennt veraltete Dateien.
- **Stall-Abschnitt** (`scripts/levels/stall.ts`, 224 × 36 Kacheln ≈ 7 200 px):
  - Intro mit Heuballen, Kisten und Heugabel-Zinken;
  - Heuboden-Aufstieg;
  - Säge;
  - Abzweigung: unten Eier-Förderband gegen die Laufrichtung, oben Bretter 4 Kacheln hoch;
  - Futtertröge über einer Grube;
  - Wasserrinne;
  - 3 Checkpoints.

  Als eigenes Level `stall` in der Sandbox wählbar (`/dev/sandbox?level=stall`).

**Verifiziert:**
- Route-Bot: Das Standardhuhn kommt ohne Absturz ins Ziel.
- Der obere Weg der Abzweigung ist nur mit Sprung-Build (Bergstiefel + 6 Trainingsstufen, ≈ +31 %) oder Raketenschweif erreichbar.
- Im Browser durchgesehen.

**Büro-Prolog** (`scripts/levels/buero.ts`, 125 Kacheln ≈ 4 000 px):
- breiter Start für das ganze Feld mit Startbogen;
- über die Kaffeetasse auf den Schreibtisch, Reißnägel;
- ein **mitlaufendes** Förderband zum Kennenlernen, Regalbretter darüber, Tastatur als Stufe;
- Tischventilator als Säge, Ablagekorb über dem Kabelschacht;
- Förderband gegen die Laufrichtung mit Tassen;
- vom letzten Schreibtisch hinunter in den Stall.

Zwischen Büro und Stall liegt eine Lücke von 3 Kacheln, damit die beiden Bodenstile nicht aneinanderstoßen.

**Aquarium** (`scripts/levels/aquarium.ts`, 220 Kacheln ≈ 7 000 px), durchgehend unter Wasser: Physikzone mit 60 % Schwerkraft und halber Fallgeschwindigkeit. Ein normaler Sprung reicht dort ≈ 5 Kacheln hoch und 8–9 weit.
- Sandstrecke mit Schatztruhe und Muscheln;
- Felsstufen über Seeigeln;
- tiefer Graben mit auf- und absteigenden Luftblasen als Lift, Korallenäste;
- patrouillierender Kugelfisch zwischen Felsen;
- Riff mit Seeigelfeldern und einem auf- und abtauchenden Kugelfisch;
- Korallen-Aufstieg zur Blasensäule (später Übergang ins Weltall);
- 3 Checkpoints.

Strömungen (GAME_DESIGN §8) gibt es noch nicht: Die Physik kennt keine seitlichen Kraftzonen.

**Weltall** (`scripts/levels/weltall.ts`, 220 Kacheln ≈ 7 000 px), durchgehend geringe Schwerkraft: 50 % Schwerkraft, 55 % Fallgeschwindigkeit. Ein normaler Sprung reicht ≈ 6 Kacheln hoch und ≈ 10 weit.
- Mondoberfläche mit Kratern;
- Asteroidenfeld mit treibenden Asteroiden und schwebenden Felsinseln;
- rutschige Eis-Kometen, auf dem letzten eine Laserschranke;
- Stationsdeck mit auf- und absteigenden Lasern zwischen Satellit und Frachtkisten;
- Riesenkrater (20 Kacheln): Ein langsamer Asteroid bringt alle hinüber, mit dem Fächerschweif gleitet man direkt darüber. Ein Test sichert das ab: ohne Fächerschweif per Sprung unmöglich, mit ihm machbar.
- 3 Checkpoints.

Dafür neu im Renderer: Laser als Einheit aus animiertem Strahl und zwei Sendern, waagrecht oder senkrecht, auch bewegt. Der Schleier vor dem Hintergrund hängt jetzt von der Welt ab (im Weltall dunkel und schwach). HUD-Texte haben einen hellen Hintergrund, damit sie auch vor dunklem Himmel lesbar sind.

**Freistadt** (`scripts/levels/freistadt.ts`, 220 Kacheln ≈ 7 000 px), normale Schwerkraft:
- Marktgasse mit Wirtshausschild, Fässern und begehbarem Marktstand-Dach;
- über einen Fassstapel auf die Stadtmauer (Zaunspitzen oben);
- Abzweigung: oben Dachbalken mit 5 Kacheln Abstand (schneller, Sprint hilft), unten die Gasse mit rollendem Mühlrad-Stern, Brunnen und Zaunspitzen;
- durch das Linzertor;
- über die Feldaist im Lastenkorb mit einem Pfeiler in der Mitte;
- über eine Fassstufe auf den Dachfirst und hinunter.

3 Checkpoints. Der Test der Gesamtstrecke hat eine unerreichbare Stufe vor dem Dachfirst gefunden (4 Kacheln ohne Tritt); sie ist behoben.

**Superhelden-Comicstadt** (`scripts/levels/comic.ts`, 220 Kacheln ≈ 7 000 px), normale Schwerkraft, Dächer von Hochhäusern; wer zwischen zwei Häuser fällt, landet am Checkpoint:
- Start-Dach mit Superhuhn-Statue, Scheinwerfer, Klimagerät, Reklametafel;
- Dachhüpfen über 3-Kachel-Lücken auf wechselnden Höhen, grüne Kristalle;
- schwingende Abrissbirne über einem langen Dach;
- über ein Klimagerät auf den Wasserturm, die Feuerleiter hinauf aufs Hochhaus;
- mit der Fensterputzer-Gondel hinunter und über die Straße;
- Laser-Dach mit Wurfstern;
- zweite Abrissbirne über einer Lücke mit Gondel-Lift;
- Reklametafel-Dach;
- letztes Dach, dahinter das Comic-Portal zurück in den Stall.

Neu im Format: Gefahren können eine eigene Grafik ohne Drehung (`look`) und einen Kettenanker (`anchor`) haben. Die Abrissbirne pendelt als Polylinie entlang eines Bogens, die Kette wird zum Anker gezeichnet. Der Test hat zwei unerreichbare Wassertürme gefunden (4 Kacheln hoch, ohne Tritt); vor beiden steht jetzt ein Klimagerät.

**Stall-Finale** (`scripts/levels/finale.ts`, 140 Kacheln ≈ 4 500 px): durchs Comic-Portal zurück in den Stall, eine letzte Runde der Stall-Hindernisse, dann die Zielgerade:
- Landung mit Heuballen, Kistenstapel und Mistgabel-Zinken;
- Bretter über einem Zinkenbett hinauf auf den Heuboden;
- Eier-Förderband gegen die Laufrichtung mit Heuballen, Bodensäge;
- letzter Futtertrog über die Grube;
- Zielgerade (≈ 30 Kacheln) mit Zuschauer-Hühnern und Zieltor.

**Deko-Regeln** (`scripts/levels/scenery.ts`): Deko kommt als feste Gruppen mit Grund, nicht als einzelne Teile.
- Alles hat Halt: steht auf Boden/Objekt, hängt unter einem Brett, lehnt an etwas oder sitzt an einer Wand (Freistadt: Schild, Laterne, Blumenkasten auf der Mauer-/Hausfront). Frei schweben nur Fische, Blasen und Himmelskörper, in Sichthöhe.
- Wiederkehrendes folgt einer Regel: jeder Schreibtisch ist ein Arbeitsplatz (Bildschirm mit Zettel, Stiftebecher, Kabel darunter), Nester liegen im Heu oder auf Kisten, Leitern zeigen den Weg nach oben, Laternen nur mit Platz darunter, Wäsche zwischen zwei Balken, Antennen am Wassertank, Lautwörter (BAM/POW) an Gefahren, Blasen steigen aus Taucherhelm und Truhe.
- Wahrzeichen markieren Orte (Scheunentor, Linzertor mit Laternen, Kirchturm, Statue im Scheinwerfer, Fahne nach großen Sprüngen).
- Deko verdeckt keine Gefahr und keine Landestelle; die vordere Ebene nur an Rändern und Wänden.

**Übergänge zwischen den Welten:** Je ein deckendes Bild (3840 × 1080) sitzt an der Grenze zweier Regionen über den Hintergründen, gleitet mit 30 % der Kamerageschwindigkeit vorbei und blendet an seinen Rändern aus.

**Offen für M9 (Ladezeit/Speicher):** Hintergründe und Übergänge sind zusammen ≈ 40 MB PNG und ≈ 250 MB Grafikspeicher, alles wird beim Rennstart geladen. Geplant: beim Bauen nach WebP umwandeln und nur nahe Regionen im Speicher halten.

**Gesamtstrecke** `levels/track.json` (`scripts/levels/track.ts`): Abschnitte hängen auf einer gemeinsamen Bodenreihe aneinander: Büro, Stall, Aquarium, Weltall, Freistadt, Comicstadt, Stall-Finale (≈ 1 370 Kacheln ≈ 44 000 px, 18 Checkpoints). Gemanagte Rennen fahren standardmäßig diese Strecke (`RACE_LEVEL=track`).

**Zeiten des Route-Bots** (Standardhuhn, spielt nahezu optimal mit Sprint): Büro 12,5 s, Stall 23,6 s, Aquarium 24,1 s, Weltall 24,2 s, Freistadt 23,0 s, Comicstadt 25,8 s, Stall-Finale 12,5 s, ganze Strecke 153,3 s (≈ 2,5 min). Für Menschen geschätzt 4–5 min. Passt zum Ziel von 3–5 min.

**Vorläufig:** Sprunghöhe für den oberen Weg, Förderbänder +100/−80/−90 px/s, Schleier 28 %. Lebendigere Hintergrundgrafik ist bei den Zeichnern angefragt.

## Änderung 2026-11-29: geschlossene, lustige Schuhe

Flip-Flops und Magnet-Krallen sahen an den dünnen Hühnerzehen nicht gut aus. Ersetzt wurden sie durch:
- **Hasen-Hausschuhe** (Tempo und Sprung je +8 %);
- **Saugnapf-Schuhe** (kein Rutschen auf Eis).

Wirkung und Preis sind unverändert. Die Migration `2026_11_29_000006` stellt vorhandene Käufe um. Für beide gibt es bis zur Lieferung Platzhalter; die gelieferten Flip-Flop- und Krallen-Grafiken liegen in der Historie.

## Änderung 2026-11-29: keine Flügel mehr

Mit dem neuen Körper (ohne Schwanz) und dem eigenen Schwanzteil braucht das Huhn keine Flügel. Entfernt wurden:
- die Knochen, Teile und Andockpunkte `wingFront` und `wingBack`;
- die zugehörigen Animationsspuren und Grafiken.

Der Flügelschlag-Angriff (F) lässt jetzt den Schwanz kurz ausschlagen; der Spielmechanik-Name „Flügelschlag“ bleibt.

Der geöffnete Fächerschweif ersetzt beim Gleiten den Schwanz mit eigener Maske. Diese Erweiterung (`replacePart`) kam von außen und wurde übernommen.

## Änderung 2026-11-29: Schwanzfedern statt Rucksack

Die Rucksäcke wirkten am eiförmigen Huhn nicht: Im Profil gibt es keinen sichtbaren Rücken, und hinter dem Körper blieben nur Beulen sichtbar. Flügel-Items hatten wir schon verworfen.

**Entscheidung (Nutzer):** Schwanzfedern.

**Umsetzung:**
- **Der Schwanz ist ein eigenes Teil** (`tail`, Knochen am Körper, z 22): vor dem Körper, hinter dem vorderen Flügel, mit eigener Farbmaske.
- **Items ersetzen das Schwanz-PNG**, wie die Beine die Füße. Optional bringen sie eine eigene Farbmaske mit (die Federn bleiben in der Spielerfarbe) und ein Einsatz-Bild (Fächer beim Gleiten, Flamme beim Sprung).
- **Animation:** Der Schwanz wippt in allen Animationen.
- **Katalog:** Sportschweif (Ausdauer +20 %), Fächerschweif (Gleiten), Raketenschweif (Luftsprung); Preise unverändert. Die Migration `2026_11_29_000005` stellt Käufe und Slot um.
- **Offen bei den Zeichnern:** Körper ohne Schwanz und den Schwanz als eigenes Bild liefern. Bis dahin steckt der Schwanz noch im Körperbild, `tail.png` ist leer, und die Schwanz-Items sind Platzhalter, die den alten Schwanz überdecken.

## Änderung 2026-11-29: Ausrüstung als Vorlagen, keine Kosmetik

**Anlass:** Mit den gelieferten Grafiken passten die einzelnen Items schlecht. Jedes hatte eine eigene Form (Schuhe über Füßen, Trikot, Flügel, Cape, Kopfhörer, Feder), und viele Accessoires kollidierten mit der Ausrüstung.

**Entscheidung (Nutzer):** Wenige Item-Formen, viele gleich große Varianten. Kostenlose Accessoires entfallen.

**Umsetzung:**
- **Vier Vorlagen** in `equipment.json`; Kopf = Helm, Rücken = Rucksack (später durch Schwanzfedern ersetzt, siehe oben), Beine, Gesicht = Brille.
  - Eine Vorlage legt Ebenen, Andockpunkte, z-Reihenfolge, ausgeblendete Teile und einen Rahmen fest, in dem die Grafik liegen muss.
  - Items nennen nur ihre Vorlage; Feinkorrekturen pro Item gehen über `adjust`.
- **Beine ersetzen die Fuß- und Bein-PNGs**, statt etwas darüberzulegen; Knochen und Drehpunkte bleiben.
- **Rucksäcke** haben optionale Ebenen: Gurte, und ein Einsatz-Bild nur in bestimmten Animationen (geöffneter Schirm beim Gleiten, Flamme beim Sprung).
- **Katalog:** Wirkung und Preis unverändert, sechs Items neu benannt:

  | Alt | Neu |
  |---|---|
  | Motivationskopfhörer | Sporthelm |
  | Sporttrikot | Trinkrucksack |
  | Gleitflügel | Gleitschirm-Rucksack |
  | Superhelden-Cape | Raketenrucksack |
  | Schweißband | Sportbrille |
  | Glücksfeder | Glücksbrille |

- **Slots** heißen jetzt `head`, `back`, `legs`, `glasses`. Die Migration `2026_11_29_000004` benennt vorhandene Käufe und angelegte Items um und entfernt die Spalte `accessories`.
- **Prüfung:** `npm run check:assets` warnt, wenn eine Grafik ihren Vorlagenrahmen verlässt. `npm run assets:guides` erzeugt die Vorlagenbilder für die Zeichner (`docs/asset-templates/`).
- **Übergang:** Gelieferte Schuhe wurden mit den Füßen zu Fuß-Ersatzbildern zusammengesetzt. Für die neuen Items gibt es Platzhalter. Die ersetzten Originalgrafiken sind im Commit „Delivered chicken artwork“ erhalten.

## M6 – Vollständige Rennintegration (Stand 2026-11-29)

**Umgesetzt:** Admin öffnet die Lobby (Quiz bleibt nachholbar), Spieler drücken „Bereit“ (sperrt Quiz, Shop, Fitness, Editor; „Doch nicht bereit“ hebt das bis zum Start auf). Admin-Start friert alle Builds als unveränderlichen Snapshot ein (Training, angelegte Ausrüstung, Spezialitems, Aussehen) und übergibt ihn per interner API an den Game-Server; der prüft den Config-Hash. Lehnt er ab oder ist er nicht erreichbar, geht es automatisch zurück in die Lobby. Tickets signiert jetzt Laravel (gleiches HMAC-Format), Nicht-Teilnehmer und Admin bekommen Zuschauer-Tickets. Das Rennen beginnt, sobald alle verbunden sind (+2 s) oder spätestens nach 20 s, mit 6 s Kamerafahrt vom Ziel zum Start und 3-2-1. Alle 13 Spezialitems sind simuliert (neu: Engelsfeder, Fallschirm, Banane, Gackerbombe, Schockfroster, Federsturm, Hühnerfaust, Gummiseil), Inventarseiten per Tab, feste Slot-Nummern. Mitspieler erscheinen mit Hühnername und Aussehen, Kommentare zu allen Treffern, Zuschauermodus folgt dem Führenden. Ergebnisse gehen idempotent an Laravel zurück (Wiederholung bis zur Bestätigung), Admin prüft und veröffentlicht; Spieler sehen Podest und Rangliste erst danach. Notfall-Abbruch, Neustart mit identischem Snapshot oder zurück zur Lobby. `/api/internal/*` ist von außen gesperrt (Caddy) und braucht zusätzlich das Service-Secret.

**Verifiziert:** 63 TS-Tests (u. a. alle Items, Respawn setzt Effekte zurück) inkl. Integrationstest verwalteter Rennen (Service-Auth, Hash-Prüfung, Autostart, Zuschauer, Fremde abgewiesen, Ergebnis-Meldung, Abbruch ohne Meldung); 47 PHP-Tests (Bereit-Sperren, Snapshot-Inhalt, fehlgeschlagener Handshake, Ticket-Signatur, idempotente Ergebnisse, Veröffentlichung, Abbruch/Neustart). Ende-zu-Ende im Image: Lobby → Bereit → Start → Kamerafahrt → Rennen mit eigenem Aussehen → Abbruch → Neustart → Admin schaut zu → DNF-Ergebnis → Veröffentlichung → Ergebnisseite.

**Dabei gefundene und behobene Fehler:** Rate-Limits teilten sich einen Zähler pro IP (25 Kollegen hinter einer Büro-IP wären an der Anmeldung gescheitert) → getrennte, großzügige Limiter. Leere Trainings-/Item-Maps gingen als `[]` statt `{}` an den Game-Server (jedes Standardhuhn hätte den Start verhindert). Ergebnis-URL `race-{id}` passte nicht zur Laravel-Route.

**Bekannte Grenze:** Ein laufendes Rennen lebt nur im Speicher des Game-Servers. Startet der Container neu, ist es weg; Laravel zeigt es weiter als laufend → Admin bricht ab und startet mit gleicher Ausrüstung neu (so auch im Runbook vorgesehen).

**Vorläufig:** Wartezeit auf Spieler 20 s, Kamerafahrt 6 s, nicht bereite Spieler nur auf ausdrücklichen Wunsch mit im Rennen, Bananen nicht im Umkreis von 160 px um Start und Ziel.

## M5 – Shop, Fitnessstudio, Huhn-Editor, Training (Stand 2026-11-29)

**Umgesetzt:** Shop mit vollständigem Katalog (Ausrüstung je 1×, Spezialitems bis 20×), Kaufen, Zurückgeben zum gezahlten Preis (angelegte Teile nur mit ausdrücklichem Ablegen), Anlegen/Ablegen pro Slot, Vorschau der Wertänderung. Fitnessstudio: 3 Attribute × 10 Stufen nach Preisleiter, nur die letzte Stufe zurückgebbar, Hinweis wenn die +35-%-Grenze erreicht ist. Editor: Hühnername, 10 Farben, 5 Frisuren (Accessoires später entfernt, siehe Änderung oben), Live-Vorschau mit sichtbarer Ausrüstung. Training: dieselbe Rennwelt wie auf dem Server lokal, mit echtem Build, Kopie der Spezialitems und grauen Dummy-Hühnern; nichts wird verbraucht, keine Coins. Alle Geldaktionen tragen einen Idempotenz-Schlüssel; Bereit, Pause und Rennstart sperren den Build.

**Verifiziert:** 9 weitere PHP-Tests (exakte Preise, nie negativ, keine Preisvorgabe durch den Client, Mengen-/Slot-Grenzen, volle Rückerstattung, Preisleiter, nur letzte Stufe zurück, Sperren, Idempotenz, Kosmetik-Validierung). Browser: Quiz → 1.500 Coins, Turbo-Treter + 2 Eier + 2 Sprungstufen → genau 50 Coins übrig, Editor speichert, Training verbraucht nur die Kopie.

**Vorläufig:** Kosmetik-Katalog (Farben, Frisuren, Accessoires) und Platzhalter-Grafik für Ausrüstung bis M7; Trainingsstrecke ist vorerst die M1-Teststrecke.

## M3 + M4 – Event, Login, Fragebogen, Quiz, Coins (Stand 2026-11-29)

**Umgesetzt:** Ein Event pro Installation (wird beim ersten Aufruf mit den Beispielfragen aus GAME_DESIGN §3 angelegt). Phasen Vorbereitung → Fragebogen → Quiz (weitere ab M6). Admin unter `/admin` mit Passwort aus `ADMIN_PASSWORD` (fehlt es, erzeugt der Container eines und schreibt es beim ersten Start ins Log): Zeitplan (Europe/Vienna, gespeichert in UTC), Teilnehmerimport (ein Name pro Zeile, Duplikate ignoriert), Anmeldung zurücksetzen, Fragen bearbeiten (nur vor dem Öffnen), Event öffnen, Teilnehmer einfrieren + Quiz starten, Pause, Runden manuell öffnen/sperren, Testhühner (nur mit `ALLOW_DEMO_DATA=1`). Spieler: Namen wählen (erster gewinnt, gleicher Browser kommt wieder rein, Session-Cookie HttpOnly/SameSite=Lax), Fragebogen (alle 10 auf einmal, danach unveränderlich), Übersicht, Quiz (3 Tipps pro Frage gemeinsam, sofortige Auflösung), Quizrangliste (geteilte Ränge, keine Coins). Runden öffnen nach Serverzeit ohne Cron; die Seite fragt alle 30 s nach und meldet neue Runden per Browser-Benachrichtigung, Banner und optionalem Gackern.

**Verifiziert:** 31 PHP-Tests, u. a. Zuteilung für 4–31 Teilnehmer (3 verschiedene Ziele, nie man selbst, genau 3 eingehende Tipps pro Frage, Paarungen so gleichmäßig wie möglich), genau 1.000 / 2.500 / 4.000 Coins bei 0 / 15 / 30 Treffern, Wiederholung zahlt nie doppelt, echte Antworten erst nach Abgabe im API-Payload, gesperrte Runden nicht beantwortbar, nachholen möglich, CSRF-Schutz (nur JSON-Mutationen), Admin-Schutz. Browser-Durchlauf Admin → Spieler → Quiz → Rangliste.

**Entscheidungen 2026-11-29:** Login per Namenswahl (erster gewinnt, Admin setzt bei Missbrauch zurück), Admin-Passwort per Umgebungsvariable.

**Vorläufig (bitte bestätigen):** Fragebogen nach dem Einfrieren noch möglich, aber ohne Quiz-Teilnahme (nicht Ratender, nicht Ziel). Ohne Zeitplan öffnen Runden nur manuell. Admin-Sitzung 12 h, Spieler-Sitzung 30 Tage.

## M2 – Autoritativer Multiplayer (Stand 2026-11-29)

**Umgesetzt:** Colyseus-Raum `race` mit serverseitiger Simulation (60 Hz, `stepWorld` in game-core), Eingaben als Tasten-Bitmaske mit Sequenznummer (strikt validiert, Positionen werden nie angenommen), Snapshots 20 Hz, Client-Prediction mit Reconciliation für das eigene Huhn, Interpolation (100 ms) für alle anderen. Lobby, Admin-Start, synchroner Countdown, serverseitige Checkpoints/Zielzeiten, 480-s-Limit, Zuschauer nach Zieleinlauf, Rangliste inkl. DNF nach validiertem Fortschritt. Weiche Kollision zwischen Hühnern, Flügelschlag mit Cooldown und Schutzfenster, Items Ei, Schutzblase, Schild, Power-Mais, Nitro, Eierschalenhelm. Signierte Tickets (HMAC, gleiches Format wird Laravel in M6 ausstellen), Reconnect mit demselben Ticket übernimmt dasselbe Huhn und schließt die alte Verbindung; die Seite verbindet nach Reload/Abbruch automatisch neu. Testseite `/race` mit temporären Dev-Tickets (`ALLOW_DEV_TICKETS=1`), nach jedem Rennen öffnet automatisch ein neues.

**Verifiziert:**
- Vitest: Welt-Regeln (Countdown, Flügelschlag, Ei, Helm, Blase, Nitro, Blockieren, Disconnect, Zeitlimit/DNF, Determinismus) und Integrationstest mit echtem Server und SDK-Clients (gefälschte Position verworfen, Reconnect ohne doppeltes Huhn, kein Beitritt nach Start, Tick-Budget).
- Browser: zwei Tabs, Countdown, Rennen, Items, Reload mitten im Rennen behält Huhn und Position.
- Lasttest `npm run load:race` gegen das Produktions-Image lokal, 25 Bots, volles 8-Minuten-Rennen:

| Lauf | Server-Tick p95 / max | Client-RTT p50 / p95 | Snapshot-Abstand p95 | Im Ziel |
|---|---|---|---|---|
| ohne Flügelschläge | 1,8 ms / 6,1 ms | 2 ms / 5 ms | 55 ms | 13 / 25 |
| mit Flügelschlägen (trifft alle in Reichweite) | 1,8 ms / 5,8 ms | 3 ms / 6 ms | 54 ms | 13 / 25, 1.807 Treffer, 507 Abstürze |
| mit Flügelschlägen (trifft nur das nächste Huhn) | 2,1 ms / 5,1 ms | 3 ms / 6 ms | – | 15 / 25, 630 Treffer, 106 Abstürze |

Budget pro Tick sind 16,7 ms; der Server nutzt etwa ein Zehntel davon. Speicher ca. 140 MB. Lokales Netz, keine Büro-Latenz – der menschliche Test im echten Netz steht noch aus.

**Erkenntnisse für später:**
- Die Bots scheitern vor allem am 120 px breiten Lift: 25 Hühner schieben sich gegenseitig in den Abgrund. Engstellen der finalen Strecke (M7) für den Pulk breit genug bauen oder mehrere Wege anbieten.
- Ein Flügelschlag traf zunächst jedes Huhn in Reichweite; im Pulk bremste das stark (siehe Tabelle). Entscheidung 2026-11-29: nur noch das nächste Huhn (`combat.flap.maxTargets = 1`).

**Vorläufige Werte:** Start-Geisterphase 3 s (`race.startGhostSeconds`, alle starten am selben Punkt), Rückstoß reduziert die Steuerung 0,35 s auf 15 %, Hühner schieben sich max. 1,5 px/Tick auseinander, max. 8 gepufferte Eingaben pro Spieler, Rennen endet auch, wenn alle Noch-nicht-Fertigen getrennt sind.

## Technische Entscheidungen

| Thema | Entscheidung | Grund |
|---|---|---|
| Phaser | 3.90.0 (nicht 4.x) | ARCHITECTURE.md nennt Phaser 3; Wechsel wäre eine Architekturänderung |
| TypeScript | 6.0.3 (nicht 7.x) | typescript-eslint unterstützt noch kein TS 7 |
| Game-Server Laufzeit | Node 26 führt `.ts` direkt aus (Type Stripping), kein Build-Schritt | weniger Tooling; erfordert `erasableSyntaxOnly` |
| PHP-Server | FrankenPHP 1.14 / PHP 8.4 statt php-fpm | Caddy ist eingebaut: SPA, PHP und Proxy zum Game-Server in einem Prozess |
| Ein Container | Caddy/FrankenPHP + Node im selben Image, kleiner Shell-Supervisor | Wunsch: ein fertiges Image für mittwald (2026-11-29); weniger Betriebsaufwand als drei Container |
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
| Steuerung | Boden 2.600, Bremsen 3.400, Luft 1.600, Eis 350 px/s² (feste Werte) | `physics.*Acceleration` |
| Fallen | Schwerkraft ×1,6 beim Fallen, Gleiten max. 110 px/s | `physics.fallGravityMultiplier`, `glideFallSpeed` |
| Ausdauer-Regeneration | 25 % des Maximums pro Sekunde | `physics.staminaRegenFraction` |
| Respawn-Verzögerung | 0,4 s (Lesbarkeit, keine Strafzeit) | `physics.respawnDelay` |
| Ausdauer bei Respawn | wird aufgefüllt | `physics.refillStaminaOnRespawn` |
| Flügelschlag vertikal | 120 px/s | `combat.flap.knockbackY` |
| Nitro temporärer Cap | Gesamtmultiplikator max. 1,75 | `specialItems.nitro` |
| Ei/Bombe/Hühnerfaust Rückstoß, Banane Rutschdauer, Gummiseil-Zug, Froster-/Federsturm-Reichweite | siehe `game-config.json` | `specialItems` |
| Sprunghöhe | Impuls `sqrt(2gh) + g·dt/2`, damit der diskrete Scheitel die Zielhöhe trifft | `game-core/player.ts` |
| Spawnpunkte | markieren die Füße (Mitte unten) | Level-Schema |
| Checkpoints | alle verpflichtend, in Reihenfolge; Ziel zählt erst nach dem letzten | Level-Schema |

## Änderung 2026-11-29: weniger Attribute, mehr Stufen

Auf Wunsch nach dem ersten Spieltest: Agilität, Beschleunigung und Regeneration gestrichen. Es bleiben Geschwindigkeit, Sprungkraft und Ausdauer mit je 10 Stufen à +3 %. Die betroffenen Items haben neue Effekte: Flip-Flops (Speed + Sprung je +8 %), Magnet-Krallen (Eisgriff), Gleitflügel (Gleiten), Kopfhörer (Ausdauer +15 %), Rennbrille (Speed +10 %). Gleichzeitig wurde das Spielgefühl getunt: schnellere Beschleunigung und Bremsen, Fall-Schwerkraft ×1,6, Basisgeschwindigkeit 260 px/s. Dazu kommen rein optische Effekte (Laufanimation, Squash beim Landen, Staub, Flügelschlag, Kamera-Vorausschau). Die Uhr in der Sandbox startet erst mit der ersten Eingabe. GAME_DESIGN.md, GAME_BALANCING.md und IMPLEMENTATION_PLAN.md sind angepasst.

## Teststrecke (M1)

Abgrund, Sprungstufe, Förderband gegen die Laufrichtung (Standardroute), Eis, hohe Route mit Rückenwind-Förderband (erreichbar erst mit Sprungkraft-Bonus), vertikaler Schacht mit Einwegplattformen, beweglicher Lift über Abgrund, Stacheln, bewegliche Säge, 4 Checkpoints.

`searchRoute` (Beam-Search über die deterministische Simulation) beweist in den Tests, dass das Standardhuhn ohne Ausrüstung das Ziel erreicht und das Replay der gefundenen Eingaben denselben Ziel-Tick ergibt. Das ist auch das Werkzeug, um später die finale Strecke auf Softlocks zu prüfen.

## Bekannte Einschränkungen / offen

- Sprint verbraucht Ausdauer auch, wenn das Huhn gegen eine Wand läuft.
- Die Teststrecke hat noch keine Passage, die Gleiten belohnt; das kommt mit der finalen Strecke (M7).
- Die Sandbox ist ein Entwicklerwerkzeug, nicht der Trainings-Screen aus GAME_DESIGN §6 (kommt in M5).
- Dev-Tickets erlauben jedem mit der URL den Beitritt; für das echte Event `ALLOW_DEV_TICKETS=0` (Tickets kommen ab M6 von Laravel).
