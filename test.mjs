import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";

import {
  DEFAULT_CONFIG,
  normalizeScreenshotConfig,
  parsePngDimensions,
  decodePngDataUrl,
  buildScreencaptureArgs,
  buildScreenshotFilename,
  createPrivateTempFile,
  readPngFromClipboard,
  writePngFileToClipboard,
  detectCaptureBackend,
  isAllowedLocalOrigin,
  guardDshRouteHandler,
  captureInteractiveScreenshot,
  mountScreenshotRoutes,
} from "./index.js";

// Minimal valid 1x1 PNG buffer
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=";
const TINY_PNG_BUF = Buffer.from(TINY_PNG_BASE64, "base64");

test("normalizeScreenshotConfig applies defaults and overrides", () => {
  assert.deepEqual(normalizeScreenshotConfig(), DEFAULT_CONFIG);
  assert.deepEqual(
    normalizeScreenshotConfig({
      enabled: false,
      hideWindowByDefault: true,
      autoAnnotate: false,
      playSound: true,
    }),
    {
      enabled: false,
      hideWindowByDefault: true,
      autoAnnotate: false,
      copyToClipboard: true,
      shortcutEnabled: true,
      playSound: true,
    },
  );
});

test("parsePngDimensions and decodePngDataUrl validate real PNG headers", () => {
  assert.deepEqual(parsePngDimensions(TINY_PNG_BUF), { width: 1, height: 1 });
  assert.deepEqual(parsePngDimensions(Buffer.from("not-a-png")), { width: 0, height: 0 });

  const decoded = decodePngDataUrl(`data:image/png;base64,${TINY_PNG_BASE64}`);
  assert.ok(Buffer.isBuffer(decoded));
  assert.equal(decoded.length, TINY_PNG_BUF.length);

  assert.equal(decodePngDataUrl("data:image/jpeg;base64,abc"), null);
  assert.equal(decodePngDataUrl("data:image/png;base64,aGVsbG8="), null);
});

test("buildScreencaptureArgs respects playSound flag", () => {
  assert.deepEqual(buildScreencaptureArgs("/tmp/a.png", { playSound: false }), [
    "-i",
    "-x",
    "-t",
    "png",
    "/tmp/a.png",
  ]);
  assert.deepEqual(buildScreencaptureArgs("/tmp/a.png", { playSound: true }), [
    "-i",
    "-t",
    "png",
    "/tmp/a.png",
  ]);
});

test("buildScreenshotFilename formats timestamp cleanly", () => {
  const fn = buildScreenshotFilename(new Date(2026, 11, 15, 9, 8, 7));
  assert.equal(fn, "dsh-screenshot-20261215-090807.png");
});

test("captureInteractiveScreenshot handles success, hide/restore window, and temp cleanup", async () => {
  const tmpPath = join(tmpdir(), `dsh-ss-test-ok-${Date.now()}.png`);
  const calls = [];
  const execImpl = async (cmd, args) => {
    calls.push([cmd, args]);
    if (cmd === "/usr/sbin/screencapture") {
      writeFileSync(tmpPath, TINY_PNG_BUF);
    }
    return { stdout: "", stderr: "" };
  };

  const res = await captureInteractiveScreenshot(
    { hideWindow: true, copyToClipboard: true, playSound: false },
    { platform: "darwin", tmpPath, execImpl, sleepImpl: async () => {} },
  );

  assert.equal(res.ok, true);
  assert.equal(res.cancelled, false);
  assert.equal(res.width, 1);
  assert.equal(res.height, 1);
  assert.equal(res.clipboardWritten, true);
  assert.equal(res.dataUrl, `data:image/png;base64,${TINY_PNG_BASE64}`);
  assert.equal(existsSync(tmpPath), false, "temporary PNG should be cleaned up");

  // Expect: hide osascript -> screencapture -> clipboard osascript (reusing tmpPath) -> restore osascript
  assert.equal(calls[0][0], "/usr/bin/osascript");
  assert.match(calls[0][1][1], /set visible of process "DeepSeek Harness" to false/);
  assert.equal(calls[1][0], "/usr/sbin/screencapture");
  assert.equal(calls[2][0], "/usr/bin/osascript");
  assert.match(calls[2][1][1], /set the clipboard/);
  assert.ok(calls[2][1][1].includes(tmpPath), "copyToClipboard should reuse tmpPath directly without second temp file");
  assert.equal(calls[2][1][1].includes("dsh-ss-clip-"), false);
  assert.equal(calls[3][0], "/usr/bin/osascript");
  assert.match(calls[3][1][1], /activate/);
});

