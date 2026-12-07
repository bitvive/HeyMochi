# HeyMochi!

Mochi is a little rice cake with a different animation for each phase of a Home Assistant voice conversation on a TECHO5 Echo Show 5.

| Listening | Thinking | Replying | Done | Failed |
| --- | --- | --- | --- | --- |
| ![Listening](frames/listening_05.png) | ![Thinking](frames/thinking_05.png) | ![Replying](frames/replying_05.png) | ![Done](frames/done_04.png) | ![Failed](frames/failed_02.png) |

Mochi registers 46 embedded pictures with TECHO5 over the local add-on socket at startup. TECHO5 plays them beside the conversation text as each phase begins. The only capability is `turn.style`. The add-on opens no ports, reads no audio or transcripts, and makes no network requests. It keeps no settings or cache on disk.

## Installation

Once Mochi appears in your device's signed catalog, open **System → Add-ons**, install **Mochi**, then choose **Mochi** under **Turn screen**. Start an Assist conversation on the Show to see it listen and reply. The initial target is the first-generation Echo Show 5 (`checkers`) with TECHO5 v1.6.66 and the Linux ARMv7 build.

## Build and verification

The Go toolchain builds the program and artwork into one static executable. To reproduce the v0.2.0 build with Go 1.27.4:

```sh
CGO_ENABLED=0 GOOS=linux GOARCH=arm GOARM=7 go build -mod=readonly -trimpath -buildvcs=false -ldflags="-s -w" -o techo5-turn-mochi-arm .
```

The release workflow validates `addon.json` with TECHO5's `mkcatalog` and runs the ARM binary through QEMU against TECHO5's Show 5 simulator. All five phase images must render before it publishes the binary, manifest, licenses and SHA-256 checksums. [TECHO5 add-on catalog and review process](https://github.com/HuskerMinion/techo5-addons#for-authors-getting-an-add-on-listed)

## License

The Mochi code and the 46 animation frames are distributed under the MIT license. The frames were composed from AI-assisted character artwork. Third-party notices are included for the Go runtime and TECHO5.
