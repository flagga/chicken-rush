# Chicken Rush – Game Balancing

**Status:** Budget, drei Attribute (Geschwindigkeit, Sprungkraft, Flügelstärke; Entscheidung 2026-11-29, Flügelstärke ersetzt Ausdauer seit 2026-11-30), zehn Stufen, +35 % permanente Attributobergrenze, vier Slots und unbegrenzte Spezialitems sind beschlossen. Alle konkreten Preise, physikalischen Parameter und Itemeffekte sind Startwerte für den Prototyp, keine getesteten Werte.

## 1. Wirtschaft

5 Runden × 2 Fragen × 3 Zielpersonen = 30 Tipps. Pro richtigem Tipp 100 Coins, pro komplett abgeschlossener Runde 200 Coins, Startguthaben 0. Keine anderen Einnahmequellen. Formel `coins_earned = 100 * correct_guesses + 200 * completed_rounds`. Guthaben = Einnahmen minus Käufe plus Rückerstattungen. Alle Beträge ganzzahlig; keine negativen Guthaben, keine Zinsen, keine Transfers. Bei vollständiger Teilnahme:

| Richtige Tipps | Budget |
|---:|---:|
| 0 | 1.000 |
| 5 | 1.500 |
| 8 | 1.800 |
| 15 | 2.500 |
| 20 | 3.000 |
| 25 | 3.500 |
| 30 | 4.000 |

Reines gleichverteiltes Raten hat Erwartungswert 7,5 richtige Tipps und 1.750 Coins. Tatsächliche Antworten können ungleich verteilt sein. Teilnahmegrundbetrag nur nach Abschluss beider Fragen, korrekte Tipps werden sofort vergütet. Shop ab Spielbeginn, vollständiger Katalog sichtbar; alle Käufe und Trainingsstufen vor dem Start vollständig rückerstattbar, sofern nicht Ready. Kein zusätzliches Kauf-/Besitzlimit außer Budget und Equip-Slots. Keine Echtgeldmechanik.

## 2. Attribute und Physik

Drei Attribute, Werte relativ zum Standardhuhn. Permanente Boni additiv, danach begrenzen: `multiplier = 1 + min(cap, training_bonus + equipped_bonus)`. **Grenze pro Attribut (QC-Balancing 2026-11-30): Geschwindigkeit +20 %, Sprungkraft und Flügelstärke +35 %.** Der Bot-Test zeigte, dass Tempo pro Coin 3- bis 10-mal mehr Zeit brachte als alles andere; die niedrigere Tempo-Grenze lenkt den Rest des Budgets in andere Attribute. Keine negativen Boni. Temporäre Spezialeffekte sind separat begrenzte Zustände.

| Attribut | Basiswert (Vorschlag) | Wirkung bei +35 % |
|---|---:|---:|
| Geschwindigkeit | 260 px/s | 312 px/s (Grenze +20 %) |
| Sprungkraft | 100 px maximale Sprunghöhe | 135 px |
| Flügelstärke | 100 % (Flügelschlag 48 px, Rückstoß 220 px/s, alle 2 s) | 135 % (65 px, 297 px/s, alle 1,5 s) |

Beschleunigung, Luftsteuerung und Regeneration sind feste Steuerwerte für alle Hühner (gestrichen als Attribute am 2026-11-29). Startwerte, auf Spielgefühl getunt: Boden-Beschleunigung 2.600 px/s² (volles Tempo in ca. 0,1 s), Bremsen/Wenden 3.400 px/s², Luftsteuerung 1.600 px/s², Eis 350 px/s². Schwerkraft 1.500 px/s² beim Steigen, ×1,6 beim Fallen (weniger schwammig, Scheitelhöhe unverändert). Sprungimpuls `sqrt(2 * gravity * target_height)` plus Halbschritt-Korrektur. Kein Sprint (Sprint-Taste und Ausdauer am 2026-11-30 gestrichen). Variable Sprunghöhe (früh loslassen = niedriger), Coyote Time 100 ms, Jump Buffer 120 ms. Keine Ausrüstung notwendig, um Pflichtsprünge zu schaffen. Keine kosmetischen Collider-Unterschiede.

## 3. Training

