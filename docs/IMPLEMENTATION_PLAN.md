# Chicken Rush – Implementation Plan

**Priorität:** Einmaliges Event, schneller und solider MVP. Das Multiplayer-Rennen ist der kritischste Pfad und wird zuerst validiert. Dieses Dokument ist ein Arbeitsplan, keine Aussage über bereits implementierte Funktionen oder zugesicherte Entwicklungsdauer.

## 1. Arbeitsregeln für Entwickler / Coding Agents

- GAME_DESIGN.md ist Quelle für beschlossene Spielregeln; ARCHITECTURE.md für vorgeschlagene technische Struktur; GAME_BALANCING.md für vorläufige Konfiguration. Konflikte melden, nicht stillschweigend Regeln ändern.
- Keine zusätzlichen Features oder Frameworks ohne Bedarf; pro Meilenstein lauffähiger Stand und Tests. Keine echten Mitarbeiterdaten in Fixtures oder Git.
- Preise, Stats, Rundenzeiten, Strecken und Itemeffekte konfigurierbar, keine duplizierten Konstanten. Versionen und Abhängigkeiten fixieren.
- Server entscheidet über Geld, Antworten, Besitz, Ready, Physik, Treffer und Zielzeiten; Browser ist nicht vertrauenswürdig.
- Erst Platzhaltergrafiken für Physik, dann finale Cartoon-Assets. Wiederverwendbare Sprite-Ebenen, nicht alle Kombinationen separat zeichnen.
- Bei fehlenden Details vorläufige Vorschläge aus den Spezifikationen verwenden, als solche dokumentieren; keine produktiven Deployments oder Anbieterbuchungen ohne Freigabe.

## 2. Backlog und Abnahmekriterien

### M0 – Repository, Infrastruktur und Verträge (P0)

- [ ] Monorepo-Struktur mit Laravel, Vue/Vite, Node/Colyseus, Shared TS packages anlegen.
- [ ] Docker Compose, Reverse Proxy, lokale HTTPS/WSS-Testmöglichkeit, SQLite-Volume, `.env.example`, Healthchecks.
- [ ] CI für PHP/TS lint, unit tests und build; Lockfiles; README mit Startbefehlen.
- [ ] Gemeinsame Item-/Attribut-/Level-Schemata, versionierte Beispielkonfiguration.

**Abnahme:** Frischer Checkout startet lokal mit dokumentierten Befehlen; Browser erreicht SPA, API und WebSocket-Handshake; kein Secret im Repo; SQLite über Containerneustart persistent.

### M1 – Solo-Physik (P0, kritischer Pfad)

- [ ] Shared kinematic physics: fixed timestep, Laufbewegung, Beschleunigung, Sprung, Schwerkraft, Luftsteuerung, Sprint, Ausdauer-Regeneration (feste Steuerwerte, keine Attribute).
- [ ] Kollisionen, Plattformen, einfache deterministische bewegliche Hindernisse, Checkpoints, Respawn, Ziel.
- [ ] Phaser-Renderer, Kamera, Tastatursteuerung, HUD, Platzhalterhuhn.
- [ ] Kleine Teststrecke mit Abgrund, vertikalem Abschnitt, zwei Routen, Eis oder Förderband.

**Abnahme:** Ein Standardhuhn kann Strecke vollständig abschließen; alle drei Attribute und die Ausrüstungsfähigkeiten haben messbaren Nutzen; Spritegröße verändert Collider nicht; bei Tabwechsel/Focusverlust keine klemmenden Tasten; reproduzierbare Physics-Tests mit gleichem Input.

### M2 – Autoritativer Multiplayer (P0, Go/No-Go)

- [ ] Colyseus room mit serverseitiger Simulation, Inputvalidierung, Snapshot/Interpolation, lokale Prediction/Reconciliation.
- [ ] Mehrere Spieler, Kollision, kostenloser Flügelschlag mit Cooldown, mindestens ein offensives und defensives Item.
- [ ] Lobby, synchroner Countdown, serverseitige Checkpoints und Zielzeiten, 480-s-Limit, Zuschauer.
- [ ] Disconnect/Resume mit temporären Testtickets, keine doppelte Spielfigur.
- [ ] Simulierte 25 aktive Clients und erste menschliche Probe; Latenz-/Tick-Metriken.

**Abnahme:** 25 Clients können gemeinsam starten, bewegen, springen, angreifen und Ziel erreichen; Server akzeptiert keine gefälschten Positionen; Wiederverbindung behält Huhn; Reihenfolge nachvollziehbar; kein dauerhaftes Blockieren; keine Spielzustandsfehler bei 8-minütigem Test. Bei Fehlschlag hier Architektur/Physik vereinfachen, bevor Grafikaufwand steigt; nicht heimlich auf Einzelspieler umstellen.

