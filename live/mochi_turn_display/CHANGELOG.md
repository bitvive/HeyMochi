# 0.3.3

- Der Show empfängt pro Verbindung nur den geänderten Bildbereich. Beim Phasenwechsel und spätestens nach zwei Sekunden erhält er wieder die ganze Figur.
- Die Live-Ansicht zeichnet die erste Berührungsreaktion direkt und speichert ruhige Hintergründe zwischen. Beim Ziehen braucht sie die Bildschirmgröße nur einmal zu messen.

# 0.3.2

- Mochi bewegt Augen, Wangen und Körper zeitversetzt. Die Kontur hat 288 Punkte. Beim Antworten folgt die Bewegung der Betonung, beim Zuhören reagiert Mochi auf Sprechpausen.

# 0.2.9

- Sieben Zimmer mit elf neuen Geschichten, 23 Animationen und einem Rätsel über Schleifen.

# 0.2.8

- Die Anzeige meldet das Gesprächsende auch ohne aktuelle Zimmerdaten an die Rückkehrautomation. Bis das Zimmer wieder öffnet, bewegt sich Mochi weiter.

# 0.2.7

- Augen, Wangen und Körper reagieren auf sieben Stimmungen und die Lautstärke der Stimme. Beim Zuhören nickt Mochi, beim Nachdenken kneift sie ein Auge zu.
- Die Zimmeransicht bietet 16 Gesten und reagiert auf Druck und Ziehen. Der Gesprächsmodus zeichnet nur den bewegten Bildausschnitt neu.

# 0.2.6

- Die Anzeige holt nach einer unterbrochenen Verbindung den aktuellen Gesprächsstand ab. Beim Wiederöffnen bleibt nur ein Ereignisabruf aktiv.
- Pausierte Tätigkeiten und die verbleibende Zeit der pausierten Weihnachtsrunde bleiben nach einem Gespräch erhalten. Ein laufender Mittagsschlaf bleibt auch bei ausbleibenden Szenenmeldungen erkennbar.
- Zimmerbilder, Kühlschrank und Festdekoration laden bei Fehlern bis zu zweimal nach. Die Gesprächsanzeige verwendet bereits skalierte Augen erneut.

# 0.2.5

- Die Zimmeransicht zeichnet aktive Bewegungen mit bis zu 60 Bildern pro Sekunde. Im Schlaf sinkt die Bildrate auf acht. Ein Tipp auf Mochi löst eine kleine Reaktion aus.
- Die Gesprächsanzeige übernimmt Körperhaltung und Blick aus den Zimmeranimationen. Sie berechnet die nächsten Bilder zum aktuellen Zeitpunkt und reagiert auf die Sprechlautstärke.

# 0.2.4

- Mochi bleibt länger im selben Zimmer und verbindet zusammengehörige Tätigkeiten. Automatische Geräusche werden seltener und verstummen um 21 Uhr. Die Anzeige merkt sich die angefangene Tätigkeit und die folgenden Schritte bei der Rückkehr aus einem Gespräch.

# 0.2.3

- Das Haus zeigt saisonale Dekoration und zwölf neue Tätigkeiten. Die Weihnachtsdekoration bleibt auch während eines Gesprächs sichtbar.

# 0.2.2

- Die Gesprächsanzeige lässt sich aus dem HeyMochi-Repository installieren und über Home Assistant aktualisieren.
- Ab dieser Version übernimmt ein geöffnetes Live-Zimmer die nächste Anzeigeversion automatisch in einer Gesprächspause.
