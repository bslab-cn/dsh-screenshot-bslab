# dsh-screenshot-bslab

WeChat-style one-click screenshot & annotation plugin for DeepSeek Harness (DSH), with zero external runtime dependencies.

## Features

- **Composer Quick Button & Shortcut**: Adds a scissors button + options menu to the chat composer, plus an in-app `Option + A` (`⌥A`) shortcut.
- **Smart Window Hide**: Optionally hides the DSH window before capturing and restores focus automatically after capture or cancellation.
- **Retina HiDPI Annotation Overlay**:
  - 8 built-in tools: `1` Rectangle, `2` Arrow, `3` Auto-increment Step Badges (`①②③`), `4` Pen, `5` Highlighter, `6` Pixel Mosaic, `7` Text, `8` Lossless Crop.
  - Full keyboard workflow: `⌘Z` Undo, `⌘⇧Z` Redo, `⌘C` Copy, `Enter` Attach to Composer, `Esc` Cancel.
  - Instant-attach toggle to skip annotation when speed matters.
- **Clipboard Annotation & In-Memory History**: Annotate any image already in your clipboard, or re-insert/re-annotate the last 6 captures stored strictly in memory.
- **Security & Cross-Platform**:
  - Protected by DSH connection admission and strict local-origin CSRF guards; temporary PNGs live inside `0700` private directories and are purged immediately.
  - Native macOS (`screencapture`) and Linux tool auto-detection, with seamless browser `getDisplayMedia` fallback on Windows or remote Web sessions.

## Test

```bash
npm test
```
