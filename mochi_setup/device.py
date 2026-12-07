"""Check the live ESPHome satellite through the installation's own Home Assistant."""
import getpass
import json
import os
from pathlib import Path
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request

QUERY = """
{% set found = namespace(items=[]) %}
{% for satellite in states.assist_satellite %}
  {% set id = satellite.entity_id %}
  {% set entry = config_entry_id(id) %}
  {% set model = device_attr(id, 'model') or '' %}
  {% if entry and config_entry_attr(entry, 'domain') == 'esphome'
      and device_attr(id, 'manufacturer') == 'TECHO5' and model.startswith('Echo Show 5 ') %}
    {% set active = has_value(id) and not is_state_attr(id, 'restored', true)
       and config_entry_attr(entry, 'state') == 'loaded' %}
    {% set found.items = found.items + [dict(id=id, online=active, model=model)] %}
  {% endif %}
{% endfor %}
{{ found.items | to_json }}
"""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def select(devices, wanted):
    if not isinstance(devices, list) or not all(isinstance(item, dict) for item in devices):
        raise ValueError("Unexpected Home Assistant response.")
    if wanted:
        if not re.fullmatch(r"assist_satellite\.[a-z0-9_]+", wanted):
            raise ValueError("Use the complete assist_satellite entity ID.")
        devices = [item for item in devices if item.get("id") == wanted]
    if not devices:
        raise ValueError("Kein passender TECHO5. Echo einschalten und über ESPHome koppeln. "
                         "Bei manueller Kopplung Adresse und Schlüssel vom Echo verwenden.")
    if len(devices) != 1:
        raise ValueError("Mehrere Echo Show 5 gefunden. In der App-Option satellite oder mit "
                         "--satellite die Entitäts-ID des gewünschten Assist-Satelliten auswählen.")
    if devices[0].get("online") is not True:
        raise ValueError("Der gewählte TECHO5 ist offline. ESPHome-Verbindung prüfen und Setup erneut starten.")
    return devices[0]


def check(ha_url, satellite):
    if ha_url:
        origin = urlsplit(ha_url)
        if (not origin.hostname or origin.username is not None or origin.password is not None
                or origin.path not in ("", "/") or origin.query or origin.fragment
                or not (origin.scheme == "https" or (origin.scheme == "http" and
                        origin.hostname in ("localhost", "127.0.0.1", "::1")))):
            raise ValueError("Use your HTTPS Home Assistant origin or HTTP on loopback.")
        endpoint = ha_url.rstrip("/") + "/api/template"
        token = getpass.getpass("Home Assistant admin access token (hidden, for this run): ")
    else:
        endpoint = "http://supervisor/core/api/template"
        token = os.environ.get("SUPERVISOR_TOKEN")
        if not token:
            raise ValueError("Outside the Home Assistant app, pass --ha-url for your instance.")
        options = json.loads(Path("/data/options.json").read_text())
        satellite = satellite or options.get("satellite", "")
    if not token:
        raise ValueError("Home Assistant access is required for the device check.")
    request = Request(endpoint, headers={"Content-Type": "application/json", "Authorization": "Bearer " + token},
                      data=json.dumps({"template": QUERY}).encode())
    opener = build_opener(ProxyHandler({}), NoRedirect())
    try:
        with opener.open(request, timeout=12) as response:
            devices = json.load(response)
    except HTTPError as error:
        raise ValueError(f"Home Assistant denied the device check (HTTP {error.code}).") from None
    except (URLError, TimeoutError, ValueError):
        raise ValueError("Home Assistant did not answer the device check. Check the connection and retry.") from None
    chosen = select(devices, satellite)
    print("TECHO5 Echo Show 5 ist über ESPHome erreichbar.")
    if "checkers" not in chosen.get("model", ""):
        print("Dieser Echo gehört nicht zur privat getesteten ersten Generation.")
