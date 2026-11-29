# Chicken Rush – Grafik-Spezifikation Strecke

**Für:** Illustration und Grafik (extern) · **Stand:** 2026-11-29 · Ergänzt [ASSET_SPEC.md](ASSET_SPEC.md) (Huhn, Items, Icons, Effekte, UI).

Hier steht jede Grafik, die die Rennstrecke braucht: Kacheln, Plattformen, Hindernisse, Hintergründe, Deko und Übergänge – mit Anzahl, Maßen, Dateinamen und in welcher Welt sie vorkommen. Stil, Konturen und Lichtrichtung wie beim Huhn (ASSET_SPEC §1).

## 1. Grundregeln

### 1.1 Raster und Auflösung

| | Wert |
|---|---|
| Raster der Spielwelt | **32 × 32 Spielpixel** pro Kachel. Alle Plattformen und Blöcke sind Vielfache davon. |
| Lieferauflösung | **doppelt (2×)**: eine Kachel ist als PNG **64 × 64 px**. Alle Maße unten nennen beide Werte: „32 × 32 (PNG 64 × 64)“. |
| Bildschirm | Das Spiel zeigt 960 × 540 Spielpixel und skaliert auf die Fenstergröße; 2× sieht auch auf großen Monitoren scharf aus. |
| Format | PNG, 32 Bit, gerade Transparenz, sRGB; deckende Flächen mit **voller Deckkraft (255)** |
| Dateinamen | klein, `snake_case`, exakt wie unten; Animationen als Einzelbilder `_1`, `_2` … (8 Bilder/s) |
| Ablage | `assets/level/<welt>/` bzw. `assets/level/common/` |

### 1.2 Größenvergleich

| Was | Spielpixel | im PNG (2×) |
|---|---|---|
| Huhn sichtbar | ca. 56 hoch | ca. 112 |
| Kollisionsbox Huhn | 28 × 36 | 56 × 72 |
| normale Sprunghöhe | 100 (gut 3 Kacheln) | 200 |
| normaler Sprung weit | ca. 130–170 (4–5 Kacheln) | 260–340 |

Die Welt ist für das Huhn **überdimensional**: Eine Kaffeetasse ist größer als das Huhn, ein Heuballen so groß wie zwei Hühner.

### 1.3 Kollision und Grafik

- Das Spiel rechnet nur mit Rechtecken. **Die begehbare Oberfläche liegt exakt an der Oberkante** von Boden-Kacheln, Plattformen und Objekt-Blöcken. Gras, Stroh oder Schnee also bündig oben, nicht darüber hinaus.
- Was begehbar aussieht, muss begehbar sein, und umgekehrt. Deko (Abschnitt 6) darf nie wie eine Plattform aussehen.
- Seitlich und unten darf Grafik leicht überstehen (max. 4 Spielpixel / 8 px im PNG), z. B. Moos oder Holzbalken.
- Alle Teile, die nebeneinander wiederholt werden („wiederholbar“), müssen **nahtlos** an sich selbst und an ihre Nachbarteile passen.

## 2. Die Strecke im Überblick

Ein zusammenhängender Parcours ohne Ladebildschirm, Ziel-Laufzeit 3–5 Minuten. Längen sind Richtwerte für die Deko-Menge.

| # | Abschnitt | Kürzel | Länge (Spielpixel) | Besondere Mechanik | Übergang danach |
|---|---|---|---|---|---|
| 1 | Büro-Prolog (Cyberhouse) | `buero` | ca. 4 000 | Laufbänder, Regalbretter | unter dem Tisch in den Stall |
| 2 | Hühnerstall | `stall` | ca. 7 000 | erste Abzweigung, Eier-Förderband, Wasserrinne | Wasserrinne ins Aquarium |
| 3 | Aquarium | `aquarium` | ca. 7 000 | Unterwasser: langsameres Fallen, Blasen als bewegliche Plattformen | Blasentunnel in den Sternenhimmel |
| 4 | Weltall | `weltall` | ca. 7 000 | geringe Schwerkraft, Eis-Kometen, Laserschranken | Landung auf einem Dach in Freistadt |
| 5 | Freistadt (Altstadt) | `freistadt` | ca. 8 000 | Dächer, Stadtmauer, Linzertor, Feldaist | Dachlinie wird Comic-Skyline |
| 6 | Superhelden-Comicstadt | `comic` | ca. 7 000 | Wolkenkratzer-Dächer, Laser, Abrissbirne | Comic-Portal zurück in den Stall |
| 7 | Hühnerstall-Finale | (nutzt `stall`) | ca. 4 000 | lange Zielgerade | Ziel |

## 3. Pro Welt (6 Sätze: buero, stall, aquarium, weltall, freistadt, comic)

Jede der sechs Welten bekommt dieselben Bausteine im eigenen Look. Dateinamen beginnen mit dem Kürzel der Welt, z. B. `stall_ground_top.png`.

