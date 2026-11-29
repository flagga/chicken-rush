# Chicken Rush – Asset-Spezifikation

**Für:** Illustration und Grafik (extern) · **Stand:** 2026-11-29 · **Status:** verbindlich für das Huhn, Entwurf für Umgebung/UI (wird mit dem Leveldesign in M7 konkretisiert)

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
| Ablage | Huhn-Teile, Items, Frisuren, Kosmetik, Masken: `assets/chicken/textures/` |

## 3. Huhn – Koordinatensystem

**Alle Huhn-Teile und alle Items werden auf derselben Leinwand gezeichnet und exportiert:**

| | Wert |
|---|---|
| Leinwand jedes PNG | **512 × 512 px**, auch wenn das Teil klein ist (transparente Fläche wird automatisch beschnitten) |
| Ursprung | oben links, x nach rechts, y nach unten, Angaben in Pixeln |
| Blickrichtung | **nach rechts** (das Spiel spiegelt für links) |
| Pose | eine gemeinsame **Ruhepose** (stehend, Flügel angelegt, Beine leicht gegrätscht) – jedes Teil genau an seiner Stelle in dieser Pose |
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
| `wingFront` | `body` | (235, 300) |
| `wingBack` | `body` | (275, 290) |
| `legFront` | `root` | (275, 405) |
| `footFront` | `legFront` | (280, 468) |
| `legBack` | `root` | (225, 405) |
| `footBack` | `legBack` | (230, 468) |

`root` bewegt das ganze Huhn (Hüpfen, Neigen); Beine hängen direkt an `root`, damit der Körper wippen kann, ohne die Füße vom Boden zu heben.

### 3.2 Körperteile

Reihenfolge von hinten nach vorne (z = Zeichenreihenfolge; Items fügen sich dazwischen ein).

| Datei | Teil | Knochen | z | Farbmaske | Inhalt |
|---|---|---|---|---|---|
| `wing_back.png` | `wingBack` | `wingBack` | 10 | `wing_back_mask.png` | Hinterer Flügel (weiter weg, etwas dunkler/kleiner). Flügelansatz reicht ca. 25 px unter den Körper. |
| `leg_back.png` | `legBack` | `legBack` | 12 | – | Hinteres Bein (Oberschenkel bis Knöchel), etwas dunkler. Oberes Ende ragt ca. 25 px unter den Körper. |
| `foot_back.png` | `footBack` | `footBack` | 14 | – | Hinterer Fuß mit Zehen, etwas dunkler. |
| `body.png` | `body` | `body` | 20 | `body_mask.png` | Körper inkl. Kopf und Schwanzfedern (wie Referenz: Kopf und Körper sind eine Form). Keine Augen, kein Schnabel, kein Kamm, keine Flügel, keine Beine. |
| `leg_front.png` | `legFront` | `legFront` | 30 | – | Vorderes Bein. Oberes Ende ragt ca. 25 px unter den Körper. |
| `foot_front.png` | `footFront` | `footFront` | 32 | – | Vorderer Fuß mit drei Zehen nach vorne. |
| `wing_front.png` | `wingFront` | `wingFront` | 40 | `wing_front_mask.png` | Vorderer Flügel. Muss bei Drehungen von −95° bis +20° um den Schulterpunkt gut aussehen. |
| `eyes.png` | `eyes` | `head` | 50 | – | Beide Augen inkl. Pupillen, Glanzpunkte, ggf. Wangenröte. Kein Körper darunter. |
| `beak.png` | `beak` | `head` | 52 | – | Schnabel (Ober- und Unterschnabel), ggf. Kehllappen. |
| `comb.png` | `comb` | `head` | 54 | – | Standard-Kamm. Wird von Helmen/Hüten und anderen Frisuren ausgeblendet. |

**Gelenk-Überlappung:** Teile, die sich drehen, müssen unter das benachbarte Teil reichen (Flügelansatz unter den Körper, Beinansatz unter den Körper, Knöchel unter den Fuß), damit bei Bewegung keine Lücken entstehen. Verdeckte Bereiche bitte vollständig ausmalen.

