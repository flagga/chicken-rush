# Chicken Rush – Game Balancing

**Status:** Budget, sechs Attribute, fünf Stufen, +35 % permanente Attributobergrenze, vier Slots und unbegrenzte Spezialitems sind beschlossen. Alle konkreten Preise, physikalischen Parameter und Itemeffekte sind Startwerte für den Prototyp, keine getesteten Werte.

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

Werte relativ zum Standardhuhn, UI zeigt 100–135 %. Permanente Boni additiv, danach begrenzen: `multiplier = 1 + min(0.35, training_bonus + equipped_bonus)`. Keine negativen Boni. Temporäre Spezialeffekte sind separat begrenzte Zustände; die +35%-Grenze gilt nach bisheriger Planung für permanente Attribute, temporäre Überschreitungen müssen im Playtest bestätigt werden.

| Attribut | Basiswert (Vorschlag) | Wirkung bei +35 % |
|---|---:|---:|
| Geschwindigkeit | 240 px/s | 324 px/s |
| Sprungkraft | 100 px maximale Sprunghöhe | 135 px |
| Ausdauer | 100 Einheiten | 135 Einheiten |
| Regeneration | 20 Einheiten/s | 27 Einheiten/s |
| Beschleunigung | 1.200 px/s² | 1.620 px/s² |
| Agilität | 800 px/s² Luftsteuerung | 1.080 px/s² |

Vorschläge: Schwerkraft 1.400 px/s²; Sprungimpuls `sqrt(2 * gravity * target_height)` (Basis ca. 529 px/s), damit Sprunghöhenbonus tatsächlich proportional wirkt. Sprint 1,45 × aktuelle Laufgeschwindigkeit, Verbrauch 30/s, Regeneration nach 0,5 s ohne Sprint; erschöpfte Hühner können weiter normal laufen. Geschwindigkeit wird als horizontales Limit behandelt, Beschleunigung als Annäherung an Sollgeschwindigkeit; Agilität beeinflusst Luftsteuerung und Eis-Bremsen, nicht die Höchstgeschwindigkeit. Werte bei einer festen Server-Zeitschritt-Simulation testen. Optional Coyote Time und Jump Buffer je 100 ms, um Nicht-Gamer zu unterstützen. Keine Ausrüstung notwendig, um Pflichtsprünge zu schaffen. Keine kosmetischen Collider-Unterschiede.

## 3. Training

Pro Attribut fünf Stufen, jeweils +5 Prozentpunkte. Training allein max. +25 %, Ausrüstung kann bis zur Gesamtgrenze ergänzen. Rückgabe nur der zuletzt gekauften Stufe, exakt zum gezahlten Preis; kein Verbrauch im Trainingsmodus.

| Stufe | Zusätzlicher Bonus | Preis | Kumulierte Kosten | Gesamtbonus |
|---:|---:|---:|---:|---:|
| 1 | +5 % | 150 | 150 | +5 % |
| 2 | +5 % | 250 | 400 | +10 % |
| 3 | +5 % | 400 | 800 | +15 % |
| 4 | +5 % | 600 | 1.400 | +20 % |
| 5 | +5 % | 850 | 2.250 | +25 % |

UI zeigt Rohbonus, effektiven Bonus nach Cap, Grenznutzen und Rückerstattung. Kauf oberhalb der effektiven Grenze nicht verbieten, aber warnen (kann für andere Loadouts sinnvoll sein).

## 4. Permanente Ausrüstung

Pro Slot ein angelegtes Item. Mehrere Items desselben Slots dürfen besessen werden. Funktionale Items sichtbar; Standardkleidung/Kosmetik kostenlos. Kein negativer Effekt. Für MVP mindestens zwei sinnvolle Optionen je Slot. Katalogvorschlag:

| ID | Name | Slot | Effekt | Coins |
|---|---|---|---|---:|
| turbo_shoes | Turbo-Treter | Schuhe | Geschwindigkeit +15 % | 800 |
| mountain_boots | Bergsteiger-Stiefel | Schuhe | Sprunghöhe +15 % | 800 |
| flip_flops | Flip-Flops | Schuhe | Beschleunigung +15 % | 500 |
| ice_claws | Magnet-Krallen | Schuhe | Agilität +15 % | 550 |
| sports_jersey | Sporttrikot | Körper | Ausdauer +20 % | 600 |
| aero_wings | Aerodynamische Flügel | Körper | Agilität +10 % | 500 |
| double_wings | Superhelden-Cape | Körper | Ein zusätzlicher Luftsprung je Bodenberührung | 900 |
| eggshell_helmet | Eierschalenhelm | Kopf | Absorbiert ersten gegnerischen Treffer im Rennen | 400 |
| headphones | Motivationskopfhörer | Kopf | Regeneration +20 % | 500 |
| racing_glasses | Rennbrille | Accessoire | Beschleunigung +10 % | 400 |
| sweatband | Schweißband | Accessoire | Ausdauer +10 % | 350 |
| lucky_feather | Glücksfeder | Accessoire | Sprunghöhe +10 % | 450 |

Schutzhelm wird nicht bei tödlichen Streckenfallen oder Abgrund ausgelöst (Vorschlag); verhindert Knockback beim ersten gegnerischen Treffer, damit Checkpoint-Regeln konsistent bleiben. Cape ist eine qualitative Fähigkeit und kein prozentuales Attribut; zusätzliche Luftsprünge nicht unbegrenzt stapeln. Alle Items vollständig rückerstattbar vor Rennstart. Vollständigen Katalog kaufen ist bei ausreichendem Geld erlaubt, aber nicht mit 4.000 Coins garantiert; nur vier Slots gleichzeitig aktiv.

## 5. Spezialgegenstände

