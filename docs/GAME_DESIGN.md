# Chicken Rush – Game Design Document

**Status:** Konzept beschlossen; technische Detailwerte gemäß GAME_BALANCING.md vorläufig.  
**Ziel:** Ein einmaliges, internes Weihnachtsfeier-Event für etwa 25 Mitarbeiter von Cyberhouse.  
**Spielversprechen:** Wer seine Kollegen gut kennt, kann sein Huhn besser ausrüsten. Wer gut spielt, kann trotzdem mit einem schwächeren Huhn gewinnen.

## 1. Kernschleife

Persönliche Fragen beantworten → Kollegen einschätzen → Coins verdienen → Huhn ausrüsten und trainieren → Teststrecke spielen → Rennlobby → gemeinsames Rennen → Siegerpodest → Wrapped und Sammelkarte.

Das Spiel läuft neben der normalen Arbeit. Keine Verpflichtung, die App permanent geöffnet zu halten. Keine zusätzlichen Einnahmequellen, keine Daily Missions, keine Coin-Käufe, kein Geldwert der Coins. Die Quizrangliste ist die einzige öffentliche Fortschrittsanzeige vor dem Rennen; fremde Guthaben, Ausrüstung und Attribute sind bis zum Rennstart privat.

## 2. Zeitplan (Beispiel, konfigurierbar)

| Zeit | Ereignis |
|---|---|
| 09:00 | Anmeldung, Huhn erstellen, persönlicher Fragebogen |
| 10:00 | Runde 1, Fragen 1–2 |
| 11:00 | Runde 2, Fragen 3–4 |
| 12:00 | Runde 3, Fragen 5–6 |
| 13:00 | Runde 4, Fragen 7–8 |
| 14:00 | Runde 5, Fragen 9–10 |
| Bis Rennstart | Versäumte Runden nachholen, Shop, Training, Lobby |
| 15:00 geplant | Admin startet das einmalige Entscheidungsrennen |
| Maximal 8 Minuten Rennzeit | Rennen endet spätestens nach Ablauf des Limits |
| Danach | Siegerpodest, Rangliste, animiertes Wrapped, Sammelkarten |

Shop und Trainingsstrecke sind ab Spielbeginn verfügbar. Neue Runden werden automatisch freigeschaltet, der Admin kann dies übersteuern. Die Uhrzeit 09:00 und die Teilnehmerzahl sind Planungsannahmen. Zeitzone Europe/Vienna. Der tatsächliche Rennstart erfolgt manuell, nicht durch den Countdown.

## 3. Anmeldung und Fragebogen

- Name eingeben, keine Passwörter oder E-Mails für Spieler.
- Admin verwaltet Teilnehmer; Namensduplikate und Sitzungswiederherstellung werden serverseitig behandelt.
- Jeder Teilnehmer beantwortet dieselben zehn persönlichen Fragen im Would-you-rather-Stil mit jeweils exakt vier Auswahlmöglichkeiten, genau eine Antwort pro Frage.
- Antworten nach vollständiger Abgabe unveränderlich; keine Veröffentlichung vor der jeweils zulässigen Quizauflösung.
- Fragen und Optionen vor Beginn vom Admin bearbeitbar. Nach Beginn keine stillen Änderungen an bereits verwendeten Fragen.
- Persönlich, humorvoll, aber freiwillig und bürotauglich; keine intimen oder sensiblen Themen erzwingen. Nicht teilnehmende Personen werden nicht als Rateziele verwendet.

### Beispiel-Fragenpool (Vorschläge, nicht final freigegeben)

| Frage | A | B | C | D |
|---|---|---|---|---|
| Wie würdest du einen freien Samstag verbringen? | Couch | Freunde treffen | Sport/Natur | Eigenes Projekt |
| Wofür würdest du am ehesten zu viel Geld ausgeben? | Reisen | Technik | Essen | Wohnen/Einrichtung |
| Welche Angewohnheit würdest du am liebsten loswerden? | Aufschieben | Zerdenken | Handyzeit | Immer recht haben wollen |
| Was würdest du mit einem arbeitsfreien Jahr machen? | Reisen | Eigenes Unternehmen | Hobby perfektionieren | Einfach entspannen |
| Wie reagierst du bei einem Streit am ehesten? | Sofort reden | Abstand nehmen | Humor | Nachgeben |
| Welchen Urlaub würdest du am wenigsten mögen? | Nur Strand | Früh wandern | Durchgeplantes Sightseeing | Camping ohne Komfort |
| Was trifft bei einer langen Partynacht am ehesten auf dich zu? | Früh heim | Bis zum Ende | Andere zum Weitergehen motivieren | Still verabschieden |
| Was schiebst du am ehesten vor dir her? | Unangenehmer Anruf | Aufräumen | Papierkram | Private Organisation |
| Welches Kompliment würdest du am liebsten hören? | Mit dir wird es nie langweilig | Auf dich ist Verlass | Du bist unglaublich clever | Mit dir kann man über alles reden |
| Was würdest du eher an einem spontanen freien Abend tun? | Freunde einladen | Gut essen gehen | Daheim abschalten | Etwas Neues ausprobieren |

