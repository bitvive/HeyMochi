<p align="center">
  <img src="docs/media/hey-mochi-cover.webp" width="720" alt="HeyMochi! — a little rice cake in a snowy mountain teahouse">
</p>

<h1 align="center">HeyMochi!</h1>

<p align="center">
  A little rice cake who keeps you company on your Echo Show 5.<br>
  Speak to Home Assistant and watch Mochi listen, think and reply.
</p>

<p align="center">
  <a href="#set-up-your-own-echo"><strong>Setup</strong></a> ·
  <a href="#room-views">Rooms</a> ·
  <a href="#winterküche">Films</a> ·
  <a href="#over-the-air-updates">Updates</a> ·
  <a href="mochi_setup/DOCS.md">Guide</a> ·
  <a href="#auf-deutsch">Deutsch</a>
</p>

<p align="center">
  <a href="https://github.com/bitvive/HeyMochi/releases/latest"><img src="https://img.shields.io/github/v/release/bitvive/HeyMochi" alt="Latest release"></a>
  <a href="https://github.com/bitvive/HeyMochi/releases"><img src="https://img.shields.io/github/downloads/bitvive/HeyMochi/total" alt="Total release downloads"></a>
  <a href="#set-up-your-own-echo"><img src="https://img.shields.io/badge/installer-preview-d87934" alt="Installer preview"></a>&nbsp;<a href="#license"><img src="https://img.shields.io/badge/add--on-MIT-39856b" alt="Add-on license MIT"></a>
</p>

<p align="center">
  <a href="https://ko-fi.com/bitvive"><img src="docs/media/coffee.svg" width="244" alt="Buy me a coffee on Ko-fi"></a>
</p>

## Setup 0.6.1 · Less work for the Show 5

![The orange frame shows the whole tile in 0.6.0. The mint frame follows the smaller region sent by 0.6.1.](docs/media/mochi-performance.gif)

**Watch the outlines.** The old display sent the entire orange rectangle whenever Mochi moved. The new one usually sends just the area inside the mint rectangle. Both sides show the same animation, with all 288 contour points. The outlines appear only in this demo.

Across 1,638 simulated frames in seven rooms, the Show had **65.7% fewer pixels to decode** and received **65.1% fewer JPEG bytes** for Mochi. The test covers the animated tiles and excludes room backgrounds and network headers. [Reproduce the measurement](scripts/measure-tiles.py) with the display app dependencies installed.

The live room draws the first reaction as soon as you touch Mochi. During a spoken question, a pause can trigger a thinking gesture and prepare the optional GPT-Live connection. Keep talking and Mochi returns to listening. The Show still decides when the question ends.

