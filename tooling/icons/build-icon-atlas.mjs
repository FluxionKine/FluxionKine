/**
 * Builds the pure-display icon atlas.
 *
 * Usage: node tooling/icons/build-icon-atlas.mjs
 *
 * The page is a self-contained snapshot: every symbol and path is inlined from
 * `packages/icons/svg/`, the family grouping and concepts come from
 * `packages/icons/manifest.json`, and the page has no script, no external asset
 * and no build step. Re-run this file after changing the icon set.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const iconsDir = join(root, "packages", "icons");
const outFile = join(root, "docs", "evidence", "icons", "icon-atlas.html");

const manifest = JSON.parse(readFileSync(join(iconsDir, "manifest.json"), "utf8"));

/** Family order and display copy. */
const FAMILIES = [
  {
    id: "navigation",
    name: "Navigation",
    cn: "导航",
    desc: "Direction, disclosure and the edges of a surface.",
    cnDesc: "方向、展开与界面的边缘。",
    rep: "menu",
  },
  {
    id: "action",
    name: "Action",
    cn: "操作",
    desc: "The verbs: change, share, find, remove.",
    cnDesc: "改变、分享、查找、移除。",
    rep: "settings",
  },
  {
    id: "status",
    name: "Status",
    cn: "状态",
    desc: "Attention, outcome, and the offer of help.",
    cnDesc: "提醒、结果与帮助。",
    rep: "alert-triangle",
  },
  {
    id: "media",
    name: "Media",
    cn: "媒体",
    desc: "Transport, pause and level.",
    cnDesc: "播放、暂停与音量。",
    rep: "play",
  },
  {
    id: "social",
    name: "Social",
    cn: "社交",
    desc: "People, notices and affection.",
    cnDesc: "人、提醒与喜爱。",
    rep: "heart",
  },
  {
    id: "object",
    name: "Object",
    cn: "对象",
    desc: "The things you keep, send and open.",
    cnDesc: "保存、发送与打开之物。",
    rep: "mail",
  },
];

const icons = manifest.icons.map((icon) => {
  const svg = readFileSync(join(iconsDir, "svg", `${icon.id}.svg`), "utf8");
  const path = svg.match(/<path[^>]*\sd="([^"]+)"/);
  if (path === null) {
    throw new Error(`no path data for ${icon.id}`);
  }
  return { ...icon, d: path[1] };
});

const byId = new Map(icons.map((icon) => [icon.id, icon]));
if (byId.size !== icons.length) {
  throw new Error("duplicate icon id");
}

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const pad = (value) => String(value).padStart(3, "0");

const symbol = (icon) =>
  `    <symbol id="i-${icon.id}" viewBox="0 0 24 24"><path d="${icon.d}"/></symbol>`;

/** A use element. `size` is the CSS pixel size of the square. */
const use = (icon, size, className = "glyph", label = null) =>
  `<svg class="${className}"${size === null ? "" : ` width="${size}" height="${size}"`} viewBox="0 0 24 24" role="${label === null ? "presentation" : "img"}"${label === null ? ' aria-hidden="true"' : ` aria-label="${esc(label)}"`} focusable="false"><use href="#i-${icon.id}"/></svg>`;

const badge = (icon) => {
  if (icon.variant === "solid") {
    return '<span class="badge badge--solid"><i aria-hidden="true"></i>solid</span>';
  }
  if (icon.solidSameAsOutline === true) {
    return '<span class="badge badge--mark"><i aria-hidden="true"></i>solid mark</span>';
  }
  return '<span class="badge"><i aria-hidden="true"></i>outline</span>';
};

const orderedIcons = FAMILIES.flatMap((family) =>
  icons.filter((icon) => icon.family === family.id),
);
if (orderedIcons.length !== icons.length) {
  throw new Error("family grouping does not cover every icon");
}

const contactCells = icons
  .map(
    (icon, index) =>
      `        <a class="contact-cell" href="#icon-${icon.id}" style="--i:${index}" aria-label="Jump to the ${esc(icon.id)} plate">${use(icon, null, "contact-glyph")}<span>${esc(icon.id)}</span></a>`,
  )
  .join("\n");

