<div align="center">

<img src="icon.ico" width="96" alt="Stage icon">

# Stage

**Your screen, directed.** Play a flow of photos and videos on a second display, then cut to a live window and back.

Rust · WebView2 · Windows first

</div>

## Features
- **Flows:** several named playlists of images and videos, with a time per image
- **Game Bar:** a compact always-on-top controller for flows, windows and breaks
- **Live windows:** show any open window, then return to the flow (macOS and Linux experimental)
- **Transitions:** 20 for photos and videos, three speeds
- **Capture options:** window thumbnails, cursor on/off, FPS, two engines (Windows)

## Install
Download this repo, then:

| System | Run |
|---|---|
| Windows | `install.bat` |
| macOS / Linux (experimental, untested) | `bash install.sh` |

The first run builds from source and needs an internet connection.

## Shortcuts (while live)
| Key | Action |
|---|---|
| `F4` | Return to flow |
| `Shift+F4` | Stop output |
| `F6` | Show or hide Game Bar |
| `F7` `F8` `F9` | Previous, pause, next |
| `F10` | Break |

The earlier Electron version is on the [`electron` branch](../../tree/electron).

---
<p align="right">Build by <a href="https://shivanshu.runs-on.dev/">Shivanshu Agarwal</a></p>
