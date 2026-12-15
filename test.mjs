import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EventEmitter } from "node:events";

import {
  DEFAULT_CONFIG,
  normalizeScreenshotConfig,
  parsePngDimensions,
  decodePngDataUrl,
  buildScreencaptureArgs,
  buildScreenshotFilename,
  captureInteractiveScreenshot,
  mountScreenshotRoutes,
} from "./index.js";
import * as clientMod from "./client.js";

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

  // Expect: hide osascript -> screencapture -> clipboard osascript -> restore osascript
  assert.equal(calls[0][0], "/usr/bin/osascript");
  assert.match(calls[0][1][1], /set visible of process "DeepSeek Harness" to false/);
  assert.equal(calls[1][0], "/usr/sbin/screencapture");
  assert.equal(calls[2][0], "/usr/bin/osascript");
  assert.match(calls[2][1][1], /set the clipboard/);
  assert.equal(calls[3][0], "/usr/bin/osascript");
  assert.match(calls[3][1][1], /activate/);
});

test("captureInteractiveScreenshot treats Esc cancellation cleanly without error", async () => {
  const tmpPath = join(tmpdir(), `dsh-ss-test-cancel-${Date.now()}.png`);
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
    { platform: "darwin", tmpPath, execImpl, sleepImpl: async () => {} },
  );
  assert.deepEqual(res, { ok: true, cancelled: true });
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
  globalThis.__DSH_SCREENSHOT_ROUTES_MOUNTED__ = false;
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
  assert.equal(parsed.plugin, "dsh-screenshot");

  // Cleanup
  disposeFn?.();
  assert.equal(registered.size, 0);
});

test("client module exports apply and attachImageToComposer", () => {
  assert.equal(clientMod.name, "dsh-screenshot-client");
  assert.equal(typeof clientMod.apply, "function");
  assert.equal(typeof clientMod.attachImageToComposer, "function");
});