const familySections = FAMILIES.map((family, familyIndex) => {
  const members = icons.filter((icon) => icon.family === family.id);
  if (members.length === 0) {
    throw new Error(`empty family ${family.id}`);
  }
  const plates = members
    .map((icon) => {
      const index = orderedIcons.indexOf(icon);
      const sizes = [16, 24, 32]
        .map(
          (size) =>
            `<span class="size">${use(icon, size, "size-glyph")}<em>${size}</em></span>`,
        )
        .join("");
      return `          <article class="plate" id="icon-${icon.id}">
            <div class="plate-meta"><span>${pad(index + 1)}</span>${badge(icon)}</div>
            <div class="plate-stage">${use(icon, null, "plate-glyph", `${icon.id} icon`)}</div>
            <h3>${esc(icon.id)}</h3>
            <p class="concept">${esc(icon.concept)}</p>
            <div class="sizes" aria-label="${esc(icon.id)} at 16, 24 and 32 pixels">${sizes}</div>
          </article>`;
    })
    .join("\n");
  return `      <section class="family" id="family-${family.id}" aria-labelledby="family-${family.id}-title">
        <header class="family-head">
          <span class="family-number">${String(familyIndex + 1).padStart(2, "0")}</span>
          <div class="family-title">
            <h2 id="family-${family.id}-title">${family.name}<span class="cn" lang="zh-CN">${family.cn}</span></h2>
            <p class="family-desc">${family.desc}<span class="cn" lang="zh-CN">${family.cnDesc}</span></p>
          </div>
          <p class="family-count">${members.length} marks <span>/ ${family.cn}</span></p>
        </header>
        <div class="plates">
${plates}
        </div>
      </section>`;
}).join("\n\n");

const trueSize = [32, 24, 16]
  .map(
    (size) => `        <div class="size-band" data-size="${size}">
          <p class="band-label">${size}<span>px</span></p>
          <div class="band-icons" aria-label="All icons at ${size} pixels">${icons
            .map((icon) => use(icon, size, "band-glyph"))
            .join("")}</div>
        </div>`,
  )
  .join("\n");

