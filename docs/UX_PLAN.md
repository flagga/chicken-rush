# Chicken Rush – UI/UX-Plan zur Geschichte

**Status:** Umgesetzt (2026-11-30), mit Platzhaltern wo Grafiken fehlen. Grundlage ist die Geschichte in [STORY.md](STORY.md). **Nur Desktop** (Entscheidung 2026-11-30): am Handy muss nichts funktionieren.

## 1. Leitlinien

1. **Orte statt Seiten.** Jede Seite ist ein Ort im Stall mit eigenem Bild. Man geht in den Hofladen und klickt nicht auf „Shop“.
2. **Bild vor Text.** Was man tun kann, zeigen Bilder, Icons und Bewegung. Text ist Würze (Oma Gertrude), nie Bedienungsanleitung.
3. **Immer klar, was als Nächstes kommt.** Im Stall zeigt immer genau ein Ort, dass er dran ist: er leuchtet und hüpft, Oma Gertrude zeigt hin. Das ersetzt die farbigen Hinweisbalken von heute.
4. **Das eigene Huhn ist überall dabei.** Es steht in der Kopfleiste, läuft im Stall herum, probiert im Hofladen an, trainiert in der Fitness-Scheune und steht an der Startlinie.
5. **Die anderen sind sichtbar.** Die Stallgenossen laufen mit ihrem Federkleid durch den Stall, sitzen auf der Hackordnung und stehen an der Startlinie. Ausrüstung, Körner und Werte bleiben bis zum Rennen geheim (GAME_DESIGN §1).
6. **Schnell bleibt schnell.** Jede Animation lässt sich wegklicken, Oma spricht pro Ort nur beim ersten Besuch. Wer weiß, was er will, ist mit zwei Klicks im Hofladen.
7. **Geräte:** nur Desktop/Laptop.

## 2. Das Gerüst

### Kopfleiste: der Stallbalken

Ein Holzbalken statt der dunklen Leiste von heute:

| Links | Mitte | Rechts |
|---|---|---|
| Kopf des eigenen Huhns (Klick: Spiegel/Editor) und Name | Sanduhr mit dem nächsten Ereignis: „🐣 Gackerrunde 3 in 0:42“ bzw. „🏁 Großer Lauf um 15:00“ | 🌽 Körner, Ton an/aus |

Bekommt man Körner, fliegen sie von der Quelle (richtiger Tipp, Rückgabe) in den Zähler. Gibt man sie aus, fliegen sie aus dem Zähler zum Gekauften.

### Navigation

- **Der Stall ist die Startseite.** Jeder Ort hat links oben eine kleine **Stalltür**: Klick führt zurück in den Stall.
- Zusätzlich eine schmale Ortsleiste unter dem Balken: Icon und kurzer Name (Stall, Stallbuch, Gackerecke, Hackordnung, Hofladen, Fitness, Spiegel, Übungshof, Startlinie, Krönung, Stallchronik). Damit springt man direkt, ohne über den Stall zu gehen.
- **Gesperrte Orte** bleiben sichtbar, sind aber zu: Laden mit Fensterläden, Startlinie mit geschlossenem Tor, jeweils mit Uhrzeit, wann sie aufgehen.

### Oma Gertrude: die Sprechblase

Ein Baustein für alle Orte:

- Porträt unten links mit Sprechblase. Der Text erscheint Wort für Wort, dazu gackert sie pro Silbe.
- **Gackern:** die vorhandenen Clucks (`cluck_1`–`cluck_4`) hoch gepitcht und zufällig variiert. Satzzeichen machen eine Pause, Fragezeichen heben die Tonhöhe.
- **Bedienung:** Klick oder Leertaste zeigt den ganzen Satz sofort, ein zweiter Klick schließt.
- **Häufigkeit:** einmal pro Ort und Anlass. Was schon gezeigt wurde, merkt sich der Server pro Spieler, damit es auf einem zweiten Gerät nicht wieder kommt.
- **Posen:** reden, freuen, staunen, zwinkern; der Schnabel bewegt sich beim Sprechen.
- **Wichtig:** Nichts, was man fürs Spielen braucht, steht nur in Omas Blase.