test("captureInteractiveScreenshot treats Esc cancellation cleanly without error", async () => {
  const tmpPath = join(tmpdir(), `dsh-ss-test-cancel-${Date.now()}.png`);
  let tick = 1000;
  const nowImpl = () => {
    const v = tick;
    tick += 650;
    return v;
  };
  const execImpl = async (cmd) => {
    if (cmd === "/usr/sbin/screencapture") {
      const err = new Error("Command failed");
      err.code = 1;
      err.stderr = "";
      throw err;
    }
    return { stdout: "", stderr: "" };
  };

  const res = await captureInteractiveScreenshot(
    { hideWindow: false },
    { platform: "darwin", tmpPath, execImpl, sleepImpl: async () => {}, nowImpl },
  );
  assert.equal(res.ok, true);
  assert.equal(res.cancelled, true);
});

test("captureInteractiveScreenshot surfaces instant exit instead of silently cancelling", async () => {
  const tmpPath = join(tmpdir(), `dsh-ss-test-instant-${Date.now()}.png`);
  const execImpl = async (cmd) => {
    if (cmd === "/usr/sbin/screencapture") {
      const err = new Error("Command failed");
      err.code = 1;
      err.stderr = "";
      throw err;
    }
    return { stdout: "", stderr: "" };
  };

  const res = await captureInteractiveScreenshot(
    { hideWindow: false },
    { platform: "darwin", tmpPath, execImpl, sleepImpl: async () => {}, nowImpl: () => 1000 },
  );
  assert.equal(res.ok, false);
  assert.equal(res.cancelled, false);
  assert.match(res.error, /异常秒退|录屏/);
});

test("guardDshRouteHandler trusts DSH 0.3.0 pre-admitted live peer", () => {
  let called = false;
  const connection = {
    admit() {
      return { rejection: 401 };
    },
  };
  const guarded = guardDshRouteHandler(connection, (_req, res) => {
    called = true;
    res.writeHead(200, {});
    res.end("ok");
  });
  let status = 0;
  const res = {
    writeHead(s) {
      status = s;
    },
    end() {},
  };
  guarded({ method: "GET", headers: {} }, res, { principal: { kind: "owner" }, signal: { aborted: false } });
  assert.equal(called, true);
  assert.equal(status, 200);
});

test("captureInteractiveScreenshot reports permission denied clearly", async () => {
  const tmpPath = join(tmpdir(), `dsh-ss-test-perm-${Date.now()}.png`);
  const execImpl = async (cmd) => {
    if (cmd === "/usr/sbin/screencapture") {
      const err = new Error("Command failed");
      err.stderr = "screencapture: could not create image from display";
      throw err;
    }
    return { stdout: "", stderr: "" };
  };

  const res = await captureInteractiveScreenshot(
    { hideWindow: false },
    { platform: "darwin", tmpPath, execImpl, sleepImpl: async () => {} },
  );
  assert.equal(res.ok, false);
  assert.match(res.error, /录屏与系统录音/);
});