## 4. Quizphase

Fünf Runden zu zwei Fragen. Pro Frage erhält jeder Spieler drei unterschiedliche, zufällig und möglichst gleichmäßig zugeteilte Kollegen. Dieselbe Frage mit denselben vier Optionen wird für jeden dieser drei Kollegen angezeigt. Keine Selbsteinschätzung. Insgesamt 30 Tipps pro Teilnehmer.

Die drei Tipps einer Frage werden gemeinsam verbindlich abgegeben. Direkt danach erscheinen die drei tatsächlichen Antworten und der verdiente Betrag. Keine nachträgliche Änderung, kein Geschwindigkeitsbonus. Die Runde bleibt bis zum Rennstart nachholbar, außer solange der Spieler in der Lobby bereit ist. Jede vollständige Runde bringt 200 Coins, jeder richtige Tipp zusätzlich 100 Coins. Quizrangliste nach Anzahl richtiger Tipps, Gleichstände teilen den Rang.

Browser-Benachrichtigung bei neuer Runde, optionaler Hühnersound; bei fehlender Browserfreigabe Anzeige im Dashboard. Keine Push-Zustellung bei geschlossenem Browser als MVP-Anforderung.

## 5. Huhn und Wirtschaft

Jeder besitzt genau ein Huhn: eigener Name, Farbe und Frisur kostenlos (keine kosmetischen Accessoires, Änderung 2026-11-29). Gekaufte und angelegte Ausrüstung ist am Huhn sichtbar; Helme verdecken die Frisur.

Drei Attribute: Geschwindigkeit, Sprungkraft, Flügelstärke (Entscheidung 2026-11-29: Regeneration, Beschleunigung und Agilität gestrichen, dafür mehr Stufen; 2026-11-30: Sprint-Taste und Ausdauer gestrichen, weil Erstspieler den Sprint nicht entdecken – Flügelstärke macht den Flügelschlag weiter, stärker und schneller wieder bereit). Je zehn Trainingsstufen mit steigenden Kosten. Permanente Boni aus Training und Ausrüstung zusammen maximal +35 % pro Attribut. Keine negativen Ausrüstungseffekte. Zusätzlich gibt es qualitative Ausrüstungsfähigkeiten (z. B. Gleiten, Eisgriff, Doppelsprung) statt weiterer Prozentwerte.

Vier Ausrüstungsplätze mit je einer einheitlichen Form: Kopf (Helm), Schwanzfedern, Beine, Gesicht (Brille). Pro Platz ein funktionaler Gegenstand gleichzeitig. Besitz mehrerer Gegenstände möglich. Spezialgegenstände sind einmalig verwendbar, offensiv oder defensiv/mobilitätsfördernd, ohne Mengenlimit außer dem Budget. Gesamtes Sortiment ab Anfang verfügbar. Rückverkauf von Gegenständen und Trainingsstufen zum vollen Kaufpreis vor Rennstart. Trainingsverbrauch ist simuliert und verändert das reale Inventar nicht.

Budget bei vollständiger Teilnahme: 1.000–4.000 Coins. Detailkatalog und Werte siehe GAME_BALANCING.md.

## 6. Trainingsstrecke

Jederzeit vor dem Finale verfügbar, als Solo-Modus mit identischer Steuerung und Physik. Eigene Strecke, nicht die finale Karte. Alle grundlegenden Hindernisse sowie Ausrüstung und Spezialgegenstände testbar; für offensive Items optional Dummy-Hühner. Keine Coins, keine Änderung des echten Inventars, keine öffentliche Trainingsrangliste.

## 7. Finale