### Sprache

Alle Begriffe nach der Tabelle in STORY.md (Körner, Stallbuch, Gackerrunde, Hackordnung, Hofladen, Fitness-Scheune, Übungshof, Startlinie, Stallchronik, Hühnerpass). Das gilt auch für Fehlermeldungen („Huch, da ist was schiefgelaufen. Nochmal?“). Der Adminbereich bleibt sachlich und nutzt die alten Begriffe, damit die Bedienung eindeutig bleibt.

## 3. Der Weg eines neuen Huhns

```
Name wählen → Legende (Bilderbuch) → Schlüpfen + Federkleid → Stallbuch → Der Stall
                                                                            │
          ┌───────────────┬──────────────┬───────────────┬──────────────────┤
     Gackerecke      Hackordnung     Hofladen     Fitness-Scheune      Übungshof
          └───────────────┴──────────────┴───────────────┴──────────────────┘
                                         │ (Admin öffnet die Startlinie)
                                    Startlinie → Großer Lauf → Krönung → Stallchronik
```

Wer schon angemeldet ist, landet direkt im Stall. Ein noch nicht ausgefülltes Stallbuch ist dann der leuchtende Ort.

## 4. Die Orte im Einzelnen

### Name wählen (heute: Anmeldung)

- **Bild:** Ein großes Nest voller Eier, auf jedem steht ein Name. Bereits angemeldete sind geschlüpft: nur noch die leere Schale, nicht klickbar, auf Hover „Hier ist schon jemand geschlüpft“.
- **Bedienung:** Suchfeld oben („Wie heißt du?“) filtert die Eier. Klick auf das eigene Ei: es wackelt, kurze Rückfrage „Bist du wirklich {Name}?“ mit Ja/Nein, dann geht es weiter zur Legende.
- **Noch nicht geöffnet:** Das Nest ist mit einem Tuch zugedeckt, Oma schläft daneben („Zzz … komm später wieder“).

### Die Legende (neu)

Das Bilderbuch aus STORY.md:

- **Bühne:** Vollbild mit einer Bühne im Format 16:9 und Text unten in Omas Sprechblase. Seitenpunkte zeigen den Fortschritt; „Überspringen“ steht oben rechts.
- **Bewegung:** Jede Seite blendet weich über und bewegt sich leicht (langsamer Zoom, Funkeln, atmende Hühner).
- **Seite 2:** Ein Phaser-Bild mit den echten Hühnern der Mitspieler auf Stangen, mit geschlossenen Augen und Zzz. Mehr als zwölf passen nicht auf die Stangen; dann sitzen zwölf zufällige da, und der Text nennt die echte Zahl.
- **Seite 6:** Das Ei mit dem eigenen Namen, es wackelt. Klick: Knacks, und weiter zum Schlüpfen.
- **Wiedersehen:** Im Stall gibt es ein Bilderbuch im Regal, ein Klick darauf zeigt die Legende nochmal.

### Schlüpfen und Spiegel (heute: Huhn gestalten)

- **Erstes Mal:**
  1. Das Ei knackt (Animation), ein Küken mit Schalenhut steht da.
  2. Daneben wählt man Federkleid (Farbtupfer), Frisur (Bildkacheln) und den Hühnernamen.
  3. Das Huhn ändert sich live.
  4. „Fertig geschlüpft!“ schüttelt die Schale ab und führt zum Stallbuch.
- **Später:** Derselbe Editor als **Spiegel** im Stall. Klick auf den eigenen Kopf in der Kopfleiste führt hierher.

### Das Stallbuch (heute: Fragebogen)

