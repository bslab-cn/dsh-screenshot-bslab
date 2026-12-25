# DSH Instant Screenshot & Retina Markup Tool (`dsh-screenshot-bslab` v0.2.3)

> [简体中文](./README.md) | **English** | Website: [bslab.cn](https://bslab.cn)
>
> **v0.2.3 Highlights**: Automatically converts `TIFF` and `JPEG` macOS clipboard images to PNG via `sips` for instant markup, reuses captured temp files directly with async file I/O when copying to clipboard, and restores hidden host windows on unload.

Bring a **WeChat / Snipaste-grade screenshot and annotation workflow** directly into **DeepSeek Harness (DSH)** (by BSLab, zero runtime dependencies, full **DSH 0.2.x / 0.3.0+** support).

Stop switching apps just to show an error or UI bug to AI: press **`Option + A`** inside DSH → drag to snip → mark with boxes, arrows, numbered badges (①②③), or privacy mosaic → press **`Enter`** to drop it straight into the composer.

---

## Key Features

1. **One-Click Composer Button & `Option + A` Shortcut**
   - Mounts a native scissors button + quick menu right inside the chat composer, with optional **Auto-Hide DSH Window** before capture and automatic restore afterward.
2. **Retina Markup Overlay (8 Built-In Tools)**
   - Press `1`–`8` to switch instantly: `1` Rectangle, `2` Arrow, `3` Auto-Numbered Callouts (①②③), `4` Freehand Pen, `5` Highlighter, `6` Privacy Mosaic / Redaction, `7` Text, `8` Lossless Re-Crop.
   - Includes 6 palette colors, 3 stroke widths, `⌘Z` undo, `⌘⇧Z` redo, `⌘C` copy-only, `Enter` attach to composer, and an optional **No-Overlay Direct Paste** mode.
3. **Annotate Clipboard Images**
   - Pull any image already in your system clipboard straight into the markup overlay before sending.
4. **In-Memory Recent History (Zero Disk Residue)**
   - Keeps the last 6 captures in memory only (never persisted to disk) for instant re-attach or re-editing.
5. **Security & Cross-Platform Support**
   - Protected by DSH `0.3.0` peer auth pass-through + same-origin CSRF guard; temporary captures use private `0700` directories and are deleted immediately after read.
   - Native capture on **macOS** (`screencapture`) and **Linux** (`gnome-screenshot` / `xfce4-screenshooter` / `scrot`), with automatic browser `getDisplayMedia` fallback on **Windows** and remote web sessions.

---

## Installation

```bash
dsh plugin add dsh-screenshot-bslab
```

Or search **`dsh-screenshot-bslab`** (or keywords: `screenshot`, `snip`, `annotation`, `markup`, `mosaic`, `clipboard`) in the DeepSeek Harness Plugin Market and click Install.

## Changelog

### v0.2.3
- Added automatic `TIFF` / `JPEG` macOS clipboard fallback conversion to PNG via `sips`, and reused captured screenshot files directly when copying to clipboard with async file I/O.
- Isolated route registration per `webServer` via `WeakSet` and guaranteed host window visibility restoration if unloaded mid-capture.

### v0.2.2
- Scoped screenshot delivery strictly to the initiating target session to prevent cross-session mis-insertion when async captures finish.
- Improved async UI cleanup and teardown for the capture/annotation overlay.

### v0.2.1
- Added vector icon, bilingual marketplace metadata, and search keywords.
- Added DSH `0.3.0` peer auth pass-through, `connection.admit` rejection object compatibility, and explicit reporting when macOS `screencapture` exits unexpectedly.

### v0.2.0
- Released as `dsh-screenshot-bslab` with the 8-tool Retina markup overlay, lossless re-crop, clipboard annotation, in-memory history, CSRF guard, `0700` temp dirs, and cross-platform browser fallback.

## Local Testing

```bash
npm test
```

## License

MIT License · BSLab ([GitHub](https://github.com/bslab-cn/dsh-screenshot-bslab))