Pro Attribut zehn Stufen, jeweils +3 Prozentpunkte. Training allein max. +30 %, Ausrüstung kann bis zur Gesamtgrenze ergänzen. **Preis = Leiterpreis × Faktor des Attributs, auf 10 gerundet: Geschwindigkeit ×2,5, Sprungkraft ×0,6, Flügelstärke ×0,8** (`trainingPriceFactor`, gleiche Rechnung in Spiel und API). Die Tabelle zeigt die Leiter (Faktor 1). Rückgabe nur der zuletzt gekauften Stufe, exakt zum gezahlten Preis; kein Verbrauch im Trainingsmodus.

| Stufe | Bonus gesamt | Preis | Kumulierte Kosten |
|---:|---:|---:|---:|
| 1 | +3 % | 60 | 60 |
| 2 | +6 % | 90 | 150 |
| 3 | +9 % | 120 | 270 |
| 4 | +12 % | 160 | 430 |
| 5 | +15 % | 200 | 630 |
| 6 | +18 % | 250 | 880 |
| 7 | +21 % | 300 | 1.180 |
| 8 | +24 % | 360 | 1.540 |
| 9 | +27 % | 430 | 1.970 |
| 10 | +30 % | 500 | 2.470 |

Mit den Faktoren kostet volles Training 6.180 (Tempo), 1.490 (Sprung) bzw. 1.980 (Flügelstärke) Coins, also deutlich mehr als das Maximalbudget: Spieler müssen sich entscheiden. UI zeigt Rohbonus, effektiven Bonus nach Cap, Grenznutzen und Rückerstattung. Kauf oberhalb der effektiven Grenze nicht verbieten, aber warnen.

## 4. Permanente Ausrüstung

Pro Slot ein angelegtes Item. Mehrere Items desselben Slots dürfen besessen werden. Funktionale Items sichtbar; alle Items eines Slots teilen eine visuelle Vorlage (Helm, Schwanzfedern, Beine, Brille – Änderung 2026-11-29, siehe ASSET_SPEC.md). Name, Farbe und Frisur kostenlos, keine kosmetischen Accessoires. Kein negativer Effekt. Für MVP mindestens zwei sinnvolle Optionen je Slot. Katalogvorschlag:

| ID | Name | Slot | Effekt | Coins |
|---|---|---|---|---:|
| eggshell_helmet | Eierschalenhelm | Kopf (Helm) | Absorbiert ersten gegnerischen Treffer im Rennen | 300 |
| sport_helmet | Sporthelm | Kopf (Helm) | Flügelstärke +15 % | 400 |
| sport_tail | Sportschweif | Schwanzfedern | Flügelstärke +20 % | 500 |
| fan_tail | Fächerschweif | Schwanzfedern | Leertaste im Fall halten: langsam gleiten (Fähigkeit) | 450 |
| rocket_tail | Raketenschweif | Schwanzfedern | Ein zusätzlicher Luftsprung je Bodenberührung | 900 |
| turbo_shoes | Turbo-Treter | Beine | Geschwindigkeit +10 % | 900 |
| mountain_boots | Bergsteiger-Stiefel | Beine | Sprunghöhe +15 % | 500 |
| bunny_slippers | Hasen-Hausschuhe | Beine | Geschwindigkeit +5 %, Sprunghöhe +10 % | 650 |
| suction_shoes | Saugnapf-Schuhe | Beine | Kein Rutschen auf Eis (Fähigkeit) | 200 |
| racing_glasses | Rennbrille | Gesicht (Brille) | Geschwindigkeit +6 % | 500 |
| sport_glasses | Sportbrille | Gesicht (Brille) | Flügelstärke +10 % | 250 |
| lucky_glasses | Glücksbrille | Gesicht (Brille) | Sprunghöhe +10 % | 250 |

Schutzhelm wird nicht bei tödlichen Streckenfallen oder Abgrund ausgelöst (Vorschlag); verhindert Knockback beim ersten gegnerischen Treffer, damit Checkpoint-Regeln konsistent bleiben. Der Raketenschweif ist eine qualitative Fähigkeit und kein prozentuales Attribut; zusätzliche Luftsprünge nicht unbegrenzt stapeln. Alle Items vollständig rückerstattbar vor Rennstart. Vollständigen Katalog kaufen ist bei ausreichendem Geld erlaubt, aber nicht mit 4.000 Coins garantiert; nur vier Slots gleichzeitig aktiv.

