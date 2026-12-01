<div align="center">

<img src="assets/banner.svg" alt="Stage" width="100%">

# 🎬 STAGE

### Send **one app window** to any display — no taskbar, no title bar, no Windows UI.

*Think of it as a clean "program output" for your PC. Pick a window, pick a screen, go live.*

![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0a0b0c?style=for-the-badge&logo=windows&logoColor=d4ff3a)
![Electron](https://img.shields.io/badge/electron-33-0a0b0c?style=for-the-badge&logo=electron&logoColor=d4ff3a)
![Transitions](https://img.shields.io/badge/transitions-20-0a0b0c?style=for-the-badge&labelColor=0a0b0c&color=d4ff3a)
![FPS](https://img.shields.io/badge/up%20to-144%20fps-0a0b0c?style=for-the-badge&labelColor=0a0b0c&color=d4ff3a)

</div>

---

## 👋 What is Stage?

You have a laptop or PC, and an HDMI display, projector or TV. You want to show **just one app** on it (a presentation, a game, a browser tab, a DAW, whatever) without dragging windows around, without the taskbar peeking in, and without your mouse wandering off to the wrong screen.

That's Stage.

You pick a window from a live grid, choose the output screen, hit **Go live**, and that window (and only that window) appears fullscreen on the other display. While you're live you can **switch to another app with a cinematic transition**, the way a video switcher does, but for regular desktop apps.

Your PC screen is never touched. Your real mouse and keyboard stay on your PC.

---

## 🖼️ Preview

<div align="center">
<img src="assets/preview.svg" alt="Stage control panel" width="90%">
<br><sub>Illustration of the control panel. Replace it with a real screenshot (<code>assets/screenshot.png</code>) whenever you like.</sub>
</div>

---

## ✨ Features

| | |
|---|---|
| 🪟 **Single-window output** | Captures one window, not the whole desktop. No taskbar, no notifications, no clutter. |
| 🖥️ **Visual screen picker** | A mini map of your monitors. Click the one you want as output. |
| 🔒 **Never touches your PC screen** | Stage refuses to output to the screen it's running on. The output window is non-focusable and click-through. |
| 🖱️ **Cursor on/off, instantly** | Toggle the mouse cursor on the output while live, no restart. |
| 🎞️ **20 transitions** | Cut, Fade, Dip, Flash, Blur, Morph, Dolly, Zoom, Slide, Push, Parallax, Sheet, Cube, Flip, Carousel, Glide, Wipe, Iris, Split, Shutter. |
| ⏱️ **3 durations** | 0.4s, 0.8s or 1.4s. |
| 📐 **4 scaling modes** | Fit, Fill (with blurred backdrop), Crop, Stretch. |
| 🚀 **Up to 144 fps** | 30 / 60 / 120 / 144, or **Match** the output screen's refresh rate. |
| ⌨️ **Global shortcuts** | Switch apps or stop the output from *anywhere*, even while another app has focus. |
| 🔁 **Live switching** | Click another window card, press `1`–`9`, or use the hotkeys. The output transitions to the new app. |
| 🧠 **Two capture engines** | *Precise* (custom, cursor-free, works even if the window is covered) and *Native* (Chromium's own capture). |

---

## 🚀 Quick start

### The easy way (recommended)

1. Install **[Node.js LTS](https://nodejs.org)**
2. Double-click **`build.bat`**

That's it. It will:

1. Install dependencies
2. Build `Stage.exe`
3. Copy it to `%LOCALAPPDATA%\Stage`
4. Drop a **Stage** shortcut on your **Desktop** and in the **Start menu**

After that you never need the terminal again. Just open Stage from the shortcut.

> 💡 Close Stage before re-running `build.bat`, otherwise Windows won't let it overwrite the installed copy.

### The developer way

```bash
npm install
npm start
```

### Make a portable .exe

```bash
npm run dist
```

The portable build lands in `/dist` (uses `electron-builder`).

---

## 🎮 How to use it

1. **Pick a window.** Open the app you want to show (on your main screen) and click its card in the grid. Cards refresh every few seconds.
2. **Pick the output screen.** Click the monitor in the mini map. Your own screen is greyed out and marked *Your PC · untouched*.
3. **Tweak options** (cursor, scaling, fps, engine, transition, duration).
4. **Hit Go live.** The output opens on the other screen.
5. **Switch whenever you like.** Click another card, press a number key, or use the hotkeys. Stage will play your chosen transition.
6. **Stop** with the big red button or `Ctrl` + `Alt` + `S`.

### ⌨️ Shortcuts

| Shortcut | What it does | Works from |
|---|---|---|
| `Ctrl` + `Alt` + `→` | Next app | Anywhere |
| `Ctrl` + `Alt` + `←` | Previous app | Anywhere |
| `Ctrl` + `Alt` + `S` | Stop the output | Anywhere |
| `1` – `9` | Jump to the Nth window card | Stage control window |

---

## 🎛️ Options explained

### Scaling

| Mode | What you get |
|---|---|
| **Fit** | Whole app visible, black bars if the aspect ratio doesn't match. |
| **Fill** *(default)* | Whole app visible, and the bars are filled with a soft blurred copy of the app. Nothing gets cut off. |
| **Crop** | Zooms in to cover the whole screen. Edges get cut. |
| **Stretch** | Ignores aspect ratio and fills the screen. |

### Frame rate

- **Match** reads the output screen's refresh rate from Windows and uses that.
- **30 / 60 / 120 / 144** are fixed targets.
- In the Precise engine every frame is grabbed *and* JPEG-compressed, so 120–144 fps needs a fast CPU. If it can't keep up, it just runs as fast as it can. Drop to 60 or try Native.

### Capture engine

| | **Precise** (default) | **Native** |
|---|---|---|
| How | Custom C# helper using `PrintWindow` | Chromium `getDisplayMedia` |
| Captures covered windows | ✅ Yes | ⚠️ Depends on Chromium |
| Cursor | Drawn by Stage, only while your real mouse is over that app | Decided by Chromium |
| Cursor toggle | Instant | Restarts the capture |
| Best for | Almost everything | Fallback if Precise shows a black picture (some GPU / DRM apps) |

If the Precise helper can't compile on a PC, Stage automatically falls back to Native and tells you.

### Transitions

| Style | Names |
|---|---|
| **Simple** | Cut · Fade · Dip *(through black)* · Flash *(through white)* · Blur |
| **Motion** | Zoom · Slide · Push · Wipe |
| **Cinematic** | Morph · Dolly · Glide · Carousel |
| **iOS-inspired** | Parallax · Sheet |
| **3D** | Cube · Flip |
| **Reveal** | Iris · Split · Shutter |

Hover any button in the app for a one-line description.

---

## 🧠 How it works (for the curious)

```
 ┌────────────────────┐   stdout (binary packets)   ┌──────────────────────┐
 │  helper.exe (C#)   │ ───────────────────────────▶│   Electron main      │
 │  PrintWindow +     │                             │   main.js            │
 │  cursor tracking   │◀─── stdin closes = quit ────│                      │
 └────────────────────┘                             └──────────┬───────────┘
                                                               │ IPC
                                                    ┌──────────▼───────────┐
                                                    │  Output window       │
                                                    │  project.html / .js  │
                                                    │  canvas + transitions│
                                                    └──────────────────────┘
```

**The Precise engine** is a tiny C# program that Stage compiles *once* on first launch using the `csc.exe` that ships with every Windows install. No SDK needed, takes about 3 seconds, and it's cached in your user data folder (recompiled only if `helper.cs` changes).

It does two jobs on separate threads:

- **Frames:** grabs the window with `PrintWindow(PW_RENDERFULLCONTENT)` (so GPU-rendered apps like Chrome work), crops off the invisible window shadow using DWM bounds, scales it down to the output resolution and sends it as a JPEG.
- **Cursor:** every ~8 ms it reports where the real mouse is relative to the captured window, whether the pointer is *actually over that app* (not covered by something else), and which cursor shape is active. Each new shape is rendered on black and on white, and the true per-pixel alpha is recovered from the difference, so cursors look right on the output.

Everything goes over stdout as simple length-prefixed packets:

| Type | Meaning |
|---|---|
| `1` | JPEG frame |
| `2` | Cursor position / state |
| `3` | New cursor shape (PNG) |
| `9` | Source window was closed → output stops |

The **output window** decodes frames onto a canvas and draws its own cursor on top. Transitions are plain Web Animations on two stacked layers (old app / new app), so they're smooth and cheap.

When you switch apps, Stage spins up a fresh helper for the new window, waits for its first frame, plays the transition, then retires the old one. No black flashes.

---

## 📁 Project structure

```
stage/
├── main.js          # Electron main process: windows, helper lifecycle, shortcuts, IPC
├── preload.js       # Safe bridge between UI and main (contextBridge)
├── index.html       # Control panel UI
├── renderer.js      # Control panel logic
├── styles.css       # Control panel styling
├── project.html     # Output window shell
├── project.js       # Output rendering, cursor drawing, all 20 transitions
├── helper.cs        # Windows capture helper (compiled on first run)
├── build.bat        # One-click build + install + shortcuts
├── package.json
└── README.md
```

---

## 🛟 Troubleshooting

**"No second screen detected"**
Plug in your HDMI display, press `Win` + `P` and choose **Extend**. *Duplicate* mode counts as a single screen, so Stage can't use it.

**The output is black**
Switch the **Capture engine** to **Native**. Some GPU / DRM-protected apps don't play nice with `PrintWindow`.

**Output is choppy at high fps**
Precise compresses every frame on the CPU. Try 60 fps, or switch to Native.

**The picture froze**
Don't *minimize* the source app. Windows stops rendering minimized windows. Leave it on your main screen, or cover it with other windows (that's fine).

**"Precise engine could not start on this PC"**
The helper failed to compile (usually because the .NET Framework 4 compiler is missing or blocked). Stage keeps working in Native mode; cursor control is just more limited.

**`build.bat` fails**
Make sure Node.js is installed and you're online (it downloads Electron and the packager). Close any running Stage instance first.

**Can't find my window in the grid**
Minimized, hidden or empty windows aren't listed. Stage's own windows are filtered out on purpose.

---

## 📝 Good to know

- Stage is **Windows-only** (the capture helper uses Win32 APIs).
- Stage never takes keyboard focus on the output screen, and the output window ignores mouse events.
- Cursor, scaling and fit changes apply **instantly** while live. Fps and engine changes restart the capture.
- If you close the source app while live, the output closes by itself.

---

## 🧰 Built with

- [Electron](https://www.electronjs.org/) 33
- Vanilla JS + Canvas + Web Animations API (no frameworks)
- C# (.NET Framework 4, compiled with the built-in `csc.exe`)
- [@electron/packager](https://github.com/electron/packager) / [electron-builder](https://www.electron.build/)

---

<div align="center">

### Created by **Shivanshu Agarwal** ✨

*If Stage saved you from a dragged window or a rogue taskbar, a ⭐ goes a long way.*

</div>