- **Bild:** Ein aufgeschlagenes Buch, eine Frage pro Doppelseite. Links steht die Frage mit Illustration des eigenen Huhns, rechts die vier Antworten als große Karten zum Antippen.
- **Ablauf:** Nach der Wahl blättert die Seite um (Papiergeräusch). Am Rand zeigen Lesezeichen den Fortschritt (10 Bändchen). Zurückblättern zum Ändern geht bis zur Abgabe.
- **Abgabe:** Auf der letzten Seite drückt man das Wachssiegel. Es macht Stempel-Geräusch und Hühnerfuß-Abdruck, dann ist das Buch zu.
- **Oma:** „Keine Sorge, das bleibt unter uns. Bis zur Gackerrunde.“ Der Satz macht klar, dass andere die Antworten erraten werden.

### Der Stall (heute: Übersicht)

Das Herzstück. Ein breites Bild des Stallinneren als Phaser-Szene.

- **Orte als Gegenstände im Stall**, jeder klickbar und mit Namensschild beim Überfahren:

  | Gegenstand im Stall | Ort |
  |---|---|
  | Pult mit dem Stallbuch | Stallbuch |
  | Bank in der Ecke mit tratschenden Hühnern | Gackerecke |
  | Leiter aus Sitzstangen | Hackordnung |
  | Verkaufsfenster mit Markise | Hofladen |
  | Tür mit Hantel-Schild | Fitness-Scheune |
  | Gatter nach draußen | Übungshof |
  | Großes Scheunentor | Startlinie |
  | Spiegel | Huhn gestalten |
  | Bilderbuch im Regal | Legende |
  | Wanduhr | Zeit bis zur nächsten Gackerrunde |

- **Das eigene Huhn** steht mit gelbem Pfeil in der Mitte. Klickt man einen Ort, läuft es kurz hin (höchstens 0,6 s, wegklickbar), dann öffnet sich der Ort. Das ist schnell, aber man sieht sein Huhn handeln.
- **Die Stallgenossen** laufen herum, picken, schlafen, gackern ab und zu. Überfährt man sie, steht ihr Hühnername darüber. Sie tragen keine Ausrüstung, damit nichts verraten wird.
- **Was dran ist:** Der Ort, der gerade dran ist, leuchtet und hüpft; Oma steht daneben. Die Reihenfolge richtet sich nach dem Spielstand:

  | Spielstand | Leuchtender Ort | Oma sagt (Beispiel) |
  |---|---|---|
  | Stallbuch nicht abgegeben | Stallbuch | „Erst eintragen, dann tratschen!“ |
  | Neue Gackerrunde offen | Gackerecke (Hühner gackern laut) | „Psst! Es wird wieder getratscht.“ |
  | Körner übrig, nichts gekauft | Hofladen | „Körner sind zum Ausgeben da, Schätzchen.“ |
  | Startlinie offen | Scheunentor (geht auf, Licht fällt herein) | „Es geht los! Alle an die Startlinie!“ |
  | Rennen läuft | Scheunentor | „Lauf, Huhn, lauf!“ |
  | Ergebnis veröffentlicht | Scheunentor wird zum goldenen Tor | „Komm, wir krönen das Goldene Huhn!“ |
  | Nichts Besonderes | nichts | ab und zu ein Spruch beim Klick auf Oma |

- **Barrierefreiheit:** Alle Orte sind zusätzlich normale Links (Tastatur, Screenreader). Die Szene ist Schmuck, nicht die einzige Bedienung.

### Die Gackerecke (heute: Quiz)

- **Oben:** die Runden als Zeitleiste mit Uhr. Erledigte Runden sind abgehakt, die offene leuchtet, kommende zeigen die Uhrzeit.
- **Pro Frage:**
  1. Die drei Stallgenossen, die man einschätzen soll, sitzen als ihre echten Hühner auf der Bank.
  2. Über jedem steht eine Denkblase mit den vier Antworten. Man tippt für jedes Huhn eine an, dann „Abgeben“.