## 5. Spezialgegenstände

Einmalige Verwendung im Finale, Trainingsmodus mit Kopie des Inventars. Beliebige Anzahl kaufbar, nur durch Geld begrenzt. Gleiche Items stapeln; 1–9 aktivieren Slots, Seitenwechsel für weitere Typen. Keine Strecken-Pickups. Treffer und Verbrauch ausschließlich serverseitig. Allgemeiner Item-Cooldown zunächst 0,75 s; gleichartige Dauereffekte erneuern statt multiplizieren. Effekte bei Respawn zurücksetzen, verbrauchte Items nicht erstatten (Vorschlag). Schutz nach erlittenem Knockback zunächst 1 s gegen weitere Angriffe, 2 s nach Respawn; kein vollständiger Schutz vor Streckenfallen. Ziel: Chaos, aber kein dauerhaftes Festhalten eines einzelnen Spielers.

| ID | Item | Effektvorschlag | Coins |
|---|---|---|---:|
| nitro | Hühner-Nitro | 4 s +30 % aktuelle Laufgeschwindigkeit, eigener temporärer Cap | 250 |
| corn | Power-Mais | Flügelschlag sofort bereit und 4 s ohne Abklingzeit, höchstens 3 Stück | 250 |
| bubble | Schutzblase | 5 s Schutz gegen gegnerische Treffer | 300 |
| angel_feather | Engelsfeder | Ein zusätzlicher Luftsprung, max. ein reservierter Extra-Sprung | 300 |
| parachute | Mini-Fallschirm | Bis 3 s reduzierte Fallgeschwindigkeit | 250 |
| egg | Eiergranate | Vorwärts geworfenes Ei, Rückstoß bei Treffer | 250 |
| banana | Bananenschale | Platzieren hinter Huhn, erstes Opfer rutscht aus | 200 |
| cluck_bomb | Gackerbombe | Rückstoß im Nahbereich | 400 |
| freeze | Schockfroster | Getroffenes Huhn 2 s auf 70 % Bewegungsgeschwindigkeit | 350 |
| feather_storm | Federsturm | 1,5 s peripherer Sicht-Effekt, Spielfigur bleibt sichtbar | 300 |
| power_flap | Hühnerfaust | Verstärkter Flügelschlag | 250 |
| shield | Anti-Gacker-Schild | Absorbiert nächsten Angriff, max. 8 s aktiv | 300 |
| rubber_rope | Gummiseil | Nächstes sichtbares Huhn vor Spieler kurz zurückziehen | 400 |

Vorläufige Werte: normaler Flügelschlag frei, 2 s Cooldown, 48 px Reichweite, trifft nur das nächste Huhn (Entscheidung 2026-11-29 nach Lasttest, verhindert Knockback-Ketten im Pulk), horizontaler Impuls 220 px/s + kleiner vertikaler Impuls; verstärkt 380 px/s. Ei Reichweite max. 320 px, Projektilgeschwindigkeit 420 px/s; Bombe Radius 100 px. Banane despawnt nach 12 s oder Treffer, nicht direkt im Spawn/Zielbereich. Keine Offensivnutzung durch Zuschauer oder vor Countdown. Keine Teammechanik. Defensive Effekte haben klaren Vorrang vor gegnerischem Treffer; bei gleichzeitigem Treffer serverseitig deterministisch auflösen. Federsturm ohne Blitze oder komplett verdeckte Sicht. Alle Zahlen tunen.

## 6. Beispiel-Builds

> Die Bot-Zeiten unten stammen noch aus der Zeit mit Sprint; ohne Sprint sind alle Zeiten länger und müssen neu gemessen werden (nächste QC-Runde).

Bot-Zeiten (Route-Bot, Summe der sieben Abschnitte, Stand 2026-11-30 nach dem QC-Balancing):

| Build | Käufe | Coins | Bot-Zeit |
|---|---|---:|---:|
| Ohne alles | – | 0 | 149,5 s |
| Tempo | Turbo-Treter + Rennbrille + Tempo-Training 1 | 1.550 | 121,4 s (−19 %) |
| Gemischt | Hasen-Hausschuhe + Sportschweif + Glücksbrille + Tempo 1 + Sprung 2 | 1.640 | 133,3 s (−11 %) |
| Parkour | Raketenschweif + Bergsteiger-Stiefel + Sprung-Training 3 | 1.560 | 146,0 s (−2 %, Bot) |

