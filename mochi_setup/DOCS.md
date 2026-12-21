# HeyMochi Setup

Dieses Setup richtet Mochis animiertes Zimmer auf dem eigenen Home Assistant ein. Die App prüft den Echo über die bestehende ESPHome-Verbindung und beendet sich nach dem Kopieren der Dateien. Jeder Haushalt verbindet seine eigenen Konten.

**Privater Testumfang:** ein Echo Show 5 der ersten Generation (2019, H23K37, `checkers`) mit älterer Ausgangsfirmware und TECHO5 v1.6.66. Die genaue ursprüngliche Fire-OS-Version ist unbestätigt. Das öffentliche Setup ist eine Vorabversion. Für andere Geräte und Firmwarestände liegt kein privater Hardwaretest vor.

## Mochis kleine Abenteuer

Wähle eine der elf Geschichten. Mochi spielt die Szenen einmal in Folge und bleibt dann im Zimmer. Mit **Automatischer Alltag** setzt du ihren Rundgang fort. Bei reduzierter Bewegung zeigt Mochi zuerst ein Standbild. **Weiter** startet die Geschichte.

Im Simulatorraum kannst du direkt auf das Simrig links, den Schreibtisch in der Mitte und die Lötecke rechts tippen. Mit **Vom Lötkolben zur Pole** spielt Mochi alle drei Stationen in der Reihenfolge Platine, Programmtest und Proberunde. Ihr Rätsel erklärt, was eine Schleife im Programm macht.

## Mochis Mimik

Tippe auf eine Wange, um ein Zwinkern auszulösen. Halte den Kopf gedrückt, ziehe leicht zur Seite und lass los. Unter **Mochis Mimik** kannst du 16 Reaktionen einzeln ausprobieren. **Gespräch vorspielen** verwendet bei eingeschaltetem Ton eine lokal verfügbare deutsche Browserstimme. Die Vorschau braucht weder ein Mikrofon noch einen API-Schlüssel.

**Mit Mochi rätseln** beginnt im aktuellen Zimmer. Für jedes der sieben Zimmer gibt es eine Frage. Mochi gibt bei Bedarf einen Tipp und erklärt die Lösung. Ein Klick auf **Nächstes Zimmer** bringt euch zur nächsten Frage. Alles läuft lokal ohne Mikrofon, Zeitlimit und Punktestand.

Die optionale App **Mochis Echtzeitstimme** verwendet standardmäßig `gpt-realtime-1.5`. Mit der Option `speech_model: gpt-live-1.1` übernimmt GPT-Live die Sprachausgabe mit sieben Stimmungen. Realtime verarbeitet weiterhin das Gespräch und die Werkzeuge. Für die zusätzliche Stimme wird je fertiger Antwort eine weitere API-Sitzung mit dem Antworttext geöffnet. Dadurch können zusätzliche Kosten und Wartezeit entstehen. Nach dem Speichern die App neu starten.

## Automatischer Alltag

Mochi kocht die Suppe einmal, lässt sie kurz ziehen und rührt dann um. Im Ofuro entspannt sie sich vor und nach dem Anstupsen der Yuzu. Für ein Buch nimmt sie sich etwa 45 bis 73 Sekunden Zeit, für den Blick in den Himmel 35 bis 63 Sekunden. Kurze Pausen dauern rund 5 bis 10 Sekunden, längere rund 16 bis 26 Sekunden. Dabei bleibt Mochi an ihrem Platz und schaut sich um.

Zwischen zwei automatischen Geräuschen liegen mindestens zwei Minuten. Die Weihnachtsglocken klingen von selbst nur in der Weihnachtsrunde. Von 21 bis 7 Uhr bleiben automatische Geräusche aus. Bis zur Nachtruhe um 22 Uhr reagieren die Motive beim Antippen weiterhin mit ihren gewohnten Klängen. Gespräche und Erinnerungen behalten ihre eigenen Signale.