- **Auflösung:** Die Hühner sagen nacheinander mit Gackern ihre echte Antwort. Richtig: grüner Haken, Körner fliegen in den Zähler. Falsch: sie schütteln den Kopf, die richtige Karte leuchtet auf.
- **Ende der Runde:** Rundenbonus mit Körnerregen.
- **Oma** beim ersten Mal: „Wer das Goldene Huhn werden will, muss seine Gegner kennen.“

### Die Hackordnung (heute: Rangliste)

- **Bild:** Eine hohe Leiter aus Sitzstangen. Ganz oben sitzt das Oberhuhn (meiste richtige Tipps), darunter die anderen nach Rang. Gleichstand heißt: gleiche Stange.
- **Darstellung:** Das eigene Huhn hat den gelben Pfeil, die Liste scrollt automatisch dorthin. Unter der Leiter dieselbe Rangliste als schlichte Tabelle zum Nachlesen.
- **Inhalt:** Nur richtige Tipps, keine Körner und keine Ausrüstung (wie heute).

### Der Hofladen (heute: Shop)

- **Bild:** Ein Ladenregal. Links die Ausrüstung in vier Fächern (Kopf, Schwanz, Beine, Gesicht), rechts die Spezialitems in drei Kisten. Die Kisten tragen die Farben aus dem Rennen: Angriff orange, Verteidigung blau, Nützlich grün.
- **Anprobieren:** Rechts steht das eigene Huhn vor dem Spiegel. Überfahren oder Antippen eines Teils setzt es probeweise auf. Darunter in Bildern, was es bringt: Icon mit „+8 % 🏃“ oder der Fähigkeit („Gleiten“, „Eisgriff“).
- **Kaufen:** Preisschild mit 🌽. Kaufen lässt die Körner aus dem Zähler zum Teil fliegen, das Huhn zieht es an. Zurückgeben geht über ein Pfeil-Symbol auf gekauften Teilen.
- **Spezialitems:** Kauf und Rückgabe per Plus und Minus an der Kiste; die Anzahl steht wie im Rennen (×3).
- **Gesperrt:** Wer an der Startlinie bereit ist, sieht den Laden mit geschlossenen Fensterläden.

### Die Fitness-Scheune (heute: Fitnessstudio)

- **Bild:** Drei Geräte nebeneinander: Laufrad (Geschwindigkeit), Trampolin (Sprungkraft), Flügel-Hanteln (Flügelstärke).
- **Stufen:** Unter jedem Gerät eine Leiste mit zehn Kerben, darunter Preis und was die nächste Stufe bringt („+3 % schneller“).
- **Trainieren:** Ein Klick lässt das eigene Huhn kurz auf dem Gerät üben, die Kerbe füllt sich mit Glitzer. Zurückgeben geht über ein Minus.
- **Deckel:** Erreicht ein Wert die Höchstgrenze, sitzt eine Schleife auf dem Gerät („Mehr geht nicht“).

### Der Übungshof (heute: Training)

Bleibt, wie er ist (Bildschilder, Dummys), mit Rahmen im neuen Stil und Stalltür zurück. Die Strohpuppen-Dummys bekommen eine Strohfarbe statt Grau.

### Die Startlinie (heute: Lobby)

- **Bild:** Eine Phaser-Szene im Hof vor dem Scheunentor mit einer Startlinie aus Kreide.
  - Wer bereit ist, steht in der Reihe an der Linie (mit Namen beim Überfahren).
  - Wer noch nicht bereit ist, pickt im Hintergrund herum.
- **Bereit:** Der große Knopf „Bereit!“ lässt das eigene Huhn an die Linie laufen. „Doch nicht“ schickt es zurück.
- **Daneben:** die Steuerung als Tastenkappen-Bilder (wie im Countdown) und die Zahl der Bereiten („14 von 22 bereit“).
- **Sperre:** Die Orte, die beim Bereitsein gesperrt sind, zeigen kleine geschlossene Icons. Oma beim ersten Bereit: „Dann gibt’s kein Zurück mehr. Kein Hofladen, kein Training.“
- **Rennstart:** Das Tor geht auf, alles wechselt nahtlos ins Rennen.

