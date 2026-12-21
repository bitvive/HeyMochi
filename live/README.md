# Mochi Live on a TECHO5 Echo Show 5

The HeyMochi Home Assistant repository offers two optional apps for a paired Show, **Mochis Gesprächsanzeige** (display) and **Mochis Echtzeitstimme** (voice). Both also ship in the portable ZIP.

1. Add the HeyMochi repository, install both apps from its section of the Home Assistant app store, and run **HeyMochi Setup** once for the blueprints. Installed repository apps receive OTA updates under **Settings → Updates**. [Add the repository](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbitvive%2FHeyMochi)
2. In the display app, choose your own random display key of at least 24 characters. On the Echo select the Mochi Dashcast dashboard and configure the dashboard server with your Home Assistant host, port 9555 and the same key.
3. For the voice relay, enter your own OpenAI API key, your server's LAN IP and a separate random Echo token. Start the app. It generates a TLS certificate in its data directory. Trust its public certificate on the Echo and verify its SHA-256 fingerprint against the relay startup log. Set the TECHO5 Realtime endpoint to `wss://<server-ip>:9565/voice` with the Echo token and assign the desired wake word. The optional Home Assistant token is for controlling entities exposed to Assist. Enable the MCP server integration for those commands.
4. Save **Mochi** in the Echo's Browser add-on as `http://<server-ip>:9556/?display&live`. Keep the display port on your trusted LAN. If using the tasks and calendar blueprint, set its room URL to `http://<server-ip>:9556/?live`.
5. Create an automation from **Mochis Himmel**, select your home's weather entity and the installed display app and run its actions once. It sends the weather and solar position every five minutes and when the weather changes.
6. Generate a random webhook ID, for example with `openssl rand -hex 24`. Set it as `return_webhook` in the display app, restart that app, and use the same ID in **Nach GPT Live in Mochis Haus zurückkehren**. Select the Show's Browser Showing sensor and its ESPHome add-on command. The local webhook lets the browser resume after a conversation.

On one first-generation Show 5 running TECHO5 v1.6.66, Mochi named the garage and the mint-green car during a voice conversation. An audible “Hey Mochi” woke her from a nap on the futon. The browser resumed automatically after each conversation. The scheduled nap was about 47 minutes and was interrupted for the test. The complete setup installer was verified separately using simulated device discovery.

## Expressive voice

Version 0.4.1 uses the same playful, helpful character in both modes. Keep `speech_model` at `gpt-realtime-1.5` for direct Realtime audio. Set it to `gpt-live-1.1` and restart the voice app for expressive speech with Juni. Use display 0.3.3 to see all seven reply moods. Existing app options without this field keep direct audio.

Realtime handles the microphone, conversation and tools. With GPT-Live enabled, the relay can prepare a second connection during a pause in detected speech. Only the Show commits the turn. If you continue speaking, the display returns to listening. It forwards tool calls immediately. Only completed answers are sent to Live for speech, with delivery instructions and silent audio for timing. The extra session can add latency and API charges. Test playback, interruptions and device confirmations on your hardware. If speech fails, check the device state before repeating an action.

## Moving from local ZIP apps

Home Assistant assigns separate IDs and data directories to local and repository apps. Migrate between conversations.

1. Create a Home Assistant backup that includes Core, both local apps and their data. Keep the two local apps installed. Save their options privately, including the display key, webhook ID, relay options and port mappings.
2. Install the two repository apps. Enter the same options and port mappings. Turn off start-on-boot for the local copies and stop them before starting the new ones, so only one copy uses each port.
3. The new voice app creates a certificate in its own data directory. Verify its SHA-256 fingerprint against the new app log before trusting the public certificate on the Echo. Subsequent updates of the same installed repository app reuse its certificate.
4. In **Mochis Himmel** select the repository display app. Update any other automations that send commands to the old local app ID. Reload automations and run the weather action. Reopen the saved room on the Echo, ask a short question and check the return to the room.

To switch back, stop the repository apps, restore the previous app targets and trusted relay certificate, and start the local copies with their original boot settings. The portable ZIP still includes local build directories for installations that prefer manual updates.
