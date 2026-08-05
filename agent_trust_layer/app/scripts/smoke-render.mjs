// Headless render smoke test: loads the running dev server in real Chromium and
// asserts the app mounted with zero console/page errors. This is what would have
// caught a Buffer-polyfill-style runtime crash that a type-check + build cannot see.
import { chromium } from "playwright-core";
import os from "node:os";
import path from "node:path";

const URL = process.env.SMOKE_URL ?? "http://localhost:5174/";
const CHROMIUM_PATH =
  process.env.CHROMIUM_PATH ??
  path.join(
    os.homedir(),
    "Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
  );

const consoleErrors = [];
const pageErrors = [];

const browser = await chromium.launch({ headless: true, executablePath: CHROMIUM_PATH });
const page = await browser.newPage();

page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
page.on("pageerror", (err) => {
  pageErrors.push(err.message);
});

console.log(`Navigating to ${URL} ...`);
await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 30_000 });

await page.waitForFunction(
  () => {
    const root = document.getElementById("root");
    return !!root && root.children.length > 0;
  },
  { timeout: 15_000 },
);

// Give React a beat to finish any async effects (wallet adapter init, etc.)
await page.waitForTimeout(1500);

const rootChildCount = await page.evaluate(() => document.getElementById("root")?.children.length ?? 0);
const bodyText = await page.evaluate(() => document.body.innerText);
const hasStudioContent = /Connect a wallet|Company balance|Welcome to Agen|Your agents/.test(bodyText);

console.log("---- console errors ----");
console.log(consoleErrors.length === 0 ? "(none)" : consoleErrors.join("\n"));
console.log("---- page errors ----");
console.log(pageErrors.length === 0 ? "(none)" : pageErrors.join("\n"));
console.log("---- #root child count ----");
console.log(rootChildCount);
console.log("---- Studio content detected ----");
console.log(hasStudioContent);

await browser.close();

if (consoleErrors.length > 0 || pageErrors.length > 0) {
  console.error("FAIL: console/page errors present.");
  process.exit(1);
}
if (rootChildCount === 0) {
  console.error("FAIL: #root did not mount any children.");
  process.exit(1);
}
if (!hasStudioContent) {
  console.error("FAIL: expected Studio-mode text not found in rendered page.");
  process.exit(1);
}

console.log("OK: app mounted cleanly with no console/page errors, Studio content present.");