### Der große Lauf und die Zielgerade

Am Rennen selbst ändert sich nur das Ende (siehe STORY.md, „Neue Zielgerade“). Umsetzung:

- **Level:** Das Ende des Finales wird zur Krönungsscheune mit Lichterketten, Strohballen-Tribünen und vorhandenem Jubelvolk. Das Zieltor wird durch das **Goldene Nest** auf einem flachen Podest ersetzt; die Zielfläche liegt im Nest.
- **Goldener Schein:** Ein goldenes Licht über dem Nest (im Code) ist schon von weitem zu sehen. Ab der Scheunentür zeigt die Kamera etwas weiter voraus, damit man das Nest sieht.
- **Krönung im Rennen:** Das erste Huhn im Nest wird golden und bekommt eine Krone.
  - **Golden:** eine Goldtönung auf dem Federkleid mit wanderndem Glanz und Funkeln, alles im Code.
  - **Krone:** eine Grafik, die an der Kopfstelle sitzt.
  - **Für alle sichtbar:** Lichtblitz, Fanfare und „👑 *Name* ist das Goldene Huhn!“ im Feed und groß als Banner für alle, auch für die Zuschauer.
  - **Folgende Hühner:** Sie landen im Nest-Bereich und bekommen das Zielband wie heute.
- **Die anderen Level** (z. B. Spaßrennen auf Einzelwelten) behalten ihr normales Ziel.

### Die Krönung (heute: Ergebnis)

Eine kurze Zeremonie als Phaser-Szene, dauert etwa 15 Sekunden, mit „Überspringen“:

1. Die Krönungsscheune, das Licht geht aus.
2. Ein Spot geht an: Platz 3 hüpft auf das Podest, dann Platz 2.
3. Trommelwirbel. Das Goldene Huhn steigt golden mit Krone aufs Goldene Nest. Konfetti, Fanfare, Jubel.
4. Oma: „Ich war damals schneller. Aber gut gemacht.“

Darunter der **Hühnerhaufen**: alle Hühner nach Platz, mit Zeit und Abstürzen. Wer nicht ins Ziel kam, steht unter „noch unterwegs“. Das eigene Huhn ist markiert.

### Stallchronik und Hühnerpass (heute noch nicht gebaut)

- **Stallchronik:** Das Stallbuch wird von Oma aufgeschlagen und blättert durch die Auszeichnungen aus GAME_DESIGN §10, eine pro Seite. Jede Seite zeigt das Huhn der Ausgezeichneten mit einem Titelband („Oberhuhn“, „Mystery-Huhn“, „Rührei-König“ …).
- **Hühnerpass:** Am Ende die eigene Seite mit persönlicher Auswertung und dem Hühnerpass als PNG zum Herunterladen. Er zeigt dein Huhn mit Ausrüstung, Platzierung und Titel, beim Sieger mit goldenem Rahmen.
- **Umfang:** Das ist ein eigener Meilenstein, weil die Auswertungen noch fehlen.

## 5. Stil

- **Farben und Schrift:** Ink `#3b2352`, Creme `#fff8e7`, Fredoka, die vorhandenen Knöpfe und Panels.
- **Neu dazu:**
  - Holz für Leisten und Schilder;
  - Stroh als Hintergrund-Textur für die Seiten (dezent, gekachelt);
  - Gold `#FFC83D` ausschließlich für das Goldene Huhn und alles, was zur Krönung gehört, damit Gold „besonders“ bleibt.
