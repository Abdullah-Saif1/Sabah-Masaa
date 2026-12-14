// Renders the "وذكر" logo to the PWA icons in public/icons and writes the
// master SVG to assets/logo/logo.svg. The Arabic word is set in Amiri Bold
// (assets/fonts), so the glyphs are shaped by a real browser: headless
// Microsoft Edge or Chrome. Run: `npm run gen-icons`.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.join(__dirname, "..");
const iconsDir = path.join(root, "public", "icons");
const logoDir = path.join(root, "assets", "logo");
const amiri = fs.readFileSync(path.join(root, "assets", "fonts", "amiri-700.woff2")).toString("base64");

const BROWSERS = [
  process.env.BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const browser = BROWSERS.find((p) => fs.existsSync(p));
if (!browser) throw new Error("No Edge/Chrome found; set BROWSER to its path.");

// fullBleed: square background with no rounded corners (maskable / iOS).
// scale: shrinks the mark so it sits inside the maskable safe zone.
function svg({ fullBleed = false, scale = 1, fontCss = "" } = {}) {
  const S = 512, c = S / 2;
  const beads = [];
  const N = 33, R = 196;
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + (i / N) * Math.PI * 2;
    const x = (c + R * Math.cos(a)).toFixed(2), y = (c + R * Math.sin(a)).toFixed(2);
    const r = i === 0 ? 13 : 7.5; // the larger "imam" bead at the top
    beads.push(`<circle cx="${x}" cy="${y}" r="${r}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
  <defs>
    ${fontCss ? `<style>${fontCss}</style>` : ""}
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#E9AE66"/>
      <stop offset="0.55" stop-color="#D28B4A"/>
      <stop offset="1" stop-color="#B8682F"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.36" r="0.6">
      <stop offset="0" stop-color="#FFE8BE" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#FFE8BE" stop-opacity="0"/>
    </radialGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#6B3413" flood-opacity="0.35"/>
    </filter>
  </defs>
  <rect width="${S}" height="${S}" rx="${fullBleed ? 0 : 112}" fill="url(#bg)"/>
  <rect width="${S}" height="${S}" rx="${fullBleed ? 0 : 112}" fill="url(#glow)"/>
  <g transform="translate(${c} ${c}) scale(${scale}) translate(${-c} ${-c})">
    <g fill="#FFF4E2" opacity="0.9" filter="url(#soft)">${beads.join("")}</g>
    <text x="${c}" y="${c + 52}" text-anchor="middle" direction="rtl"
      font-family="Amiri, serif" font-weight="700" font-size="178"
      fill="#FFF7EA" filter="url(#soft)">وذكر</text>
  </g>
</svg>`;
}

const fontCss = `@font-face{font-family:"Amiri";font-weight:700;src:url(data:font/woff2;base64,${amiri}) format("woff2");}`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "logo-"));
function render(name, px, opts) {
  const html = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;background:transparent;width:${px}px;height:${px}px;overflow:hidden}
svg{display:block;width:${px}px;height:${px}px}</style>${svg({ ...opts, fontCss })}
<script>document.fonts.ready.then(()=>document.title="ready")</script>`;
  const htmlPath = path.join(tmp, name + ".html");
  fs.writeFileSync(htmlPath, html, "utf8");
  const out = path.join(iconsDir, name);
  execFileSync(browser, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    "--default-background-color=00000000", "--virtual-time-budget=3000",
    `--window-size=${px},${px}`, `--screenshot=${out}`, "file:///" + htmlPath.replace(/\\/g, "/"),
  ], { stdio: "ignore" });
  console.log("wrote", path.relative(root, out));
}

fs.mkdirSync(logoDir, { recursive: true });
fs.writeFileSync(path.join(logoDir, "logo.svg"), svg({ fontCss }), "utf8");
console.log("wrote assets/logo/logo.svg");

render("icon-512.png", 512, {});
render("icon-192.png", 192, {});
render("apple-touch-icon.png", 180, { fullBleed: true, scale: 0.92 });
render("icon-maskable-512.png", 512, { fullBleed: true, scale: 0.78 });
fs.rmSync(tmp, { recursive: true, force: true });