- Ein einziges Echtzeitrennen mit allen teilnehmenden Hühnern, Desktop/Laptop, Tastatur.
- Lobby mit Bereitschaftsstatus; Ready sperrt Quiz, Shop, Ausrüstung und Attribute für diesen Spieler. Unready hebt die Sperre vor Rennstart auf.
- Admin startet manuell. Kurze animierte Kamerafahrt über die Strecke, dann synchroner Countdown; alle Spieler starten gleichzeitig. Finale Konfiguration ab Admin-Start gesperrt.
- Gemischter horizontaler/vertikaler 2D-Parcours, mittlere Schwierigkeit, typische Dauer 3–5 Minuten; auch Standardhuhn kann jede notwendige Passage überwinden.
- Alternative Routen für unterschiedliche Builds; gemeinsame verpflichtende Kontrollpunkte verhindern Abkürzungen außerhalb der Strecke.
- Absturz oder tödliche Falle: Respawn am letzten Checkpoint, keine zusätzliche explizite Zeitstrafe; Rennuhr läuft weiter.
- Hühner kollidieren und können einander aktiv per kostenlosem Flügelschlag mit Cooldown wegstoßen.
- Kein Sprint (gestrichen 2026-11-30). Doppelsprung ausschließlich durch Ausrüstung/Spezialgegenstand. Der Flügelschlag zeigt beim Auslösen als Windstoß, wie weit er reicht.
- Offensive Spezialgegenstände ausdrücklich erwünscht, hoher Chaosfaktor; keine sammelbaren Items, keine zufälligen Streckenereignisse. Bewegliche Hindernisse dürfen deterministisch animiert sein.
- Nummerierte Tastatur-Schnelltasten für Items. Viele Inventareinträge über gruppierte Stapel und Seiten erreichbar (Vorschlag).
- Verbindungsabbruch: Huhn bleibt am Ort, keine Eingabe mehr; Wiederverbindung innerhalb des Rennens möglich. Rennzeit läuft weiter.
- Erstes Huhn im Ziel gewinnt. Zielzeit serverseitig; nach Zieleinlauf Zuschauermodus ohne Einfluss auf das Rennen. Rennen endet bei allen Zieleinläufen oder nach 8 Minuten. Nicht-Finisher werden als DNF ausgewiesen; vorgeschlagene Sortierung nach validiertem Streckenfortschritt.
- Kein separater Beamermodus.

### Steuerung (Vorschlag)

A/D oder Pfeiltasten: Bewegung; Leertaste: Sprung; F: Flügelschlag; 1–9: Item; Tab: Inventarseite. Tastenbelegung und Hinweise in Training und Lobby. Kein Browser-Scrollen während aktivem Spiel. Audio abschaltbar.

## 8. Strecke und Art Direction

Cartoon, bunt, lustig, chaotisch; 2D-Seitenansicht, modular aufgebaute Hühner mit vier Grundanimationen (stehen, laufen, springen, fallen). Das überdimensionale Cyberhouse-Büro ist als Prolog/gestalterischer Rahmen vorgeschlagen. Die ausdrücklich gewünschten Welten gehen ohne Ladebildschirme ineinander über; Reihenfolge wie besprochen:

| Abschnitt | Motiv und Mechanik | Übergangsidee (Vorschlag) |
|---|---|---|
| Büro-Prolog | Tastatur, Schreibtisch, Kaffeetassen, Kabel | Unter dem Tisch in den Stall |
| Hühnerstall | Heuballen, Holzplattformen, Eier, erste Abzweigung | Wasserrinne führt ins Aquarium |
| Aquarium | Glas, Fische, Korallen, Luftblasen, Strömungen | Blasentunnel in Sternenhimmel |
| Weltall | Planeten, Asteroiden, schwebende Plattformen, ggf. geringe Schwerkraft | Landung auf einem Dach in Freistadt |
| Freistadt (OÖ) | Altstadt, Stadtmauer, Linzertor, Dachpassagen | Dachlinie wird zur Comic-Skyline |
| Superhelden | Comic-Stadt, Capes, Wolkenkratzer, übertriebene Effekte | Sprung durch Comic-Portal zurück in den Stall |
| Hühnerstall-Finale | Letzte Hindernisse und lange Zielgerade | Zielflagge, Jubel, Podest |