const iconCount = icons.length;
const outlineCount = icons.filter((icon) => (icon.variant ?? "outline") === "outline").length;
const solidCount = icons.filter((icon) => icon.variant === "solid").length;
const sameAsOutlineCount = icons.filter((icon) => icon.solidSameAsOutline === true).length;
const familyReps = FAMILIES.map((family) => {
  const icon = byId.get(family.rep);
  if (icon === undefined) {
    throw new Error(`missing family representative ${family.rep}`);
  }
  return `<div class="family-cell">${use(icon, null, "family-glyph")}<span>${family.name}</span></div>`;
}).join("\n          ");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FluxionKine — Icon Atlas</title>
<meta name="description" content="A complete display of the FluxionKine icon set: 66 marks on a 24-unit grid.">
<meta name="color-scheme" content="light">
<style>
  :root {
    --paper: #e9eae2;
    --paper-deep: #dee0d4;
    --ink: #121a15;
    --ink-soft: #4c554c;
    --rule: rgba(18, 26, 21, .16);
    --rule-soft: rgba(18, 26, 21, .09);
    --accent: #a83f23;
    --night: #101713;
    --night-ink: #e8e9df;
    --night-soft: #9da59a;
    --night-rule: rgba(232, 233, 223, .13);
    --accent-night: #d9704a;
    --serif: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif;
    --mono: "Cascadia Mono", "SFMono-Regular", Consolas, "Liberation Mono", monospace;
    --cjk: "Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif;
    --gutter: clamp(18px, 4vw, 56px);
    --max: 1360px;
  }

  *, *::before, *::after { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--serif);
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  p { text-wrap: pretty; }
  body::after {
    content: "";
    position: fixed;
    inset: 0;
    z-index: 100;
    pointer-events: none;
    opacity: .035;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
    mix-blend-mode: multiply;
  }
  ::selection { background: var(--accent); color: var(--paper); }
  a { color: inherit; }
  svg { fill: currentColor; display: block; }
  .wrap { width: min(calc(100% - var(--gutter) * 2), var(--max)); margin-inline: auto; }
  .skip {
    position: absolute; left: -9999px; top: 0; z-index: 200;
    background: var(--ink); color: var(--paper); padding: 10px 14px;
    font: 11px/1 var(--mono); letter-spacing: .12em; text-transform: uppercase;
  }
  .skip:focus { left: 12px; top: 12px; }

  .masthead { border-bottom: 1px solid var(--rule); }
  .masthead .wrap {
    display: flex; justify-content: space-between; align-items: center;
    gap: 20px; padding: 18px 0;
  }
  .wordmark {
    display: flex; align-items: center; gap: 10px;
    font: 11px/1 var(--mono); letter-spacing: .24em; text-transform: uppercase;
  }
  .wordmark::before {
    content: ""; width: 8px; height: 8px; background: var(--accent);
  }
  .masthead-meta {
    font: 11px/1 var(--mono); letter-spacing: .14em; text-transform: uppercase;
    color: var(--ink-soft); text-align: right;
  }

  .cover { padding: clamp(54px, 7.5vw, 108px) 0 clamp(50px, 6vw, 92px); }
  .cover-grid {
    display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(300px, .8fr);
    gap: clamp(36px, 6vw, 92px); align-items: end;
  }
  h1 {
    margin: 0 0 clamp(26px, 3vw, 38px);
    font-size: clamp(74px, 12.4vw, 190px);
    font-weight: 400; line-height: .8; letter-spacing: -.055em;
  }
  h1 em { font-style: normal; color: var(--accent); }
  h1 .dot { color: var(--ink); font-style: normal; }
  .lede {
    max-width: 47ch; margin: 0;
    font-size: clamp(15px, 1.25vw, 18px); line-height: 1.55;
    color: var(--ink-soft);
  }
  .lede .cn {
    display: block; margin-bottom: 12px;
    font-family: var(--cjk); font-size: clamp(14px, 1.08vw, 16px);
    line-height: 1.75; color: var(--ink); letter-spacing: .01em;
  }
  .stats {
    display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
    margin: clamp(30px, 4vw, 48px) 0 0; padding: 18px 0 0;
    border-top: 1px solid var(--rule);
  }
  .stat { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .stat + .stat { border-left: 1px solid var(--rule); padding-left: clamp(10px, 1.4vw, 18px); }
  .stat b {
    font-size: clamp(23px, 2.3vw, 33px); font-weight: 400;
    line-height: .95; letter-spacing: -.03em; white-space: nowrap;
  }
  .stat b .plus {
    color: var(--accent); font-size: .62em;
    vertical-align: .16em; padding: 0 .04em;
  }
  .stat span {
    font: 11px/1.35 var(--mono); letter-spacing: .1em;
    text-transform: uppercase; color: var(--ink-soft);
  }
  .cover-note {
    margin: 22px 0 0; font: 11px/1.4 var(--mono);
    letter-spacing: .1em; text-transform: uppercase; color: var(--ink-soft);
  }
  .cover-note::before { content: "— "; color: var(--accent); }

  .cover-plate {
    background: var(--night); color: var(--night-ink);
    padding: clamp(16px, 1.8vw, 24px);
    align-self: end;
  }
  .plate-head, .plate-foot {
    display: flex; justify-content: space-between; gap: 12px;
    font: 11px/1.3 var(--mono); letter-spacing: .12em; text-transform: uppercase;
    color: var(--night-soft);
  }
  .plate-head { margin-bottom: 16px; }
  .plate-foot { margin-top: 16px; }
  .plate-foot span:last-child { color: var(--accent-night); }
  .plate-grid {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1px; background: var(--night-rule); border: 1px solid var(--night-rule);
  }
  .family-cell {
    background: var(--night); min-height: clamp(82px, 8vw, 108px);
    padding: 12px 6px 10px; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 9px;
  }
  .family-glyph { width: clamp(38px, 3.6vw, 52px); height: auto; color: var(--night-ink); }
  .family-cell span {
    font: 11px/1.2 var(--mono); letter-spacing: .08em;
    text-transform: uppercase; color: var(--night-soft);
  }

  .contact {
    background: var(--night); color: var(--night-ink);
    padding: clamp(58px, 7vw, 100px) 0;
  }
  .section-head {
    display: grid; grid-template-columns: 108px minmax(0, 1fr) auto;
    gap: clamp(16px, 3vw, 38px); align-items: end;
    margin-bottom: clamp(28px, 4vw, 44px);
  }
  .section-number {
    font: 11px/1.3 var(--mono); letter-spacing: .1em; text-transform: uppercase;
    color: var(--accent); padding-bottom: 6px;
  }
  .section-head h2 {
    margin: 0; font-size: clamp(34px, 4.6vw, 66px);
    font-weight: 400; line-height: .95; letter-spacing: -.035em;
  }
  .section-head h2 em {
    font-style: normal; color: var(--accent);
  }
  .contact .section-head h2 em,
  .colophon .section-head h2 em { color: var(--accent-night); }
  .section-aside {
    font: 11px/1.5 var(--mono); letter-spacing: .08em; text-transform: uppercase;
    color: var(--ink-soft); text-align: right; padding-bottom: 5px;
  }
  .contact .section-number { color: var(--accent-night); }
  .contact .section-aside { color: var(--night-soft); }
  .contact-intro {
    max-width: 50ch; margin: -12px 0 32px calc(108px + clamp(16px, 3vw, 38px));
    font-size: 14px; line-height: 1.55; color: var(--night-soft);
  }
  .contact-grid {
    display: grid; grid-template-columns: repeat(11, minmax(0, 1fr));
    border-top: 1px solid var(--night-rule);
  }
  .contact-cell {
    display: flex; flex-direction: column; align-items: center; gap: 9px;
    padding: 20px 5px 17px; border-bottom: 1px solid var(--night-rule);
    text-decoration: none; color: inherit; min-width: 0;
    transition: background-color .2s ease;
  }
  .contact-glyph {
    width: 36px; height: 36px; color: var(--night-ink);
    transition: transform .25s cubic-bezier(.2, .7, .2, 1), color .25s ease;
  }
  .contact-cell span {
    max-width: 100%;
    font: 11px/1.25 var(--mono); letter-spacing: .01em;
    color: var(--night-soft); text-align: center;
    white-space: normal; overflow-wrap: anywhere;
    transition: color .2s ease;
  }
  .contact-cell:hover, .contact-cell:focus-visible { background: rgba(232, 233, 223, .045); }
  .contact-cell:hover .contact-glyph, .contact-cell:focus-visible .contact-glyph {
    color: var(--accent-night); transform: translateY(-2px);
  }
  .contact-cell:hover span, .contact-cell:focus-visible span { color: var(--night-ink); }
  .contact-cell:focus-visible { outline: 1px solid var(--accent-night); outline-offset: -3px; }

  .families { padding-bottom: clamp(30px, 4vw, 50px); }
  .family {
    padding: clamp(48px, 6.5vw, 84px) 0 clamp(34px, 4.5vw, 56px);
    border-top: 1px solid var(--rule);
    scroll-margin-top: 28px;
  }
  .family-head {
    display: grid; grid-template-columns: 74px minmax(0, 1fr) minmax(150px, 26%);
    gap: clamp(16px, 3vw, 40px); align-items: start;
    margin-bottom: clamp(24px, 3.5vw, 40px);
  }
  .family-number {
    font-size: clamp(24px, 2.6vw, 36px);
    color: var(--accent); line-height: 1;
  }
  .family-title h2 {
    margin: 0; font-size: clamp(34px, 4.2vw, 58px);
    font-weight: 400; line-height: .95; letter-spacing: -.03em;
  }
  .family-title h2 .cn {
    margin-left: 14px; font-family: var(--cjk); font-size: 14px;
    font-style: italic; color: var(--ink-soft); letter-spacing: .02em;
  }
  .family-desc {
    margin: 10px 0 0; max-width: 44ch;
    font-size: 14px; line-height: 1.5; color: var(--ink-soft);
  }
  .family-desc .cn {
    display: block; margin-top: 5px; font-family: var(--cjk);
    font-size: 11px; color: var(--ink-soft); letter-spacing: .02em;
  }
  .family-count {
    margin: 3px 0 0; justify-self: end; width: 100%;
    border-top: 1px solid var(--rule); padding-top: 8px;
    font: 11px/1.45 var(--mono); letter-spacing: .06em;
    text-transform: uppercase; color: var(--ink-soft); text-align: right;
  }
  .family-count span { display: block; font-family: var(--cjk); letter-spacing: .04em; text-transform: none; }

  .plates {
    display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
    column-gap: clamp(18px, 2.2vw, 32px); row-gap: 0;
  }
  .plate {
    min-width: 0; border-top: 1px solid var(--rule);
    padding: 14px 0 26px; display: flex; flex-direction: column;
    scroll-margin-top: 24px;
    transition: border-color .25s ease;
  }
  .plate:hover { border-top-color: var(--accent); }
  .plate-meta {
    display: flex; justify-content: space-between; gap: 10px;
    font: 11px/1.3 var(--mono); letter-spacing: .06em;
    text-transform: uppercase; color: var(--ink-soft);
  }
  .badge { display: inline-flex; align-items: center; gap: 5px; }
  .badge i {
    width: 5px; height: 5px; border: 1px solid currentColor;
    display: inline-block; font-style: normal;
  }
  .badge--solid i { background: currentColor; }
  .badge--mark i { background: currentColor; }
  .badge--solid { color: var(--accent); }
  .plate-stage {
    height: clamp(106px, 10vw, 148px);
    display: flex; align-items: center; justify-content: center;
  }
  .plate-glyph {
    width: clamp(72px, 6.4vw, 104px); height: auto; color: var(--ink);
    transition: transform .3s cubic-bezier(.2, .7, .2, 1), color .3s ease;
  }
  .plate:hover .plate-glyph { transform: translateY(-4px); color: var(--accent); }
  .plate h3 {
    margin: 0 0 8px; font: 11px/1.25 var(--mono);
    letter-spacing: .06em; text-transform: uppercase;
    overflow-wrap: anywhere;
  }
  .concept {
    margin: 0 0 16px; min-height: 3.9em;
    font-size: 13px; line-height: 1.45; color: var(--ink-soft);
    overflow-wrap: break-word;
  }
  .sizes {
    display: flex; align-items: end; gap: 14px;
    margin-top: auto; padding-top: 10px; border-top: 1px solid var(--rule-soft);
  }
  .size { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .size-glyph { color: var(--ink-soft); }
  .size em {
    font: normal 11px/1 var(--mono); letter-spacing: .02em;
    color: var(--ink-soft);
  }

  .true-size {
    background: var(--paper-deep); border-top: 1px solid var(--rule);
    padding: clamp(56px, 7vw, 92px) 0 clamp(40px, 5vw, 60px);
  }
  .true-size .section-head { margin-bottom: 18px; }
  .true-size .section-number { color: var(--accent); }
  .true-size-intro {
    max-width: 52ch; margin: -4px 0 30px calc(108px + clamp(16px, 3vw, 38px));
    font-size: 14px; line-height: 1.55; color: var(--ink-soft);
  }
  .size-band {
    display: grid; grid-template-columns: 76px minmax(0, 1fr);
    gap: clamp(14px, 2.4vw, 30px); align-items: start;
    padding: 18px 0; border-top: 1px solid var(--rule);
  }
  .band-label {
    margin: 0; font: 11px/1.2 var(--mono); letter-spacing: .04em;
    color: var(--ink-soft);
  }
  .band-label span { display: block; margin-top: 4px; font-size: 11px; color: var(--ink-soft); }
  .band-icons { display: flex; flex-wrap: wrap; align-items: center; gap: 18px 16px; }
  .size-band[data-size="32"] .band-icons { gap: 22px 20px; }
  .size-band[data-size="24"] .band-icons { gap: 18px 16px; }
  .size-band[data-size="16"] .band-icons { gap: 14px 13px; }
  .band-glyph { color: var(--ink); }

  .colophon {
    background: var(--night); color: var(--night-ink);
    padding: clamp(60px, 7vw, 100px) 0 0;
  }
  .colophon .section-number { color: var(--accent-night); }
  .colophon .section-aside { color: var(--night-soft); }
  .colophon h2 {
    margin: 0 0 22px; font-size: clamp(36px, 4.8vw, 68px);
    font-weight: 400; line-height: .95; letter-spacing: -.035em;
  }
  .colophon h2 em { font-style: normal; color: var(--accent-night); }
  .colophon-grid {
    display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(260px, .7fr);
    gap: clamp(34px, 6vw, 90px); align-items: start;
  }
  .notes {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(18px, 2.5vw, 30px);
    border-top: 1px solid var(--night-rule); padding-top: 20px;
  }
  .note h3 {
    margin: 0 0 8px; font: 11px/1.3 var(--mono);
    letter-spacing: .1em; text-transform: uppercase; color: var(--accent-night);
  }
  .note p {
    margin: 0; font-size: 13px; line-height: 1.55; color: var(--night-soft);
  }
  .colophon-meta {
    border-top: 1px solid var(--night-rule); padding-top: 20px;
    font: 11px/1.8 var(--mono); letter-spacing: .02em; color: var(--night-soft);
  }
  .colophon-meta strong { color: var(--night-ink); font-weight: 400; }
  .colophon-meta .accent { color: var(--accent-night); }
  .footer-word {
    margin: clamp(50px, 7vw, 90px) 0 0; padding: 22px 0 18px;
    border-top: 1px solid var(--night-rule);
    font-size: clamp(50px, 12.8vw, 178px); font-weight: 400;
    line-height: .78; letter-spacing: -.05em; color: var(--night-ink);
    overflow-wrap: anywhere;
  }
  .footer-word em { font-style: normal; color: var(--accent-night); }
  .footer-meta {
    display: flex; justify-content: space-between; gap: 18px;
    padding: 12px 0 22px; border-top: 1px solid var(--night-rule);
    font: 11px/1.5 var(--mono); letter-spacing: .08em;
    text-transform: uppercase; color: var(--night-soft);
  }

  :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .contact :focus-visible { outline-color: var(--accent-night); }

  @keyframes enter {
    from { opacity: 0; transform: translateY(16px); }
    to { opacity: 1; transform: none; }
  }
  .cover-copy > * { animation: enter .8s cubic-bezier(.2, .7, .2, 1) both; }
  .cover-copy > *:nth-child(1) { animation-delay: .05s; }
  .cover-copy > *:nth-child(2) { animation-delay: .12s; }
  .cover-copy > *:nth-child(3) { animation-delay: .2s; }
  .cover-copy > *:nth-child(4) { animation-delay: .28s; }
  .cover-copy > *:nth-child(5) { animation-delay: .36s; }
  .cover-plate { animation: enter 1s cubic-bezier(.2, .7, .2, 1) .24s both; }

  @media (max-width: 1160px) {
    .plates { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .contact-grid { grid-template-columns: repeat(9, minmax(0, 1fr)); }
  }
  @media (max-width: 940px) {
    .cover-grid { grid-template-columns: 1fr; }
    .cover-plate { max-width: 620px; }
    .section-head { grid-template-columns: 60px minmax(0, 1fr); }
    .section-aside { grid-column: 2; text-align: left; }
    .contact-intro, .true-size-intro { margin-left: 0; }
    .family-head { grid-template-columns: 52px minmax(0, 1fr); }
    .family-count { grid-column: 2; justify-self: start; max-width: 260px; text-align: left; }
    .family-count span { display: inline; margin-left: 6px; }
    .colophon-grid { grid-template-columns: 1fr; }
    .contact-grid { grid-template-columns: repeat(7, minmax(0, 1fr)); }
  }
  @media (max-width: 760px) {
    .plates { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .contact-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .notes { grid-template-columns: 1fr; }
    .stat b { font-size: 25px; }
    .concept { min-height: 0; }
    .contact-glyph { width: 32px; height: 32px; }
    .masthead-meta { display: none; }
  }
  @media (max-width: 460px) {
    .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 16px; }
    .stat:nth-child(odd) { border-left: 0; padding-left: 0; }
    .stat:nth-child(3) { border-left: 0; padding-left: 0; }
    .cover-plate { padding: 14px; }
    .family-cell { min-height: 76px; }
    .family-title h2 .cn { display: block; margin: 6px 0 0; }
    .plate-stage { height: 88px; }
    .plate-glyph { width: 64px; }
    .concept { font-size: 12px; line-height: 1.4; }
    .contact-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .contact-cell { padding: 16px 3px 14px; gap: 0; }
    .contact-cell span { display: none; }
    .contact-glyph { width: 28px; height: 28px; }
    .section-head h2 { font-size: 30px; }
    .size-band { grid-template-columns: 48px minmax(0, 1fr); }
    .footer-meta { flex-direction: column; }
  }

  @media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
    *, *::before, *::after { animation: none !important; transition: none !important; }
  }

  @media print {
    body { background: #fff; }
    body::after { display: none; }
    .contact, .cover-plate, .colophon { break-inside: avoid; }
  }
</style>
</head>
<body>
<a class="skip" href="#contact">Skip to the set</a>

<header class="masthead">
  <div class="wrap">
    <span class="wordmark">FluxionKine</span>
    <span class="masthead-meta">Icon Atlas · Vol. 01 · 2026</span>
  </div>
</header>

<main>
  <section class="cover" aria-labelledby="cover-title">
    <div class="wrap cover-grid">
      <div class="cover-copy">
        <h1 id="cover-title">Icon<br><em>Atlas</em><span class="dot">.</span></h1>
        <p class="lede"><span class="cn" lang="zh-CN">六十六枚图标，一套 24 单位网格的绘图纪律。所有几何都由构件参数生成——这里只看形状。</span>A complete display of the FluxionKine icon set: every outline, every solid cut, drawn on one 24-unit canvas.</p>
        <div class="stats">
          <div class="stat"><b>${iconCount}</b><span>marks</span></div>
          <div class="stat"><b>${FAMILIES.length}</b><span>families</span></div>
          <div class="stat"><b>${outlineCount}<span class="plus"> + </span>${solidCount}</b><span>outline + solid</span></div>
          <div class="stat"><b>2.0</b><span>unit stroke</span></div>
        </div>
        <p class="cover-note">No overlays. No measurements. No controls.</p>
      </div>

      <aside class="cover-plate" aria-label="One representative from each family">
        <div class="plate-head"><span>Plate 00</span><span>Six families</span></div>
        <div class="plate-grid">
          ${familyReps}
        </div>
        <div class="plate-foot"><span>24 × 24 grid</span><span>Fig. A</span></div>
      </aside>
    </div>
  </section>

  <section class="contact" id="contact" aria-labelledby="contact-title">
    <div class="wrap">
      <header class="section-head">
        <span class="section-number">Contact sheet</span>
        <h2 id="contact-title">Every mark, <em>at once.</em></h2>
        <span class="section-aside">${iconCount} marks<br>${FAMILIES.length} families</span>
      </header>
      <p class="contact-intro">The whole set on one wall. Choose a mark to jump to its plate, or scroll the families below.</p>
      <div class="contact-grid">
${contactCells}
      </div>
    </div>
  </section>

  <section class="families" aria-label="The six families">
    <div class="wrap">
${familySections}
    </div>
  </section>

  <section class="true-size" aria-labelledby="true-size-title">
    <div class="wrap">
      <header class="section-head">
        <span class="section-number">Actual size</span>
        <h2 id="true-size-title">At 32, 24, <em>16.</em></h2>
        <span class="section-aside">No enlargement<br>true pixel sizes</span>
      </header>
      <p class="true-size-intro">The same ${iconCount} marks at their working sizes. A 2-unit stroke is 2.67 pixels at 32 px, 2 pixels at 24 px and 1.33 pixels at 16 px.</p>
${trueSize}
    </div>
  </section>

  <footer class="colophon" aria-labelledby="colophon-title">
    <div class="wrap">
      <header class="section-head">
        <span class="section-number">Colophon</span>
        <h2 id="colophon-title">Drawn, <em>not traced.</em></h2>
        <span class="section-aside">FluxionKine<br>Icon Atlas</span>
      </header>
      <div class="colophon-grid">
        <div class="notes">
          <div class="note">
            <h3>One grid</h3>
            <p>Every mark is constructed on a 24 × 24 canvas; the design keys sit on a 0.5-unit grid.</p>
          </div>
          <div class="note">
            <h3>One weight</h3>
            <p>A 2-unit stroke, round caps, and a small, deliberate range of corner radii.</p>
          </div>
          <div class="note">
            <h3>Two registers</h3>
            <p>${outlineCount} outline marks and ${solidCount} solid cuts share their anchors. Play and pause are solid by geometry.</p>
          </div>
        </div>
        <div class="colophon-meta">
          <div><strong>${iconCount} registered marks</strong> · ${FAMILIES.length} families</div>
          <div>${outlineCount} outline · ${solidCount} solid · ${sameAsOutlineCount} solid-by-geometry</div>
          <div>Generated from <span class="accent">packages/icons</span> on 31 October 2026.</div>
          <div>Set in Iowan Old Style, Palatino and Cascadia Mono.</div>
          <div>No third-party icon coordinates were used.</div>
        </div>
      </div>
      <p class="footer-word" aria-hidden="true">Fluxion<em>Kine</em></p>
      <div class="footer-meta">
        <span>Icon Atlas / Vol. 01</span>
        <span>Pure display · no script · one file</span>
        <span>End of set</span>
      </div>
    </div>
  </footer>
</main>

<svg width="0" height="0" aria-hidden="true" style="position:absolute">
  <defs>
${icons.map(symbol).join("\n")}
  </defs>
</svg>
</body>
</html>
`;

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, html, "utf8");
process.stdout.write(
  `wrote ${outFile}\n${iconCount} icons · ${FAMILIES.length} families · ${outlineCount} outline · ${solidCount} solid\n`,
);