### M3 – Event, Login und Fragebogen (P0)

- [ ] Laravel migrations/models/services; Adminauth separat; Namensclaim und Session.
- [ ] Teilnehmerimport/-verwaltung, Frageeditor mit vier Optionen, fünf Runden, Zeitzone, Eventstatus.
- [ ] Persönlicher Fragebogen, 10 Antworten, atomare Abgabe und Sperre.
- [ ] Roster-Freeze und fairer Zuteilungsalgorithmus, Unit-Tests für 4–25+ Teilnehmer.
- [ ] Dashboard-Grundgerüst, Status und nächste Runde.

**Abnahme:** Nur angemeldete Teilnehmer sehen eigene Daten; gleiche zehn Fragen für alle; keine doppelte Namenssession; keine Selbsteinschätzung; drei eindeutige Ziele pro Frage, genau drei eingehende Zuteilungen; <4 Teilnehmer blockieren Start verständlich. Fragebogen und Assignment-Snapshot bleiben konsistent.

### M4 – Quiz, Coins und Rangliste (P0)

- [ ] Automatische Freischaltung, Adminoverride, Nachholen bis Start, Ready-Lock vorbereiten.
- [ ] Zwei Fragen pro Runde, drei Zielpersonen pro Frage; gemeinsam einloggen, sofortige individuelle Auflösung.
- [ ] Ledger und transaktionale Belohnungen, idempotente Submissions, Teilnahmebonus.
- [ ] Quizrangliste, UI-Status, Browser-Benachrichtigungen mit In-App-Fallback.

**Abnahme:** Bei 0/30, 15/30, 30/30 und fünf vollständigen Runden genau 1.000/2.500/4.000 Coins. Doppelclick/Retry/parallel request gibt nie doppelt Geld. Vor Abgabe keine tatsächlichen Zielantworten im API-Payload. Andere Spieler sehen nur Quizrang. Verpasste Runden nachholbar, geschlossene nicht beantwortbar.

### M5 – Shop, Training und Hühnereditor (P0)

- [ ] Versionierter vollständiger Katalog, Kauf/Rückgabe, 4 Slots, Mengen für Spezialitems.
- [ ] Drei Attribute × zehn Stufen, steigende Kosten, Cap +35 %, letzter Level vollständig rückgebbar.
- [ ] Kostenloser Editor (Name/Farbe/Frisur/Accessoires), sichtbare Ausrüstung.
- [ ] Private Inventar-/Statansicht, Vorschau und Coin-Bilanz.
- [ ] Solo-Trainingsstrecke mit aktueller Ausrüstung und simulierter Itemkopie, keine echten Einnahmen/Verluste.

**Abnahme:** Kein negativer Kontostand, Preis ausschließlich serverseitig, volle Rückerstattung, korrekte Mengen/Slotgrenzen und effektive Werte. Zwei verschiedene Builds unterscheiden sich spürbar im Spiel. UI zeigt angelegte Items. Kein Shop-/Trainingsmutations-Bypass durch API.

### M6 – Vollständige Rennintegration (P0)

- [ ] Lobby Ready/Unready, Lock für Quiz und Shop, Adminstart, Snapshot-Handshake und Preload.
- [ ] Signierte Game-Tickets und Wiederverbindung mit richtiger Identität; alle permanenten Attribute und Items aus Snapshot.
- [ ] Alle MVP-Itemtypen serverseitig, nummerierte Hotkeys mit Inventarseiten, Hit-Schutz.
- [ ] Cinematic intro, gemeinsamer Start, Kommentare, Platzierungs-HUD, Zuschauermodus, Ergebnisrückgabe.
- [ ] Idempotente Ergebnisübertragung und Veröffentlichung, DNF, Adminabort.

**Abnahme:** Ready blockiert alle Änderungen bis Unready; Start friert Teilnehmerkonfiguration; Browser-Reload ändert keine Stats/Items; verbrauchte Items im Finale nicht erneut nutzbar; kein Eintritt mitten im Rennen außer autorisierter Reconnect; erster gültiger Zieleinlauf gewinnt; nach 8 min beendet; Ergebnisse bleiben nach Neustart der API verfügbar. Kein Beamermodus erforderlich.

### M7 – Finale Strecke und Grafik (P0 für Strecke, P1 für Feinschliff)