test("mountScreenshotRoutes enforces connection guard and serves health endpoint", () => {
  const registered = new Map();
  const webServer = {
    register(route) {
      registered.set(route.path, route.handler);
      return () => registered.delete(route.path);
    },
  };
  const connection = {
    requestRejection(req) {
      return req.headers?.["x-allow"] === "1" ? undefined : 403;
    },
  };

  let disposeFn = null;
  const scope = {
    effect(fn) {
      disposeFn = fn();
    },
  };

  const mounted = mountScreenshotRoutes(scope, webServer, connection, DEFAULT_CONFIG);
  assert.equal(mounted, true);
  assert.ok(registered.has("/plugins/dsh-screenshot/health"));
  assert.ok(registered.has("/plugins/dsh-screenshot/capture"));
  assert.ok(registered.has("/plugins/dsh-screenshot/clipboard"));
  assert.ok(registered.has("/plugins/dsh-screenshot/clipboard-read"));

  // Unauthorized request blocked
  const blockedRes = {
    status: 0,
    body: "",
    writeHead(s) {
      this.status = s;
    },
    end(b) {
      this.body = b;
    },
  };
  registered.get("/plugins/dsh-screenshot/health")({ method: "GET", headers: {} }, blockedRes);
  assert.equal(blockedRes.status, 403);

  // Authorized health request succeeds
  const okRes = {
    status: 0,
    body: "",
    writeHead(s) {
      this.status = s;
    },
    end(b) {
      this.body = b;
    },
  };
  registered.get("/plugins/dsh-screenshot/health")(
    { method: "GET", headers: { "x-allow": "1" } },
    okRes,
  );
  assert.equal(okRes.status, 200);
  const parsed = JSON.parse(okRes.body);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.plugin, "dsh-screenshot-bslab");

  // Cleanup
  disposeFn?.();
  assert.equal(registered.size, 0);
});

test("client module loads via window.__ModuleLoader__ and registers conversation.input.right slot", () => {
  const code = readFileSync(new URL("./client.js", import.meta.url), "utf8");
  let loadedDef = null;
  const fakeWindow = {
    __ModuleLoader__: {
      load(def) {
        loadedDef = def;
      },
    },
    addEventListener() {},
    removeEventListener() {},
  };
  vm.runInNewContext(code, { window: fakeWindow, globalThis: fakeWindow, console });
  assert.ok(loadedDef, "should call window.__ModuleLoader__.load");
  assert.equal(loadedDef.id, "dsh-screenshot-bslab");

  const fakeReact = {
    createElement: () => null,
    useState: (v) => [typeof v === "function" ? v() : v, () => {}],
    useRef: (v) => ({ current: v }),
    useEffect: () => {},
  };
  const mod = loadedDef.factory((id) => (id === "react" ? fakeReact : null));
  assert.equal(mod.name, "dsh-screenshot-bslab");
  assert.deepEqual(Array.from(mod.inject), ["slots"]);
  assert.equal(typeof mod.apply, "function");
  assert.equal(typeof mod.attachImageToComposer, "function");

  const registeredSlots = [];
  const fakeCtx = {
    slots: {
      inject(slotName, fn) {
        return fn();
      },
      register(meta, comp) {
        registeredSlots.push({ meta, comp });
        return () => {};
      },
    },
    effect(fn) {
      this._dispose = fn();
    },
  };
  mod.apply(fakeCtx);
  assert.equal(registeredSlots.length, 1);
  assert.equal(registeredSlots[0].meta.name, "conversation.input.right");
  assert.equal(registeredSlots[0].meta.id, "dsh-screenshot-composer-btn");
  assert.equal(typeof registeredSlots[0].comp, "function");
  fakeCtx._dispose?.();
});

test("createPrivateTempFile creates isolated 0700 dir and cleans up cleanly", () => {
  const tmp = createPrivateTempFile("dsh-ss-unit-", ".png");
  assert.equal(existsSync(tmp.dir), true);
  writeFileSync(tmp.filePath, TINY_PNG_BUF);
  assert.equal(existsSync(tmp.filePath), true);
  tmp.cleanup();
  assert.equal(existsSync(tmp.dir), false);
});

test("readPngFromClipboard parses clipboard PNG and handles empty clipboard", async () => {
  const okExec = async (_cmd, args) => {
    const match = String(args[1] || "").match(/POSIX file "([^"]+)"/);
    assert.ok(match);
    writeFileSync(match[1], TINY_PNG_BUF);
    return { stdout: "", stderr: "" };
  };
  const okRes = await readPngFromClipboard(okExec, "darwin");
  assert.equal(okRes.ok, true);
  assert.equal(okRes.width, 1);
  assert.equal(okRes.height, 1);
  assert.equal(okRes.dataUrl, `data:image/png;base64,${TINY_PNG_BASE64}`);

  const emptyExec = async () => {
    throw new Error("Can't make clipboard into type PNGf");
  };
  const emptyRes = await readPngFromClipboard(emptyExec, "darwin");
  assert.equal(emptyRes.ok, false);
  assert.match(emptyRes.error, /剪贴板/);
});

