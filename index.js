import { execFile } from "node:child_process";
import crypto from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, rmSync, unlinkSync } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const name = "dsh-screenshot-bslab";
export const inject = [];

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  hideWindowByDefault: false,
  autoAnnotate: true,
  copyToClipboard: true,
  shortcutEnabled: true,
  playSound: false,
});

const MAX_CLIPBOARD_BODY_BYTES = 28 * 1024 * 1024;
const MAX_PNG_DIMENSION = 16384;
const CAPTURE_TIMEOUT_MS = 180_000;
const HIDE_WINDOW_DELAY_MS = 240;

const activeTempPaths = new Set();
let exitCleanupRegistered = false;

function registerProcessTempCleanup() {
  if (exitCleanupRegistered) return;
  exitCleanupRegistered = true;
  const purge = () => {
    for (const p of activeTempPaths) {
      try {
        if (existsSync(p)) rmSync(p, { recursive: true, force: true });
      } catch {}
    }
    activeTempPaths.clear();
  };
  process.once("exit", purge);
}

/**
 * Create a private 0700 temp directory for sensitive screenshot files so other
 * local users cannot inspect captured images before cleanup.
 */
export function createPrivateTempFile(prefix = "dsh-screenshot-", ext = ".png") {
  registerProcessTempCleanup();
  const dir = mkdtempSync(join(tmpdir(), prefix));
  try {
    chmodSync(dir, 0o700);
  } catch {}
  activeTempPaths.add(dir);
  const filePath = join(dir, `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`);
  const cleanup = () => {
    try {
      if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
    } catch {}
    activeTempPaths.delete(dir);
  };
  return { dir, filePath, cleanup };
}

export function normalizeScreenshotConfig(raw = {}) {
  const boolOr = (val, fallback) => (typeof val === "boolean" ? val : fallback);
  return {
    enabled: boolOr(raw?.enabled, DEFAULT_CONFIG.enabled),
    hideWindowByDefault: boolOr(raw?.hideWindowByDefault, DEFAULT_CONFIG.hideWindowByDefault),
    autoAnnotate: boolOr(raw?.autoAnnotate, DEFAULT_CONFIG.autoAnnotate),
    copyToClipboard: boolOr(raw?.copyToClipboard, DEFAULT_CONFIG.copyToClipboard),
    shortcutEnabled: boolOr(raw?.shortcutEnabled, DEFAULT_CONFIG.shortcutEnabled),
    playSound: boolOr(raw?.playSound, DEFAULT_CONFIG.playSound),
  };
}

/**
 * Parse width & height from a standard PNG buffer header (IHDR chunk).
 */
export function parsePngDimensions(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return { width: 0, height: 0 };
  const isPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;
  if (!isPng) return { width: 0, height: 0 };
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width <= 0 || height <= 0 || width > MAX_PNG_DIMENSION || height > MAX_PNG_DIMENSION) {
    return { width: 0, height: 0 };
  }
  return { width, height };
}

export function buildScreenshotFilename(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  return `dsh-screenshot-${y}${m}${d}-${hh}${mm}${ss}.png`;
}

export function decodePngDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const trimmed = dataUrl.trim();
  const prefix = "data:image/png;base64,";
  if (!trimmed.startsWith(prefix)) return null;
  const b64 = trimmed.slice(prefix.length);
  if (!b64) return null;
  try {
    const buf = Buffer.from(b64, "base64");
    if (buf.length < 24) return null;
    const { width, height } = parsePngDimensions(buf);
    if (width <= 0 || height <= 0) return null;
    return buf;
  } catch {
    return null;
  }
}

export function buildScreencaptureArgs(outputPath, options = {}) {
  const args = ["-i"];
  if (!options.playSound) {
    args.push("-x");
  }
  args.push("-t", "png", outputPath);
  return args;
}

