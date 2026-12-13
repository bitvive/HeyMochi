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