Freistadt-Motive anhand tatsächlicher Referenzen gestalten; keine exakte geografische Nachbildung erforderlich. Eigene Superhelden-Parodien und lizenzierte/originale Grafiken verwenden. Cyberhouse-Insider in Items, Beschriftungen und Kommentaren, vom Admin redaktionell geprüft. Keine echten personenbezogenen Bloßstellungen.

Soundeffekte und Hintergrundmusik geplant, für MVP optional; Browser-Audio erst nach Nutzerinteraktion. Textkommentare wie „Cluck Norris wurde zu Rührei!“ bei Spielereignissen, keine beleidigenden Inhalte.

## 9. Screens und UX

| Screen | Inhalt |
|---|---|
| Login | Name eingeben, bestehende Sitzung fortsetzen |
| Fragebogen | 10 Fragen, Fortschritt, abschließende Abgabe |
| Hauptmenü | Huhn, Coins, geplante Startzeit, nächste Runde, Navigation |
| Quiz | Zwei Fragen je Runde, drei Zielpersonen, direkte Auflösung |
| Shop | Ausrüstung, Spezialitems, Kauf/Rückgabe, Budget |
| Fitnessstudio | Drei Attribute mit je zehn Stufen, Kosten, Vorschau, Rückgabe |
| Editor | Name, Farbe, Frisur |
| Quizrangliste | Richtige Tipps, Platz, keine Guthaben oder fremden Builds |
| Training | Solo-Parcours, Steuerung, aktuelle Werte und Testinventar |
| Lobby | Teilnehmer, Ready/Unready, Lock-Hinweise |
| Rennen | Kamerafahrt, Countdown, HUD (Platz, Zeit, Flügelschlag-Abklingzeit, Inventar) |
| Ergebnis | Siegerpodest, vollständige Rangliste inkl. DNF |
| Wrapped | Animierte Karten, freiwillige persönliche Auswertung |
| Sammelkarte | PNG mit Huhn, Name, Ausrüstung und Rennplatzierung |
| Admin | Event, Fragen, Teilnehmer, Runden, Pause, Rennen, Ergebnisse, Exporte |

Quiz und Shop können responsive sein; Finale nur Desktop/Laptop.

## 10. Wrapped und Auszeichnungen

- Oberhuhn: meiste richtige Tipps.
- Mystery-Huhn: geringster Anteil richtiger Tipps über diese Person (Nenner anzeigen, Mindestanzahl festlegen).
- Eine Gehirnzelle für zwei: höchste Übereinstimmung der zehn persönlichen Antworten.
- Mainstream-Huhn: häufigste Übereinstimmung mit Mehrheitsantworten (Gleichstände transparent behandeln).
- Kollektiver Irrtum: häufigste falsche Einschätzung einer Person/Frage.
- Rennsieger, schnellste Abschnitte, Anzahl Abstürze und Treffer, sofern erfasst.

Keine erfundenen Statistiken; bei Gleichstand mehrere Gewinner oder transparente Regel. Persönliche Auswertung nur für den Spieler, öffentliche lustige Karten nur in angemessenem Umfang; Admin prüft vor Freigabe. Sammelkarte enthält keine privaten Quizantworten.

## 11. Admin und Umfang

Admin kann Fragen anlegen/bearbeiten, Teilnehmer importieren/verwalten, Spiel starten/pausieren, Quizrunden freischalten/sperren, Rennen starten, Statistiken und Siegerehrung/Wrapped anzeigen und Karten exportieren. Geschützter Adminzugang getrennt vom Namenslogin.

Pflichtumfang: Login, Fragebogen, Quiz, Coins, Shop, Huhneditor, Training, Multiplayer-Finale, Ergebnis, Wrapped, Sammelkarte und Admin. Sound, Insider-Feinschliff, größere Itemauswahl und aufwendige Animationen sind bei Zeitdruck nachrangig; einfache funktionale Karten/Wrapped im MVP. Kein Mehrmandantenbetrieb, keine dauerhafte Saison, keine öffentliche Registrierung als Produkt, kein Offline-Modus, kein Mobile-Rennen.

## 12. Noch zu bestätigen

Konkrete Fragen, Itemwerte, Streckenlängen, visuelle Übergänge, Steuerungsdetails, Teilnehmerzahl, Hosting, Namenslogin-Schutz, DNF-Sortierung, Admin-Start ohne alle Ready, Umgang mit verspäteten Fragebögen, Datenschutz-Aufbewahrungsfrist und Notfall-Neustart. Diese Vorschläge sind keine stillschweigend beschlossenen Anforderungen.