test("isAllowedLocalOrigin blocks cross-site origins and allows local/electron origins", () => {
  assert.equal(isAllowedLocalOrigin({ headers: {} }), true);
  assert.equal(isAllowedLocalOrigin({ headers: { origin: "http://127.0.0.1:51512" } }), true);
  assert.equal(isAllowedLocalOrigin({ headers: { origin: "http://localhost:3000" } }), true);
  assert.equal(isAllowedLocalOrigin({ headers: { origin: "dsh-app://desktop" } }), true);
  assert.equal(isAllowedLocalOrigin({ headers: { origin: "https://evil.example.com" } }), false);
  assert.equal(
    isAllowedLocalOrigin({
      headers: { origin: "http://127.0.0.1:51512", "sec-fetch-site": "cross-site" },
    }),
    false,
  );
});

test("detectCaptureBackend selects macOS, Linux tools, or browser fallback cleanly", async () => {
  assert.equal(detectCaptureBackend("darwin").backend, "macos-screencapture");
  assert.equal(
    detectCaptureBackend("linux", (p) => p === "/usr/bin/gnome-screenshot").backend,
    "linux-gnome-screenshot",
  );
  assert.equal(detectCaptureBackend("linux", () => false).backend, "browser-display-media");
  assert.equal(detectCaptureBackend("win32").backend, "browser-display-media");

  const winRes = await captureInteractiveScreenshot({}, { platform: "win32" });
  assert.equal(winRes.ok, false);
  assert.equal(winRes.fallbackBrowser, true);
});

test("parsePngDimensions rejects oversized malformed PNG dimensions", () => {
  const bad = Buffer.from(TINY_PNG_BUF);
  bad.writeUInt32BE(99999, 16);
  assert.deepEqual(parsePngDimensions(bad), { width: 0, height: 0 });
});

test("POST capture route blocks cross-site origin even when connection allows request", () => {
  const registered = new Map();
  const webServer = {
    register(route) {
      registered.set(route.path, route.handler);
      return () => registered.delete(route.path);
    },
  };
  const connection = { requestRejection: () => undefined };
  let disposeFn = null;
  mountScreenshotRoutes(
    { effect(fn) { disposeFn = fn(); } },
    webServer,
    connection,
    DEFAULT_CONFIG,
  );

  const res = {
    status: 0,
    body: "",
    writeHead(s) { this.status = s; },
    end(b) { this.body = b; },
  };
  registered.get("/plugins/dsh-screenshot/capture")(
    { method: "POST", headers: { origin: "https://attacker.example.com" } },
    res,
  );
  assert.equal(res.status, 403);
  assert.match(res.body, /cross-origin/);
  disposeFn?.();
});