## Weihnachten im Haus

Vom ersten Advent bis einschließlich 6. Januar nach Berliner Zeit ist das Haus geschmückt. Zwölf saisonale Tätigkeiten ergänzen den Alltag. Tippe auf den Weihnachtsbaum oder die Geschenke, das Lebkuchenhaus oder die Orangenscheiben, die Kerzen oder den Badkranz, die Papiersterne oder die Schneekugel, die Strümpfe oder die rote Schleife links im Waschraum, die Dachpakete oder den Kranz am Auto.

Mit **Weihnachtsrunde · 30 Min.** besucht Mochi tagsüber alle sieben Zimmer. In der Raumansicht blendet ein Tipp die Schaltfläche ein. Pause hält die Restzeit an. Eine einzeln gewählte Tätigkeit über ihre Schaltfläche, der Mittagsschlaf und die Nachtruhe beenden die Runde. Nach 30 Minuten setzt Mochi den automatischen Alltag fort.

Für die Live-Ansicht mit saisonalem Gesprächskontext gehören Anzeige und Echtzeitstimme ab Version 0.2.3 zusammen. Die gespeicherte Zimmeradresse kann bleiben. Zum Testen lassen sich `fest=an` oder `fest=aus` als URL-Parameter ergänzen. `?fest=an&runde=30` öffnet die Weihnachtsrunde tagsüber auch außerhalb der Saison.

## 1. TECHO5 koppeln