function execFileAsync(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: CAPTURE_TIMEOUT_MS, ...options }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeAppleScriptString(str) {
  return String(str).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function buildClipboardReadScript(filePath, appleClass) {
  const escapedPath = escapeAppleScriptString(filePath);
  return [
    `set outFile to POSIX file "${escapedPath}"`,
    "try",
    `  set imgData to the clipboard as «class ${appleClass}»`,
    "  set refNum to open for access outFile with write permission",
    "  set eof of refNum to 0",
    "  write imgData to refNum",
    "  close access refNum",
    "on error errMsg",
    "  try",
    "    close access outFile",
    "  end try",
    "  error errMsg",
    "end try",
  ].join("\n");
}

async function readClipboardPngResponse(filePath) {
  if (!existsSync(filePath)) return null;
  const buf = await readFile(filePath);
  const { width, height } = parsePngDimensions(buf);
  if (width <= 0 || height <= 0) return { invalid: true };
  return {
    ok: true,
    filename: buildScreenshotFilename(),
    mimeType: "image/png",
    width,
    height,
    bytes: buf.length,
    dataUrl: `data:image/png;base64,${buf.toString("base64")}`,
  };
}

export async function setDshWindowVisible(visible, execImpl = execFileAsync, platform = process.platform) {
  if (platform !== "darwin") return false;
  const script = visible
    ? 'tell application "DeepSeek Harness" to activate'
    : 'tell application "System Events" to if exists process "DeepSeek Harness" then set visible of process "DeepSeek Harness" to false';
  try {
    await execImpl("/usr/bin/osascript", ["-e", script], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

export async function readPngFromClipboard(execImpl = execFileAsync, platform = process.platform) {
  if (platform !== "darwin") {
    return { ok: false, error: "当前平台暂不支持原生读取系统剪贴板图片" };
  }
  const tmp = createPrivateTempFile("dsh-ss-clipread-", ".png");
  try {
    let sawRawImage = false;
    let conversionFailed = false;

    // 优先直出 PNGf；若不存在则依次回退 TIFF / JPEG 并通过内置 sips 转码为 PNG
    try {
      const pngScript = buildClipboardReadScript(tmp.filePath, "PNGf");
      await execImpl("/usr/bin/osascript", ["-e", pngScript], { timeout: 8000 });
      const direct = await readClipboardPngResponse(tmp.filePath);
      if (direct?.ok) return direct;
      if (direct?.invalid) {
        return { ok: false, error: "剪贴板图片格式无效" };
      }
    } catch {
      // 继续尝试 TIFF / JPEG 回退路径
    }

    const fallbackFormats = [
      { appleClass: "TIFF", ext: ".tiff" },
      { appleClass: "JPEG", ext: ".jpg" },
    ];
    for (const fmt of fallbackFormats) {
      const rawTmp = createPrivateTempFile("dsh-ss-clipraw-", fmt.ext);
      try {
        const script = buildClipboardReadScript(rawTmp.filePath, fmt.appleClass);
        await execImpl("/usr/bin/osascript", ["-e", script], { timeout: 8000 });
        if (!existsSync(rawTmp.filePath)) continue;
        const rawStat = await stat(rawTmp.filePath);
        if (!rawStat.isFile() || rawStat.size <= 0) continue;
        sawRawImage = true;
        try {
          await execImpl(
            "/usr/bin/sips",
            ["-s", "format", "png", rawTmp.filePath, "--out", tmp.filePath],
            { timeout: 10_000 },
          );
        } catch {
          conversionFailed = true;
          continue;
        }
        const converted = await readClipboardPngResponse(tmp.filePath);
        if (converted?.ok) return converted;
        if (converted?.invalid) {
          conversionFailed = true;
        }
      } catch {
        // 当前格式在剪贴板中不存在，继续尝试下一格式
      } finally {
        rawTmp.cleanup();
      }
    }

    if (conversionFailed) {
      return { ok: false, error: "剪贴板图片转换为 PNG 失败，请重试" };
    }
    if (sawRawImage) {
      return { ok: false, error: "剪贴板图片格式无效" };
    }
    return { ok: false, error: "系统剪贴板里当前没有图片，请先复制或截一张图" };
  } catch {
    return { ok: false, error: "系统剪贴板里当前没有图片，请先复制或截一张图" };
  } finally {
    tmp.cleanup();
  }
}

export async function writePngFileToClipboard(filePath, execImpl = execFileAsync, platform = process.platform) {
  if (platform !== "darwin") {
    return { ok: false, error: "当前仅支持 macOS 系统剪贴板写入" };
  }
  if (typeof filePath !== "string" || !filePath) {
    return { ok: false, error: "无效的 PNG 文件路径" };
  }
  try {
    const escapedPath = escapeAppleScriptString(filePath);
    const script = `set the clipboard to (read (POSIX file "${escapedPath}") as «class PNGf»)`;
    await execImpl("/usr/bin/osascript", ["-e", script], { timeout: 8000 });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || "写入系统剪贴板失败" };
  }
}

export async function writePngBufferToClipboard(pngBuffer, execImpl = execFileAsync, platform = process.platform) {
  if (platform !== "darwin") {
    return { ok: false, error: "当前仅支持 macOS 系统剪贴板写入" };
  }
  if (!Buffer.isBuffer(pngBuffer) || pngBuffer.length < 24) {
    return { ok: false, error: "无效的 PNG 图片数据" };
  }
  const tmp = createPrivateTempFile("dsh-ss-clip-", ".png");
  try {
    await writeFile(tmp.filePath, pngBuffer, { mode: 0o600 });
    return await writePngFileToClipboard(tmp.filePath, execImpl, platform);
  } catch (err) {
    return { ok: false, error: err?.message || "写入系统剪贴板失败" };
  } finally {
    tmp.cleanup();
  }
}

export function detectCaptureBackend(platform = process.platform, existsFn = existsSync) {
  if (platform === "darwin") {
    return {
      backend: "macos-screencapture",
      native: true,
      cmd: "/usr/sbin/screencapture",
      supportsHideWindow: true,
    };
  }
  if (platform === "linux") {
    const candidates = [
      { backend: "linux-gnome-screenshot", cmd: "/usr/bin/gnome-screenshot", argsFor: (p) => ["-a", "-f", p] },
      { backend: "linux-xfce4-screenshooter", cmd: "/usr/bin/xfce4-screenshooter", argsFor: (p) => ["-r", "-s", p] },
      { backend: "linux-scrot", cmd: "/usr/bin/scrot", argsFor: (p) => ["-s", p] },
    ];
    for (const c of candidates) {
      if (existsFn(c.cmd)) {
        return { ...c, native: true, supportsHideWindow: false };
      }
    }
  }
  return {
    backend: "browser-display-media",
    native: false,
    cmd: null,
    supportsHideWindow: false,
  };
}

export async function captureInteractiveScreenshot(options = {}, deps = {}) {
  const platform = deps.platform ?? process.platform;
  const existsFn = deps.existsFn ?? existsSync;
  const driver = detectCaptureBackend(platform, existsFn);
  if (!driver.native) {
    return {
      ok: false,
      cancelled: false,
      fallbackBrowser: true,
      backend: driver.backend,
      error: "当前系统未检测到本机区域截图工具，将自动切换浏览器屏幕捕获模式",
    };
  }

  const execImpl = deps.execImpl ?? execFileAsync;
  const sleepImpl = deps.sleepImpl ?? sleep;
  const nowImpl = deps.nowImpl ?? Date.now;
  const signal = deps.signal;
  const hideWindow = Boolean(options.hideWindow) && driver.supportsHideWindow;
  const copyToClipboard = Boolean(options.copyToClipboard);
  const playSound = Boolean(options.playSound);

  const ownedTmp = deps.tmpPath ? null : createPrivateTempFile("dsh-ss-cap-", ".png");
  const tmpPath = deps.tmpPath ?? ownedTmp.filePath;

  let hidWindow = false;
  try {
    if (hideWindow) {
      if (signal?.aborted) {
        return { ok: false, cancelled: true, error: "截图已中止" };
      }
      hidWindow = await setDshWindowVisible(false, execImpl, platform);
      if (hidWindow) {
        try {
          deps.onWindowHidden?.(true);
        } catch {}
        if (signal?.aborted) {
          return { ok: false, cancelled: true, error: "截图已中止" };
        }
        await sleepImpl(HIDE_WINDOW_DELAY_MS);
        if (signal?.aborted) {
          return { ok: false, cancelled: true, error: "截图已中止" };
        }
      }
    }

    const args =
      driver.backend === "macos-screencapture"
        ? buildScreencaptureArgs(tmpPath, { playSound })
        : driver.argsFor(tmpPath);
    const startedAt = nowImpl();
    let captureErr = null;
    try {
      const execOpts = signal
        ? { timeout: CAPTURE_TIMEOUT_MS, signal }
        : { timeout: CAPTURE_TIMEOUT_MS };
      await execImpl(driver.cmd, args, execOpts);
    } catch (err) {
      captureErr = err;
    }
    if (signal?.aborted) {
      return { ok: false, cancelled: true, error: "截图已中止" };
    }
    const elapsedMs = Math.max(0, nowImpl() - startedAt);

    if (!existsSync(tmpPath)) {
      const stderrRaw = String(captureErr?.stderr || "").trim();
      const stderrText = stderrRaw.toLowerCase();
      const errCode = captureErr?.code ?? null;
      const diag = { elapsedMs, code: errCode, stderr: stderrRaw.slice(0, 240) };

      if (
        stderrText.includes("could not create image") ||
        stderrText.includes("permission") ||
        stderrText.includes("not permitted") ||
        stderrText.includes("not authorized") ||
        stderrText.includes("screen capture")
      ) {
        return {
          ok: false,
          cancelled: false,
          diag,
          error:
            "截屏权限不足（DSH 升级后 macOS 常需重新授权）：请在「系统设置 → 隐私与安全性 → 录屏与系统录音」里先关闭再重新开启 DeepSeek Harness",
        };
      }

      if (stderrRaw) {
        return {
          ok: false,
          cancelled: false,
          diag,
          error: `系统截图失败（${stderrRaw.slice(0, 120)}）`,
        };
      }

      if (elapsedMs < 350 && !deps.allowInstantCancel) {
        return {
          ok: false,
          cancelled: false,
          diag,
          error:
            "系统截图器异常秒退（常见原因：DSH 升级后 macOS「录屏与系统录音」权限失效，请先取消勾选再重新勾选 DeepSeek Harness 并重启）",
        };
      }

      return { ok: true, cancelled: true, diag };
    }

    try {
      chmodSync(tmpPath, 0o600);
    } catch {}

    const st = await stat(tmpPath);
    if (!st.isFile() || st.size <= 0) {
      return { ok: true, cancelled: true };
    }

    const buf = await readFile(tmpPath);
    const { width, height } = parsePngDimensions(buf);
    if (width <= 0 || height <= 0) {
      return { ok: false, cancelled: false, error: "截图文件格式异常，请重试" };
    }

    if (signal?.aborted) {
      return { ok: false, cancelled: true, error: "截图已中止" };
    }

    let clipboardWritten = false;
    if (copyToClipboard) {
      // 直接复用已落盘且校验通过的 tmpPath，省去二次创建临时文件写盘
      const clipRes = await writePngFileToClipboard(tmpPath, execImpl, platform);
      clipboardWritten = Boolean(clipRes.ok);
    }

    return {
      ok: true,
      cancelled: false,
      filename: buildScreenshotFilename(),
      mimeType: "image/png",
      width,
      height,
      bytes: buf.length,
      clipboardWritten,
      dataUrl: `data:image/png;base64,${buf.toString("base64")}`,
    };
  } finally {
    if (ownedTmp) {
      ownedTmp.cleanup();
    } else {
      try {
        if (existsSync(tmpPath)) unlinkSync(tmpPath);
      } catch {}
    }
    if (hidWindow) {
      const handledByHost = Boolean(deps.shouldSkipRestore?.());
      hidWindow = false;
      try {
        deps.onWindowHidden?.(false);
      } catch {}
      if (!handledByHost) {
        await setDshWindowVisible(true, execImpl, platform);
      }
    }
  }
}

function checkDshConnectionRejection(connection, req) {
  if (!connection) return 403;
  if (typeof connection.requestRejection === "function") {
    return connection.requestRejection(req);
  }
  if (typeof connection.admit === "function") {
    const res = connection.admit(req);
    if (res && typeof res === "object") {
      if ("rejection" in res && res.rejection !== undefined) {
        return typeof res.rejection === "number" ? res.rejection : 403;
      }
      if (res.ok === false) {
        return typeof res.status === "number" ? res.status : 403;
      }
    }
    if (res === false) return 403;
    return undefined;
  }
  return 403;
}

export function isAllowedLocalOrigin(req) {
  const headers = req?.headers || {};
  const secFetchSite = String(headers["sec-fetch-site"] || "").toLowerCase();
  if (secFetchSite === "cross-site") return false;

  const origin = String(headers.origin || "").trim();
  if (!origin) return true;
  if (origin.startsWith("dsh-app://")) return true;

  try {
    const u = new URL(origin);
    const host = u.hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

export function guardDshRouteHandler(connection, handler) {
  return (req, res, peer) => {
    const preAdmitted = Boolean(peer && typeof peer === "object" && !peer.signal?.aborted);
    if (!preAdmitted) {
      const rejection = checkDshConnectionRejection(connection, req);
      if (rejection !== undefined) {
        res.writeHead(rejection, {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        });
        res.end(rejection === 401 ? "unauthorized" : "forbidden");
        return;
      }
    }
    if (req?.method !== "GET" && !isAllowedLocalOrigin(req)) {
      res.writeHead(403, {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      });
      res.end("forbidden: cross-origin screenshot request blocked");
      return;
    }
    return handler(req, res, peer);
  };
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on("data", (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(new Error("请求体过大"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("无效的 JSON 请求体"));
      }
    });
    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function hasDshConnectionGate(connection) {
  return Boolean(
    connection &&
      (typeof connection.requestRejection === "function" || typeof connection.admit === "function"),
  );
}

function safeCtxGet(scope, key) {
  if (!scope) return null;
  if (typeof scope.get === "function") {
    try {
      return scope.get(key) ?? null;
    } catch {
      return null;
    }
  }
  try {
    return scope[key] ?? null;
  } catch {
    return null;
  }
}

const mountedServers = new WeakSet();

export function mountScreenshotRoutes(scope, webServer, connection, config, routeDeps = {}) {
  if (!webServer || typeof webServer.register !== "function") return false;
  if (!hasDshConnectionGate(connection)) return false;
  if (mountedServers.has(webServer)) return true;
  mountedServers.add(webServer);

  const captureFn = routeDeps.captureImpl ?? captureInteractiveScreenshot;
  const setWindowVisibleFn = routeDeps.setDshWindowVisible ?? setDshWindowVisible;

  let disposed = false;
  let captureInFlight = false;
  let activeHidWindow = false;
  let restoreTriggered = false;
  let activeCaptureAbort = null;
  let windowRestorePromise = null;

  const restoreWindowOnDispose = () => {
    if (restoreTriggered || !activeHidWindow) return windowRestorePromise;
    restoreTriggered = true;
    activeHidWindow = false;
    windowRestorePromise = Promise.resolve()
      .then(() => setWindowVisibleFn(true, routeDeps.execImpl, routeDeps.platform ?? process.platform))
      .catch(() => false);
    return windowRestorePromise;
  };

  const recentDiag = [];
  const pushDiag = (entry) => {
    recentDiag.unshift({ at: new Date().toISOString(), ...entry });
    if (recentDiag.length > 5) recentDiag.length = 5;
  };

  const routes = [
    {
      kind: "exact",
      path: "/plugins/dsh-screenshot/health",
      handler: guardDshRouteHandler(connection, (req, res) => {
        if (req.method !== "GET") {
          sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
          return;
        }
        const driver = detectCaptureBackend();
        sendJson(res, 200, {
          ok: true,
          plugin: name,
          platform: process.platform,
          supported: true,
          backend: driver.backend,
          nativeCapture: driver.native,
          busy: captureInFlight,
          config,
          recentDiag,
        });
      }),
    },
    {
      kind: "exact",
      path: "/plugins/dsh-screenshot/capture",
      handler: guardDshRouteHandler(connection, async (req, res) => {
        if (req.method !== "POST") {
          sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
          return;
        }
        if (disposed) {
          sendJson(res, 503, { ok: false, cancelled: true, error: "插件已卸载" });
          return;
        }
        if (captureInFlight) {
          sendJson(res, 409, { ok: false, busy: true, error: "已有截图正在进行中，请先完成或按 Esc 取消" });
          return;
        }
        captureInFlight = true;
        restoreTriggered = false;
        const abortCtrl = typeof AbortController === "function" ? new AbortController() : null;
        activeCaptureAbort = abortCtrl;
        try {
          const body = await readJsonBody(req, 16 * 1024);
          if (disposed) return;
          const result = await captureFn(
            {
              hideWindow: typeof body.hideWindow === "boolean" ? body.hideWindow : config.hideWindowByDefault,
              copyToClipboard: typeof body.copyToClipboard === "boolean" ? body.copyToClipboard : false,
              playSound: typeof body.playSound === "boolean" ? body.playSound : config.playSound,
            },
            {
              ...routeDeps,
              signal: abortCtrl?.signal,
              onWindowHidden(hidden) {
                activeHidWindow = Boolean(hidden);
              },
              shouldSkipRestore() {
                return restoreTriggered;
              },
            },
          );
          if (disposed || abortCtrl?.signal?.aborted) return;
          pushDiag({
            ok: Boolean(result.ok),
            cancelled: Boolean(result.cancelled),
            error: result.error || null,
            diag: result.diag || null,
          });
          sendJson(res, result.ok ? 200 : 500, result);
        } catch (err) {
          if (disposed || abortCtrl?.signal?.aborted) return;
          pushDiag({ ok: false, cancelled: false, error: err?.message || "截图请求失败" });
          sendJson(res, 400, { ok: false, error: err?.message || "截图请求失败" });
        } finally {
          if (activeCaptureAbort === abortCtrl) {
            activeCaptureAbort = null;
          }
          captureInFlight = false;
        }
      }),
    },
    {
      kind: "exact",
      path: "/plugins/dsh-screenshot/clipboard",
      handler: guardDshRouteHandler(connection, async (req, res) => {
        if (req.method !== "POST") {
          sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
          return;
        }
        try {
          const body = await readJsonBody(req, MAX_CLIPBOARD_BODY_BYTES);
          const pngBuf = decodePngDataUrl(body?.dataUrl);
          if (!pngBuf) {
            sendJson(res, 400, { ok: false, error: "无效的 PNG dataUrl" });
            return;
          }
          const clipRes = await writePngBufferToClipboard(pngBuf);
          sendJson(res, clipRes.ok ? 200 : 500, clipRes);
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || "写入剪贴板失败" });
        }
      }),
    },
    {
      kind: "exact",
      path: "/plugins/dsh-screenshot/clipboard-read",
      handler: guardDshRouteHandler(connection, async (req, res) => {
        if (req.method !== "POST") {
          sendJson(res, 405, { ok: false, error: "Method Not Allowed" });
          return;
        }
        try {
          const clipRes = await readPngFromClipboard();
          sendJson(res, clipRes.ok ? 200 : 404, clipRes);
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err?.message || "读取剪贴板图片失败" });
        }
      }),
    },
  ];

  const registerAll = () => {
    const disposers = [];
    try {
      for (const route of routes) {
        disposers.push(webServer.register(route));
      }
    } catch (err) {
      mountedServers.delete(webServer);
      for (const dispose of disposers) {
        try {
          if (typeof dispose === "function") dispose();
          else dispose?.dispose?.();
        } catch {}
      }
      throw err;
    }
    return () => {
      if (disposed) return;
      disposed = true;
      activeCaptureAbort?.abort();
      restoreWindowOnDispose();
      mountedServers.delete(webServer);
      for (const dispose of disposers) {
        try {
          if (typeof dispose === "function") dispose();
          else dispose?.dispose?.();
        } catch {}
      }
    };
  };
  if (typeof scope?.effect === "function") {
    scope.effect(registerAll);
  } else {
    registerAll();
  }
  return true;
}

export function apply(ctx, rawConfig = {}) {
  const config = normalizeScreenshotConfig(rawConfig);
  if (!config.enabled) return;

  let routesMounted = false;
  const directWeb = safeCtxGet(ctx, "webServer");
  const directConn = safeCtxGet(ctx, "connection");
  if (directWeb && directConn) {
    routesMounted = mountScreenshotRoutes(ctx, directWeb, directConn, config);
  }
  if (!routesMounted && typeof ctx?.inject === "function") {
    ctx.inject(["webServer", "connection"], (sub) => {
      if (routesMounted) return;
      const ws = safeCtxGet(sub, "webServer") ?? safeCtxGet(ctx, "webServer");
      const conn = safeCtxGet(sub, "connection") ?? safeCtxGet(ctx, "connection");
      if (ws && conn) {
        routesMounted = mountScreenshotRoutes(sub, ws, conn, config);
      }
    });
  }
}