- [ ] Leveldaten und gemeinsame Fortschrittssegmente definieren; alle Standardrouten testen.
- [ ] Büro-Prolog (vorgeschlagen), Stall, Aquarium, Weltall, Freistadt, Superhelden, Stall-Finish nahtlos verbinden.
- [ ] Unterschiedliche Builds begünstigende Routen; deterministische Hindernisse, keine Pickups.
- [ ] Cartoon-Huhn und Layer-Sprites für Farben, Frisuren und Equip; vier Grundanimationen.
- [ ] Eigenständige Trainingskarte, alle Mechaniken dort demonstrieren.
- [ ] Hauptmenü im Game-Stil, Shop/Editor visuell konsistent, verständliche UI.
- [ ] Originale/lizenzierte Audio-/Art-Assets, Lizenzliste, Cyberhouse-Insider, optionale Musik und Sounds.

**Abnahme:** Ein zusammenhängender Parcours mit allen gewünschten Welten und Stall-Ziel, keine Zwischenladebildschirme; Standardbuild erreicht Ziel; typische Testzeit 3–5 min; Ausrüstung sichtbar in Editor und Rennen; auf üblichen Desktop-Browsern flüssig. Zusätzliche Animationen und Audio dürfen bei Zeitdruck reduziert werden, Themenwelten nicht stillschweigend streichen.

### M8 – Admin, Ergebnisse, Wrapped und Sammelkarten (P0)

- [ ] Vollständige Adminoberfläche für Teilnehmer/Import, Fragen, Eventstart/-pause, Rundenoverride, Lobby/Rennstart, Statistiken, Veröffentlichung, Exporte.
- [ ] Siegerpodest (Top 3), komplette Rennrangliste mit DNF, Quizrang getrennt.
- [ ] Wrapped-Karten: richtige Tipps, persönliche Übereinstimmungen, Mystery-Huhn, Mainstream, kollektiver Irrtum, Rennwerte; Nullfälle/Gleichstände korrekt.
- [ ] PNG-Sammelkarte mit Huhn, Namen, angelegter Ausrüstung aus Rennsnapshot und Platzierung; Spielerdownload und Adminexport.
- [ ] Datenschutz-Hinweis und Lösch-/Exportprozedur.

**Abnahme:** Admin kann Event ohne CLI bedienen; normale Spieler können keine Adminfunktionen ausführen; Wrapped-Zahlen aus DB reproduzierbar; Karte als PNG mit korrektem Snapshot; keine privaten Antworten in Karten. Schlichte Animationen und funktionale Exporte im MVP, aufwendiges Polishing optional.

### M9 – Deployment, Lasttest, Generalprobe (P0)

- [ ] Provider wählen, Docker/WSS/persistente Volumes verifizieren, HTTPS und Secrets konfigurieren.
- [ ] Release build deployen, Backups/Restore testen, Logs/Health/Monitoring kontrollieren.
- [ ] Lasttest: 25 Clients über vollständige Rennzeit, aktive Inputs/Items/Respawns; parallel Quiz/Shop-Last in separatem Szenario.
- [ ] E2E-Durchlauf vom Namenslogin bis PNG mit Testteilnehmern; menschlicher Multiplayer-Test unter realistischen Büro-Netzbedingungen.
- [ ] Testmatrix Chrome/Edge/Firefox, Safari falls in Belegschaft relevant, unterschiedliche Auflösungen und Audio-/Notification-Rechte.
- [ ] Balancing testen, Config einfrieren, Notfallablauf dokumentieren.

**Abnahme:** Keine doppelte Coin-Buchung, kein verlorenes Ergebnis, keine unzulässigen Änderungen; server tick bleibt unter Budget im Normalbetrieb, keine wachsende Nachrichtenschlange, getestete 25 Spieler flüssig. Bei 60 Hz sind 16,7 ms pro Tick verfügbar; messen statt pauschal versprechen. Wiederverbindung erfolgreich, Backup wiederherstellbar, Admin kann Rennen kontrolliert abbrechen. Keine Release-Änderung während des Events.

## 3. Abhängigkeiten und Umfang

M0 → M1 → M2 (technisches Risiko zuerst). M3/M4 können parallel zu M1/M2 entwickelt werden, sofern API-Verträge klar sind. M5 benötigt M1 und M4. M6 benötigt M2/M3/M4/M5. M7 kann mit Platzhalter-Leveln früh beginnen; endgültige Grafiken nach Physik-Freeze. M8 benötigt persistente Resultate. M9 nach Integration aller P0-Meilensteine.

P0 = Kernspiel und zuverlässiger Betrieb. P1 = Audio, Insider-Feinschliff, zusätzliche Itemvarianten, hochwertigere Animationen. Bei Zeitdruck zuerst P1 kürzen, einfache Version von Wrapped/Sammelkarte beibehalten; keine weiteren Einnahmequellen, kein Mobile-Finale, keine weiteren Rennen, keine komplexe Anti-Cheat-Plattform. Der größere Scope liegt in Leveldesign, Assets, Multiplayer-Kollisionen und Item-Interaktionen; tatsächliche Dauer hängt vom Team und Prototyp ab.

