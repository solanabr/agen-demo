import { chromium } from "playwright-core";

const EXEC =
  "/Users/azrael/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";

// [input.html, output.pdf] pairs
const JOBS = [
  [
    "file:///Users/azrael/Developer/GigaClaude/demo-thu/brand/agen-brand-guide.html",
    "/Users/azrael/Developer/GigaClaude/demo-thu/brand/agen-brand-guide.pdf",
  ],
  [
    "file:///Users/azrael/Developer/GigaClaude/demo-thu/brand/agen-landing.html",
    "/Users/azrael/Developer/GigaClaude/demo-thu/brand/agen-landing.pdf",
  ],
];

const browser = await chromium.launch({ executablePath: EXEC, headless: true });
for (const [input, output] of JOBS) {
  const page = await browser.newPage({
    viewport: { width: 1080, height: 1400 },
    deviceScaleFactor: 2,
  });
  await page.goto(input, { waitUntil: "domcontentloaded" });
  await page.emulateMedia({ media: "screen" }); // keep the dark on-screen styling
  await page.addStyleTag({ content: "html{background:#0A0B0E}" }); // no white edges
  await page.waitForTimeout(400); // let layout/animation settle
  const height = await page.evaluate(() =>
    Math.ceil(document.documentElement.scrollHeight),
  );
  await page.pdf({
    path: output,
    width: "1080px",
    height: `${height}px`,
    printBackground: true,
    pageRanges: "1",
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  console.log("wrote", output, "| single page height:", height, "px");
  await page.close();
}
await browser.close();