### 3.1 Boden und Wände (Kachelsatz)

Damit werden alle festen Rechtecke gebaut (Boden, Wände, Säulen, schwebende Blöcke). Jeder Block ist mindestens 2 × 2 Kacheln groß, darum reichen 9 Grundteile.

| Datei | Maß | Lage im Block | Pflicht |
|---|---|---|---|
| `<welt>_ground_top_left.png` | 32 × 32 (PNG 64 × 64) | Ecke oben links | ja |
| `<welt>_ground_top.png` | 32 × 32 (PNG 64 × 64) | Oberkante, **wiederholbar** | ja |
| `<welt>_ground_top_right.png` | 32 × 32 (PNG 64 × 64) | Ecke oben rechts | ja |
| `<welt>_ground_left.png` | 32 × 32 (PNG 64 × 64) | linke Seite, **wiederholbar** nach unten | ja |
| `<welt>_ground_fill.png` | 32 × 32 (PNG 64 × 64) | Innenfläche, **wiederholbar** in alle Richtungen | ja |
| `<welt>_ground_right.png` | 32 × 32 (PNG 64 × 64) | rechte Seite, **wiederholbar** nach unten | ja |
| `<welt>_ground_bottom_left.png` | 32 × 32 (PNG 64 × 64) | Ecke unten links | ja |
| `<welt>_ground_bottom.png` | 32 × 32 (PNG 64 × 64) | Unterkante, **wiederholbar** | ja |
| `<welt>_ground_bottom_right.png` | 32 × 32 (PNG 64 × 64) | Ecke unten rechts | ja |
| `<welt>_ground_top_2.png`, `<welt>_ground_fill_2.png` | wie oben | Varianten gegen sichtbare Wiederholung | optional |

```
┌──────┬──────┬──────┬──────┐
│ TL   │ top  │ top  │ TR   │   TL/TR = Ecken oben, top = Oberkante (begehbar)
├──────┼──────┼──────┼──────┤
│ left │ fill │ fill │ right│   fill = Innenfläche
├──────┼──────┼──────┼──────┤
│ BL   │bottom│bottom│ BR   │   BL/BR = Ecken unten
└──────┴──────┴──────┴──────┘
```

### 3.2 Einweg-Plattformen

Dünne Plattformen, durch die man von unten durchspringt und auf denen man landet. Kollisionshöhe 16 Spielpixel an der Oberkante; die Grafik füllt die obere Hälfte der Kachel, darunter darf eine Halterung hängen.

| Datei | Maß | Lage | Pflicht |
|---|---|---|---|
| `<welt>_oneway_left.png` | 32 × 32 (PNG 64 × 64) | linkes Ende | ja |
| `<welt>_oneway_mid.png` | 32 × 32 (PNG 64 × 64) | Mittelstück, **wiederholbar** | ja |
| `<welt>_oneway_right.png` | 32 × 32 (PNG 64 × 64) | rechtes Ende | ja |
| `<welt>_oneway_mid_2.png` | 32 × 32 (PNG 64 × 64) | Variante | optional |

Mindestbreite 3 Kacheln (links + Mitte + rechts).

### 3.3 Bewegliche Plattform

Eine Grafik pro Welt, feste Größe **128 × 32 Spielpixel (PNG 256 × 64)**. Begehbar ist die Oberkante (16 Spielpixel hoch), darunter Unterbau.

| Datei | Welt-Motiv (Vorschlag) |
|---|---|
| `buero_moving.png` | Sitzfläche eines Bürodrehstuhls / Ablagekorb |
| `stall_moving.png` | Futtertrog an Seilen |
| `aquarium_moving.png` | große Luftblase mit Plattform (rund, Oberkante flach) |
| `weltall_moving.png` | kleiner Asteroid mit flacher Oberseite |
| `freistadt_moving.png` | Lastenkorb am Flaschenzug |
| `comic_moving.png` | Fensterputzer-Gondel |

### 3.4 Hindernisse pro Welt

| Datei | Maß | Verhalten | Welt-Motiv (Vorschlag) |
|---|---|---|---|
| `<welt>_spikes.png` | 32 × 16 (PNG 64 × 32), **wiederholbar** nebeneinander | liegt auf dem Boden, Treffer = Rücksetzen zum Checkpoint | Büro: Reißnägel · Stall: Heugabel-Zinken · Aquarium: Seeigel · Weltall: Kristalle · Freistadt: Zaunspitzen · Comic: grüne Superkristalle |
| `<welt>_saw.png` | 48 × 48 (PNG 96 × 96) | dreht sich (das Spiel dreht das Bild), fährt auf festen Bahnen | Büro: Tischventilator-Flügel · Stall: Kreissäge · Aquarium: Kugelfisch · Weltall: Mini-Asteroid · Freistadt: Mühlrad-Stern · Comic: Wurfstern (Parodie) |

