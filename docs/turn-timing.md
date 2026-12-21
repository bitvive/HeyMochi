# Gesprächspausen am Echo Show 5

Wenn Mochi mitten in einer Frage antwortet, braucht sie mehr Zeit für Denkpausen. Wartet sie nach ihrer Antwort zu lange, hilft eine kürzere Frist für die nächste Frage. Am Show lassen sich beide Zeiten getrennt einstellen.

| Regler in Home Assistant | Vorher am Testgerät | Empfehlung |
| --- | ---: | ---: |
| Microphone · End of speech pause | 1,2 s | **1,5 s** |
| Assistant · Follow-up time | 5 s | **3 s** |

Die drei Sekunden gelten für den Beginn der nächsten Frage. Wie lange eine begonnene Frage laufen darf, hängt von der Geräteversion ab. Das maximale Zuhören bleibt unverändert. Die längere Sprechpause kann die Antwort nach einem fertigen Satz um etwa 0,3 Sekunden verzögern.

## Einrichten

1. Öffne in Home Assistant das TECHO5-Gerät. Notiere die bisherigen Werte beider Regler. Prüfe, dass beide Sekunden anzeigen und du den von Mochi verwendeten Assistenten gewählt hast.
2. Stelle die Werte von Hand ein oder [importiere die Skript-Blaupause](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fbitvive%2FHeyMochi%2Fblob%2Fmain%2Fblueprints%2Fscript%2Fheymochi%2Fturn_timing.yaml). [YAML ansehen](../blueprints/script/heymochi/turn_timing.yaml)
3. Bei Verwendung der Blaupause erstellst du daraus ein Skript. Wähle die beiden Regler desselben Show und führe es einmal zwischen Gesprächen aus. Prüfe anschließend beide Werte am Gerät. Bei einem Verbindungsabbruch kann nur einer übernommen worden sein.
4. Frage „Hey Mochi, wie viele Minuten … hat eine Stunde?“ und lass in der Mitte eine Sekunde Pause. Warte die Antwort ab und frage „Und zwei Stunden?“ Bleib danach still und beobachte, wann Mochi wieder ins Zimmer wechselt.

Für den Rückweg stelle beide notierten Werte wieder ein. Das Löschen des Skripts allein setzt sie nicht zurück. Das Skript verändert weder den Mikrofonstatus noch das Sprachmodell. Es ist optional und wird separat vom Setup installiert.

## Was wurde geprüft?

Beide Werte wurden auf einem Show 5 mit angepasstem TECHO5 1.6.84 über Home Assistant einzeln gesetzt und zurückgelesen. In einem lokalen Test mit 576 künstlich geteilten Äußerungen und leiserem zweiten Teil sank die Zahl vorzeitiger Trennungen von 190 bei 1,2 Sekunden auf 8 bei 1,5 Sekunden. Die Pausen betrugen 0,55 bis 1,2 Sekunden. Die Messung erfasst ausschließlich die Satzende-Erkennung dieses Gerätebuilds. Ergebnisse mit anderen Firmwareversionen, Stimmen und Raumgeräuschen können abweichen. Die Blaupause selbst wurde offline geprüft.
