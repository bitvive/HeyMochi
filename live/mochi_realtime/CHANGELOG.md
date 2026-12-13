# 0.3.2

- Die Erkennung der Zimmerklänge überspringt Zeitabschnitte mit zu wenig Signal für eine Übereinstimmung. Der Lautstärkeausgleich spart Rechenzeit bei Stille und unveränderter Lautstärke.
- Nach einem verworfenen Satzfragment wechselt die Anzeige vom Nachdenken zurück zum Zuhören.

# 0.3.1

- Nach einem Verbindungsende wartet ein neuer Start bis zu 250 ms auf den freien Platz. Gleichzeitig bleibt nur ein Gespräch aktiv.

# 0.3.0

- Im manuellen TECHO5-Sprachmodus prüft das Relay vor der Antwort auf Stille, kurze Störgeräusche und die neun Zimmerklänge. Bei kurzen oder unsicheren Beiträgen berücksichtigt es die zugehörige deutsche Transkription. Ein einzelnes „ob“ löst dann keine Antwort aus.
- Die Länge einer Antwort richtet sich nach der Frage. Hausaktionen und Uhrzeiten bleiben knapp.
- Die App speichert keine Sprachaufnahmen. Der verschlüsselte Audiostream zum Anbieter beginnt weiterhin während der Aufnahme.

# 0.2.3

- Mochi kann auf Nachfrage erzählen, welche der zwölf Weihnachtstätigkeiten er gerade unterbrochen hat.

# 0.2.2

- Die Echtzeitstimme lässt sich aus dem HeyMochi-Repository installieren und über Home Assistant aktualisieren. Bei weiteren Updates derselben App bleiben Optionen und Relay-Zertifikat im App-Datenverzeichnis erhalten.