- **Bewegung:** Weich und federnd (Back.Out wie im HUD), kurze Dauern (150–300 ms). Seitenwechsel als kurzes Überblenden; nichts blockiert die Eingabe.
- **Geräusche:** Jeder Ort hat ein Ankunftsgeräusch (Tür, Glöckchen am Laden, Papier beim Buch). Klicks klingen wie bisher, Körner rascheln statt klimpern.

## 6. Technik (kurz)

- **Eine Szene, viele Hühner:** Stall, Startlinie, Hackordnung, Legende Seite 2 und Krönung sind Phaser-Szenen in einem gemeinsamen Spielfenster. Die heutige Vorschau startet pro Huhn ein eigenes Phaser-Spiel; das geht für 25 Hühner nicht.
- **Neue Schnittstelle „Stall“:** Hühnername, Federkleid, Frisur, bereit ja/nein und Rang in der Hackordnung für alle angemeldeten Spieler. Keine Ausrüstung, keine Körner, keine Antworten.
- **Gesehen-Merker pro Spieler** auf dem Server: welche Oma-Sprüche gezeigt wurden und ob die Legende gesehen wurde.
- **Krönung im Rennen:** ein neues Rennereignis „gekrönt“ vom Server, damit es bei allen gleichzeitig passiert.
- **Körner:** Das ist nur eine Umbenennung in der Oberfläche; Datenbank und Schnittstellen behalten `coins`.

## 7. Grafiken

Wie beim letzten Mal: PNG mit transparentem Hintergrund in doppelter Darstellungsgröße, Stil und Kontur wie bisher, keine Schrift im Bild. Bis die Grafiken da sind, baue ich mit Platzhaltern, damit alles vorher spielbar ist.

**Priorität A – Geschichte und Krönung**

| # | Datei | PNG-Maß | Wofür |
|---|---|---|---|
| 1 | `ui/oma_{talk,happy,surprised,wink}.png` | je 512 × 512 | Oma Gertrude als Porträt (Brustbild) für Sprechblase und Bilderbuch |
| 2 | `ui/oma_talk_2f.png` | 1024 × 512 (2 × 512²) | Schnabel zu/offen beim Sprechen |
| 3 | `story/story_1.png`, `story_3.png`, `story_4.png`, `story_6.png` | je 1920 × 1080 | Bilderbuchseiten 1, 3, 4, 6 (Inhalt siehe STORY.md) |
| 4 | `story/story_2_bg.png` | 1920 × 1080 | Stall innen bei Nacht mit leeren Sitzstangen; die Hühner setzt das Spiel darauf |
| 5 | `fx/fx_egg_hatch_6f.png` | 1536 × 256 (6 × 256²) | Ei wackelt, Risse, Schale springt auf |
| 6 | `level/common/golden_nest.png` | 512 × 320 | Strohnest auf flachem Podest (Ziel) |
| 7 | `level/common/golden_statue.png` | 192 × 256 | Statue des Goldenen Huhns im Nest |
| 8 | `ui/ui_crown.png` | 64 × 48 | Krone fürs Goldene Huhn |
| 9 | `ui/ui_corn.png` | 64 × 64 | Maiskorn statt der Münze |
| 10 | `level/stall/` Deko: `stall_deco_string_lights.png`, `stall_deco_hay_stand.png` | 512 × 128 / 384 × 192 | Lichterkette und Strohballen-Tribüne für die Krönungsscheune |

**Priorität B – Stall und Orte**

| # | Datei | PNG-Maß | Wofür |
|---|---|---|---|
| 11 | `hub/hub_bg.png` | 2880 × 1080 | Stall innen bei Tag, breit, ohne die Orte |
| 12 | `hub/hub_{book,bench,ladder,shop,gym,gate,barn_door,barn_door_open,mirror,shelf,clock}.png` | je ca. 256–512 | Die Orte als einzelne Gegenstände, damit sie leuchten und hüpfen können |
| 13 | `ui/ui_egg.png`, `ui/ui_egg_hatched.png` | je 192 × 224 | Namens-Ei und leere Schale bei der Anmeldung |
| 14 | `ui/ui_book_spread.png` | 1600 × 1000 | Aufgeschlagenes Stallbuch |
| 15 | `ui/ui_wax_seal.png` | 192 × 192 | Wachssiegel mit Hühnerfuß |
| 16 | `ui/ui_thought_bubble.png` (9-Slice) | 192 × 160 | Denkblase in der Gackerecke |
| 17 | `ui/ui_speech_bubble.png` (9-Slice) | 192 × 128 | Omas Sprechblase |