**Augen-Varianten** (gleiche Position wie `eyes.png`):
- `eyes_hit.png` – getroffen (z. B. zugekniffen oder Spiralen)
- `eyes_happy.png` – Jubel (lachende Augen)

### 3.3 Farbmasken für die Federfarbe

Spieler wählen ihre Federfarbe frei. Damit Konturen, Schatten und Glanzlichter erhalten bleiben, wird **nicht** das ganze Bild eingefärbt:

1. Die Federflächen in `body.png`, `wing_front.png` und `wing_back.png` werden in **neutralen Weiß-/Grautönen** gezeichnet (Schattierung über Helligkeit, keine Farbstiche). Die Referenz ist ein weißes Huhn – genau so.
2. Zu jedem dieser Teile gibt es eine Maske gleichen Namens mit `_mask` (`body_mask.png`, `wing_front_mask.png`, `wing_back_mask.png`): **reines Weiß (#FFFFFF) überall dort, wo Federn eingefärbt werden sollen**, sonst transparent. Kanten dürfen weich sein (Alphaverlauf).
3. **Nicht** in die Maske: Konturen, Augen, Schnabel, Kamm, Beine, Füße, Glanzlichter, die weiß bleiben sollen.

Das Spiel multipliziert die gewählte Farbe über die Maske; helle Federbereiche werden zur Wunschfarbe, Schattierungen bleiben als dunklere Töne erhalten. Ohne Farbwahl wird die Maske nicht verwendet.

### 3.4 Andockpunkte für Ausrüstung

Items werden an Andockpunkten befestigt und folgen deren Knochen automatisch (z. B. Schuhe den Füßen).

| Andockpunkt | Knochen | Punkt (x, y) | Für |
|---|---|---|---|
| `head` | `head` | (300, 150) | Hüte, Helme, Kopfhörer, Stirnband, Feder |
| `face` | `head` | (335, 215) | Brillen, Monokel |
| `neck` | `body` | (330, 300) | Fliege, Schal, Ketten |
| `body` | `body` | (250, 330) | Trikots, Westen, Shirts |
| `back` | `body` | (170, 260) | Cape, Rucksack, Jetpack |
| `wingFront` | `wingFront` | (205, 320) | Flügel-Items (vorne) |
| `wingBack` | `wingBack` | (255, 305) | Flügel-Items (hinten) |
| `footFront` | `footFront` | (285, 478) | Schuh vorne |
| `footBack` | `footBack` | (235, 478) | Schuh hinten |

## 4. Ausrüstung, Frisuren, Kosmetik

Jedes Item wird **auf derselben 512 × 512-Leinwand in der Ruhepose** gezeichnet, genau dort, wo es am Huhn sitzt (Schuh über dem Fuß, Helm auf dem Kopf …). Gekaufte Ausrüstung muss am Huhn eindeutig erkennbar sein; die Silhouette des Huhns soll erhalten bleiben (keine Items, die den Körper komplett verdecken).

- **Zweiteilige Items** (Schuhe, Gleitflügel) haben eine vordere und eine hintere Datei, die jeweils am vorderen bzw. hinteren Fuß/Flügel sitzen.
- **„Blendet aus“**: `comb` = Standardkamm, `hair` = jede Frisur. Diese Bereiche werden unter dem Item ausgeblendet – das Item muss die Stelle selbst sauber abdecken.
- Funktionale Ausrüstung hat Vorrang vor Kosmetik in derselben Zone (z. B. Rennbrille vor Sonnenbrille); Kosmetik wird dann automatisch ausgeblendet.

### 4.1 Funktionale Ausrüstung (Shop)

| Item | Name – Wirkung | Dateien → Andockpunkt (z) | Blendet aus |
|---|---|---|---|
| `turbo_shoes` | Turbo-Treter – Geschwindigkeit +15 % | `item_turbo_shoes_front.png` → `footFront` (z 34), `item_turbo_shoes_back.png` → `footBack` (z 15) | – |
| `mountain_boots` | Bergsteiger-Stiefel – Sprunghöhe +15 % | `item_mountain_boots_front.png` → `footFront` (z 34), `item_mountain_boots_back.png` → `footBack` (z 15) | – |
| `flip_flops` | Flip-Flops – Geschwindigkeit +8 %, Sprunghöhe +8 % | `item_flip_flops_front.png` → `footFront` (z 34), `item_flip_flops_back.png` → `footBack` (z 15) | – |
| `ice_claws` | Magnet-Krallen – Kein Rutschen auf Eis | `item_ice_claws_front.png` → `footFront` (z 34), `item_ice_claws_back.png` → `footBack` (z 15) | – |
| `sports_jersey` | Sporttrikot – Ausdauer +20 % | `item_sports_jersey.png` → `body` (z 24) | – |
| `aero_wings` | Gleitflügel – Leertaste im Fall halten: langsam gleiten | `item_aero_wings_front.png` → `wingFront` (z 42), `item_aero_wings_back.png` → `wingBack` (z 11) | – |
| `double_wings` | Superhelden-Cape – Ein zusätzlicher Luftsprung je Bodenberührung | `item_double_wings.png` → `back` (z 6) | – |
| `eggshell_helmet` | Eierschalenhelm – Absorbiert den ersten gegnerischen Treffer im Rennen | `item_eggshell_helmet.png` → `head` (z 58) | comb, hair |
| `headphones` | Motivationskopfhörer – Ausdauer +15 % | `item_headphones.png` → `head` (z 57) | – |
| `racing_glasses` | Rennbrille – Geschwindigkeit +10 % | `item_racing_glasses.png` → `face` (z 56) | – |
| `sweatband` | Schweißband – Ausdauer +10 % | `item_sweatband.png` → `head` (z 56) | – |
| `lucky_feather` | Glücksfeder – Sprunghöhe +10 % | `item_lucky_feather.png` → `head` (z 55) | – |

### 4.2 Frisuren (gratis, Editor)

| Frisur | Name | Dateien → Andockpunkt (z) | Blendet aus |
|---|---|---|---|
| `comb` | Klassischer Kamm | – (keine eigene Grafik) | – |
| `mohawk` | Irokese | `hair_mohawk.png` → `head` (z 54) | comb |
| `curls` | Locken | `hair_curls.png` → `head` (z 54) | comb |
| `swoop` | Tolle | `hair_swoop.png` → `head` (z 54) | comb |
| `bald` | Glatze | – (keine eigene Grafik) | comb |

### 4.3 Kosmetische Accessoires (gratis, Editor, max. 2 gleichzeitig)

| Accessoire | Name | Dateien → Andockpunkt (z) | Blendet aus |
|---|---|---|---|
| `bow_tie` | Fliege | `cosmetic_bow_tie.png` → `neck` (z 45) | – |
| `scarf` | Schal | `cosmetic_scarf.png` → `neck` (z 44) | – |
| `monocle` | Monokel | `cosmetic_monocle.png` → `face` (z 55) | – |
| `sunglasses` | Sonnenbrille | `cosmetic_sunglasses.png` → `face` (z 55) | – |
| `flower` | Blume | `cosmetic_flower.png` → `head` (z 55) | – |
| `party_hat` | Partyhut | `cosmetic_party_hat.png` → `head` (z 57) | comb, hair |

Neue Items: Datei nach obiger Regel benennen (`item_<id>.png`, `cosmetic_<id>.png`, `hair_<id>.png`), in `assets/chicken/equipment.json` eintragen; die Zuordnung prüft `npm run check:assets`.

## 5. Animationen

Animationen entstehen im Spiel aus Drehung, Verschiebung und Skalierung der Teile (keine Einzelbilder nötig). Die Teile müssen deshalb bei folgenden Bewegungsumfängen gut aussehen:

| Teil | Bewegungsumfang |
|---|---|
| Flügel | −95° … +20° um den Schulterpunkt |
| Beine | ±35° um die Hüfte |
| Füße | ±15° um den Knöchel |
| Kopf (Augen, Schnabel, Kamm) | ±6° |
| ganzes Huhn | ±25° Neigung, bis 45 px Hüpfen, Stauchen/Strecken ±10 % |

| Animation | Dauer | Schleife | Beschreibung |
|---|---|---|---|
| `idle` | 1.6 s | ja | Stehen: ruhiges Atmen, leichtes Kopfnicken, Flügel wippen |
| `run` | 0.4 s | ja | Laufen: Beine im Wechsel ±30°, Körper wippt, Flügel schwingen; Tempo folgt der Laufgeschwindigkeit |
| `jump` | 0.3 s | nein | Absprung: Körper streckt sich, Beine angezogen, Flügel nach oben (einmalig) |
| `fall` | 0.3 s | ja | Fallen: Flügel flattern schnell, Beine hängen |
| `glide` | 0.8 s | ja | Gleiten (Gleitflügel): Flügel weit ausgebreitet |
| `hit` | 0.5 s | nein | Getroffen: Huhn kippt nach hinten, Augen wechseln zu `eyes_hit` (einmalig) |
| `celebrate` | 0.8 s | ja | Jubeln im Ziel: Hüpfen, Flügel nach oben, Augen `eyes_happy` |

Feinabstimmung (Timing, Winkel) erfolgt in `assets/chicken/animations.json` und wird in der Asset-Vorschau geprüft.

## 6. Weitere Grafiken (Entwurf, wird mit M7 konkretisiert)

### 6.1 Maßstab der Spielwelt

1 Pixel der Leveldaten = 1 Weltpixel. Kollisionsbox des Huhns: 28 × 36 px, normale Sprunghöhe 100 px, Huhn sichtbar ca. 56 px hoch. Kollision und Grafik sind getrennt: Plattform-Grafiken müssen zu den Kollisionsrechtecken der Level passen, dürfen aber leicht überstehen (Gras, Kanten). Nichts darf begehbar aussehen, was nicht begehbar ist.

### 6.2 Umgebung je Welt

Welten in Reihenfolge: Büro-Prolog (Cyberhouse), Hühnerstall, Aquarium, Weltall, Freistadt (Altstadt, Stadtmauer, Linzertor, Dächer), Superhelden-Comicstadt, Hühnerstall-Finale.

| Asset | Vorgabe |
|---|---|
| Plattformen | dreiteilig je Welt: `platform_<welt>_left/mid/right.png`, Höhe 32 oder 48 px, Mittelstück nahtlos kachelbar (64 px breit) |
| Einweg-Plattformen | `plank_<welt>_left/mid/right.png`, Höhe 16 px |
| Bewegliche Plattform | `moving_<welt>.png`, 120 × 16 px (Standard) |
| Hindernisse | `hazard_spikes_<welt>.png` (40 × 16 Trefferbereich), `hazard_saw.png` (30 × 30), Wasser/Laser je Welt |
| Böden/Wände | kachelbar 64 × 64 px je Welt |
| Checkpoint | `checkpoint_flag_idle.png` / `checkpoint_flag_active.png`, ca. 40 × 120 px |
| Ziel | `finish_gate.png`, ca. 80 × 160 px |
| Hintergründe | je Welt 3 Parallax-Ebenen `bg_<welt>_far/mid/near.png`, 1920 × 1080 px, **horizontal nahtlos kachelbar** |
| Deko-Props | frei (Bürogegenstände, Heuballen, Fische, Planeten, Häuser …), transparente PNGs in Spielgröße |
| Übergänge | Übergangsmotive zwischen den Welten laut GAME_DESIGN §8 (z. B. Blasentunnel Aquarium → Weltall) |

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
| `icon_turbo_shoes.png` | Turbo-Treter |
| `icon_mountain_boots.png` | Bergsteiger-Stiefel |
| `icon_flip_flops.png` | Flip-Flops |
| `icon_ice_claws.png` | Magnet-Krallen |
| `icon_sports_jersey.png` | Sporttrikot |
| `icon_aero_wings.png` | Gleitflügel |
| `icon_double_wings.png` | Superhelden-Cape |
| `icon_eggshell_helmet.png` | Eierschalenhelm |
| `icon_headphones.png` | Motivationskopfhörer |
| `icon_racing_glasses.png` | Rennbrille |
| `icon_sweatband.png` | Schweißband |
| `icon_lucky_feather.png` | Glücksfeder |

### 6.5 Effekte und Partikel

Einzelne PNGs oder kurze Sprite-Sheets (gleich große Frames nebeneinander, Frame-Anzahl im Dateinamen, z. B. `fx_dust_6f.png`):

`fx_dust` (Landung/Absprung), `fx_sparkle`, `fx_star`, `fx_egg` (Wurf-Ei, ca. 16 px), `fx_egg_splat`, `fx_banana_peel` (am Boden, ca. 24 × 10 px), `fx_bubble` (Schutzblase um das Huhn, ca. 90 px), `fx_shield`, `fx_freeze`, `fx_feather` (Federsturm, einzelne Federn), `fx_nitro_flame`, `fx_explosion` (Gackerbombe), `fx_parachute` (über dem Huhn), `fx_rope`, `fx_speedlines`.

### 6.6 UI

Coin-Icon (`ui_coin.png`, 64 px), Buttons und Panels als 9-Slice-PNGs (Ecken unverzerrbar, Ränder kachelbar, Ränder in px angeben), Ausdauerbalken (Rahmen + Füllung), Platzierungs-Badge, Countdown-Ziffern 3-2-1 und „LOS!“ als Grafik, Siegerpodest, Rahmen für die Sammelkarte (M8).

## 7. Arbeitsablauf bei Lieferung

1. PNGs nach `assets/chicken/textures/` legen (Dateinamen exakt wie oben). Bestehende Platzhalter werden einfach überschrieben.
2. `npm run check:assets` – meldet fehlende oder falsch benannte Dateien und Fehler in den JSON-Dateien.
3. `npm run assets:build` – packt alles in den Texturatlas fürs Spiel.
4. Im Browser `/dev/assets` öffnen: Items kombinieren, Animationen abspielen/verlangsamen, Drehpunkte, Andockpunkte, Versatz, Drehung, Skalierung und Zeichenreihenfolge anpassen, Kollisionsbox prüfen, Federfarben testen. Einzelne PNGs lassen sich dort auch ohne Build zur Vorschau austauschen.
5. „Alle 3 exportieren“ und die JSON-Dateien nach `assets/chicken/` übernehmen, committen.

## 8. Checkliste Huhn (41 Dateien)

- [ ] `beak.png`
- [ ] `body.png`
- [ ] `body_mask.png`
- [ ] `comb.png`
- [ ] `cosmetic_bow_tie.png`
- [ ] `cosmetic_flower.png`
- [ ] `cosmetic_monocle.png`
- [ ] `cosmetic_party_hat.png`
- [ ] `cosmetic_scarf.png`
- [ ] `cosmetic_sunglasses.png`
- [ ] `eyes.png`
- [ ] `eyes_happy.png`
- [ ] `eyes_hit.png`
- [ ] `foot_back.png`
- [ ] `foot_front.png`
- [ ] `hair_curls.png`
- [ ] `hair_mohawk.png`
- [ ] `hair_swoop.png`
- [ ] `item_aero_wings_back.png`
- [ ] `item_aero_wings_front.png`
- [ ] `item_double_wings.png`
- [ ] `item_eggshell_helmet.png`
- [ ] `item_flip_flops_back.png`
- [ ] `item_flip_flops_front.png`
- [ ] `item_headphones.png`
- [ ] `item_ice_claws_back.png`
- [ ] `item_ice_claws_front.png`
- [ ] `item_lucky_feather.png`
- [ ] `item_mountain_boots_back.png`
- [ ] `item_mountain_boots_front.png`
- [ ] `item_racing_glasses.png`
- [ ] `item_sports_jersey.png`
- [ ] `item_sweatband.png`
- [ ] `item_turbo_shoes_back.png`
- [ ] `item_turbo_shoes_front.png`
- [ ] `leg_back.png`
- [ ] `leg_front.png`
- [ ] `wing_back.png`
- [ ] `wing_back_mask.png`
- [ ] `wing_front.png`
- [ ] `wing_front_mask.png`
