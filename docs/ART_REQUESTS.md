# Grafik-Wünsche nach QC-Runde 2

Diese Grafiken machen das Spiel verständlicher ohne Text und das Spielgefühl stärker. **Stand:** Priorität A und B sind geliefert und eingebaut; offen ist nur der optionale Flügel.

**Für alle Dateien gilt:**
- PNG mit transparentem Hintergrund, in **doppelter Darstellungsgröße** (wie alle bisherigen Grafiken).
- Keine Schrift im Bild; Zahlen und Tasten setzt das Spiel.
- Stil wie die gelieferten Effekte und die UI: Cartoon, dunkelviolette Kontur (#3b2352).
- Animationen als **Sprite-Streifen**: alle Frames gleich groß, nebeneinander, links beginnend. Die Frame-Anzahl steht im Dateinamen (`_4f` = 4 Frames).
- „Tönbar“ heißt: weiß bzw. hellgrau gezeichnet, das Spiel färbt die Grafik ein.

**Ablage:** Effekte nach `apps/web/public/art/fx/`, UI nach `apps/web/public/art/ui/`, Strecken-Teile nach `assets/level/<welt>/` bzw. `assets/level/common/`.

**Farbsprache** (überall gleich: HUD, Shop, Effekte):

| Art | Farbe | Form |
|---|---|---|
| Angreifen | Orange #FF7A1A | zackig |
| Verteidigen | Türkisblau #29B6F6 | rund |
| Nützlich | Grün #66BB6A | Pfeil/Chevron |
| Flügelschlag | Creme/Weiß | – |
| Gefahr der Strecke | Rot #E53935 | – |

## Priorität A: Verständlichkeit

| # | Datei | PNG-Maß (Frames) | Darstellung | Wofür / was das Spiel damit macht |
|---|---|---|---|---|
| 1 | `fx/fx_impact_4f.png` | 512 × 128 (4 × 128²) | 64 px | Aufprallstern bei jedem Treffer: weißer Kern, dunkle Kontur, tönbar (orange = Treffer, blau = abgeblockt). Dazu kurzer Halt der beiden Hühner (Hitstop) und Weißblitz. |
| 2 | `fx/fx_poof_6f.png` | 1152 × 192 (6 × 192²) | 96 px | Rauchwolke beim Tod und beim Wiederauftauchen am Checkpoint |
| 3 | `fx/fx_gust_3f.png` | 768 × 128 (3 × 256 × 128) | 128 × 64, wird waagrecht auf die Reichweite gedehnt | Windstoß des Flügelschlags; ersetzt den gezeichneten Fächer. Die Vorderkante muss am rechten Bildrand liegen (= Ende der Reichweite). |
| 4 | `ui/ui_slot_attack.png`, `ui_slot_defense.png`, `ui_slot_utility.png`, `ui_slot_flap.png` | je 112 × 112 | 56 px | Rahmen der Item-Slots unten im HUD, in Farbe und Form der Art (Angriff orange/zackig, Verteidigung blau/rund, Nützlich grün/Pfeil, Flügel creme). Innen frei für das Item-Icon. |
| 5 | `ui/ui_you_arrow.png` | 48 × 48 | 24 px | Gelber Pfeil (#FFD54F) über dem eigenen Huhn, damit man sich in der Menge und im Zuschauer-Pulk am Ziel findet |
| 6 | `<welt>_spikes.png` für **comic** und **stall** (Überarbeitung) | 64 × 32 wie bisher | 32 × 16 | Spitzen mit **roter Spitze**. Die Comic-Stacheln sind grün und wirken wie ein Pickup, die Stall-Zinken sind grau und gehen im Heu unter. Gern auch für die anderen Welten, sodass Stacheln überall gleich „rot = Gefahr“ sagen. |
| 7 | `fx/fx_splash_4f.png` | 512 × 128 (4 × 128²) | 64 px | Platsch beim Sturz ins Wasser (heute derselbe Eigelb-Tod wie überall; Wasser wirkt begehbar) |
| 8 | `icons/icon_freeze.png` (ersetzen) | 128 × 128 | – | Neues Icon für das **Frost-Ei**: ein eisblaues Ei mit Frost-Kristallen (das bisherige zeigt den gestrichenen Schockfroster) |

## Priorität B: Spielgefühl

| # | Datei | PNG-Maß (Frames) | Darstellung | Wofür |
|---|---|---|---|---|
| 9 | `ui/ui_progress_bar.png` | 1200 × 48 | 600 × 24 | Fortschrittsleiste oben in der Mitte: Start links, Zielflagge rechts. Ersetzt die Textzeile „Platz 3 von 12 · Checkpoint 2/6“. |
| 10 | `ui/ui_progress_pin.png` | 40 × 56 | 20 × 28 | Huhn-Pin auf der Leiste, weiß und tönbar in der Huhnfarbe; das eigene Huhn groß und gelb |
| 11 | `ui/ui_progress_flag.png` | 24 × 32 | 12 × 16 | Checkpoint-Markierung auf der Leiste |
| 12 | `fx/fx_confetti_4f.png` | 128 × 24 (4 × 32 × 24) | 16 × 12 | Papierstreifen, tönbar, für den Zieleinlauf über die ganze Bildschirmbreite |
| 13 | `ui/ui_finish_ribbon.png` | 768 × 192 | 384 × 96 | Band unter der großen Platzierung beim Zieleinlauf |
| 14 | `fx/fx_airjump_ring.png` | 128 × 48 | 64 × 24 | Luftring unter den Füßen beim Doppelsprung und bei der Sprungfeder |
| 15 | `ui/ui_key_cap.png` (9-Slice, Ränder 24 px) und `ui_key_wide.png` (288 × 96, 9-Slice 24 px) | 96 × 96 / 288 × 96 | 48 / 144 × 48 | Leere Tastenkappen für Piktogramm-Hinweise ohne Text: beim Countdown [A][D] [Leertaste] [F] [1–5] und auf den Schildern im Trainingsplatz |
| 16 | `level/common/sign_board.png` | 128 × 96 | 64 × 48 | Holzschild, auf dem im Training Tastenkappe und Aktions-Icon stehen (ersetzt die Textschilder) |

## Optional (größer)

- **Sichtbarer Flügel am Huhn** für den Flügelschlag: Rig-Teile `wing.png` und `wing_mask.png` auf der 512er-Leinwand (ca. 200 × 160), Andockpunkt am Körper wie in ASSET_SPEC §3.2/§5. Heute zuckt beim Flügelschlag der Schwanz.

## Nicht mehr gebraucht

Durch die Item-Reduktion sind diese Grafiken frei geworden:
- Icons: `icon_banana`, `icon_bubble`, `icon_cluck_bomb`, `icon_corn`, `icon_feather_storm`, `icon_parachute`, `icon_power_flap` (dient als Flügelschlag-Symbol, wenn `ui_slot_flap` kommt), `icon_rubber_rope`.
- Effekte: `fx_banana_peel`, `fx_explosion`, `fx_parachute`, `fx_rope`, `fx_shield` (der Schild nutzt jetzt `fx_bubble`).