test("readPngFromClipboard falls back to TIFF and JPEG via sips and cleans up temp files", async () => {
  // 1. 无 PNGf，命中 TIFF，自动调用 sips 转 PNG 并清理临时文件
  const tiffSeenPaths = [];
  const tiffCalls = [];
  const tiffExec = async (cmd, args) => {
    tiffCalls.push([cmd, args]);
    if (cmd === "/usr/bin/osascript") {
      const script = String(args[1] || "");
      if (script.includes("«class PNGf»")) {
        throw new Error("Can't make clipboard into type PNGf");
      }
      if (script.includes("«class TIFF»")) {
        const match = script.match(/POSIX file "([^"]+)"/);
        assert.ok(match);
        tiffSeenPaths.push(match[1]);
        writeFileSync(match[1], Buffer.from("fake-tiff-data"));
        return { stdout: "", stderr: "" };
      }
    }
    if (cmd === "/usr/bin/sips") {
      assert.deepEqual(args.slice(0, 3), ["-s", "format", "png"]);
      assert.equal(args[4], "--out");
      tiffSeenPaths.push(args[5]);
      writeFileSync(args[5], TINY_PNG_BUF);
      return { stdout: "", stderr: "" };
    }
    throw new Error(`Unexpected command: ${cmd}`);
  };

  const tiffRes = await readPngFromClipboard(tiffExec, "darwin");
  assert.equal(tiffRes.ok, true);
  assert.equal(tiffRes.width, 1);
  assert.equal(tiffRes.height, 1);
  assert.equal(tiffRes.dataUrl, `data:image/png;base64,${TINY_PNG_BASE64}`);
  assert.equal(tiffCalls.some(([cmd]) => cmd === "/usr/bin/sips"), true);
  for (const p of tiffSeenPaths) {
    assert.equal(existsSync(p), false, `temp file should be cleaned up: ${p}`);
  }

  // 2. 无 PNGf 与 TIFF，命中 JPEG，自动调用 sips 转 PNG 并清理临时文件
  const jpgSeenPaths = [];
  const jpgExec = async (cmd, args) => {
    if (cmd === "/usr/bin/osascript") {
      const script = String(args[1] || "");
      if (script.includes("«class PNGf»") || script.includes("«class TIFF»")) {
        throw new Error("format missing");
      }
      if (script.includes("«class JPEG»")) {
        const match = script.match(/POSIX file "([^"]+)"/);
        assert.ok(match);
        jpgSeenPaths.push(match[1]);
        writeFileSync(match[1], Buffer.from("fake-jpeg-data"));
        return { stdout: "", stderr: "" };
      }
    }
    if (cmd === "/usr/bin/sips") {
      jpgSeenPaths.push(args[5]);
      writeFileSync(args[5], TINY_PNG_BUF);
      return { stdout: "", stderr: "" };
    }
    throw new Error(`Unexpected command: ${cmd}`);
  };

  const jpgRes = await readPngFromClipboard(jpgExec, "darwin");
  assert.equal(jpgRes.ok, true);
  assert.equal(jpgRes.width, 1);
  assert.equal(jpgRes.dataUrl, `data:image/png;base64,${TINY_PNG_BASE64}`);
  for (const p of jpgSeenPaths) {
    assert.equal(existsSync(p), false, `temp file should be cleaned up: ${p}`);
  }

  // 3. sips 转码失败时返回清晰错误且不泄漏临时文件
  const failPaths = [];
  const sipsFailExec = async (cmd, args) => {
    if (cmd === "/usr/bin/osascript") {
      const script = String(args[1] || "");
      if (script.includes("«class TIFF»")) {
        const match = script.match(/POSIX file "([^"]+)"/);
        failPaths.push(match[1]);
        writeFileSync(match[1], Buffer.from("bad-tiff"));
        return { stdout: "", stderr: "" };
      }
      throw new Error("missing");
    }
    if (cmd === "/usr/bin/sips") {
      failPaths.push(args[5]);
      throw new Error("sips failed");
    }
    throw new Error("unexpected");
  };
  const failRes = await readPngFromClipboard(sipsFailExec, "darwin");
  assert.equal(failRes.ok, false);
  assert.match(failRes.error, /转换.*PNG/);
  for (const p of failPaths) {
    assert.equal(existsSync(p), false);
  }
});

test("writePngFileToClipboard writes given path directly and guards platform", async () => {
  const seen = [];
  const resOk = await writePngFileToClipboard(
    "/tmp/example-shot.png",
    async (cmd, args) => {
      seen.push([cmd, args]);
      return { stdout: "", stderr: "" };
    },
    "darwin",
  );
  assert.equal(resOk.ok, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0][0], "/usr/bin/osascript");
  assert.ok(seen[0][1][1].includes("/tmp/example-shot.png"));

  const resWin = await writePngFileToClipboard("/tmp/example-shot.png", async () => ({}), "win32");
  assert.equal(resWin.ok, false);
});

