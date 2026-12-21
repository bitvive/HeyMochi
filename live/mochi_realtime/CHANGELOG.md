# 0.4.1

- Nach erkannter Sprache kann Mochi ab 440 ms Pause nachdenklich schauen und die optionale GPT-Live-Verbindung vorbereiten. Wenn du weitersprichst, wechselt die Anzeige zum Zuhören zurück. Erst die fertige Antwort wird zur Sprachausgabe freigegeben.
- Verworfene Anfragen geben vorbereitete Verbindungen wieder frei. Bereits geschlossene Verbindungen werden vor der Ausgabe neu aufgebaut.

# 0.4.0

- Kurze Antworten, Störgeräusche und verspätete Transkripte werden getrennt behandelt. Die Anzeige erhält für die neuen Bewegungen ein Aufmerksamkeitssignal und die Stärke der gesprochenen Silben.

# 0.3.9

- Mochi kennt den Simulatorraum und kann im Gespräch auf die 23 neuen Aktionen Bezug nehmen.

# 0.3.8

- Die GPT-Live-Stimme gleicht die Lautstärke über jeweils 100 ms aus und erhält die Betonung innerhalb einer Silbe. Jede Antwort beginnt mit einer eigenen Pegelmessung.

# 0.3.7

- Der Sprachdienst meldet das Gesprächsende auch dann, wenn die Verbindung beim Aufräumen abbricht.

# 0.3.6

- Mochi gleicht wiederholte Wechsel zwischen lauten und leisen Wörtern innerhalb einer Antwort stärker aus.

# 0.3.5

- Mochi hebt leise Wörter an und nimmt die Dämpfung nach lauten Betonungen schneller zurück. Ein weicher Begrenzer fängt plötzliche Spitzen ab.

# 0.3.4

- Die Sprachanweisung übergibt das erforderliche Feld `delegation_id` auch bei eigenständigen Antworten.

# 0.3.3

- Mochi erklärt geduldig, scherzt gelegentlich und bleibt bei Hausbefehlen direkt.
- Die Option `speech_model` ergänzt die direkte Realtime-Stimme um GPT-Live 1.1 mit sieben Stimmungen. Die Verbindung öffnet schon, während der Text entsteht. Werkzeuge warten nicht auf die Stimme.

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