**Priorität C – Feinschliff der Orte**

| # | Datei | PNG-Maß | Wofür |
|---|---|---|---|
| 18 | `hub/shop_shelf.png`, `hub/shop_crate.png` (tönbar) | 1600 × 900 / 256 × 192 | Ladenregal und Item-Kisten |
| 19 | `hub/gym_{wheel,trampoline,dumbbells}.png` | je 384 × 384 | Fitnessgeräte |
| 20 | `hub/perch.png` | 512 × 48 | Sitzstange (kachelbar) für die Hackordnung |
| 21 | `hub/startline_bg.png` | 1920 × 1080 | Hof vor dem Scheunentor mit Kreidelinie |
| 22 | `ui/ui_banner_title.png` | 768 × 128 | Titelband für die Stallchronik |
| 23 | `ui/tex_straw.png` | 512 × 512 (kachelbar) | Stroh-Hintergrund der Seiten |

## 8. Reihenfolge der Umsetzung

| Schritt | Inhalt | Braucht Grafiken |
|---|---|---|
| 1 | Gerüst: Stallbalken, Ortsleiste, Stalltür, Begriffe und Körner, Oma-Sprechblase mit Gackern, Gesehen-Merker | – (Platzhalter) |
| 2 | Zielgerade: Goldenes Nest, Krönung im Rennen, Krönungsscheune | 6–8, 10 |
| 3 | Name wählen, Legende, Schlüpfen | 1–5, 13 |
| 4 | Der Stall mit „Was ist dran?“ | 11, 12 |
| 5 | Stallbuch, Gackerecke, Hackordnung | 14–16, 20 |
| 6 | Hofladen, Fitness-Scheune, Startlinie | 18, 19, 21 |
| 7 | Krönungs-Zeremonie (Ergebnis) | (aus 2) |
| 8 | Stallchronik und Hühnerpass | 22 |

Schritt 1 und 2 kann ich sofort beginnen; die Zielgerade ist im Spiel am sichtbarsten. Nach jedem Schritt: Tests, Durchklicken im Browser, Commit lokal.

## 9. Stand der Grafiken (2026-11-30)

- **Geliefert und eingebaut:** Goldenes Nest, Statue, Krone, Lichterkette, Strohtribüne (Nr. 6–8, 10).
- **Noch Platzhalter:** Alles andere. Jede Seite prüft beim Laden die Liste `apps/web/public/art/story-art.json` (erzeugt von `npm run assets:build`) und nimmt die gezeichnete Grafik, sobald sie unter dem Dateinamen aus §7 liegt; danach `npm run assets:build`. Bis dahin:
  - Oma Gertrude ist eine alte weiße Henne mit Locken und Brille, vom Spiel gezeichnet;
  - die Bilderbuchseiten sind aus den Welt-Hintergründen zusammengesetzt;
  - die Orte im Stall sind aus der Stall-Grafik gebaut (Kisten, Heuballen, Leiter, Scheunentor) mit Emoji-Schildern;
  - Ei, Stallbuch, Wachssiegel und Denkblasen sind mit CSS gezeichnet; das Maiskorn ist ein 🌽.

## 10. Entschieden

1. Nur Desktop (kein Handy).
2. Das eigene Huhn läuft kurz zum angeklickten Ort (höchstens 0,6 s).
3. Die Hackordnung zeigt alle Hühner, die Seite scrollt zum eigenen.