Die Comicstadt bekommt statt einer Säge zusätzlich eine Abrissbirne: `comic_wrecking_ball.png` 64 × 64 (PNG 128 × 128) und `comic_chain.png` 16 × 32 (PNG 32 × 64, **wiederholbar** senkrecht).

### 3.5 Objekt-Blöcke

Feste Hindernisse mit eigener Grafik statt Kacheln. Sie werden genau in dieser Größe gesetzt; die Oberkante ist begehbar. 3 pro Welt:

| Welt | Datei | Maß Spielpixel (PNG) |
|---|---|---|
| Büro | `buero_desk.png` Schreibtisch (Platte begehbar, Beine Deko) | 256 × 128 (512 × 256) |
| | `buero_keyboard.png` Tastatur, liegend | 320 × 32 (640 × 64) |
| | `buero_mug.png` Kaffeetasse | 64 × 64 (128 × 128) |
| Stall | `stall_haybale.png` Heuballen | 64 × 64 (128 × 128) |
| | `stall_crate.png` Holzkiste | 64 × 64 (128 × 128) |
| | `stall_feedsack.png` Futtersack | 64 × 96 (128 × 192) |
| Aquarium | `aquarium_chest.png` Schatztruhe | 96 × 64 (192 × 128) |
| | `aquarium_shell.png` Riesenmuschel | 64 × 64 (128 × 128) |
| | `aquarium_rock.png` Felsbrocken mit Koralle | 128 × 96 (256 × 192) |
| Weltall | `weltall_satellite.png` Satellit | 96 × 64 (192 × 128) |
| | `weltall_crate.png` Raketen-Frachtkiste | 64 × 64 (128 × 128) |
| | `weltall_moonrock.png` Mondgestein | 128 × 64 (256 × 128) |
| Freistadt | `freistadt_barrel.png` Bierfass | 64 × 64 (128 × 128) |
| | `freistadt_market_stall.png` Marktstand (Dach begehbar) | 192 × 96 (384 × 192) |
| | `freistadt_well.png` Brunnen | 96 × 96 (192 × 192) |
| Comic | `comic_watertank.png` Wassertank auf Stelzen | 96 × 128 (192 × 256) |
| | `comic_ac_unit.png` Klimagerät | 64 × 64 (128 × 128) |
| | `comic_billboard.png` Reklametafel (Oberkante begehbar) | 192 × 96 (384 × 192) |

### 3.6 Hintergründe (Parallax)

3 Ebenen pro Welt, die sich unterschiedlich schnell bewegen. Jede Ebene **1920 × 1080 px**, **links und rechts nahtlos aneinanderfügbar**.

| Datei | Inhalt | Transparenz |
|---|---|---|
| `<welt>_bg_far.png` | Himmel/Fernsicht, füllt das ganze Bild | deckend |
| `<welt>_bg_mid.png` | Silhouetten in mittlerer Entfernung (Gebäude, Korallenriff, Planeten) | oben transparent |
| `<welt>_bg_near.png` | nahe Hintergrundobjekte, am unteren Rand | oben transparent |

Hintergründe heller und weniger kontrastreich als die Spielebene, damit Plattformen klar lesbar bleiben. Keine Plattform-ähnlichen Kanten.

### 3.7 Deko (6 pro Welt)

Nicht begehbar, rein optisch, in beliebiger Anzahl verteilbar. Freie Größe in Spielgröße (2×), transparent zugeschnitten.

| Welt | Deko-Objekte (Vorschlag, je eine Datei `<welt>_deco_<name>.png`) |
|---|---|
| Büro | Monitor, Topfpflanze, Kabelsalat, Post-it-Zettel, Stifteköcher, Cyberhouse-Logo (nur mit Freigabe) |
| Stall | Nest mit Eiern, Laterne, Stalltür, Hühnerleiter, Spinnennetz, Heuhaufen |
| Aquarium | Fischschwarm, Korallenstrauch, Seetang (hoch), Taucherhelm, Seestern, Luftblasen |
| Weltall | Planet mit Ring, Sternhaufen, Hühner-Flagge, Komet, Raumstation (fern), Satelliten-Schüssel |
| Freistadt | Laterne, Blumenkasten, Wirtshausschild, Stadtturm, Kirchturm, Wäscheleine |
| Comic | Comic-Schriftzug „POW!“, „BAM!“, Superhuhn-Statue, Antenne, Suchscheinwerfer, Comic-Wolke |

## 4. Für alle Welten gemeinsam (`common`)