test("mountScreenshotRoutes uses WeakSet per webServer and supports remount after dispose", () => {
  const makeServer = () => {
    const map = new Map();
    return {
      map,
      register(route) {
        map.set(route.path, route.handler);
        return () => map.delete(route.path);
      },
    };
  };
  const connection = { requestRejection: () => undefined };
  const serverA = makeServer();
  const serverB = makeServer();
  let disposeA = null;
  let disposeB = null;

  assert.equal(
    mountScreenshotRoutes({ effect(fn) { disposeA = fn(); } }, serverA, connection, DEFAULT_CONFIG),
    true,
  );
  // 同一 webServer 重复挂载为幂等 no-op
  let extraDisposeCalled = false;
  assert.equal(
    mountScreenshotRoutes(
      { effect(fn) { const d = fn(); extraDisposeCalled = typeof d === "function"; } },
      serverA,
      connection,
      DEFAULT_CONFIG,
    ),
    true,
  );
  assert.equal(extraDisposeCalled, false);
  // 不同 webServer 实例互不干扰，可同时独立挂载
  assert.equal(
    mountScreenshotRoutes({ effect(fn) { disposeB = fn(); } }, serverB, connection, DEFAULT_CONFIG),
    true,
  );
  assert.equal(serverA.map.size, 4);
  assert.equal(serverB.map.size, 4);

  // dispose serverA 后不影响 serverB，且可在同一 serverA 重新挂载
  disposeA();
  assert.equal(serverA.map.size, 0);
  assert.equal(serverB.map.size, 4);

  let disposeA2 = null;
  assert.equal(
    mountScreenshotRoutes({ effect(fn) { disposeA2 = fn(); } }, serverA, connection, DEFAULT_CONFIG),
    true,
  );
  assert.equal(serverA.map.size, 4);

  disposeA2();
  disposeB();
  assert.equal(serverA.map.size, 0);
  assert.equal(serverB.map.size, 0);
});

test("mountScreenshotRoutes restores hidden window once and ignores stale capture on dispose", async () => {
  const registered = new Map();
  const webServer = {
    register(route) {
      registered.set(route.path, route.handler);
      return () => registered.delete(route.path);
    },
  };
  const connection = { requestRejection: () => undefined };
  let disposeFn = null;

  let resolveCapture;
  let captureStartedResolve;
  const captureStarted = new Promise((r) => { captureStartedResolve = r; });
  const visibleCalls = [];
  let abortedObserved = false;

  const tmpPath = join(tmpdir(), `dsh-ss-dispose-test-${Date.now()}.png`);
  const execImpl = async (cmd, args, opts) => {
    if (cmd === "/usr/bin/osascript") {
      const script = String(args[1] || "");
      visibleCalls.push(script.includes("activate") ? "show" : "hide");
      return { stdout: "", stderr: "" };
    }
    if (cmd === "/usr/sbin/screencapture") {
      captureStartedResolve();
      await new Promise((resolve) => {
        resolveCapture = resolve;
        opts?.signal?.addEventListener("abort", () => {
          abortedObserved = true;
          resolve();
        });
      });
      // 模拟过期截屏在 abort 后仍写出了文件
      writeFileSync(tmpPath, TINY_PNG_BUF);
      return { stdout: "", stderr: "" };
    }
    return { stdout: "", stderr: "" };
  };

  mountScreenshotRoutes(
    { effect(fn) { disposeFn = fn(); } },
    webServer,
    connection,
    { ...DEFAULT_CONFIG, hideWindowByDefault: true },
    { platform: "darwin", tmpPath, execImpl, sleepImpl: async () => {} },
  );

  let responded = false;
  const req = {
    method: "POST",
    headers: {},
    on(event, cb) {
      if (event === "end") cb();
    },
  };
  const res = {
    writeHead() { responded = true; },
    end() { responded = true; },
  };

  const capturePromise = registered.get("/plugins/dsh-screenshot/capture")(req, res);
  await captureStarted;
  // 窗口已隐藏，截图进行中突然触发插件卸载
  assert.deepEqual(visibleCalls, ["hide"]);
  disposeFn();
  await Promise.resolve();
  resolveCapture?.();
  await capturePromise;

  assert.equal(abortedObserved, true, "dispose should abort in-flight capture signal");
  assert.deepEqual(visibleCalls, ["hide", "show"], "window should be restored exactly once");
  assert.equal(responded, false, "stale capture callback should be ignored after dispose");
  assert.equal(existsSync(tmpPath), false, "temporary PNG should be cleaned up");
});