Einmalige Verwendung im Finale, Trainingsmodus mit Kopie des Inventars. Beliebige Anzahl kaufbar, nur durch Geld begrenzt. Gleiche Items stapeln; 1–9 aktivieren Slots, Seitenwechsel für weitere Typen. Keine Strecken-Pickups. Treffer und Verbrauch ausschließlich serverseitig. Allgemeiner Item-Cooldown zunächst 0,75 s; gleichartige Dauereffekte erneuern statt multiplizieren. Effekte bei Respawn zurücksetzen, verbrauchte Items nicht erstatten (Vorschlag). Schutz nach erlittenem Knockback zunächst 1 s gegen weitere Angriffe, 2 s nach Respawn; kein vollständiger Schutz vor Streckenfallen. Ziel: Chaos, aber kein dauerhaftes Festhalten eines einzelnen Spielers.

| ID | Item | Effektvorschlag | Coins |
|---|---|---|---:|
| nitro | Hühner-Nitro | 3 s +30 % aktuelle Laufgeschwindigkeit, eigener temporärer Cap | 350 |
| corn | Power-Mais | Ausdauer vollständig auffüllen | 200 |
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

Vorläufige Werte: normaler Flügelschlag frei, 2 s Cooldown, 48 px Reichweite, horizontaler Impuls 220 px/s + kleiner vertikaler Impuls; verstärkt 380 px/s. Ei Reichweite max. 320 px, Projektilgeschwindigkeit 420 px/s; Bombe Radius 100 px. Banane despawnt nach 12 s oder Treffer, nicht direkt im Spawn/Zielbereich. Keine Offensivnutzung durch Zuschauer oder vor Countdown. Keine Teammechanik. Defensive Effekte haben klaren Vorrang vor gegnerischem Treffer; bei gleichzeitigem Treffer serverseitig deterministisch auflösen. Federsturm ohne Blitze oder komplett verdeckte Sicht. Alle Zahlen tunen.

## 6. Beispiel-Builds

| Build | Käufe | Gesamtkosten | Charakter |
|---|---|---:|---|
| Minimal-Speed | Turbo-Treter + Power-Mais | 1.000 | +15 % Geschwindigkeit, einmal Ausdauer |
| Minimal-Sprung | Bergsteiger-Stiefel + Power-Mais | 1.000 | +15 % Höhe, einmal Ausdauer |
| Vielseitig | Turbo-Treter + Sporttrikot + Rennbrille + Power-Mais + Regeneration Stufe 1 | 2.150 | +15 % Speed, +20 % Ausdauer, +10 % Beschleunigung, +5 % Regen |
| Parkour | Bergsteiger-Stiefel + Superhelden-Cape + Glücksfeder + Sprungtraining Stufe 2 + Engelsfeder | 2.850 | +35 % Sprunghöhe, Doppelsprung, weiterer einmaliger Sprung |
| Chaos | Turbo-Treter + Helm + 3 Eier + 2 Bananen + 2 Gackerbomben + Schutzblase | 3.450 | Moderate Geschwindigkeit, viele Angriffe |
| Speed-Max | Turbo-Treter + Speedtraining Stufe 4 + Sporttrikot + Nitro + Power-Mais | 3.350 | +35 % Speed, +20 % Ausdauer, Turbo |

Diese Beispiele sind keine optimalen Builds. Spieler können jederzeit bis zum Ready-Status umschichten. Kontrolliere beim Implementieren automatisch die Summen aus dem Katalog.

## 7. Strecke und Balancing-Ziele

Rennzeit für durchschnittliche Spieler 180–300 s, maximal 480 s. Vorgeschlagene Zielzeiten: Büro 15–25 s, Stall 25–40 s, Aquarium 30–45 s, Weltall 30–45 s, Freistadt 35–55 s, Superhelden 30–50 s, Stall-Finale 15–40 s. Summe 180–300 s als Orientierung, keine harten Abschnittslimits. Jeder Abschnitt bietet eine zuverlässige Standardroute und ausgewählte alternative Routen für Builds. Kein zwingender Doppelsprung. Checkpoints an Übergängen und vor schwierigen Passagen; ungefähr alle 20–40 Sekunden bei typischem Tempo als erster Testwert. Respawn ohne zusätzliche künstliche Strafzeit. Keine zufälligen Ereignisse; bewegliche Hindernisse deterministisch.

Schnelle Route braucht Speed/Ausdauer, hohe Route Sprunghöhe, technische Route Agilität/Beschleunigung; sichere Route bleibt mit Standardhuhn erreichbar. Unterschiedliche Route auf gemeinsame Fortschrittssegmente abbilden. Für Standardhuhn Pflichtabgründe zunächst deutlich kürzer als theoretische Reichweite bei regulärem Lauf und Grundsprung gestalten; mit realer Kollisionsbox testen. Aquarium-/Weltall-Physikzonen nur verwenden, wenn sie in Training verständlich demonstriert werden. Kein Spawn-Camping; sichere Respawnpositionen und kurze Schutzphase.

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

Messe pro Build Zielzeit ohne PvP, mit PvP, Fehler/Respawns, Ausdauerleerstand, genutzte Items, Abschnittszeiten. Teste mindestens mehrere Anfänger und erfahrene Spieler mit zufällig zugewiesenen Budgets; unterscheide Können und Ausrüstungseffekt. Vorgeschlagener Richtwert: unter gleicher Steuerqualität etwa 10–20 % Zeitvorteil für starke Builds gegenüber Minimalbuild, nicht garantiert und nicht als feste Spielregel. Zuerst Streckenfeasibility und Bewegung tunen, danach Preise und Angriffseffekte. Konfigurationsversion vor Generalprobe einfrieren; nach finaler Freigabe keine stillen Änderungen während des Events.
