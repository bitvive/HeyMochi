# 0.6.1 · Performance auf dem Echo Show 5

![Links der bisherige Bildbereich, rechts der jeweils übertragene Ausschnitt](https://raw.githubusercontent.com/bitvive/HeyMochi/setup-v0.6.1/docs/media/mochi-performance.gif)

- **Anzeige 0.3.3** überträgt im Gespräch meist nur den veränderten Bildausschnitt. Orange zeigt im Vergleich die bisherige Fläche, Mint die neue. Die Rahmen sind nur in der Vorschau sichtbar. Alle 288 Konturpunkte bleiben erhalten.
- In einer Simulation mit 1.638 Bildern aus sieben Zimmern mussten für die Figur 65,7 % weniger Pixel dekodiert werden. Die JPEG-Datenmenge sank um 65,1 %. Die Messung erfasst weder die gesamte Prozessorlast noch die Antwortzeit im Raum.
- In der Live-Ansicht reagiert Mochi direkt beim Berühren. Ruhige Zimmeransichten nutzen einen Zwischenspeicher für Hintergrund und Licht.
- **Stimme 0.4.1** kann in einer Sprechpause die optionale GPT-Live-Verbindung vorbereiten. Beim Weitersprechen wechselt Mochi wieder zum Zuhören. Das Satzende bestimmt weiterhin der Show.

**Update** · In Home Assistant die installierten Apps zwischen zwei Gesprächen aktualisieren. HeyMochi Setup einmal starten, sofern das die Update-Automation nicht schon erledigt. Die gespeicherte Zimmeradresse bleibt gleich. [Installationsanleitung](https://github.com/bitvive/HeyMochi/blob/setup-v0.6.1/mochi_setup/DOCS.md) · [Messskript](https://github.com/bitvive/HeyMochi/blob/setup-v0.6.1/scripts/measure-tiles.py)

# 0.6.0

- Sieben Zimmer und elf Geschichten, natürliche Blickwechsel und ein kurzes Nicken in Sprechpausen. Setup nach dem Update einmal starten und beide optionalen Apps aktualisieren.

![Vorher und nachher](https://raw.githubusercontent.com/bitvive/HeyMochi/setup-v0.6.0/docs/media/mochi-dialog.gif)

# 0.5.5

- Der Simulatorraum ergänzt das Haus. Elf neue Geschichten lassen sich direkt auswählen und laufen im Alltag.

# 0.5.4

- Unter „Mochis Mimik“ stehen 16 Gesichtsausdrücke zur Wahl. Mochi reagiert auf Berührungen an Kopf und Wangen und federt beim Loslassen zurück.
- Die lokale Gesprächsvorschau zeigt fünf Beispiele. Das Paket enthält Anzeige 0.2.7 und Stimme 0.3.4.

# 0.5.3

- Die Zimmeransicht lädt fehlende Raumbilder und Dekoration erneut und aktualisiert die Bedienelemente nur bei Änderungen.
- Anzeige 0.2.6 und Stimme 0.3.2 verbessern die Rückkehr aus Gesprächen und reduzieren den Rechenaufwand bei Bild und Ton.

# 0.5.2

- Mochi reagiert auf Berührungen und wechselt fließend zwischen Tätigkeiten, Zimmern und Gesprächen. Die Anzeige 0.2.5 verwendet dafür dieselben Bewegungen wie das interaktive Haus.

# 0.5.1

- Mochi bleibt länger im selben Zimmer und verbindet zusammengehörige Tätigkeiten. Automatische Geräusche werden seltener und verstummen um 21 Uhr. Die Dauer der Weihnachtsrunde, Mittagsschlaf und Nachtruhe bleiben unverändert.

# 0.5.0

- Vom ersten Advent bis zum 6. Januar sind alle sechs Zimmer geschmückt. Zwölf neue Tätigkeiten ergänzen den Alltag. Die Weihnachtsrunde läuft auf Wunsch 30 Minuten.

# 0.4.0

- Gesprächsanzeige und Echtzeitstimme sind als Apps im HeyMochi-Repository verfügbar.
- Bestehende Zimmerinstallationen können auch bei ausgeschaltetem Echo aktualisiert werden.
- Die neue Blaupause „HeyMochi-Setup nach Updates anwenden“ startet das Setup nach einem Versionswechsel.
- Der Installer verwaltet jetzt auch die Wetter- und Rückkehr-Blaupausen. Eigene Änderungen werden geschützt.