Vorausgesetzt sind ein laufendes TECHO5 auf dem Echo und ein eigener Home Assistant. Für alle enthaltenen Blaupausen verwende Home Assistant ab 2026.12. Die Gesamtinstallation ab Amazon-Firmware ist geräteabhängig und kann Gerätedaten löschen. Prüfe Modell und Kompatibilität beim TECHO5-Projekt. Der Mochi-Installer beginnt auf dem laufenden TECHO5. [TECHO5](https://github.com/HuskerMinion/techo5)

1. Verbinde Echo und Home Assistant im Heimnetz. Öffne im TECHO5-Assistenten **Home Assistant → Add it** und nimm den gefundenen Echo unter **Einstellungen → Geräte & Dienste → ESPHome** an.
2. Falls der Echo nicht entdeckt wird, wähle auf dem Echo **Type the key**. Gib seine angezeigte IP-Adresse bzw. seinen Hostnamen, Port und Kopplungsschlüssel im ESPHome-Dialog deiner eigenen Instanz ein.
3. Auf der Geräteseite muss der Assist-Satellit erreichbar sein. Bei mehreren gekoppelten TECHO5 Show 5 kopiere die Entitäts-ID des gewünschten Satelliten in die App-Option **satellite**. Bei genau einem Gerät bleibt das Feld leer. [ESPHome hinzufügen](https://my.home-assistant.io/redirect/config_flow_start/?domain=esphome) · [TECHO5-Einrichtung](https://github.com/HuskerMinion/techo5/blob/v1.6.66/docs/setup.md)

## 2. Mochi installieren

**Home Assistant OS, amd64 oder aarch64.** Füge das HeyMochi-App-Repository über den Button hinzu. Öffne im App-Store **HeyMochi Setup**, wähle **Installieren** und dann **Starten**. Die App fragt die Modellkennung und den Verbindungszustand des ESPHome-Satelliten über die lokale Home-Assistant-API ab. Erst bei erreichbarem Echo installiert sie Zimmer und Blaupausen. Ein erfolgreich beendeter Lauf erscheint als gestoppte App. Das Ergebnis steht im App-Protokoll. [Repository in Home Assistant hinzufügen](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbitvive%2FHeyMochi)

**Home Assistant Container oder Installation per Skript.** Lade das Setup-ZIP und seine Prüfsumme herunter. Mit `shasum -a 256 -c HeyMochi-Setup.zip.sha256` im Download-Ordner prüfen und das ZIP entpacken. Starte im entpackten Ordner auf Linux, macOS oder WSL mit Python ab 3.9 folgendes Kommando. Ersetze den Pfad durch den Konfigurationsordner, der die Datei `configuration.yaml` deiner laufenden Instanz enthält. [Setup-Releases](https://github.com/bitvive/HeyMochi/releases)

```sh
python3 install.py --config /pfad/zur/ha-konfiguration --ha-url http://127.0.0.1:8123
```

Der Befehl fragt verdeckt nach einem Home-Assistant-Zugriffstoken eines Administrators für die Geräteprüfung. Erstelle es in deinem eigenen HA-Profil unter **Sicherheit** und widerrufe es nach der Einrichtung. Für eine entfernte Instanz verwende ihre eigene HTTPS-Adresse. Bei mehreren Echo-Geräten ergänze `--satellite` mit der gewünschten Entitäts-ID. Home Assistant OS verwendet automatisch seine interne App-Berechtigung.

## 3. Eigene Konten und Zimmer einrichten

Öffne unter der Adresse deines Home Assistant den Pfad **/local/heymochi/setup.html**. Wenn der Installer den Ordner `www` erstmals angelegt hat, starte Home Assistant einmal neu. [Setup unter der HA-Standardadresse öffnen](http://homeassistant.local:8123/local/heymochi/setup.html)

- **OpenAI oder Claude:** Der lokale Einrichtungsdialog öffnet die gewünschte offizielle Integration. Gib dort deinen Anbieter-API-Schlüssel ein und wähle den Agenten im Sprachassistenten. Vorhandene Integrationen lassen sich wiederverwenden. Für Hausbefehle steht auch der lokale HA-Agent zur Verfügung. [OpenAI](https://www.home-assistant.io/integrations/openai_conversation/) · [Anthropic](https://www.home-assistant.io/integrations/anthropic/)
- **Google Kalender und Google Tasks:** Optional das eigene Cloud-Projekt, die benötigte API und die OAuth-Webanwendung einrichten. Registriere bei Google die Weiterleitungsadresse `https://my.home-assistant.io/redirect/oauth`. Client-ID und Client-Secret gibst du in Home Assistant ein. Das Google-Passwort gehört auf die Anmeldeseite von Google. Wähle anschließend den gewünschten Kalender und die Aufgabenliste in der Blaupause. [Google Kalender](https://www.home-assistant.io/integrations/google/) · [Google Tasks](https://www.home-assistant.io/integrations/google_tasks/)
- **Echo:** Wähle den Assistenten für den Satelliten. Installiere den TECHO5-Browser aus dem Gerätekatalog und öffne die im Setup angezeigte Zimmeradresse. Das generische Weckwort „Hey Mochi“ ist als optionaler Download im lokalen Setup enthalten. Für OpenAI Speech-to-Speech bietet TECHO5 zusätzlich seinen eigenen Modus unter **Voice → Realtime voice**. Er verwendet den dort eingerichteten Zugang und hat einen eigenen Werkzeugumfang. [TECHO5-Browser](https://github.com/HuskerMinion/techo5-browser) · [TECHO5-Sprachmodi](https://github.com/HuskerMinion/techo5/blob/v1.6.66/docs/setup.md#realtime-voice)
- **Automationen:** Mit den installierten Blaupausen kannst du die Rückkehr ins Zimmer, die Lesezeit und Erinnerungen aktivieren. Der Dialog führt zur Geräteauswahl. Wer Aufgaben- oder Kalendererinnerungen einschaltet, bestimmt damit auch, welche Titel auf dem Echo erscheinen bzw. vorgelesen werden.

**Funktionstest:** Wecktaste drücken und „Wie spät ist es?“ fragen. Danach das Zimmer öffnen und auf Mochis Teetisch tippen. Mit aktivierter Lesezeit „Starte Mochis Lesezeit“ sagen und prüfen, ob die gewählte Lampe und die Buchszene reagieren.

## OTA-Updates

1. Öffne in Home Assistant OS **Einstellungen → Updates** und wähle die gewünschte HeyMochi-App. Erstelle vor dem ersten Wechsel ein Backup mit **Home Assistant** (Zimmerdateien, Blaupausen und Installationsbeleg) und den verwendeten Mochi-Apps. [Home-Assistant-Backups](https://www.home-assistant.io/common-tasks/general/backups/)
2. Beim Wechsel von Setup **0.3.1** auf **0.4.0** nach dem Update einmal **HeyMochi Setup → Starten** wählen. Bei vorhandenem Installationsbeleg kann der Echo während des Updates ausgeschaltet sein. Das Ergebnis steht im App-Protokoll. Lade die Automationen in Home Assistant neu, um geänderte Blaupausen in aktiven Automationen zu übernehmen.
3. Für künftige Updates kannst du einmalig eine Automation aus **HeyMochi-Setup nach Updates anwenden** erstellen. Wähle die Setup-App und deren Update-Entität. Die Automation startet den Kopiervorgang nach einem installierten Versionswechsel. Ob Home Assistant Updates selbst installiert, legst du pro App fest. Ohne diese Automation startest du Setup nach jedem Update selbst.
4. Öffne das Zimmer nach dem Update erneut. Ein Live-Zimmer ab Anzeigeversion 0.2.2 lädt bei künftigen Versionswechseln von selbst neu, sobald die Anzeige wieder im Leerlauf ist. Aktualisiere Anzeige und Stimme zwischen zwei Gesprächen, da Home Assistant laufende Apps beim Update neu startet.

**Bisherige lokale Live-Apps aus dem ZIP** müssen einmal auf die Repository-Apps umziehen. Sichere die Optionen, stelle die Wetter-Blaupause auf die neue Gesprächsanzeige um und bestätige das neue Relay-Zertifikat am Echo. [Migration und Rückweg](https://github.com/bitvive/HeyMochi/blob/main/live/README.md#moving-from-local-zip-apps)

**Home Assistant Container** kann das nächste geprüfte Setup-ZIP in ein frisches Verzeichnis entpacken und denselben Installationsbefehl erneut ausführen. Für die Wiederherstellung der früheren Version das passende Backup mit Home-Assistant-Konfiguration und betroffenen Apps einspielen. Für den nativen Gesprächsstil und die Gerätefirmware gilt der Updateweg von TECHO5.

## Dateien und Wiederholung

Die App braucht Schreibzugriff auf den HA-Konfigurationsordner für `www/heymochi`, `blueprints/automation/heymochi` und die Prüfsummen in `.heymochi-setup.json`. Der Installer prüft jede Paketdatei vor dem Schreiben. Ein erneuter Lauf überspringt identische Dateien und meldet lokale Änderungen vor dem Überschreiben. Bei einem Konflikt die betroffene Datei sichern und aus dem Installationspfad verschieben. Danach das Setup erneut starten. Die Kontodaten verwalten die jeweils gewählten Home-Assistant-Integrationen. Die statischen Zimmerdateien unter `/local/` sind für jeden erreichbar, der diese HA-Adresse erreichen kann.

Für die Deinstallation zuerst die aus den Mochi-Blaupausen erstellten Automationen deaktivieren und entfernen. Anschließend die beiden Mochi-Ordner und die Prüfsummendatei aus der eigenen HA-Konfiguration entfernen. Für Updates über Home Assistant OS die Setup-App installiert lassen.

**Gespräche im aktuellen Zimmer und Ortswetter.** Das portable ZIP enthält die beiden optionalen Apps unter `live/addons/`. Die Einrichtung für Dashcast, Realtime, den lokalen Wetterdienst und die automatische Rückkehr steht in `live/README.md`.
