# Chicken Rush – Asset-Spezifikation

**Für:** Illustration und Grafik (extern) · **Stand:** 2026-11-29 (Vorlagen-System) · **Status:** verbindlich für das Huhn, Entwurf für Umgebung/UI (wird mit dem Leveldesign in M7 konkretisiert)

Diese Spezifikation beschreibt alle Grafiken, die das Spiel braucht, und wie sie geliefert werden müssen, damit sie ohne Nacharbeit ins Spiel passen. Das Spiel erzeugt keine eigenen Grafiken; alles kommt als PNG von euch. Bis dahin stehen schlichte Platzhalter im Projekt.

## 1. Stil

- **Verbindliche Referenz:** das ausgewählte Casual-Cartoon-Huhn. Alle Grafiken – Huhn, Items, Umgebung, Effekte, UI – folgen diesem Stil.
- Weiche Schattierung, glatte, gleichmäßige dunkelbraune Konturen, kräftige, freundliche Farben, große ausdrucksstarke Augen, runde Formen.
- Einheitliche Lichtquelle **oben links**; Glanzlichter oben, Schatten unten rechts.
- Konturstärke im Verhältnis zur Figur gleich halten (beim Huhn auf der 512er-Leinwand ca. 7–9 px).
- Keine Schrift in Grafiken (Texte setzt das Spiel), keine Markenlogos Dritter.

## 2. Allgemeines Lieferformat

| Punkt | Vorgabe |
|---|---|
| Dateiformat | PNG, 32 Bit RGBA, **gerade (nicht vormultiplizierte) Transparenz**, sRGB |
| Hintergrund | transparent, keine Farbsäume/Halos an Kanten (Kanten gegen Transparenz exportieren) |
| Dateinamen | klein, `snake_case`, exakt wie in dieser Spezifikation (der Code findet Bilder über den Namen) |
| Quelldateien | zusätzlich die Ebenen-Quelldatei (PSD, Krita oder Affinity), damit später nachexportiert werden kann |
| Ablage | Huhn-Teile, Items, Frisuren, Masken: `assets/chicken/textures/`; Icons: `apps/web/public/art/icons/` |

## 3. Huhn – Koordinatensystem

**Alle Huhn-Teile und alle Items werden auf derselben Leinwand gezeichnet und exportiert:**

| | Wert |
|---|---|
| Leinwand jedes PNG | **512 × 512 px**, auch wenn das Teil klein ist (transparente Fläche wird automatisch beschnitten) |
| Ursprung | oben links, x nach rechts, y nach unten, Angaben in Pixeln |
| Blickrichtung | **nach rechts** (das Spiel spiegelt für links) |
| Pose | eine gemeinsame **Ruhepose** (stehend, Beine leicht gegrätscht) – jedes Teil genau an seiner Stelle in dieser Pose |
| Fußpunkt | **(256, 488)**: hier steht das Huhn auf dem Boden (Mitte unten der Kollisionsbox) |
| Huhn-Höhe | ca. 380–400 px von Fußsohle bis Kammspitze; nichts über y = 20 und außerhalb von x = 20 … 492 |
| Darstellung im Spiel | Maßstab 0.14 → das Huhn ist im Spiel ca. 56 px hoch; die Vorschau zeigt es bis 2,5× vergrößert |
| Empfehlung | in 2048 × 2048 zeichnen, auf 512 × 512 exportieren |

Weil alle Teile auf derselben Leinwand liegen, braucht es keine Versatz-Angaben: Übereinandergelegt ergibt sich das fertige Huhn. Das Spiel dreht und verschiebt die Teile anschließend um ihre Drehpunkte.

### 3.1 Knochen und Drehpunkte

Die Drehpunkte sind Startwerte; sie werden nach Lieferung in der Asset-Vorschau (`/dev/assets`) passend zur echten Grafik gesetzt.

