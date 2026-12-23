window.__ModuleLoader__.load({
  id: "dsh-screenshot-bslab",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const name = "dsh-screenshot-bslab";
    const inject = ["slots"];

    const STORAGE_KEY = "dsh-screenshot:prefs:v1";
    const STYLE_ID = "dsh-screenshot-styles";
    const MODAL_ROOT_ID = "dsh-screenshot-modal-root";
    const TOAST_ROOT_ID = "dsh-screenshot-toast-root";

    const DEFAULT_PREFS = Object.freeze({
      autoAnnotate: true,
      hideWindowByDefault: false,
      copyToClipboard: true,
      shortcutEnabled: true,
      playSound: false,
    });

    const PALETTE = [
      { id: "red", value: "#ef4444", label: "红色" },
      { id: "amber", value: "#f59e0b", label: "橙黄" },
      { id: "blue", value: "#3b82f6", label: "蓝色" },
      { id: "green", value: "#10b981", label: "绿色" },
      { id: "white", value: "#ffffff", label: "白色" },
      { id: "black", value: "#111827", label: "黑色" },
    ];

    const STROKE_SIZES = [
      { id: "sm", value: 3, label: "细" },
      { id: "md", value: 5, label: "中" },
      { id: "lg", value: 9, label: "粗" },
    ];

    function getReact() {
      try {
        const mod = require("react");
        return mod?.default || mod || null;
      } catch {
        return globalThis.React || null;
      }
    }

    function loadPrefs() {
      try {
        const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
        if (!raw) return { ...DEFAULT_PREFS };
        const parsed = JSON.parse(raw);
        return {
          autoAnnotate:
            typeof parsed?.autoAnnotate === "boolean"
              ? parsed.autoAnnotate
              : DEFAULT_PREFS.autoAnnotate,
          hideWindowByDefault:
            typeof parsed?.hideWindowByDefault === "boolean"
              ? parsed.hideWindowByDefault
              : DEFAULT_PREFS.hideWindowByDefault,
          copyToClipboard:
            typeof parsed?.copyToClipboard === "boolean"
              ? parsed.copyToClipboard
              : DEFAULT_PREFS.copyToClipboard,
          shortcutEnabled:
            typeof parsed?.shortcutEnabled === "boolean"
              ? parsed.shortcutEnabled
              : DEFAULT_PREFS.shortcutEnabled,
          playSound:
            typeof parsed?.playSound === "boolean" ? parsed.playSound : DEFAULT_PREFS.playSound,
        };
      } catch {
        return { ...DEFAULT_PREFS };
      }
    }

    function savePrefs(next) {
      try {
        globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
    }

const MAX_HISTORY_ITEMS = 6;
    const recentHistory = [];
    const historyListeners = new Set();

    function pushHistoryEntry(entry) {
      if (!entry?.dataUrl) return;
      const item = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        dataUrl: entry.dataUrl,
        rawDataUrl: entry.rawDataUrl || entry.dataUrl,
        filename: entry.filename || "dsh-screenshot.png",
        width: entry.width || 0,
        height: entry.height || 0,
        createdAt: Date.now(),
      };
      recentHistory.unshift(item);
      if (recentHistory.length > MAX_HISTORY_ITEMS) {
        recentHistory.length = MAX_HISTORY_ITEMS;
      }
      for (const fn of historyListeners) {
        try {
          fn([...recentHistory]);
        } catch {}
      }
    }

    function clearHistory() {
      recentHistory.length = 0;
      for (const fn of historyListeners) {
        try {
          fn([]);
        } catch {}
      }
    }

    function subscribeHistory(fn) {
      historyListeners.add(fn);
      return () => historyListeners.delete(fn);
    }

    const prefListeners = new Set();
    let currentPrefs = loadPrefs();

    function updatePrefs(patch) {
      currentPrefs = { ...currentPrefs, ...patch };
      savePrefs(currentPrefs);
      for (const fn of prefListeners) {
        try {
          fn(currentPrefs);
        } catch {}
      }
      return currentPrefs;
    }

    function subscribePrefs(fn) {
      prefListeners.add(fn);
      return () => prefListeners.delete(fn);
    }

    function ensureStyles() {
      if (typeof document === "undefined") return;
      if (document.getElementById(STYLE_ID)) return;
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `
.dsh-ss-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0;
  border-radius: 8px;
  vertical-align: middle;
}
.dsh-ss-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 7px;
  border: 1px solid rgba(128, 128, 128, 0.24);
  background: transparent;
  color: inherit;
  border-radius: 7px 0 0 7px;
  cursor: pointer;
  font-size: 12px;
  line-height: 1;
  opacity: 0.88;
  transition: background 0.15s ease, opacity 0.15s ease, border-color 0.15s ease;
}
.dsh-ss-btn:hover:not(:disabled) {
  background: rgba(128, 128, 128, 0.14);
  opacity: 1;
}
.dsh-ss-btn:disabled {
  cursor: wait;
  opacity: 0.55;
}
.dsh-ss-caret {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  width: 19px;
  padding: 0;
  border: 1px solid rgba(128, 128, 128, 0.24);
  border-left: none;
  background: transparent;
  color: inherit;
  border-radius: 0 7px 7px 0;
  cursor: pointer;
  opacity: 0.78;
  transition: background 0.15s ease, opacity 0.15s ease;
}
.dsh-ss-caret:hover {
  background: rgba(128, 128, 128, 0.14);
  opacity: 1;
}
.dsh-ss-pulse {
  animation: dsh-ss-pulse-kf 1.1s ease-in-out infinite;
}
@keyframes dsh-ss-pulse-kf {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
}
.dsh-ss-menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  min-width: 224px;
  padding: 6px;
  border-radius: 12px;
  background: rgba(28, 30, 36, 0.96);
  color: #f3f4f6;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.34);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  z-index: 99998;
  font-size: 12.5px;
  user-select: none;
}
.dsh-ss-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 7px 9px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font-size: 12.5px;
  line-height: 1.3;
}
.dsh-ss-menu-item:hover {
  background: rgba(255, 255, 255, 0.1);
}
.dsh-ss-menu-sep {
  height: 1px;
  margin: 5px 4px;
  background: rgba(255, 255, 255, 0.1);
}
.dsh-ss-kbd {
  font-size: 11px;
  opacity: 0.65;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
}
.dsh-ss-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(255, 255, 255, 0.1);
  color: #9ca3af;
}
.dsh-ss-check.on {
  background: #10b981;
  color: #ffffff;
}
.dsh-ss-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483600;
  background: rgba(12, 14, 18, 0.82);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 18px;
  box-sizing: border-box;
  color: #f3f4f6;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif;
}
.dsh-ss-topbar {
  width: 100%;
  max-width: 1120px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  color: rgba(243, 244, 246, 0.84);
  padding: 0 4px 10px;
}
.dsh-ss-stage {
  position: relative;
  flex: 1 1 auto;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  overflow: hidden;
}
.dsh-ss-canvas-box {
  position: relative;
  box-shadow: 0 18px 54px rgba(0, 0, 0, 0.55);
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #111827;
  line-height: 0;
}
.dsh-ss-canvas {
  display: block;
  cursor: crosshair;
  touch-action: none;
}
.dsh-ss-text-input {
  position: absolute;
  min-width: 96px;
  padding: 3px 7px;
  border-radius: 5px;
  border: 1.5px solid #38bdf8;
  background: rgba(15, 23, 42, 0.82);
  color: #ffffff;
  font-weight: 600;
  outline: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  z-index: 5;
}
.dsh-ss-toolbar {
  margin-top: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 14px;
  background: rgba(24, 27, 34, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.42);
}
.dsh-ss-tool-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.dsh-ss-divider {
  width: 1px;
  height: 20px;
  background: rgba(255, 255, 255, 0.14);
  margin: 0 2px;
}
.dsh-ss-tool-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: #e5e7eb;
  font-size: 12.5px;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.dsh-ss-tool-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
}
.dsh-ss-tool-btn.active {
  background: rgba(59, 130, 246, 0.24);
  border-color: rgba(96, 165, 250, 0.65);
  color: #ffffff;
}
.dsh-ss-tool-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.dsh-ss-swatch {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: 2px solid rgba(255, 255, 255, 0.28);
  cursor: pointer;
  padding: 0;
  transition: transform 0.12s ease, border-color 0.12s ease;
}
.dsh-ss-swatch:hover {
  transform: scale(1.12);
}
.dsh-ss-swatch.active {
  border-color: #38bdf8;
  transform: scale(1.18);
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.35);
}
.dsh-ss-size-btn {
  height: 26px;
  min-width: 26px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: transparent;
  color: #d1d5db;
  font-size: 11.5px;
  cursor: pointer;
}
.dsh-ss-size-btn.active {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.45);
  color: #ffffff;
}
.dsh-ss-primary {
  height: 32px;
  padding: 0 14px;
  border-radius: 8px;
  border: none;
  background: #07c160;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.14s ease;
}
.dsh-ss-primary:hover {
  background: #06ad56;
}
.dsh-ss-secondary {
  height: 32px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #e5e7eb;
  font-size: 12.5px;
  cursor: pointer;
}
.dsh-ss-secondary:hover {
  background: rgba(255, 255, 255, 0.14);
}
.dsh-ss-toast {
  position: fixed;
  top: 20px;
  right: 24px;
  z-index: 2147483640;
  padding: 9px 14px;
  border-radius: 10px;
  background: rgba(20, 24, 31, 0.94);
  color: #f9fafb;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.32);
  font-size: 12.5px;
  line-height: 1.4;
  pointer-events: none;
  max-width: 340px;
}
.dsh-ss-toast.err {
  border-color: rgba(239, 68, 68, 0.55);
  background: rgba(45, 16, 19, 0.95);
}
.dsh-ss-history-box {
  padding: 4px 6px 2px;
}
.dsh-ss-history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  opacity: 0.68;
  margin-bottom: 6px;
}
.dsh-ss-history-clear {
  border: none;
  background: transparent;
  color: #f87171;
  font-size: 11px;
  cursor: pointer;
  padding: 0 2px;
}
.dsh-ss-history-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.dsh-ss-hist-card {
  position: relative;
  height: 44px;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #111827;
  cursor: pointer;
}
.dsh-ss-hist-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.dsh-ss-hist-edit {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  border: none;
  border-radius: 4px;
  background: rgba(17, 24, 39, 0.82);
  color: #f9fafb;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.dsh-ss-hist-edit:hover {
  background: #3b82f6;
}
.dsh-ss-crop-bar {
  position: absolute;
  z-index: 6;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 8px;
  background: rgba(20, 24, 31, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
}
`;
      document.head.appendChild(style);
    }

    let toastTimer = null;
    let captureGeneration = 0;
    const getActiveSessionKey = (origin = null) => {
      const directId = origin?.getAttribute?.("data-session-id");
      if (directId) return String(directId);
      const host = origin?.closest?.("[data-composer-card], [data-composer-dock], [data-composer], [data-session-id], [data-conversation-id]");
      const localId = host?.getAttribute("data-session-id") || host?.getAttribute("data-conversation-id") || host?.getAttribute("data-session");
      if (localId) return String(localId);
      try {
        const url = new URL(window.location.href);
        const fromUrl = url.searchParams.get("sessionId") || url.searchParams.get("session") || url.pathname.match(/(?:session|thread)\/([^/]+)/)?.[1];
        if (fromUrl) return String(fromUrl);
      } catch {}
      return String(document.querySelector("main [data-active-session-id], [data-current-session-id]")?.getAttribute("data-active-session-id") || document.querySelector("[data-current-session-id]")?.getAttribute("data-current-session-id") || "");
    };
    function getUrlSessionKey() {
      try {
        const url = new URL(window.location.href);
        return String(url.searchParams.get("sessionId") || url.searchParams.get("session") || url.pathname.match(/(?:session|thread)\/([^/]+)/)?.[1] || "");
      } catch { return ""; }
    }

    function createCaptureContext(originElement = null) {
      const originCard = originElement?.closest?.("[data-composer-card], [data-composer-dock], [data-composer]");
      return {
        generation: ++captureGeneration,
        originElement,
        originCard,
        originSessionId: String(originElement?.getAttribute?.("data-session-id") || ""),
        routeSessionKey: getUrlSessionKey(),
        sessionKey: String(originElement?.getAttribute?.("data-session-id") || getActiveSessionKey(originElement)),
        composer: findComposerTarget(originCard || document),
        clipboardWritten: false,
        disposed: false,
      };
    }

    function showToast(message, isError = false) {
      if (typeof document === "undefined") return;
      ensureStyles();
      let el = document.getElementById(TOAST_ROOT_ID);
      if (!el) {
        el = document.createElement("div");
        el.id = TOAST_ROOT_ID;
        document.body.appendChild(el);
      }
      el.className = `dsh-ss-toast${isError ? " err" : ""}`;
      el.textContent = message;
      el.style.display = "block";
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (el) el.style.display = "none";
      }, isError ? 4200 : 2400);
    }

    function dataUrlToFile(dataUrl, filename = "dsh-screenshot.png") {
      const parts = String(dataUrl).split(",");
      const mimeMatch = parts[0]?.match(/data:([^;]+);/);
      const mime = mimeMatch ? mimeMatch[1] : "image/png";
      const binary = atob(parts[1] || "");
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new File([bytes], filename, { type: mime, lastModified: Date.now() });
    }

    function isVisibleElement(el) {
      if (!el || typeof el.getBoundingClientRect !== "function") return false;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const cs = globalThis.getComputedStyle?.(el);
      if (cs && (cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0")) {
        return false;
      }
      return true;
    }

    function findComposerTarget(root = document) {
      if (typeof document === "undefined" || !root?.querySelectorAll) return null;
      const selectors = [
        'textarea[data-testid*="composer"]',
        "[data-composer] textarea",
        '[data-composer] [role="textbox"][contenteditable="true"]',
        "[data-composer-input]",
        '[data-composer-card] [contenteditable="true"]',
        '[data-composer-dock] [contenteditable="true"]',
        '[data-composer-card] textarea',
        '[data-composer-dock] textarea',
        '[class*="composer"] [contenteditable="true"]',
        '[class*="Composer"] [contenteditable="true"]',
      ];
      for (const sel of selectors) {
        const list = Array.from(root.querySelectorAll(sel)).filter((el) => {
          if (el.closest?.(`#${MODAL_ROOT_ID}`)) return false;
          return isVisibleElement(el);
        });
        if (list.length > 0) {
          list.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
          return list[0];
        }
      }
      return null;
    }

    function findComposerFileInput(composerEl) {
      if (typeof document === "undefined") return null;
      const scopes = [];
      if (composerEl) {
        const form = composerEl.closest?.("[data-composer-card], [data-composer-dock], [data-composer], form");
        if (form) scopes.push(form);
      }
      for (const root of scopes) {
        const inputs = Array.from(root.querySelectorAll('input[type="file"]')).filter((inp) => {
          if (inp.disabled) return false;
          const accept = String(inp.getAttribute("accept") || "").toLowerCase();
          return !accept || accept.includes("image") || accept.includes("png") || accept.includes("*");
        });
        if (inputs.length > 0) return inputs[0];
      }
      return null;
    }

    function countComposerImageThumbs(composerEl) {
      if (typeof document === "undefined") return 0;
      const root = composerEl?.closest?.("[data-composer-card], [data-composer-dock], [data-composer], form") || composerEl;
      if (!root) return 0;
      return root.querySelectorAll('img[src^="blob:"], img[src^="data:image/"]').length;
    }

    /**
     * Single-shot, duplicate-free image attachment injector for DSH composer:
     *   1. Prefer composer-scoped <input type="file"> (deterministic, never duplicates).
     *   2. Otherwise dispatch synthetic ClipboardEvent("paste") and verify via preventDefault
     *      or DOM thumbnail count delta before attempting any fallback.
     *   3. Last resort: synthetic DragEvent("drop") onto composer container.
     */
    function attachImageToComposer(dataUrl, filename = "dsh-screenshot.png", composerOverride = null) {
      if (typeof document === "undefined" || typeof DataTransfer === "undefined") {
        return { ok: false, method: "none" };
      }
      let file;
      try {
        file = dataUrlToFile(dataUrl, filename);
      } catch {
        return { ok: false, method: "none" };
      }

      const target = composerOverride?.isConnected ? composerOverride : findComposerTarget();
      if (!target || !target.closest?.("[data-composer-card], [data-composer-dock], [data-composer], form")) return { ok: false, method: "none" };

      // Priority 1: Composer-scoped <input type="file"> (most reliable, zero double-attach risk)
      const fileInput = findComposerFileInput(target);
      if (fileInput) {
        try {
          const dt = new DataTransfer();
          dt.items.add(file);
          const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "files");
          if (desc?.set) {
            desc.set.call(fileInput, dt.files);
          } else {
            fileInput.files = dt.files;
          }
          fileInput.dispatchEvent(new Event("change", { bubbles: true }));
          target?.focus?.();
          return { ok: true, method: "file-input" };
        } catch {}
      }

      // Priority 2: Synthetic paste event on focused composer
      if (target) {
        try {
          const thumbsBefore = countComposerImageThumbs(target);
          target.focus?.();
          const dt = new DataTransfer();
          dt.items.add(file);
          let evt;
          if (typeof ClipboardEvent === "function") {
            evt = new ClipboardEvent("paste", {
              bubbles: true,
              cancelable: true,
              clipboardData: dt,
            });
          } else {
            evt = new Event("paste", { bubbles: true, cancelable: true });
            Object.defineProperty(evt, "clipboardData", { value: dt, configurable: true });
          }
          const notCancelled = target.dispatchEvent(evt);
          const thumbsAfter = countComposerImageThumbs(target);
          if (!notCancelled || thumbsAfter > thumbsBefore) {
            return { ok: true, method: "paste" };
          }
        } catch {}
      }

      // Priority 3: Synthetic drop event onto composer container
      if (target) {
        try {
          const dropZone = target.closest?.("[data-composer], form") || target;
          const dt = new DataTransfer();
          dt.items.add(file);
          const dropEvt = new DragEvent("drop", {
            bubbles: true,
            cancelable: true,
            dataTransfer: dt,
          });
          const notCancelled = dropZone.dispatchEvent(dropEvt);
          target.focus?.();
          if (!notCancelled) {
            return { ok: true, method: "drop" };
          }
        } catch {}
      }

      return { ok: false, method: "none" };
    }

    async function postJson(url, payload) {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload || {}),
      });
      let data = null;
      try {
        data = await resp.json();
      } catch {}
      if (!resp.ok) {
        const errMsg = data?.error || `请求失败（HTTP ${resp.status}）`;
        const err = new Error(errMsg);
        err.status = resp.status;
        err.data = data;
        throw err;
      }
      return data;
    }

    async function copyDataUrlToSystemClipboard(dataUrl) {
      try {
        const res = await postJson("/plugins/dsh-screenshot/clipboard", { dataUrl });
        return Boolean(res?.ok);
      } catch {
        try {
          if (navigator.clipboard?.write && typeof ClipboardItem === "function") {
            const file = dataUrlToFile(dataUrl);
            await navigator.clipboard.write([new ClipboardItem({ "image/png": file })]);
            return true;
          }
        } catch {}
        return false;
      }
    }

    function drawArrow(ctx, x1, y1, x2, y2, color, lineWidth) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) return;
      const angle = Math.atan2(dy, dx);
      const headLen = Math.max(14, lineWidth * 3.8);
      const headAngle = Math.PI / 6.5;

      const shaftEndX = x2 - Math.cos(angle) * (headLen * 0.68);
      const shaftEndY = y2 - Math.sin(angle) * (headLen * 0.68);

      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(shaftEndX, shaftEndY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - headAngle), y2 - headLen * Math.sin(angle - headAngle));
      ctx.lineTo(x2 - headLen * Math.cos(angle + headAngle), y2 - headLen * Math.sin(angle + headAngle));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawMosaicStroke(ctx, baseCanvas, points, blockSize, radius) {
      if (!baseCanvas || !points || points.length === 0) return;
      const bw = baseCanvas.width;
      const bh = baseCanvas.height;
      const bctx = baseCanvas.getContext("2d", { willReadFrequently: true });
      if (!bctx) return;

      const visited = new Set();
      for (const pt of points) {
        const minBx = Math.max(0, Math.floor((pt.x - radius) / blockSize));
        const maxBx = Math.min(Math.floor((bw - 1) / blockSize), Math.floor((pt.x + radius) / blockSize));
        const minBy = Math.max(0, Math.floor((pt.y - radius) / blockSize));
        const maxBy = Math.min(Math.floor((bh - 1) / blockSize), Math.floor((pt.y + radius) / blockSize));

        for (let bx = minBx; bx <= maxBx; bx += 1) {
          for (let by = minBy; by <= maxBy; by += 1) {
            const key = `${bx},${by}`;
            if (visited.has(key)) continue;
            visited.add(key);

            const px = bx * blockSize;
            const py = by * blockSize;
            const sw = Math.min(blockSize, bw - px);
            const sh = Math.min(blockSize, bh - py);
            const sampleX = Math.min(bw - 1, px + Math.floor(sw / 2));
            const sampleY = Math.min(bh - 1, py + Math.floor(sh / 2));
            const pixel = bctx.getImageData(sampleX, sampleY, 1, 1).data;
            ctx.fillStyle = `rgb(${pixel[0]}, ${pixel[1]}, ${pixel[2]})`;
            ctx.fillRect(px, py, sw, sh);
          }
        }
      }
    }

    function drawAnnotationItem(ctx, baseCanvas, item, scale = 1) {
      if (!item) return;
      const lw = Math.max(1, (item.lineWidth || 4) * scale);

      if (item.type === "rect") {
        const x = Math.min(item.x1, item.x2) * scale;
        const y = Math.min(item.y1, item.y2) * scale;
        const w = Math.abs(item.x2 - item.x1) * scale;
        const h = Math.abs(item.y2 - item.y1) * scale;
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = lw;
        ctx.lineJoin = "round";
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
        return;
      }

      if (item.type === "arrow") {
        drawArrow(ctx, item.x1 * scale, item.y1 * scale, item.x2 * scale, item.y2 * scale, item.color, lw);
        return;
      }

      if (item.type === "pen") {
        if (!item.points || item.points.length < 2) return;
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(item.points[0].x * scale, item.points[0].y * scale);
        for (let i = 1; i < item.points.length; i += 1) {
          ctx.lineTo(item.points[i].x * scale, item.points[i].y * scale);
        }
        ctx.stroke();
        ctx.restore();
        return;
      }

      if (item.type === "highlighter") {
        if (!item.points || item.points.length < 2) return;
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = item.color;
        ctx.lineWidth = Math.max(12, (item.lineWidth || 5) * 3.4 * scale);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(item.points[0].x * scale, item.points[0].y * scale);
        for (let i = 1; i < item.points.length; i += 1) {
          ctx.lineTo(item.points[i].x * scale, item.points[i].y * scale);
        }
        ctx.stroke();
        ctx.restore();
        return;
      }

      if (item.type === "step") {
        const radius = Math.max(11, (12 + (item.lineWidth || 5) * 0.9) * scale);
        const cx = item.x * scale;
        const cy = item.y * scale;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.38)";
        ctx.shadowBlur = Math.max(4, 6 * scale);
        ctx.shadowOffsetY = Math.max(1, 2 * scale);
        ctx.fillStyle = item.color;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.lineWidth = Math.max(1.8, 2.2 * scale);
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        ctx.fillStyle = item.color === "#ffffff" ? "#111827" : "#ffffff";
        ctx.font = `700 ${Math.round(radius * 1.15)}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(item.num ?? 1), cx, cy + scale * 0.5);
        ctx.restore();
        return;
      }

      if (item.type === "mosaic") {
        const scaledPoints = (item.points || []).map((p) => ({ x: p.x * scale, y: p.y * scale }));
        const blockSize = Math.max(8, Math.round((item.blockSize || 12) * scale));
        const radius = Math.max(10, Math.round((item.radius || 16) * scale));
        drawMosaicStroke(ctx, baseCanvas, scaledPoints, blockSize, radius);
        return;
      }

      if (item.type === "text" && item.text) {
        const fontSize = Math.max(14, Math.round((item.fontSize || 20) * scale));
        ctx.save();
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
        ctx.textBaseline = "top";
        ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.14));
        ctx.strokeStyle = item.color === "#111827" ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.72)";
        ctx.fillStyle = item.color;
        const x = item.x * scale;
        const y = item.y * scale;
        ctx.strokeText(item.text, x, y);
        ctx.fillText(item.text, x, y);
        ctx.restore();
      }
    }

    function openAnnotationModal(captureResult) {
      return new Promise((resolve) => {
        ensureStyles();

        const existing = document.getElementById(MODAL_ROOT_ID);
        if (existing) existing.remove();

        const root = document.createElement("div");
        root.id = MODAL_ROOT_ID;
        root.className = "dsh-ss-overlay";
        document.body.appendChild(root);

        let tool = "rect";
        let color = PALETTE[0].value;
        let strokeWidth = STROKE_SIZES[1].value;
        let items = [];
        let redoStack = [];
        let draft = null;
        let cropRect = null;
        let cropBarEl = null;
        let drawing = false;
        let activeTextInput = null;
        let currentWidth = captureResult.width;
        let currentHeight = captureResult.height;

        function nextStepNumber() {
          let max = 0;
          for (const it of items) {
            if (it.type === "step" && typeof it.num === "number" && it.num > max) {
              max = it.num;
            }
          }
          return max + 1;
        }

        function pushItem(it) {
          items.push(it);
          redoStack = [];
        }

        function doUndo() {
          commitActiveText();
          if (items.length === 0) return;
          redoStack.push(items.pop());
          redrawDisplay();
          syncToolbarState();
        }

        function doRedo() {
          commitActiveText();
          if (redoStack.length === 0) return;
          items.push(redoStack.pop());
          redrawDisplay();
          syncToolbarState();
        }

        const img = new Image();
        img.src = captureResult.dataUrl;

        const fullBaseCanvas = document.createElement("canvas");
        const displayBaseCanvas = document.createElement("canvas");

        let displayW = 0;
        let displayH = 0;
        let displayDpr = 1;
        let scaleToFull = 1;

        const topbar = document.createElement("div");
        topbar.className = "dsh-ss-topbar";
        const infoLeft = document.createElement("span");
        infoLeft.textContent = `截图预览 · ${captureResult.width} × ${captureResult.height}`;
        const infoRight = document.createElement("span");
        infoRight.textContent = "1-8 切工具 · ⌘Z 撤销 · ⌘⇧Z 重做 · ⌘C 复制 · 回车插入 · Esc 取消";
        topbar.append(infoLeft, infoRight);

        const stage = document.createElement("div");
        stage.className = "dsh-ss-stage";

        const canvasBox = document.createElement("div");
        canvasBox.className = "dsh-ss-canvas-box";

        const canvas = document.createElement("canvas");
        canvas.className = "dsh-ss-canvas";
        canvasBox.appendChild(canvas);
        stage.appendChild(canvasBox);

        const toolbar = document.createElement("div");
        toolbar.className = "dsh-ss-toolbar";

        root.append(topbar, stage, toolbar);

        function cleanup(result) {
          window.removeEventListener("keydown", onKeyDown, true);
          clearCropSelection();
          if (activeTextInput?.input) {
            try {
              activeTextInput.input.remove();
            } catch {}
            activeTextInput = null;
          }
          // Explicitly release GPU backing stores for high-DPI canvases
          try {
            canvas.width = 0;
            canvas.height = 0;
            fullBaseCanvas.width = 0;
            fullBaseCanvas.height = 0;
            displayBaseCanvas.width = 0;
            displayBaseCanvas.height = 0;
          } catch {}
          if (root.parentNode) root.parentNode.removeChild(root);
          resolve(result);
        }

        function commitActiveText() {
          if (!activeTextInput) return;
          const val = activeTextInput.input.value.trim();
          if (val) {
            pushItem({
              type: "text",
              x: activeTextInput.x,
              y: activeTextInput.y,
              text: val,
              color: activeTextInput.color,
              fontSize: 16 + strokeWidth * 1.6,
            });
          }
          activeTextInput.input.remove();
          activeTextInput = null;
          redrawDisplay();
          syncToolbarState();
        }

        function clearCropSelection() {
          cropRect = null;
          if (cropBarEl) {
            cropBarEl.remove();
            cropBarEl = null;
          }
        }

        function mountDisplayFromFullBase() {
          const maxW = Math.max(320, window.innerWidth - 88);
          const maxH = Math.max(220, window.innerHeight - 170);
          const ratio = Math.min(1, maxW / fullBaseCanvas.width, maxH / fullBaseCanvas.height);

          displayW = Math.max(1, Math.round(fullBaseCanvas.width * ratio));
          displayH = Math.max(1, Math.round(fullBaseCanvas.height * ratio));
          displayDpr = Math.min(3, Math.max(1, Number(window.devicePixelRatio) || 1));
          scaleToFull = fullBaseCanvas.width / displayW;

          displayBaseCanvas.width = displayW;
          displayBaseCanvas.height = displayH;
          const dbctx = displayBaseCanvas.getContext("2d", { willReadFrequently: true });
          dbctx.imageSmoothingEnabled = true;
          dbctx.imageSmoothingQuality = "high";
          dbctx.clearRect(0, 0, displayW, displayH);
          dbctx.drawImage(fullBaseCanvas, 0, 0, displayW, displayH);

          canvas.width = Math.max(1, Math.round(displayW * displayDpr));
          canvas.height = Math.max(1, Math.round(displayH * displayDpr));
          canvas.style.width = `${displayW}px`;
          canvas.style.height = `${displayH}px`;

          currentWidth = fullBaseCanvas.width;
          currentHeight = fullBaseCanvas.height;
          infoLeft.textContent = `截图预览 · ${currentWidth} × ${currentHeight}`;
          redrawDisplay();
        }

        function applyCropSelection() {
          if (!cropRect) return;
          const rx = Math.max(0, Math.min(cropRect.x1, cropRect.x2));
          const ry = Math.max(0, Math.min(cropRect.y1, cropRect.y2));
          const rw = Math.abs(cropRect.x2 - cropRect.x1);
          const rh = Math.abs(cropRect.y2 - cropRect.y1);
          if (rw < 12 || rh < 12) {
            clearCropSelection();
            redrawDisplay();
            return;
          }

          // Bake existing annotations into fullBaseCanvas before cropping
          const baked = document.createElement("canvas");
          baked.width = fullBaseCanvas.width;
          baked.height = fullBaseCanvas.height;
          const bctx = baked.getContext("2d");
          bctx.drawImage(fullBaseCanvas, 0, 0);
          for (const item of items) {
            drawAnnotationItem(bctx, fullBaseCanvas, item, scaleToFull);
          }

          const sx = Math.max(0, Math.round(rx * scaleToFull));
          const sy = Math.max(0, Math.round(ry * scaleToFull));
          const sw = Math.max(1, Math.min(baked.width - sx, Math.round(rw * scaleToFull)));
          const sh = Math.max(1, Math.min(baked.height - sy, Math.round(rh * scaleToFull)));

          fullBaseCanvas.width = sw;
          fullBaseCanvas.height = sh;
          fullBaseCanvas.getContext("2d").drawImage(baked, sx, sy, sw, sh, 0, 0, sw, sh);

          items = [];
          redoStack = [];
          clearCropSelection();
          tool = "rect";
          mountDisplayFromFullBase();
          syncToolbarState();
        }

        function showCropConfirmBar() {
          if (cropBarEl) cropBarEl.remove();
          if (!cropRect) return;
          const x = Math.min(cropRect.x1, cropRect.x2);
          const y = Math.max(cropRect.y1, cropRect.y2);
          const bar = document.createElement("div");
          bar.className = "dsh-ss-crop-bar";
          bar.style.left = `${Math.min(Math.max(6, x), Math.max(6, displayW - 140))}px`;
          bar.style.top = `${Math.min(Math.max(6, y + 6), Math.max(6, displayH - 38))}px`;

          const ok = document.createElement("button");
          ok.type = "button";
          ok.className = "dsh-ss-primary";
          ok.style.height = "26px";
          ok.style.padding = "0 10px";
          ok.textContent = "确认裁剪";
          ok.addEventListener("click", (e) => {
            e.stopPropagation();
            applyCropSelection();
          });

          const no = document.createElement("button");
          no.type = "button";
          no.className = "dsh-ss-secondary";
          no.style.height = "26px";
          no.style.padding = "0 8px";
          no.textContent = "取消";
          no.addEventListener("click", (e) => {
            e.stopPropagation();
            clearCropSelection();
            redrawDisplay();
          });

          bar.append(ok, no);
          canvasBox.appendChild(bar);
          cropBarEl = bar;
        }

        function redrawDisplay() {
          const ctx = canvas.getContext("2d");
          if (!ctx || !displayW || !displayH) return;
          ctx.setTransform(displayDpr, 0, 0, displayDpr, 0, 0);
          ctx.clearRect(0, 0, displayW, displayH);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(fullBaseCanvas, 0, 0, displayW, displayH);
          for (const item of items) {
            drawAnnotationItem(ctx, displayBaseCanvas, item, 1);
          }
          if (draft) {
            drawAnnotationItem(ctx, displayBaseCanvas, draft, 1);
          }
          if (cropRect) {
            const cx = Math.min(cropRect.x1, cropRect.x2);
            const cy = Math.min(cropRect.y1, cropRect.y2);
            const cw = Math.abs(cropRect.x2 - cropRect.x1);
            const ch = Math.abs(cropRect.y2 - cropRect.y1);
            ctx.save();
            ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
            ctx.fillRect(0, 0, displayW, cy);
            ctx.fillRect(0, cy + ch, displayW, displayH - (cy + ch));
            ctx.fillRect(0, cy, cx, ch);
            ctx.fillRect(cx + cw, cy, displayW - (cx + cw), ch);
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 4]);
            ctx.strokeRect(cx, cy, cw, ch);
            ctx.restore();
          }
        }

        function exportFullResDataUrl() {
          commitActiveText();
          if (items.length === 0 && currentWidth === captureResult.width && currentHeight === captureResult.height) {
            return captureResult.dataUrl;
          }
          const out = document.createElement("canvas");
          out.width = fullBaseCanvas.width;
          out.height = fullBaseCanvas.height;
          const octx = out.getContext("2d");
          octx.drawImage(fullBaseCanvas, 0, 0);
          for (const item of items) {
            drawAnnotationItem(octx, fullBaseCanvas, item, scaleToFull);
          }
          return out.toDataURL("image/png");
        }

        function getLocalPoint(evt) {
          const rect = canvas.getBoundingClientRect();
          return {
            x: Math.max(0, Math.min(displayW, evt.clientX - rect.left)),
            y: Math.max(0, Math.min(displayH, evt.clientY - rect.top)),
          };
        }

        canvas.addEventListener("pointerdown", (evt) => {
          if (evt.button !== 0) return;
          commitActiveText();
          const pt = getLocalPoint(evt);

          if (tool === "text") {
            const input = document.createElement("input");
            input.type = "text";
            input.className = "dsh-ss-text-input";
            input.placeholder = "输入文字，回车确认";
            input.style.left = `${Math.min(Math.max(4, pt.x), Math.max(4, displayW - 140))}px`;
            input.style.top = `${Math.min(Math.max(4, pt.y), Math.max(4, displayH - 36))}px`;
            input.style.color = color === "#111827" ? "#ffffff" : color;
            input.style.fontSize = `${Math.round(14 + strokeWidth * 1.2)}px`;
            canvasBox.appendChild(input);
            activeTextInput = { input, x: pt.x, y: pt.y, color };
            setTimeout(() => input.focus(), 0);
            input.addEventListener("keydown", (ke) => {
              ke.stopPropagation();
              if (ke.key === "Enter") {
                ke.preventDefault();
                commitActiveText();
              } else if (ke.key === "Escape") {
                ke.preventDefault();
                input.value = "";
                commitActiveText();
              }
            });
            input.addEventListener("blur", () => {
              commitActiveText();
            });
            return;
          }

          if (tool === "step") {
            pushItem({
              type: "step",
              x: pt.x,
              y: pt.y,
              num: nextStepNumber(),
              color,
              lineWidth: strokeWidth,
            });
            redrawDisplay();
            syncToolbarState();
            return;
          }

          drawing = true;
          canvas.setPointerCapture?.(evt.pointerId);
          if (tool === "crop") {
            clearCropSelection();
            cropRect = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
            redrawDisplay();
            return;
          }
          if (tool === "rect" || tool === "arrow") {
            draft = { type: tool, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color, lineWidth: strokeWidth };
          } else if (tool === "pen" || tool === "highlighter") {
            draft = { type: tool, points: [pt], color, lineWidth: strokeWidth };
          } else if (tool === "mosaic") {
            draft = {
              type: "mosaic",
              points: [pt],
              blockSize: strokeWidth <= 3 ? 9 : strokeWidth <= 5 ? 12 : 16,
              radius: strokeWidth <= 3 ? 12 : strokeWidth <= 5 ? 18 : 26,
            };
          }
          redrawDisplay();
        });

        canvas.addEventListener("pointermove", (evt) => {
          if (!drawing) return;
          const pt = getLocalPoint(evt);
          if (tool === "crop" && cropRect) {
            cropRect.x2 = pt.x;
            cropRect.y2 = pt.y;
            redrawDisplay();
            return;
          }
          if (!draft) return;
          if (draft.type === "rect" || draft.type === "arrow") {
            draft.x2 = pt.x;
            draft.y2 = pt.y;
          } else if (draft.type === "pen" || draft.type === "highlighter" || draft.type === "mosaic") {
            draft.points.push(pt);
          }
          redrawDisplay();
        });

        const finishStroke = () => {
          if (!drawing) return;
          drawing = false;
          if (tool === "crop" && cropRect) {
            const rw = Math.abs(cropRect.x2 - cropRect.x1);
            const rh = Math.abs(cropRect.y2 - cropRect.y1);
            if (rw >= 12 && rh >= 12) {
              showCropConfirmBar();
            } else {
              clearCropSelection();
            }
            redrawDisplay();
            return;
          }
          if (!draft) return;
          const keep =
            draft.type === "rect" || draft.type === "arrow"
              ? Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) >= 4
              : (draft.points?.length || 0) >= 2;
          if (keep) {
            pushItem(draft);
          }
          draft = null;
          redrawDisplay();
          syncToolbarState();
        };

        canvas.addEventListener("pointerup", finishStroke);
        canvas.addEventListener("pointercancel", finishStroke);

        const toolDefs = [
          { id: "rect", label: "矩形", key: "1" },
          { id: "arrow", label: "箭头", key: "2" },
          { id: "step", label: "①序号", key: "3" },
          { id: "pen", label: "画笔", key: "4" },
          { id: "highlighter", label: "荧光", key: "5" },
          { id: "mosaic", label: "马赛克", key: "6" },
          { id: "text", label: "文字", key: "7" },
          { id: "crop", label: "裁剪", key: "8" },
        ];
        const toolButtons = new Map();
        const swatchButtons = new Map();
        const sizeButtons = new Map();
        let undoBtn = null;
        let redoBtn = null;
        let clearBtn = null;

        function syncToolbarState() {
          for (const [id, btn] of toolButtons) {
            btn.classList.toggle("active", tool === id);
          }
          for (const [val, btn] of swatchButtons) {
            btn.classList.toggle("active", color === val);
          }
          for (const [val, btn] of sizeButtons) {
            btn.classList.toggle("active", strokeWidth === val);
          }
          if (undoBtn) undoBtn.disabled = items.length === 0;
          if (redoBtn) redoBtn.disabled = redoStack.length === 0;
          if (clearBtn) clearBtn.disabled = items.length === 0;
        }

        const gTools = document.createElement("div");
        gTools.className = "dsh-ss-tool-group";
        for (const def of toolDefs) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "dsh-ss-tool-btn";
          btn.title = `${def.label}（快捷键 ${def.key}）`;
          btn.textContent = def.label;
          btn.addEventListener("click", () => {
            commitActiveText();
            tool = def.id;
            syncToolbarState();
          });
          toolButtons.set(def.id, btn);
          gTools.appendChild(btn);
        }

        const div1 = document.createElement("div");
        div1.className = "dsh-ss-divider";

        const gColors = document.createElement("div");
        gColors.className = "dsh-ss-tool-group";
        for (const sw of PALETTE) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "dsh-ss-swatch";
          btn.title = sw.label;
          btn.style.background = sw.value;
          btn.addEventListener("click", () => {
            color = sw.value;
            syncToolbarState();
          });
          swatchButtons.set(sw.value, btn);
          gColors.appendChild(btn);
        }

        const gSizes = document.createElement("div");
        gSizes.className = "dsh-ss-tool-group";
        for (const sz of STROKE_SIZES) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "dsh-ss-size-btn";
          btn.textContent = sz.label;
          btn.addEventListener("click", () => {
            strokeWidth = sz.value;
            syncToolbarState();
          });
          sizeButtons.set(sz.value, btn);
          gSizes.appendChild(btn);
        }

        const div2 = document.createElement("div");
        div2.className = "dsh-ss-divider";

        const gActions = document.createElement("div");
        gActions.className = "dsh-ss-tool-group";

        undoBtn = document.createElement("button");
        undoBtn.type = "button";
        undoBtn.className = "dsh-ss-tool-btn";
        undoBtn.title = "撤销（⌘Z）";
        undoBtn.textContent = "撤销";
        undoBtn.addEventListener("click", doUndo);

        redoBtn = document.createElement("button");
        redoBtn.type = "button";
        redoBtn.className = "dsh-ss-tool-btn";
        redoBtn.title = "重做（⌘⇧Z）";
        redoBtn.textContent = "重做";
        redoBtn.addEventListener("click", doRedo);

        clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "dsh-ss-tool-btn";
        clearBtn.textContent = "清空";
        clearBtn.addEventListener("click", () => {
          commitActiveText();
          if (items.length > 0) {
            redoStack = [...items].reverse();
            items = [];
            redrawDisplay();
            syncToolbarState();
          }
        });

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "dsh-ss-secondary";
        copyBtn.title = "仅复制到剪贴板（⌘C）";
        copyBtn.textContent = "仅复制";
        copyBtn.addEventListener("click", () => {
          const finalUrl = exportFullResDataUrl();
          cleanup({ action: "copy", dataUrl: finalUrl });
        });

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "dsh-ss-secondary";
        cancelBtn.textContent = "取消";
        cancelBtn.addEventListener("click", () => cleanup({ action: "cancel" }));

        const doneBtn = document.createElement("button");
        doneBtn.type = "button";
        doneBtn.className = "dsh-ss-primary";
        doneBtn.textContent = "完成并插入";
        doneBtn.addEventListener("click", () => {
          const finalUrl = exportFullResDataUrl();
          cleanup({ action: "attach", dataUrl: finalUrl });
        });

        gActions.append(undoBtn, redoBtn, clearBtn, copyBtn, cancelBtn, doneBtn);
        toolbar.append(gTools, div1, gColors, gSizes, div2, gActions);
        syncToolbarState();

        function onKeyDown(evt) {
          if (activeTextInput) return;
          if (evt.key === "Escape") {
            evt.preventDefault();
            evt.stopPropagation();
            if (cropRect) {
              clearCropSelection();
              redrawDisplay();
              return;
            }
            cleanup({ action: "cancel" });
            return;
          }
          if (evt.key === "Enter" && !evt.shiftKey) {
            evt.preventDefault();
            evt.stopPropagation();
            if (cropRect) {
              applyCropSelection();
              return;
            }
            const finalUrl = exportFullResDataUrl();
            cleanup({ action: "attach", dataUrl: finalUrl, width: currentWidth, height: currentHeight });
            return;
          }
          const lowerKey = evt.key.toLowerCase();
          if ((evt.metaKey || evt.ctrlKey) && lowerKey === "c") {
            evt.preventDefault();
            evt.stopPropagation();
            const finalUrl = exportFullResDataUrl();
            cleanup({ action: "copy", dataUrl: finalUrl });
            return;
          }
          if ((evt.metaKey || evt.ctrlKey) && lowerKey === "z") {
            evt.preventDefault();
            evt.stopPropagation();
            if (evt.shiftKey) doRedo();
            else doUndo();
            return;
          }
          if ((evt.metaKey || evt.ctrlKey) && lowerKey === "y") {
            evt.preventDefault();
            evt.stopPropagation();
            doRedo();
            return;
          }
          if (!evt.metaKey && !evt.ctrlKey && !evt.altKey) {
            const matched = toolDefs.find((d) => d.key === evt.key);
            if (matched) {
              evt.preventDefault();
              evt.stopPropagation();
              tool = matched.id;
              syncToolbarState();
            }
          }
        }
        window.addEventListener("keydown", onKeyDown, true);

        img.onload = () => {
          fullBaseCanvas.width = img.naturalWidth || captureResult.width;
          fullBaseCanvas.height = img.naturalHeight || captureResult.height;
          fullBaseCanvas.getContext("2d").drawImage(img, 0, 0);
          mountDisplayFromFullBase();
        };

        img.onerror = () => {
          cleanup({ action: "cancel" });
          showToast("截图加载失败，请重试", true);
        };
      });
    }

    let captureBusy = false;
    const busyListeners = new Set();

    function setCaptureBusy(val) {
      captureBusy = val;
      for (const fn of busyListeners) {
        try {
          fn(captureBusy);
        } catch {}
      }
    }

    async function finalizeAndDeliverImage(res, prefs, rawDataUrl, captureContext = null) {
      const valid = () => !captureContext || (
        !captureContext.disposed
        && captureContext.generation === captureGeneration
        && (!captureContext.originElement || captureContext.originElement.isConnected)
        && (!captureContext.originSessionId || captureContext.originElement?.getAttribute("data-session-id") === captureContext.originSessionId)
        && captureContext.routeSessionKey === getUrlSessionKey()
        && captureContext.sessionKey === getActiveSessionKey(captureContext.originElement)
        && (!captureContext.composer || (captureContext.composer.isConnected && isVisibleElement(captureContext.composer) && findComposerTarget(captureContext.originCard || document) === captureContext.composer))
      );
      if (!valid()) return;
      let finalDataUrl = res.dataUrl;
      let finalW = res.width || 0;
      let finalH = res.height || 0;
      if (prefs.autoAnnotate) {
        const modalRes = await openAnnotationModal(res);
        if (!valid() || !modalRes || modalRes.action === "cancel") {
          return;
        }
        finalDataUrl = modalRes.dataUrl || res.dataUrl;
        finalW = modalRes.width || finalW;
        finalH = modalRes.height || finalH;
        if (modalRes.action === "copy") {
          pushHistoryEntry({
            dataUrl: finalDataUrl,
            rawDataUrl: rawDataUrl || res.dataUrl,
            filename: res.filename,
            width: finalW,
            height: finalH,
          });
          const copied = await copyDataUrlToSystemClipboard(finalDataUrl);
          if (!valid()) return;
          showToast(copied ? "已将标注截图复制到系统剪贴板" : "复制剪贴板失败，请重试", !copied);
          return;
        }
        if (prefs.copyToClipboard) {
          captureContext.clipboardWritten = await copyDataUrlToSystemClipboard(finalDataUrl);
          if (!valid()) return;
        }
      }

      pushHistoryEntry({
        dataUrl: finalDataUrl,
        rawDataUrl: rawDataUrl || res.dataUrl,
        filename: res.filename,
        width: finalW,
        height: finalH,
      });

      const attached = captureContext && !captureContext.composer
        ? { ok: false, method: "no-origin-composer" }
        : attachImageToComposer(finalDataUrl, res.filename || "dsh-screenshot.png", captureContext?.composer || null);
      if (attached.ok) {
        showToast("截图已插入输入框，按回车即可发送");
      } else {
        const copied = captureContext?.clipboardWritten === true || Boolean(res.clipboardWritten) || await copyDataUrlToSystemClipboard(finalDataUrl);
        if (!valid()) return;
        showToast(
          copied
            ? "未找到输入框附件入口，已复制到剪贴板，请按 ⌘V 粘贴"
            : "插入输入框失败，请重试",
          !copied,
        );
      }
    }

    async function captureViaBrowserDisplayMedia() {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        return { ok: false, cancelled: false, error: "当前浏览器不支持屏幕捕获接口" };
      }
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: "never" },
          audio: false,
        });
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        await new Promise((resolve, reject) => {
          video.onloadedmetadata = () => resolve();
          video.onerror = () => reject(new Error("屏幕视频流加载失败"));
        });
        await video.play();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

        const w = video.videoWidth;
        const h = video.videoHeight;
        if (!w || !h) {
          return { ok: false, cancelled: false, error: "未能获取到有效屏幕画面" };
        }
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d").drawImage(video, 0, 0, w, h);
        const dataUrl = c.toDataURL("image/png");
        c.width = 0;
        c.height = 0;
        return {
          ok: true,
          cancelled: false,
          filename: `dsh-screenshot-${Date.now()}.png`,
          mimeType: "image/png",
          width: w,
          height: h,
          dataUrl,
        };
      } catch (err) {
        if (err?.name === "NotAllowedError" || err?.name === "AbortError") {
          return { ok: true, cancelled: true };
        }
        return { ok: false, cancelled: false, error: err?.message || "浏览器屏幕捕获失败" };
      } finally {
        if (stream) {
          for (const track of stream.getTracks()) {
            try {
              track.stop();
            } catch {}
          }
        }
      }
    }


    async function runScreenshotFlow(overrides = {}) {
      if (captureBusy) return;
      const prefs = { ...currentPrefs, ...overrides };
      const originElement = overrides.originElement?.isConnected ? overrides.originElement : document.activeElement;
      const captureContext = createCaptureContext(originElement);
      setCaptureBusy(true);
      try {
        let result;
        try {
          result = await postJson("/plugins/dsh-screenshot/capture", {
            hideWindow: Boolean(prefs.hideWindowByDefault),
            copyToClipboard: !prefs.autoAnnotate && Boolean(prefs.copyToClipboard),
            playSound: Boolean(prefs.playSound),
          });
        } catch (err) {
          if (err?.data?.fallbackBrowser) result = await captureViaBrowserDisplayMedia();
          else throw err;
        }
        if (captureContext.generation !== captureGeneration || captureContext.sessionKey !== getActiveSessionKey(originElement)) return;
        if (!result || result.cancelled) return;
        if (!result.ok || !result.dataUrl) {
          showToast(result?.error || "截图失败，请重试", true);
          return;
        }
        captureContext.clipboardWritten = Boolean(result.clipboardWritten);
        await finalizeAndDeliverImage(result, prefs, result.dataUrl, captureContext);
      } catch (err) {
        if (captureContext.generation === captureGeneration && captureContext.sessionKey === getActiveSessionKey(originElement)) {
          showToast(err?.message || "截图调用失败，请检查权限或重试", true);
        }
      } finally {
        if (captureContext.generation === captureGeneration) setCaptureBusy(false);
      }
    }

    async function runClipboardAnnotateFlow(originElement = null) {
      if (captureBusy) return;
      const context = createCaptureContext(originElement);
      const valid = () => context.generation === captureGeneration
        && (!context.originElement || context.originElement.isConnected)
        && (!context.originSessionId || context.originElement?.getAttribute("data-session-id") === context.originSessionId)
        && context.routeSessionKey === getUrlSessionKey()
        && context.sessionKey === getActiveSessionKey(originElement)
        && (!context.composer || (context.composer.isConnected && isVisibleElement(context.composer) && findComposerTarget(context.originCard || document) === context.composer));
      setCaptureBusy(true);
      try {
        let imgRes = null;
        try {
          imgRes = await postJson("/plugins/dsh-screenshot/clipboard-read", {});
        } catch {
          if (navigator.clipboard?.read) {
            const items = await navigator.clipboard.read();
            for (const item of items) {
              const pngType = item.types.find((type) => type === "image/png" || type.startsWith("image/"));
              if (pngType) {
                const blob = await item.getType(pngType);
                const dataUrl = await new Promise((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(String(reader.result || ""));
                  reader.onerror = () => reject(new Error("读取剪贴板图片失败"));
                  reader.readAsDataURL(blob);
                });
                imgRes = { ok: true, dataUrl, filename: "dsh-clipboard.png", width: 0, height: 0 };
                break;
              }
            }
          }
        }
        if (!valid()) return;
        if (!imgRes?.ok || !imgRes?.dataUrl) {
          showToast("系统剪贴板里没有图片，请先复制或截一张图", true);
          return;
        }
        await finalizeAndDeliverImage(imgRes, { ...currentPrefs, autoAnnotate: true }, imgRes.dataUrl, context);
      } catch (err) {
        if (valid()) showToast(err?.message || "读取剪贴板图片失败", true);
      } finally {
        if (context.generation === captureGeneration) setCaptureBusy(false);
      }
    }

    function createComposerScreenshotButton(React) {
      let ReactDOM = null;
      try { ReactDOM = require("react-dom"); } catch {}
      const h = React.createElement;

      function ScissorsIcon() {
        return h(
          "svg",
          {
            width: 14,
            height: 14,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 2,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": "true",
          },
          h("circle", { cx: 6, cy: 6, r: 3 }),
          h("circle", { cx: 6, cy: 18, r: 3 }),
          h("line", { x1: 20, y1: 4, x2: 8.12, y2: 15.88 }),
          h("line", { x1: 14.47, y1: 14.48, x2: 20, y2: 20 }),
          h("line", { x1: 8.12, y1: 8.12, x2: 12, y2: 12 }),
        );
      }

      function CaretIcon() {
        return h(
          "svg",
          {
            width: 10,
            height: 10,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 2.2,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": "true",
          },
          h("polyline", { points: "6 9 12 15 18 9" }),
        );
      }

      return function DshScreenshotComposerControl(props = {}) {
        const [prefs, setPrefs] = React.useState(() => currentPrefs);
        const [busy, setBusy] = React.useState(() => captureBusy);
        const [history, setHistory] = React.useState(() => [...recentHistory]);
        const [open, setOpen] = React.useState(false);
        const [menuPosition, setMenuPosition] = React.useState({ left: 8, top: 8 });
        const wrapRef = React.useRef(null);
        const caretRef = React.useRef(null);
        const menuRef = React.useRef(null);
        const sessionIdRef = React.useRef(props.sessionId || "");
        React.useEffect(() => {
          const nextSessionId = props.sessionId || "";
          if (sessionIdRef.current && sessionIdRef.current !== nextSessionId) {
            captureGeneration += 1;
            setCaptureBusy(false);
          }
          sessionIdRef.current = nextSessionId;
        }, [props.sessionId]);

        React.useEffect(() => {
          ensureStyles();
          const unsubP = subscribePrefs(setPrefs);
          const unsubH = subscribeHistory(setHistory);
          busyListeners.add(setBusy);
          return () => {
            unsubP();
            unsubH();
            busyListeners.delete(setBusy);
          };
        }, []);

        React.useEffect(() => {
          if (!open) return undefined;
          const rect = caretRef.current?.getBoundingClientRect?.();
          if (rect) setMenuPosition({ left: Math.max(8, Math.min(rect.right - 240, window.innerWidth - 264)), top: Math.max(8, rect.top - 8) });
          const onDocClick = (evt) => {
            if (wrapRef.current?.contains(evt.target) || menuRef.current?.contains(evt.target)) return;
            setOpen(false);
          };
          document.addEventListener("mousedown", onDocClick, true);
          return () => document.removeEventListener("mousedown", onDocClick, true);
        }, [open]);

        const tooltip = prefs.shortcutEnabled
          ? "微信式一键截图（Option + A）"
          : "微信式一键截图";

        return h(
          "div",
          { className: "dsh-ss-wrap", ref: wrapRef },
          h(
            "button",
            {
              type: "button",
              className: `dsh-ss-btn${busy ? " dsh-ss-pulse" : ""}`,
              "data-session-id": props.sessionId || "",
              title: tooltip,
              disabled: busy,
              onClick: () => {
                setOpen(false);
                void runScreenshotFlow({ originElement: wrapRef.current?.querySelector(".dsh-ss-btn"), sessionId: props.sessionId });
              },
            },
            h(ScissorsIcon, null),
          ),
          h(
            "button",
            {
              type: "button",
              className: "dsh-ss-caret",
              ref: caretRef,
              title: "截图选项",
              "aria-expanded": open ? "true" : "false",
              onClick: () => setOpen((value) => !value),
            },
            h(CaretIcon, null),
          ),
          open && ReactDOM?.createPortal
            ? ReactDOM.createPortal(h(
                "div",
                { className: "dsh-ss-menu", role: "menu", ref: menuRef, style: { position: "fixed", left: `${menuPosition.left}px`, top: `${menuPosition.top}px`, transform: "translateY(-100%)", bottom: "auto", right: "auto", display: "flex", flexDirection: "column", gap: "2px", boxSizing: "border-box", width: "240px", minHeight: "120px", height: "auto", maxWidth: "calc(100vw - 16px)", maxHeight: "min(70vh, 520px)", overflowY: "auto", padding: "6px", background: "rgba(28, 30, 36, 0.96)", color: "#f3f4f6", border: "1px solid rgba(255,255,255,0.16)", borderRadius: "12px", boxShadow: "0 12px 32px rgba(0,0,0,0.34)", zIndex: "2147483000" } },
                h(
                  "button",
                  {
                    type: "button",
                    className: "dsh-ss-menu-item",
                    onClick: () => {
                      setOpen(false);
                      void runScreenshotFlow({ hideWindowByDefault: false, originElement: wrapRef.current?.querySelector(".dsh-ss-btn"), sessionId: props.sessionId });
                    },
                  },
                  h("span", null, "直接框选截图"),
                  prefs.shortcutEnabled ? h("span", { className: "dsh-ss-kbd" }, "⌥A") : null,
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "dsh-ss-menu-item",
                    onClick: () => {
                      setOpen(false);
                      void runScreenshotFlow({ hideWindowByDefault: true, originElement: wrapRef.current?.querySelector(".dsh-ss-btn"), sessionId: props.sessionId });
                    },
                  },
                  h("span", null, "隐藏 DSH 窗口后截图"),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "dsh-ss-menu-item",
                    onClick: () => {
                      setOpen(false);
                      void runClipboardAnnotateFlow(wrapRef.current?.querySelector(".dsh-ss-btn"));
                    },
                  },
                  h("span", null, "标注剪贴板图片"),
                ),
                h("div", { className: "dsh-ss-menu-sep" }),
                h(
                  "button",
                  {
                    type: "button",
                    className: "dsh-ss-menu-item",
                    onClick: () => updatePrefs({ autoAnnotate: !prefs.autoAnnotate }),
                  },
                  h("span", null, "截完弹出标注浮层"),
                  h(
                    "span",
                    { className: `dsh-ss-check${prefs.autoAnnotate ? " on" : ""}` },
                    prefs.autoAnnotate ? "✓" : "",
                  ),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "dsh-ss-menu-item",
                    onClick: () => updatePrefs({ hideWindowByDefault: !prefs.hideWindowByDefault }),
                  },
                  h("span", null, "默认隐藏 DSH 窗口"),
                  h(
                    "span",
                    { className: `dsh-ss-check${prefs.hideWindowByDefault ? " on" : ""}` },
                    prefs.hideWindowByDefault ? "✓" : "",
                  ),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "dsh-ss-menu-item",
                    onClick: () => updatePrefs({ copyToClipboard: !prefs.copyToClipboard }),
                  },
                  h("span", null, "同时复制到剪贴板"),
                  h(
                    "span",
                    { className: `dsh-ss-check${prefs.copyToClipboard ? " on" : ""}` },
                    prefs.copyToClipboard ? "✓" : "",
                  ),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "dsh-ss-menu-item",
                    onClick: () => updatePrefs({ shortcutEnabled: !prefs.shortcutEnabled }),
                  },
                  h("span", null, "快捷键 ⌥A 快速截图"),
                  h(
                    "span",
                    { className: `dsh-ss-check${prefs.shortcutEnabled ? " on" : ""}` },
                    prefs.shortcutEnabled ? "✓" : "",
                  ),
                ),
                history.length > 0
                  ? h(
                      React.Fragment,
                      null,
                      h("div", { className: "dsh-ss-menu-sep" }),
                      h(
                        "div",
                        { className: "dsh-ss-history-box" },
                        h(
                          "div",
                          { className: "dsh-ss-history-head" },
                          h("span", null, `最近截图（${history.length}，仅存内存）`),
                          h(
                            "button",
                            {
                              type: "button",
                              className: "dsh-ss-history-clear",
                              onClick: () => clearHistory(),
                            },
                            "清空",
                          ),
                        ),
                        h(
                          "div",
                          { className: "dsh-ss-history-grid" },
                          history.map((item) =>
                            h(
                              "div",
                              {
                                key: item.id,
                                className: "dsh-ss-hist-card",
                                title: "点击直接插入输入框",
                                onClick: () => {
                                  setOpen(false);
                                  const attached = attachImageToComposer(item.dataUrl, item.filename, wrapRef.current?.querySelector(".dsh-ss-btn"));
                                  showToast(
                                    attached.ok
                                      ? "已从历史重新插入输入框"
                                      : "插入失败，请点右上角✎重新标注或复制",
                                    !attached.ok,
                                  );
                                },
                              },
                              h("img", { src: item.dataUrl, alt: item.filename }),
                              h(
                                "button",
                                {
                                  type: "button",
                                  className: "dsh-ss-hist-edit",
                                  title: "重新打开标注",
                                  onClick: (e) => {
                                    e.stopPropagation();
                                    setOpen(false);
                                    void finalizeAndDeliverImage(
                                      {
                                        ok: true,
                                        dataUrl: item.rawDataUrl || item.dataUrl,
                                        filename: item.filename,
                                        width: item.width,
                                        height: item.height,
                                      },
                                      { ...currentPrefs, autoAnnotate: true },
                                      item.rawDataUrl || item.dataUrl,
                                    );
                                  },
                                },
                                "✎",
                              ),
                            ),
                          ),
                        ),
                      ),
                    )
                  : null,
              ), document.body)
            : null,
        );
      };
    }

    function apply(ctx) {
      const install = () => {
        const disposers = [];
        ensureStyles();

        const React = getReact();
        if (
          React &&
          ctx?.slots &&
          typeof ctx.slots.inject === "function" &&
          typeof ctx.slots.register === "function"
        ) {
          try {
            const ScreenshotBtn = createComposerScreenshotButton(React);
            const offSlot = ctx.slots.inject("conversation.input.right", () =>
              ctx.slots.register(
                {
                  name: "conversation.input.right",
                  id: "dsh-screenshot-composer-btn",
                  order: 34,
                },
                ScreenshotBtn,
              ),
            );
            if (typeof offSlot === "function") disposers.push(offSlot);
            else if (offSlot?.dispose) disposers.push(() => offSlot.dispose());
          } catch (err) {
            console.warn("[dsh-screenshot] 挂载输入框截图按钮失败:", err);
          }
        }

        const onGlobalKeyDown = (evt) => {
          if (!currentPrefs.shortcutEnabled) return;
          if (typeof document !== "undefined" && document.getElementById(MODAL_ROOT_ID)) return;
          if (evt.altKey && !evt.metaKey && !evt.ctrlKey && !evt.shiftKey && evt.code === "KeyA") {
            evt.preventDefault();
            evt.stopPropagation();
            void runScreenshotFlow();
          }
        };
        if (typeof window !== "undefined") {
          window.addEventListener("keydown", onGlobalKeyDown, true);
          disposers.push(() => window.removeEventListener("keydown", onGlobalKeyDown, true));
        }

        globalThis.__DSH_SCREENSHOT__ = {
          capture: (opts) => runScreenshotFlow(opts),
          getPrefs: () => ({ ...currentPrefs }),
          setPrefs: (patch) => updatePrefs(patch),
        };
        disposers.push(() => {
          delete globalThis.__DSH_SCREENSHOT__;
        });

        return () => {
          captureGeneration += 1;
          if (toastTimer) {
            clearTimeout(toastTimer);
            toastTimer = null;
          }
          clearHistory();
          if (typeof document !== "undefined") {
            document.getElementById(MODAL_ROOT_ID)?.remove();
            document.getElementById(TOAST_ROOT_ID)?.remove();
            document.getElementById(STYLE_ID)?.remove();
          }
          for (const fn of disposers) {
            try {
              fn();
            } catch {}
          }
        };
      };

      if (ctx && typeof ctx.effect === "function") {
        ctx.effect(install);
      } else {
        return install();
      }
    }

    exports.name = name;
    exports.inject = inject;
    exports.apply = apply;
    exports.attachImageToComposer = attachImageToComposer;
    return module.exports;
  },
});
