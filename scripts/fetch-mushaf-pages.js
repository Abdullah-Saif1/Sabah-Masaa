// One-time data pull: the exact line-by-line layout of the standard
// 15-line Madani mushaf (604 pages), so the reader can show each page the way
// it is printed. Writes one small file per page to public/data/mushaf/NNN.json.
// The output is committed, for the same reason as fetch-quran-data.js.
//
// Page file format:
//   { p: page, j: juz, h: hizb, r: rub-el-hizb, lines: [ line, ... ] }
//   line is one of:
//     { s: chapterId }    surah header band
//     { b: 1 }            bismillah line
//     { e: 1 }            blank line
//     [ [verseKey, "word word ...", end], ... ]   a text line, split into runs
//                         of consecutive words from the same ayah; end = 1 when
//                         that ayah finishes on this line (draw its end marker)
//
// Quran.com's word data carries the printed line number for each word but
// leaves out surah headers and bismillah lines, so those are rebuilt from
// the line numbers that have no words.
"use strict";
const fs = require("fs");
const path = require("path");
const https = require("https");

const outDir = path.join(__dirname, "..", "public", "data", "mushaf");
const chapters = require(path.join(__dirname, "..", "public", "data", "chapters.json"));
const chapterById = {};
chapters.forEach((c) => { chapterById[c.id] = c; });

function fetchJSON(url, tries) {
  tries = tries || 4;
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { "User-Agent": "sabah-masaa-build-script" } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error(url + " -> " + res.statusCode)); return; }
      // Buffer the raw chunks and decode once: decoding chunk by chunk corrupts
      // multi-byte characters that straddle a chunk boundary.
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch (e) { reject(e); }
      });
    }).on("error", reject);
  }).catch((err) => {
    if (tries <= 1) throw err;
    return new Promise((r) => setTimeout(r, 1500)).then(() => fetchJSON(url, tries - 1));
  });
}

async function buildPage(page) {
  const url = "https://api.quran.com/api/v4/verses/by_page/" + page +
    "?words=true&word_fields=line_number,text_uthmani,char_type_name&per_page=50" +
    "&fields=juz_number,hizb_number,rub_el_hizb_number";
  const data = await fetchJSON(url);
  const verses = data.verses;
  if (!verses.length) throw new Error("page " + page + " has no verses");

  const byLine = {}; // line number -> runs
  verses.forEach((v) => {
    v.words.forEach((w) => {
      const runs = byLine[w.line_number] || (byLine[w.line_number] = []);
      let last = runs[runs.length - 1];
      if (w.char_type_name === "end") {
        if (!last || last[0] !== v.verse_key) { last = [v.verse_key, "", 0]; runs.push(last); }
        last[2] = 1;
        return;
      }
      if (w.char_type_name !== "word") return; // pause marks etc. are part of the word text already
      if (!last || last[0] !== v.verse_key || last[2] === 1) { last = [v.verse_key, "", 0]; runs.push(last); }
      last[1] = last[1] ? last[1] + " " + w.text_uthmani : w.text_uthmani;
    });
  });

  const used = Object.keys(byLine).map(Number).sort((a, b) => a - b);
  const maxLine = Math.max(15, used[used.length - 1]);
  const lines = [];
  for (let n = 1; n <= maxLine; n++) lines.push(byLine[n] || null);

  // Fill the empty lines: each gap belongs to the surah that starts right
  // after it (header first, then bismillah when the surah has one).
  let i = 0;
  while (i < lines.length) {
    if (lines[i]) { i++; continue; }
    let j = i;
    while (j < lines.length && !lines[j]) j++;
    let chapterId;
    if (j >= lines.length && j - i > 2) {
      // Pages 1 and 2 are short, centred pages: a long empty tail is just
      // the end of the page, not a header.
      for (let k = i; k < j; k++) lines[k] = { e: 1 };
      i = j;
      continue;
    }
    if (j < lines.length) {
      chapterId = parseInt(lines[j][0][0].split(":")[0], 10);
    } else {
      // Trailing gap: the next surah's header sits at the bottom of this page.
      const lastKey = verses[verses.length - 1].verse_key;
      chapterId = parseInt(lastKey.split(":")[0], 10) + 1;
    }
    const ch = chapterById[chapterId];
    const gap = j - i;
    const wantsBismillah = ch && ch.bismillahPre;
    if (i === 0 && gap === 1 && wantsBismillah) {
      // The header sat on the last line of the previous page; only the
      // bismillah carries over to the top of this one.
      lines[0] = { b: 1 };
      i = j;
      continue;
    }
    for (let k = 0; k < gap; k++) {
      const isLast = k === gap - 1;
      lines[i + k] = (isLast && wantsBismillah && gap >= 2) ? { b: 1 } : { s: chapterId };
    }
    // A gap longer than header + bismillah would repeat the header: the
    // extra lines stay blank so the page keeps its 15-line height.
    const keep = wantsBismillah && gap >= 2 ? 2 : 1;
    for (let k = 0; k < gap - keep; k++) lines[i + k] = { e: 1 };
    i = j;
  }

  while (lines.length && lines[lines.length - 1].e) lines.pop();

  const first = verses[0];
  return {
    p: page,
    j: first.juz_number,
    h: first.hizb_number,
    r: first.rub_el_hizb_number,
    lines: lines,
  };
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const pages = [];
  for (let p = 1; p <= 604; p++) pages.push(p);
  let words = 0;
  const workers = Array.from({ length: 6 }, async () => {
    while (pages.length) {
      const p = pages.shift();
      const page = await buildPage(p);
      page.lines.forEach((l) => { if (Array.isArray(l)) l.forEach((r) => { words += r[1] ? r[1].split(" ").length : 0; }); });
      fs.writeFileSync(path.join(outDir, String(p).padStart(3, "0") + ".json"), JSON.stringify(page));
      if (p % 50 === 0) console.log("page " + p);
    }
  });
  await Promise.all(workers);
  console.log("done: 604 pages, " + words + " words");
}

main().catch((err) => { console.error(err); process.exit(1); });