[Download Setup 0.6.1](https://github.com/bitvive/HeyMochi/releases/tag/setup-v0.6.1) · [What's new](mochi_setup/CHANGELOG.md) · [Watch the gesture comparison from 0.6.0](docs/media/mochi-dialog.gif)

## Set up your own Echo

[![Setup starten · In progress](docs/media/setup-in-progress.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbitvive%2FHeyMochi)

**Hardware testing is limited to one privately used first-generation Echo Show 5** (2019, H23K37, `checkers`) with older stock firmware and TECHO5 v1.6.66. The original Fire OS build is unconfirmed. The public installer is a preview.

1. Start with TECHO5 running on the Echo. Pair it with your Home Assistant through ESPHome. If discovery fails, enter the address and pairing key shown on the Echo into your own Home Assistant.
2. Use **Setup starten** above. In the Home Assistant OS app store install and start **HeyMochi Setup**. It checks for a connected TECHO5 Show 5 before installing the room and automation blueprints. If several are paired, set the app's **satellite** option to the intended Assist satellite entity ID.
3. In your own Home Assistant, open **/local/heymochi/setup.html**. Connect your own OpenAI or Anthropic account, optionally authorize Google Calendar or Tasks, and assign your voice assistant to the Echo. The guide also covers the TECHO5 browser, wake word and an end-to-end voice test.

[Deutsche Schritt-für-Schritt-Anleitung](mochi_setup/DOCS.md) · [Portable setup ZIP and checksum](https://github.com/bitvive/HeyMochi/releases/tag/setup-v0.6.1) · [TECHO5 firmware project](https://github.com/HuskerMinion/techo5)

## Conversation timing

Give Mochi **1.5 seconds** of quiet before she answers and **3 seconds** to wait for a follow-up after her reply. These optional Show 5 settings leave more room for a breath mid-question and shorten the wait when you’re done. [Setup and test results in German](docs/turn-timing.md) · [Home Assistant script blueprint](blueprints/script/heymochi/turn_timing.yaml)

## Over-the-air updates

On Home Assistant OS, open **Settings → Updates** for **HeyMochi Setup** and the optional **Mochis Gesprächsanzeige** (display) and **Mochis Echtzeitstimme** (voice) apps installed from this repository. Home Assistant downloads the update over the network. The Echo keeps its saved room URL.

After updating Setup from 0.3.1, **start it once** to apply the files. For future releases, the included **HeyMochi-Setup nach Updates anwenden** blueprint can do that automatically. Update the display and voice between conversations. If you installed them from a ZIP, follow the one-time migration steps for your options and relay certificate. [Updates und Wiederherstellung](mochi_setup/DOCS.md#ota-updates) · [Live app migration](live/README.md#moving-from-local-zip-apps)

For a release, bump `version` in each changed app's `config.yaml` and update its `CHANGELOG.md`. Room assets are shared by Setup and the display. Bump the Setup version for a new portable ZIP. Run `python3 scripts/build-setup.py --refresh`, review the generated display files and manifest, then run `python3 scripts/check-setup.py dist/HeyMochi-Setup.zip`. Home Assistant reads the repository's default branch. The release workflow builds all three app images before publishing the versioned download.

## Mochi’s expressions

Tap either cheek for a wink, or press and drag gently to squish Mochi. Try all 16 gestures under **Mochis Mimik**. **Gespräch vorspielen** previews five lines using a local German browser voice when available. Choose **Mit Mochi rätseln** for a short puzzle in each room, with hints and explanations in German. The [optional voice app](live/README.md#expressive-voice) can pair GPT-Live delivery with matching facial expressions.

## Christmas at Mochi’s house

![Mochi hangs a red bauble on the Christmas tree beside the snowy window](docs/media/rooms/weihnachten.jpg)

From the first Sunday of Advent through January 6, the six original rooms each have two extra activities. Tap the tree to hang an ornament, ice cinnamon stars in the kitchen or try on a Santa hat in the laundry room. Choose **Weihnachtsrunde · 30 Min.** to tour all seven rooms. Mochi returns to her usual routine after half an hour. Naps and bedtime still take priority.

For a seasonal preview, open the room with `?fest=an&runde=30` during waking hours. Use `?fest=aus` to see the regular rooms. [Weihnachten im Haus](mochi_setup/DOCS.md#weihnachten-im-haus)

## Room views

Mochi spends her day in seven rooms. Choose **Mochis kleine Abenteuer** to play one of eleven short stories. In the simulator room she solders a board, tests her code and takes the racing rig for a spin. Select a scene to open the full 960 × 480 browser view.

| Winter room | Kitchen |
| --- | --- |
| [![Mochi lifts a cup of tea by the snowy window](docs/media/rooms/winterstube.webp)](docs/media/rooms/winterstube.webp) | [![Mochi stands at the chopping board beside the soup pot](docs/media/rooms/kueche.webp)](docs/media/rooms/kueche.webp) |

| Bathroom | Bedroom |
| --- | --- |
| [![Mochi peeks over the rim of a wooden soaking tub](docs/media/rooms/bad.webp)](docs/media/rooms/bad.webp) | [![Mochi stretches on the futon](docs/media/rooms/schlafzimmer.webp)](docs/media/rooms/schlafzimmer.webp) |

| Laundry room | Garage |
| --- | --- |
| [![Mochi tends to the laundry beside the washing machine](docs/media/rooms/waschraum.webp)](docs/media/rooms/waschraum.webp) | [![Mochi polishes the headlight of a little green car](docs/media/rooms/garage.webp)](docs/media/rooms/garage.webp) |

[![Racing simulator, developer desk and electronics bench](mochi_setup/payload/www/heymochi/assets/haus/simulator.webp)](mochi_setup/payload/www/heymochi/assets/haus/simulator.webp)

<!-- heymochi-films:start -->

## Winterküche

A snowy evening with Mochi, a bowl of udon and a nearly empty jar of miso. Both films are in German.

| Teaser | Trailer |
| --- | --- |
| [<img alt="Teaser · 18 s" width="198" src="docs/media/videos/teaser.webp">](https://github.com/bitvive/HeyMochi/releases/download/winterkueche-78563e1b82ad2a6c/HeyMochi-Teaser.mp4) | [<img alt="Trailer · 36 s" width="198" src="docs/media/videos/trailer.webp">](https://github.com/bitvive/HeyMochi/releases/download/winterkueche-78563e1b82ad2a6c/HeyMochi-Trailer.mp4) |
| [Teaser · 18 s · MP4](https://github.com/bitvive/HeyMochi/releases/download/winterkueche-78563e1b82ad2a6c/HeyMochi-Teaser.mp4) | [Trailer · 36 s · MP4](https://github.com/bitvive/HeyMochi/releases/download/winterkueche-78563e1b82ad2a6c/HeyMochi-Trailer.mp4) |

[Bildergalerie · Kampagne, sechs Zimmer und Animationen](docs/media/README.md)

<!-- heymochi-films:end -->

## On the Show 5

| In the winter room | During a conversation |
| --- | --- |
| [![Mochi at a low tea table in her wooden winter room](docs/media/winterstube.webp)](docs/media/winterstube.webp) | [![TECHO5 showing Mochi beside the simulator's sample weather conversation](docs/media/listening-show5.png)](docs/media/listening-show5.png) |
| The companion browser scene, captured during a tea break. | The listening animation in TECHO5’s Show 5 simulator, with sample dialogue. |

The voice add-on brings **46 animation frames** to the five stages of an Assist turn. TECHO5 plays them alongside its captions. The winter room is a separate browser scene.

| Listening | Thinking | Replying | Done | Try again |
| :---: | :---: | :---: | :---: | :---: |
| ![Mochi listening](frames/listening_05.png) | ![Mochi thinking](frames/thinking_05.png) | ![Mochi replying](frames/replying_05.png) | ![Mochi at the end of a turn](frames/done_04.png) | ![Mochi when a turn fails](frames/failed_02.png) |

## Live room on the Echo Show 5

The portable release includes optional local Home Assistant apps for room-aware Realtime conversations, weather and daylight. On a physical Show 5, Mochi described the car she was polishing, woke to an audible “Hey Mochi” on the futon and resumed her routine after both conversations. [Live setup and device test](live/README.md)

## Native turn animations

[Native add-on v0.2.0](https://github.com/bitvive/HeyMochi/releases/tag/v0.2.0) · [Catalog submission #26](https://github.com/HuskerMinion/techo5-addons/issues/26)

The initial target is the **first-generation Echo Show 5** (`checkers`) running TECHO5 v1.6.66. Installation of this optional native turn style becomes available after the TECHO5 maintainer reviews the add-on and publishes it in the signed catalog.

1. On the device’s setup page, open **System → Add-ons** and install **Mochi**.
2. Select **Mochi** under **Turn screen**.
3. Start an Assist conversation on the Show. Mochi’s listening animation appears when the microphone opens.

![Wordless three-panel manga of Mochi hearing a sound, thinking over tea and bouncing up](docs/media/tea-break.webp)

## Build and verification

Mochi sends its embedded images and animation pack over TECHO5’s local add-on socket at startup. The single capability, `turn.style`, lets TECHO5 draw the frames. Audio, transcripts and Home Assistant actions stay with the existing voice pipeline. The add-on opens no ports and writes no application state.

To reproduce the static ARMv7 binary with Go 1.27.4, run the following command at the repository root.

```sh
CGO_ENABLED=0 GOOS=linux GOARCH=arm GOARM=7 go build -mod=readonly -trimpath -buildvcs=false -ldflags="-s -w" -o techo5-turn-mochi-arm .
```

The release workflow validates `addon.json` with TECHO5’s `mkcatalog` and runs the ARM binary through QEMU against TECHO5’s Show 5 simulator. All five phase images must render at 960 × 480 before publication. The release includes the binary, manifest, licenses and SHA-256 checksums. [Build and simulator results](https://github.com/bitvive/HeyMochi/actions/runs/47829303479)

## Auf Deutsch

**Mochi unterbricht dich oder wartet zu lange?** [Sprechpause und Anschlussfragen getrennt einstellen](docs/turn-timing.md).

**Privat erprobt auf einem einzigen Echo Show 5 Gen 1 mit älterer Firmware und TECHO5 v1.6.66.** Der Setup-Button installiert das Repository in der eigenen Home-Assistant-Instanz. Die Einrichtung prüft den verbundenen Echo und führt zu den persönlichen KI- und Google-Zugängen. [Zur Anleitung](mochi_setup/DOCS.md)

Mochi begleitet ein Sprachgespräch mit fünf Animationen. Ihre Augen verraten, ob sie zuhört, nachdenkt oder antwortet. Auch für den Abschluss und für eine fehlgeschlagene Anfrage hat sie eine eigene Bewegung. Nach der Aufnahme in den signierten TECHO5-Katalog kannst du **Mochi** auf dem Echo Show 5 unter **System → Add-ons** installieren und unter **Turn screen** auswählen.

## License

The add-on code and its 46 animation frames are distributed under the MIT license. The frames use AI-assisted character artwork. The cover illustration and manga were created with ImageGen from the project’s own character and room references. The release includes the third-party notices for Go and TECHO5. [License](LICENSE)