## 4. Event-Runbook

### Vor dem Event

- [ ] Teilnehmerliste und Fragen freigeben, Namen eindeutig, Datenschutz kommunizieren.
- [ ] Produktionsumgebung erreichbar, HTTPS/WSS, Backups, Adminlogin, Zeitplan Europe/Vienna.
- [ ] Gesamte Strecke und Assets preloadbar, Testdaten entfernen, Event frisch initialisieren.
- [ ] Ein vollständiger Probelauf und ein echter Multiplayer-Test abgeschlossen; Browser-Hinweise und Ersatzplan vorbereitet.

### Am Tag

09:00 Admin öffnet Event, Mitarbeiter geben Namen und Fragebogen ein. Vor 10:00 vollständige Teilnahme prüfen, Roster fixieren. 10–14 Uhr automatische Freischaltungen überwachen; Admin kann verschieben. Shop und Training verfügbar. 14:30 Lobby ankündigen; keine generelle frühzeitige Quiz-/Shopsperre. Ready sperrt individuelle Änderungen, Unready öffnet sie wieder. Um 15:00 Admin kontrolliert Verbindungen/Ready und startet manuell. Kamerafahrt, Countdown, maximal 8 min Rennen. Ergebnisse prüfen und veröffentlichen. Wrapped und Karten freigeben.

### Störungen

| Fall | Vorgehen (Vorschlag) |
|---|---|
| Name bereits beansprucht | Admin prüft Person, widerruft alte Sitzung, ermöglicht neuen Claim |
| Zu wenige vollständige Fragebögen | Roster-Freeze verschieben; keine falschen Antworten erfinden |
| Quiz-Release falsch | Adminoverride, keine Änderung bereits abgegebener Fragen |
| Browser verliert Verbindung | Refresh/Reconnect mit bestehender Sitzung; Rennen läuft weiter |
| Start-Handshake scheitert | Vor Countdown Lobby wieder öffnen, Fehler prüfen, erneuter Start |
| Game-Server stürzt während Rennen ab | Admin meldet technischen Abbruch; ggf. genehmigter Neustart mit Originalsnapshot; kein stiller Ersatzsieger |
| Ergebnisübertragung scheitert | Server hält Resultate zur Wiederholung; Admin veröffentlicht erst nach bestätigter Speicherung |

Nach Event Backup und genehmigte Exporte, dann personenbezogene Daten gemäß vereinbarter Frist löschen. Einen einmaligen Eventserver anschließend abschalten, falls nicht benötigt.

## 5. Offene Entscheidungen vor Release

- [ ] Finale 10 Fragen und Insider-Texte freigeben.
- [ ] Tatsächliche Teilnehmerzahl, Start-/Release-Zeiten, Roster-Freeze und Late-Join-Regeln bestätigen.
- [ ] Namensclaim-Risiko akzeptieren oder stärkere Authentifizierung wählen.
- [ ] Start ohne vollständige Ready-Liste, DNF-/Gleichstand-Regeln, Notfall-Neustart bestätigen.
- [ ] Exakte Itempreise, Effekte, Cooldowns, Schutzfenster, temporäre Caps und Physikwerte nach Tests freigeben.
- [ ] Hosting, Kosten, WebSocket- und Storage-Eignung bestätigen.
- [ ] Assets/Lizenzen, Datenschutz, Aufbewahrung, Sichtbarkeit persönlicher Wrapped-Auswertungen klären.

## 6. Definition of Done

Ein Mitarbeiter kann sich ohne Passwort anmelden, zehn persönliche Antworten abgeben, fünf zeitgesteuerte Runden mit je sechs Tipps spielen, Coins korrekt verdienen, Items/Upgrades kaufen und zurückgeben, sein Huhn personalisieren, trainieren, Ready werden, ein synchronisiertes Rennen mit bis zu 25 Teilnehmern spielen, nach Reconnect fortsetzen, Ergebnis/Wrapped sehen und Sammelkarte herunterladen. Admin kann alle definierten Aufgaben durchführen. Alle sechs Welten inklusive finalem Stall sind vorhanden (plus optionalem Büro-Prolog). Kernfunktionen getestet; keine bekannten kritischen Fehler, dokumentierte Restrisiken und funktionierender Notfallablauf. Kein Anspruch auf vollständige Cheat-Sicherheit oder automatische Wiederherstellung eines abgestürzten Game-Servers.