| Knochen | Eltern | Drehpunkt (x, y) |
|---|---|---|
| `root` | – (Wurzel) | (256, 488) |
| `body` | `root` | (250, 390) |
| `head` | `body` | (300, 250) |
| `tail` | `body` | (210, 300) |
| `legFront` | `root` | (275, 405) |
| `footFront` | `legFront` | (280, 468) |
| `legBack` | `root` | (225, 405) |
| `footBack` | `legBack` | (230, 468) |

`root` bewegt das ganze Huhn (Hüpfen, Neigen); Beine hängen direkt an `root`, damit der Körper wippen kann, ohne die Füße vom Boden zu heben.

### 3.2 Körperteile

Reihenfolge von hinten nach vorne (z = Zeichenreihenfolge; Items fügen sich dazwischen ein).

| Datei | Teil | Knochen | z | Farbmaske | Inhalt |
|---|---|---|---|---|---|
| `leg_back.png` | `legBack` | `legBack` | 12 | – | Hinteres Bein (Oberschenkel bis Knöchel), etwas dunkler. Oberes Ende ragt ca. 25 px unter den Körper. |
| `foot_back.png` | `footBack` | `footBack` | 14 | – | Hinterer Fuß mit Zehen, etwas dunkler. |
| `body.png` | `body` | `body` | 20 | `body_mask.png` | Körper inkl. Kopf (wie Referenz: Kopf und Körper sind eine Form), **ohne Schwanzfedern**. Hinten geschlossene Kontur; der Bereich, den der Schwanz überdeckt, ist ausgemalt. Keine Augen, kein Schnabel, kein Kamm, keine Beine. |
| `tail.png` | `tail` | `tail` | 22 | `tail_mask.png` | Schwanzfedern, hinten links am Körper. Liegt **vor** dem Körper; der Ansatz überdeckt den Körper (ca. 25 px), damit beim Wippen keine Lücke entsteht. Das Huhn hat **keine eigenen Flügel**; der Schwanz übernimmt auch den Flügelschlag-Angriff (kurzes Ausschlagen). |
| `leg_front.png` | `legFront` | `legFront` | 30 | – | Vorderes Bein. Oberes Ende ragt ca. 25 px unter den Körper. |
| `foot_front.png` | `footFront` | `footFront` | 32 | – | Vorderer Fuß mit drei Zehen nach vorne. |
| `eyes.png` | `eyes` | `head` | 50 | – | Beide Augen inkl. Pupillen, Glanzpunkte, ggf. Wangenröte. Kein Körper darunter. |
| `beak.png` | `beak` | `head` | 52 | – | Schnabel (Ober- und Unterschnabel), ggf. Kehllappen. |
| `comb.png` | `comb` | `head` | 54 | – | Standard-Kamm. Wird von Helmen/Hüten und anderen Frisuren ausgeblendet. |

**Gelenk-Überlappung:** Teile, die sich drehen, müssen unter das benachbarte Teil reichen (Beinansatz unter den Körper, Knöchel unter den Fuß, Schwanzansatz auf den Körper), damit bei Bewegung keine Lücken entstehen. Verdeckte Bereiche bitte vollständig ausmalen.

**Augen-Varianten** (gleiche Position wie `eyes.png`):
- `eyes_hit.png` – getroffen (z. B. zugekniffen oder Spiralen)
- `eyes_happy.png` – Jubel (lachende Augen)

### 3.3 Farbmasken für die Federfarbe

Spieler wählen ihre Federfarbe frei. Damit Konturen, Schatten und Glanzlichter erhalten bleiben, wird **nicht** das ganze Bild eingefärbt:

1. Die Federflächen in `body.png` und `tail.png` werden in **neutralen Weiß-/Grautönen** gezeichnet (Schattierung über Helligkeit, keine Farbstiche). Die Referenz ist ein weißes Huhn – genau so.
2. Zu jedem dieser Teile gibt es eine Maske gleichen Namens mit `_mask` (`body_mask.png`, `tail_mask.png`): **reines Weiß (#FFFFFF) überall dort, wo Federn eingefärbt werden sollen**, sonst transparent. Kanten dürfen weich sein (Alphaverlauf).
3. **Nicht** in die Maske: Konturen, Augen, Schnabel, Kamm, Beine, Füße, Glanzlichter, die weiß bleiben sollen.

Das Spiel multipliziert die gewählte Farbe über die Maske; helle Federbereiche werden zur Wunschfarbe, Schattierungen bleiben als dunklere Töne erhalten. Ohne Farbwahl wird die Maske nicht verwendet.

### 3.4 Andockpunkte für Ausrüstung

Items werden an Andockpunkten befestigt und folgen deren Knochen automatisch.

| Andockpunkt | Knochen | Punkt (x, y) | Für |
|---|---|---|---|
| `head` | `head` | (300, 150) | Helme |
| `face` | `head` | (335, 215) | Brillen |
| `neck` | `body` | (330, 300) | (derzeit ungenutzt) |
| `body` | `body` | (250, 330) | (derzeit ungenutzt) |
| `back` | `body` | (170, 260) | (derzeit ungenutzt) |
| `tail` | `tail` | (130, 300) | Einsatz-Bilder der Schwanzfedern (Flamme, aufgefächerter Schweif) |
| `footFront` | `footFront` | (285, 478) | (Beine werden ersetzt, siehe 4.3) |
| `footBack` | `footBack` | (235, 478) | (Beine werden ersetzt, siehe 4.3) |

## 4. Ausrüstung und Frisuren

### 4.0 Prinzip: eine Vorlage pro Ausrüstungsplatz

Es gibt **vier Vorlagen**. Alle Items eines Platzes haben **dieselbe Form, dieselbe Größe und dieselbe Lage** – sie unterscheiden sich nur in Farbe, Muster und Details. Dadurch passt jedes Item ohne Einzelanpassung, und neue Varianten brauchen nur neue PNGs.

| Platz | Vorlage | Prinzip | Vorlagenbild |
|---|---|---|---|
| Kopf | Helm | Haube über dem Oberkopf, verdeckt Kamm und Frisur | [`head.png`](asset-templates/head.png) |
| Schwanz | Schwanzfedern | **ersetzt** die Schwanzfedern komplett | [`tail.png`](asset-templates/tail.png) |
| Beine | Beine | **ersetzt** Füße (und optional Beine) komplett | [`legs.png`](asset-templates/legs.png) |
| Gesicht | Brille | Brille über den Augen | [`glasses.png`](asset-templates/glasses.png) |

Die Vorlagenbilder zeigen das Huhn in der Ruhepose und **farbige Rahmen: Das Item muss vollständig innerhalb seines Rahmens liegen**. Liegt etwas außerhalb, warnt `npm run check:assets`. Wie bisher gilt: volle 512 × 512-Leinwand, Ruhepose, Item genau an der Stelle, an der es am Huhn sitzt.

Gekaufte Ausrüstung muss am Huhn eindeutig erkennbar sein; die Silhouette des Huhns bleibt erhalten.

### 4.1 Kopf – Helm

- Datei: `item_<id>.png`, Rahmen x 205–385, y 55–200, Andockpunkt `head`, z 58 (vor allem).
- Der Helm **verdeckt Kamm und Frisur** (beide werden ausgeblendet) und muss den Oberkopf bis über die Kammwurzel sauber abdecken. Unterkante über den Augen (Augen oben ab y ≈ 181), damit Augen und Mimik sichtbar bleiben.
- Alle Helme haben dieselbe Kappenform wie der Eierschalenhelm, nur anderes Material, andere Farbe, andere Details.

| Item | Name | Wirkung | Dateien |
|---|---|---|---|
| `eggshell_helmet` | Eierschalenhelm | Absorbiert den ersten gegnerischen Treffer im Rennen | `item_eggshell_helmet.png` |
| `sport_helmet` | Sporthelm | Ausdauer +15 % | `item_sport_helmet.png` |

### 4.2 Schwanzfedern

Diese Items **ersetzen** `tail.png` (wie die Beine die Füße): gleicher Knochen, gleicher Drehpunkt (210, 300), gleiche Zeichenreihenfolge, darum wippen sie automatisch richtig mit.

| Datei | Pflicht | Rahmen |
|---|---|---|
| `item_<id>_tail.png` | ja | x 30–245, y 150–405 |
| `item_<id>_tail_mask.png` | optional: weiße Maske für die Federn, die die Spielerfarbe annehmen sollen (Bänder, Metall usw. nicht in die Maske) | wie oben |
| `item_<id>_active.png` | optional: Zusatzbild im Einsatz, frei im Bild (Fächerschweif: ersetzt im Gleiten den Schwanz, mit eigener Maske `item_fan_tail_active_mask.png`) | – |

- Der Ansatz sitzt genau wie beim normalen Schwanz und überdeckt den Körper ca. 25 px.
- Alle Schwanz-Items haben ungefähr Größe und Lage des normalen Schwanzes; der Fächerschweif darf nach oben und hinten größer sein (bis zum Rahmen).
- Einsatz-Bilder: Fächerschweif → weit aufgefächert, **ersetzt während des Gleitens** den Schwanz (wie der normale Schwanz innerhalb des Rahmens, mit eigener Maske); Raketenschweif → Flamme hinter der Düse, sichtbar **beim Springen**.

| Item | Name | Wirkung | Aussehen | Dateien |
|---|---|---|---|---|
| `sport_tail` | Sportschweif | Ausdauer +20 % | Schwanzfedern mit Schweißband oder Sport-Streifen | `item_sport_tail_tail.png` (+ optional `_tail_mask`) |
| `fan_tail` | Fächerschweif | Leertaste im Fall halten: Schwanzfedern auffächern und langsam gleiten | breiter Fächer aus langen Federn (wie ein Pfau/Fasan, nur kleiner) | `item_fan_tail_tail.png` (+ optional `_tail_mask`), optional `item_fan_tail_active.png` |
| `rocket_tail` | Raketenschweif | Ein zusätzlicher Luftsprung je Bodenberührung | Schwanz mit kleiner Raketendüse am Ende | `item_rocket_tail_tail.png` (+ optional `_tail_mask`), optional `item_rocket_tail_active.png` |

### 4.3 Beine

Statt etwas über die Füße zu legen, **ersetzen** diese Items die Bein-PNGs. Das Spiel tauscht die Bilder aus; Knochen, Drehpunkte und Zeichenreihenfolge bleiben die des Huhns, darum passt jede Variante automatisch.

| Datei | ersetzt | Pflicht | Rahmen |
|---|---|---|---|
| `item_<id>_foot_front.png` | `foot_front.png` | ja | x 248–352, y 400–492 |
| `item_<id>_foot_back.png` | `foot_back.png` | ja | x 196–292, y 400–492 |
| `item_<id>_leg_front.png` | `leg_front.png` | optional (nur wenn sich das Bein ändert, z. B. Stiefelschaft, Stulpen) | x 250–306, y 390–480 |
| `item_<id>_leg_back.png` | `leg_back.png` | optional | x 198–256, y 390–480 |

- Der Fuß wird **mit Schuh** gezeichnet, also Fuß und Schuh zusammen in einem Bild. Zehen, die aus Sandalen herausschauen, gehören mit ins Bild.
- Gelenke bleiben, wo sie sind: Knöchel bei (280, 468) vorne bzw. (230, 468) hinten, Sohle auf y = 487. Ein Stiefelschaft gehört in das Bein-Bild, nicht ins Fuß-Bild, damit er beim Laufen nicht abknickt.
- Hinterer Fuß und hinteres Bein etwas dunkler als vorne (wie beim Huhn).

| Item | Name | Wirkung | Dateien |
|---|---|---|---|
| `turbo_shoes` | Turbo-Treter | Geschwindigkeit +15 % | `item_turbo_shoes_foot_front.png`, `item_turbo_shoes_foot_back.png` (+ optional `_leg_front`, `_leg_back`) |
| `mountain_boots` | Bergsteiger-Stiefel | Sprunghöhe +15 % | `item_mountain_boots_foot_front.png`, `item_mountain_boots_foot_back.png` (+ optional `_leg_front`, `_leg_back`) |
| `bunny_slippers` | Hasen-Hausschuhe | Geschwindigkeit +8 %, Sprunghöhe +8 % | `item_bunny_slippers_foot_front.png`, `item_bunny_slippers_foot_back.png` (+ optional `_leg_front`, `_leg_back`) |
| `suction_shoes` | Saugnapf-Schuhe | Kein Rutschen auf Eis | `item_suction_shoes_foot_front.png`, `item_suction_shoes_foot_back.png` (+ optional `_leg_front`, `_leg_back`) |

**Nur geschlossene Schuhe**, die den ganzen Fuß samt Zehen verdecken. Offene Schuhe (Sandalen, Krallen) wirken an den dünnen Hühnerzehen gequetscht oder schwebend.

- **Hasen-Hausschuhe:** flauschige Plüsch-Hausschuhe mit Hasengesicht und Ohren. Die Ohren dürfen nach oben ragen, aber nur innerhalb des Rahmens.
- **Saugnapf-Schuhe:** geschlossene Schuhe mit roten Pümpel-Saugnäpfen unter der Sohle. Die Sohle mit den Saugnäpfen steht auf y = 487.

Turbo-Treter und Bergstiefel sind übergangsweise aus den früher gelieferten Schuhen und Füßen zusammengesetzt und passen so.

### 4.4 Gesicht – Brille

- Datei: `item_<id>.png`, Rahmen x 262–398, y 172–252, Andockpunkt `face`, z 56.
- Alle Brillen haben dieselbe Gestellform und Größe wie die Rennbrille; Unterschiede kommen über Glasfarbe, Gestellfarbe und Details.
- Gläser durchsichtig oder getönt zeichnen, damit die Augen sichtbar bleiben. (Die Rennbrille verdeckt die Augen derzeit ganz; das ist im Projekt als Ausnahme so eingestellt.)

| Item | Name | Wirkung | Dateien |
|---|---|---|---|
| `racing_glasses` | Rennbrille | Geschwindigkeit +10 % | `item_racing_glasses.png` |
| `sport_glasses` | Sportbrille | Ausdauer +10 % | `item_sport_glasses.png` |
| `lucky_glasses` | Glücksbrille | Sprunghöhe +10 % | `item_lucky_glasses.png` |

### 4.5 Frisuren (gratis, Editor)

Frisuren werden unter Helmen ausgeblendet. Kostenlose Accessoires (Hut, Brille, Fliege …) gibt es nicht mehr.

| Frisur | Name | Datei | Blendet aus |
|---|---|---|---|
| `comb` | Klassischer Kamm | – (keine eigene Grafik) | – |
| `mohawk` | Irokese | `hair_mohawk.png` | comb |
| `curls` | Locken | `hair_curls.png` | comb |
| `swoop` | Tolle | `hair_swoop.png` | comb |
| `bald` | Glatze | – (keine eigene Grafik) | comb |

Neue Items: im Spiel-Katalog anlegen, in `assets/chicken/equipment.json` mit der Vorlage des Platzes eintragen (z. B. `{"template": "back"}`) und die PNGs nach obiger Benennung liefern. Mehr ist nicht nötig.

## 5. Animationen

Animationen entstehen im Spiel aus Drehung, Verschiebung und Skalierung der Teile (keine Einzelbilder nötig). Die Teile müssen deshalb bei folgenden Bewegungsumfängen gut aussehen:

| Teil | Bewegungsumfang |
|---|---|
| Beine | ±35° um die Hüfte |
| Füße | ±15° um den Knöchel |
| Kopf (Augen, Schnabel, Kamm) | ±6° |
| Schwanz | −10° … +40° um den Ansatz (40° beim Flügelschlag-Angriff), im Gleiten 8 % gestreckt |
| ganzes Huhn | ±25° Neigung, bis 45 px Hüpfen, Stauchen/Strecken ±10 % |

| Animation | Dauer | Schleife | Beschreibung |
|---|---|---|---|
| `idle` | 1.6 s | ja | Stehen: ruhiges Atmen, leichtes Kopfnicken, Schwanz wippt |
| `run` | 0.4 s | ja | Laufen: Beine im Wechsel ±30°, Körper wippt, Schwanz schwingt; Tempo folgt der Laufgeschwindigkeit |
| `jump` | 0.3 s | nein | Absprung: Körper streckt sich, Beine angezogen, Schwanz nach oben (einmalig) |
| `fall` | 0.3 s | ja | Fallen: Schwanz flattert, Beine hängen |
| `glide` | 0.8 s | ja | Gleiten (Fächerschweif): Schweif aufgefächert |
| `hit` | 0.5 s | nein | Getroffen: Huhn kippt nach hinten, Augen wechseln zu `eyes_hit` (einmalig) |
| `celebrate` | 0.8 s | ja | Jubeln im Ziel: Hüpfen, Schwanz wedelt, Augen `eyes_happy` |

Feinabstimmung (Timing, Winkel) erfolgt in `assets/chicken/animations.json` und wird in der Asset-Vorschau geprüft.

## 6. Weitere Grafiken

### 6.1 Maßstab der Spielwelt

1 Pixel der Leveldaten = 1 Weltpixel. Kollisionsbox des Huhns: 28 × 36 px, normale Sprunghöhe 100 px, Huhn sichtbar ca. 56 px hoch. Kollision und Grafik sind getrennt: Plattform-Grafiken müssen zu den Kollisionsrechtecken der Level passen, dürfen aber leicht überstehen (Gras, Kanten). Nichts darf begehbar aussehen, was nicht begehbar ist.

### 6.2 Umgebung je Welt

Kacheln, Plattformen, Hindernisse, Hintergründe, Deko und Übergänge der Strecke: siehe **[LEVEL_ART_SPEC.md](LEVEL_ART_SPEC.md)**.

### 6.3 Spezialitems (Icons für Shop und Renn-HUD)

128 × 128 px, quadratisch, gut erkennbar auch bei 32 px.

| Datei | Item | Wirkung |
|---|---|---|
| `icon_nitro.png` | Hühner-Nitro | 3 s +30 % Laufgeschwindigkeit |
| `icon_corn.png` | Power-Mais | Ausdauer vollständig auffüllen |
| `icon_bubble.png` | Schutzblase | 5 s Schutz gegen gegnerische Treffer |
| `icon_angel_feather.png` | Engelsfeder | Ein zusätzlicher Luftsprung |
| `icon_parachute.png` | Mini-Fallschirm | Bis 3 s reduzierte Fallgeschwindigkeit |
| `icon_egg.png` | Eiergranate | Vorwärts geworfenes Ei, Rückstoß bei Treffer |
| `icon_banana.png` | Bananenschale | Hinter dem Huhn platziert, erstes Opfer rutscht aus |
| `icon_cluck_bomb.png` | Gackerbombe | Rückstoß im Nahbereich |
| `icon_freeze.png` | Schockfroster | Getroffenes Huhn 2 s auf 70 % Bewegungsgeschwindigkeit |
| `icon_feather_storm.png` | Federsturm | 1,5 s Federn am Bildrand |
| `icon_power_flap.png` | Hühnerfaust | Verstärkter Flügelschlag |
| `icon_shield.png` | Anti-Gacker-Schild | Absorbiert den nächsten Angriff, max. 8 s aktiv |
| `icon_rubber_rope.png` | Gummiseil | Zieht das nächste sichtbare Huhn vor dir kurz zurück |

### 6.4 Ausrüstungs-Icons für den Shop

128 × 128 px:

| Datei | Item |
|---|---|
| `icon_eggshell_helmet.png` | Eierschalenhelm |
| `icon_sport_helmet.png` | Sporthelm |
| `icon_sport_tail.png` | Sportschweif |
| `icon_fan_tail.png` | Fächerschweif |
| `icon_rocket_tail.png` | Raketenschweif |
| `icon_turbo_shoes.png` | Turbo-Treter |
| `icon_mountain_boots.png` | Bergsteiger-Stiefel |
| `icon_bunny_slippers.png` | Hasen-Hausschuhe |
| `icon_suction_shoes.png` | Saugnapf-Schuhe |
| `icon_racing_glasses.png` | Rennbrille |
| `icon_sport_glasses.png` | Sportbrille |
| `icon_lucky_glasses.png` | Glücksbrille |

Ablage aller Icons: `apps/web/public/art/icons/`.

### 6.5 Effekte und Partikel

Einzelne PNGs oder kurze Sprite-Sheets (gleich große Frames nebeneinander, Frame-Anzahl im Dateinamen, z. B. `fx_dust_6f.png`):

`fx_dust` (Landung/Absprung), `fx_sparkle`, `fx_star`, `fx_egg` (Wurf-Ei, ca. 16 px), `fx_egg_splat`, `fx_banana_peel` (am Boden, ca. 24 × 10 px), `fx_bubble` (Schutzblase um das Huhn, ca. 90 px), `fx_shield`, `fx_freeze`, `fx_feather` (Federsturm, einzelne Federn), `fx_nitro_flame`, `fx_explosion` (Gackerbombe), `fx_parachute` (über dem Huhn), `fx_rope`, `fx_speedlines`.

Die 15 Einzelbilder liegen in `apps/web/public/art/fx/`. Ihre PNG-Auflösung ist doppelt so groß wie die vorgesehene Darstellungsgröße. `fx_rope.png` ist horizontal kachelbar. Schutzblase, Schild und Frost-Aura werden über dem Huhn gezeichnet und haben eine transparente Mitte.

### 6.6 UI

Coin-Icon (`ui_coin.png`, 64 px), Buttons und Panels als 9-Slice-PNGs (Ecken unverzerrbar, Ränder kachelbar, Ränder in px angeben), Ausdauerbalken (Rahmen + Füllung), Platzierungs-Badge, Countdown-Ziffern 3-2-1 und „LOS!“ als Grafik, Siegerpodest, Rahmen für die Sammelkarte (M8).

Die PNGs liegen in `apps/web/public/art/ui/`. Die folgenden Maße sind PNG-Pixel.

| Dateien | Exportmaß | Verwendung |
|---|---:|---|
| `ui_coin.png` | 64 × 64 | Coin-Icon |
| `ui_button.png`, `ui_button_pressed.png` | je 128 × 56 | 9-Slice mit 18 px Rand an allen Seiten |
| `ui_panel.png` | 128 × 96 | 9-Slice mit 20 px Rand an allen Seiten |
| `ui_stamina_frame.png`, `ui_stamina_fill.png` | 256 × 32, 240 × 16 | Füllung bei (8, 8) hinter dem Rahmen platzieren und in der Breite beschneiden |
| `ui_place_badge.png` | 128 × 96 | Platzierungszahl mittig darüber setzen |
| `ui_countdown_3.png`, `ui_countdown_2.png`, `ui_countdown_1.png`, `ui_countdown_go.png` | je 192 × 192 für Ziffern, 384 × 192 für „LOS!“ | Countdown in der Rennanzeige |
| `ui_podium.png` | 512 × 256 | Figuren auf den drei Stufen platzieren, Platz 1 in der Mitte |
| `ui_card_frame.png` | 360 × 504 | Vordergrundrahmen mit transparenter Öffnung für das Kartenmotiv |

## 7. Arbeitsablauf bei Lieferung

1. PNGs nach `assets/chicken/textures/` legen (Dateinamen exakt wie oben). Bestehende Platzhalter werden einfach überschrieben.
2. `npm run check:assets` – meldet fehlende oder falsch benannte Dateien, Fehler in den JSON-Dateien und Items außerhalb ihres Vorlagen-Rahmens.
3. `npm run assets:build` – packt alles in den Texturatlas fürs Spiel.
4. Im Browser `/dev/assets` öffnen (ein ausgewähltes Item zeigt seinen Vorlagen-Rahmen blau): Items kombinieren, Animationen abspielen/verlangsamen, Drehpunkte, Andockpunkte, Versatz, Drehung, Skalierung und Zeichenreihenfolge anpassen, Kollisionsbox prüfen, Federfarben testen. Einzelne PNGs lassen sich dort auch ohne Build zur Vorschau austauschen.
5. „Alle 3 exportieren“ und die JSON-Dateien nach `assets/chicken/` übernehmen, committen.
6. Nach Änderungen an Vorlagen oder am Huhn: `npm run assets:guides` erzeugt die Vorlagenbilder in `docs/asset-templates/` neu.

## 8. Checkliste Huhn (32 Pflicht-Dateien)

Neu bzw. neu zu zeichnen: `body.png` und `body_mask.png` **ohne Schwanz**, dazu `tail.png` und `tail_mask.png` (bis dahin steckt der Schwanz noch im Körperbild).

- [ ] `beak.png`
- [ ] `body.png`
- [ ] `body_mask.png`
- [ ] `comb.png`
- [ ] `eyes.png`
- [ ] `eyes_happy.png`
- [ ] `eyes_hit.png`
- [ ] `foot_back.png`
- [ ] `foot_front.png`
- [ ] `hair_curls.png`
- [ ] `hair_mohawk.png`
- [ ] `hair_swoop.png`
- [ ] `item_eggshell_helmet.png`
- [ ] `item_fan_tail_tail.png`
- [ ] `item_bunny_slippers_foot_back.png`
- [ ] `item_bunny_slippers_foot_front.png`
- [ ] `item_suction_shoes_foot_back.png`
- [ ] `item_suction_shoes_foot_front.png`
- [ ] `item_lucky_glasses.png`
- [ ] `item_mountain_boots_foot_back.png`
- [ ] `item_mountain_boots_foot_front.png`
- [ ] `item_racing_glasses.png`
- [ ] `item_rocket_tail_tail.png`
- [ ] `item_sport_glasses.png`
- [ ] `item_sport_helmet.png`
- [ ] `item_sport_tail_tail.png`
- [ ] `item_turbo_shoes_foot_back.png`
- [ ] `item_turbo_shoes_foot_front.png`
- [ ] `leg_back.png`
- [ ] `leg_front.png`
- [ ] `tail.png`
- [ ] `tail_mask.png`

**Optional** (14):

- [ ] `item_fan_tail_active.png`
- [ ] `item_fan_tail_tail_mask.png`
- [ ] `item_bunny_slippers_leg_back.png`
- [ ] `item_bunny_slippers_leg_front.png`
- [ ] `item_suction_shoes_leg_back.png`
- [ ] `item_suction_shoes_leg_front.png`
- [ ] `item_mountain_boots_leg_back.png`
- [ ] `item_mountain_boots_leg_front.png`
- [ ] `item_rocket_tail_active.png`
- [ ] `item_rocket_tail_tail_mask.png`
- [ ] `item_sport_tail_active.png`
- [ ] `item_sport_tail_tail_mask.png`
- [ ] `item_turbo_shoes_leg_back.png`
- [ ] `item_turbo_shoes_leg_front.png`