| Datei | Maß Spielpixel (PNG) | Wo | Beschreibung |
|---|---|---|---|
| `ice_top_left.png`, `ice_top.png`, `ice_top_right.png` | je 32 × 32 (64 × 64), `ice_top` wiederholbar | Weltall (Eis-Kometen), evtl. Stall-Finale | Eisschicht, liegt über der obersten Boden-Kachelreihe; rutschig |
| `conveyor_left.png`, `conveyor_right.png` | je 32 × 32 (64 × 64) | Büro, Stall | Enden eines Förderbands mit Rolle |
| `conveyor_mid_1.png` … `conveyor_mid_4.png` | je 32 × 32 (64 × 64), wiederholbar | Büro, Stall | Bandmitte, 4 Bilder Laufanimation nach rechts (für links spiegelt das Spiel) |
| `water_top_1.png` … `water_top_4.png` | je 32 × 32 (64 × 64), wiederholbar | Stall (Rinne), Freistadt (Feldaist) | Wasseroberfläche mit Wellen, 4 Bilder |
| `water_fill.png` | 32 × 32 (64 × 64), wiederholbar | dito | Wasser darunter |
| `laser_emitter.png` | 32 × 32 (64 × 64) | Weltall, Comic | Laser-Sender (das Spiel dreht ihn in die Strahlrichtung) |
| `laser_beam_1.png` … `laser_beam_3.png` | je 32 × 16 (64 × 32), wiederholbar | Weltall, Comic | Strahl, flackernd |
| `checkpoint_idle.png`, `checkpoint_active.png` | 32 × 96 (64 × 192) | überall | Checkpoint-Fahne: grau/eingerollt bzw. gehisst in Hühner-Design |
| `start_gate.png` | 160 × 160 (320 × 320) | Büro, Start | Startbogen/Startlinie |
| `finish_gate.png` | 160 × 192 (320 × 384) | Finale | Zieltor mit Zielflagge |
| `finish_crowd.png` | 320 × 96 (640 × 192), wiederholbar | Finale | jubelnde Zuschauer-Hühner hinter der Zielgeraden |

## 5. Übergänge zwischen den Welten (6)

Je ein Bild, das hinter der Spielebene an der Grenze zweier Welten steht und die Hintergründe verbindet: **3840 × 1080 px** (zwei Bildschirmbreiten), links im Stil der vorherigen, rechts der nächsten Welt, oben transparent oder deckend wie `bg_far`.

| Datei | Von → nach | Motiv |
|---|---|---|
| `transition_buero_stall.png` | Büro → Stall | unter dem Schreibtisch hindurch, Bürowand öffnet sich zur Stallwand |
| `transition_stall_aquarium.png` | Stall → Aquarium | Wasserrinne mündet in eine Aquarium-Scheibe |
| `transition_aquarium_weltall.png` | Aquarium → Weltall | Blasentunnel steigt in den Sternenhimmel |
| `transition_weltall_freistadt.png` | Weltall → Freistadt | Landeanflug: Sterne gehen in Abendhimmel über Dächern über |
| `transition_freistadt_comic.png` | Freistadt → Comic | Altstadt-Dachlinie wird zur Comic-Skyline |
| `transition_comic_stall.png` | Comic → Stall | Comic-Portal (Wirbel) mit Blick auf den Stall |

## 6. Mengenübersicht

| Gruppe | pro Welt | × Welten | Summe Pflicht | optional |
|---|---|---|---|---|
| Boden-Kacheln | 9 (+2 Varianten) | 6 | 54 | 12 |
| Einweg-Plattform | 3 (+1) | 6 | 18 | 6 |
| Bewegliche Plattform | 1 | 6 | 6 | – |
| Hindernisse (Stacheln, Säge) | 2 | 6 | 12 | – |
| Abrissbirne + Kette (Comic) | – | – | 2 | – |
| Objekt-Blöcke | 3 | 6 | 18 | – |
| Hintergrund-Ebenen | 3 | 6 | 18 | – |
| Deko | 6 | 6 | 36 | – |
| Gemeinsam (Eis, Band, Wasser, Laser, Checkpoint, Start, Ziel) | – | – | 23 | – |
| Übergänge | – | – | 6 | – |
| **Gesamt** | | | **193** | **18** |

**Reihenfolge-Empfehlung:** erst ein kompletter Satz für den **Stall** (wird zweimal genutzt und zeigt, ob Maßstab und Stil stimmen), dann die gemeinsamen Teile, dann die übrigen Welten. Bis eine Grafik geliefert ist, zeigt das Spiel einfarbige Platzhalter in derselben Größe.

## 7. Arbeitsablauf bei Lieferung

1. PNGs nach `assets/level/<welt>/` bzw. `assets/level/common/` legen, Namen exakt wie oben.
2. Prüfung und Atlas-Bau laufen wie beim Huhn (Befehle folgen mit der Umsetzung der Strecke).
3. Im Spiel prüfen: Kanten nahtlos, Oberkanten bündig mit dem Laufweg, Hintergründe ruhig genug.