Tempo bleibt der stärkste Kauf pro Coin, ist aber bei +20 % gedeckelt (vorher −30 % bei gleichem Budget). Sprung-Builds gewinnen vor allem über Abkürzungen (Stall-Eiertunnel oben, Aquarium-Felsroute) und dadurch, dass Doppelsprung/Gleiten Fehler verzeihen – Letzteres zeigt der fehlerfreie Bot nicht; der QC-Balancer schätzt den Wert für Menschen 2–3× höher. Nachmessen mit echten Spielern (Playtest, §8).

## 7. Strecke und Balancing-Ziele

Rennzeit für durchschnittliche Spieler 180–300 s, maximal 480 s. Vorgeschlagene Zielzeiten: Büro 15–25 s, Stall 25–40 s, Aquarium 30–45 s, Weltall 30–45 s, Freistadt 35–55 s, Superhelden 30–50 s, Stall-Finale 15–40 s. Summe 180–300 s als Orientierung, keine harten Abschnittslimits. Jeder Abschnitt bietet eine zuverlässige Standardroute und ausgewählte alternative Routen für Builds. Kein zwingender Doppelsprung. Checkpoints an Übergängen und vor schwierigen Passagen; ungefähr alle 20–40 Sekunden bei typischem Tempo als erster Testwert. Respawn ohne zusätzliche künstliche Strafzeit. Keine zufälligen Ereignisse; bewegliche Hindernisse deterministisch.

Schnelle Route braucht Speed, hohe Route Sprunghöhe, technische Route Fähigkeiten (Gleiten, Eisgriff, Doppelsprung); sichere Route bleibt mit Standardhuhn erreichbar. Unterschiedliche Route auf gemeinsame Fortschrittssegmente abbilden. Für Standardhuhn Pflichtabgründe zunächst deutlich kürzer als theoretische Reichweite bei regulärem Lauf und Grundsprung gestalten; mit realer Kollisionsbox testen. Aquarium-/Weltall-Physikzonen nur verwenden, wenn sie in Training verständlich demonstriert werden. Kein Spawn-Camping; sichere Respawnpositionen und kurze Schutzphase.

## 8. Playtest-Matrix und Anpassung

| Test | Erwartung / vorgeschlagenes Ziel |
|---|---|
| Standardhuhn ohne Items | Alle Pflichtpassagen machbar, kein Softlock |
| 1.000-Coin-Huhn | Kann mit guter Steuerung einen 4.000-Coin-Build schlagen |
| 4.000-Coin-Huhn | Vorteil spürbar, kein automatischer Sieg |
| Speed / Jump / Stamina / Chaos | Jede Strategie hat mindestens einen nützlichen Streckenabschnitt |
| 25 Spieler am Start | Kein dauerhafter Block, kein unentrinnbares Knockback-Kettenproblem |
| Viele gleiche Items | Cooldown und Schutzfenster begrenzen Spam, Budget korrekt |
| Absturz + Disconnect | Kein doppelter Itemverbrauch, korrekter Checkpoint |
| Anfänger | Mehrheit erreicht Ziel innerhalb 8 min; Zielgröße zunächst 90 % im internen Test |
| Training | Identische Physik, kein realer Verbrauch, kein Geldgewinn |

Messe pro Build Zielzeit ohne PvP, mit PvP, Fehler/Respawns, Treffer durch Flügelschläge, genutzte Items, Abschnittszeiten. Teste mindestens mehrere Anfänger und erfahrene Spieler mit zufällig zugewiesenen Budgets; unterscheide Können und Ausrüstungseffekt. Vorgeschlagener Richtwert: unter gleicher Steuerqualität etwa 10–20 % Zeitvorteil für starke Builds gegenüber Minimalbuild, nicht garantiert und nicht als feste Spielregel. Zuerst Streckenfeasibility und Bewegung tunen, danach Preise und Angriffseffekte. Konfigurationsversion vor Generalprobe einfrieren; nach finaler Freigabe keine stillen Änderungen während des Events.
