
// Citrine editor - application code (source). Build: python3 tools/build.py
// ===================== helpers =====================
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const src = $('#src'), preview = $('#preview');
// the header's tag chips are not real links in the editor
preview.addEventListener('click', e => {
  const a = e.target.closest('a[href="#"]');
  if (a) e.preventDefault();
});

function insertAtCursor(text, selStart, selEnd){
  pushUndo();
  const s = selStart ?? src.selectionStart, e = selEnd ?? src.selectionEnd;
  const before = src.value.slice(0, s), after = src.value.slice(e);
  src.value = before + text + after;
  const pos = s + text.length;
  src.setSelectionRange(pos, pos);
  src.focus();
  scheduleRender();
}
function wrapSelection(pre, post, placeholder="text"){
  pushUndo();
  const s = src.selectionStart, e = src.selectionEnd;
  const sel = src.value.slice(s, e) || placeholder;
  src.value = src.value.slice(0, s) + pre + sel + post + src.value.slice(e);
  src.setSelectionRange(s + pre.length, s + pre.length + sel.length);
  src.focus();
  scheduleRender();
}
function prefixLine(prefix){
  pushUndo();
  const s = src.selectionStart;
  const ls = src.value.lastIndexOf("\n", s - 1) + 1;
  const le = src.value.indexOf("\n", s);
  const end = le === -1 ? src.value.length : le;
  const line = src.value.slice(ls, end);
  src.value = src.value.slice(0, ls) + prefix + line + src.value.slice(end);
  const pos = s + prefix.length;
  src.setSelectionRange(pos, pos);
  src.focus();
  scheduleRender();
}
function insertBlock(block){
  pushUndo();
  const s = src.selectionStart, e = src.selectionEnd;
  const before = src.value.slice(0, s), after = src.value.slice(e);
  const padB = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
  const padA = after && !after.startsWith("\n\n") ? (after.startsWith("\n") ? "\n" : "\n\n") : "\n\n";
  src.value = before + padB + block + padA + after;
  const pos = (before + padB + block).length;
  src.setSelectionRange(pos, pos);
  src.focus();
  scheduleRender();
}

// ===================== undo / redo =====================
// Toolbar/menu edits and normal typing share one history, so Ctrl+Z steps back
// over insertions made by buttons (spoiler, aside, tables, alerts, ...).
const undoStack = [], redoStack = [];
let lastTypeAt = 0;
function snapshot(){ return { v: src.value, s: src.selectionStart, e: src.selectionEnd }; }
function pushUndo(){
  undoStack.push(snapshot());
  if (undoStack.length > 300) undoStack.shift();
  redoStack.length = 0;
  lastTypeAt = 0;
}
function applySnap(st){
  src.value = st.v;
  src.setSelectionRange(st.s, st.e);
  src.focus();
  scheduleRender();
}
function doUndo(){
  if (!undoStack.length){ say("Nothing to undo"); return; }
  redoStack.push(snapshot());
  applySnap(undoStack.pop());
}
function doRedo(){
  if (!redoStack.length){ say("Nothing to redo"); return; }
  undoStack.push(snapshot());
  applySnap(redoStack.pop());
}
// typing: remember the state before the change; a run of keystrokes undoes as one step
src.addEventListener("beforeinput", e => {
  if (e.inputType === "historyUndo" || e.inputType === "historyRedo"){ e.preventDefault(); return; }
  const now = Date.now();
  if (now - lastTypeAt > 900){
    undoStack.push(snapshot());
    if (undoStack.length > 300) undoStack.shift();
    redoStack.length = 0;
    lastTypeAt = now;
  } else {
    redoStack.length = 0;
  }
});
document.addEventListener("keydown", e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = (e.key || "").toLowerCase();
  if (k !== "z" && k !== "y") return;
  const ae = document.activeElement;
  if (ae && ae !== src && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  e.preventDefault();
  if (k === "y" || (k === "z" && e.shiftKey)) doRedo(); else doUndo();
});

// ===================== toolbar =====================
$$('.tbtn[data-md]').forEach(b => b.onclick = () => wrapSelection(b.dataset.md, b.dataset.md));
$$('.tbtn[data-open]').forEach(b => b.onclick = () => wrapSelection(b.dataset.open, b.dataset.close || ""));
$$('.tbtn[data-line]').forEach(b => b.onclick = () => prefixLine(b.dataset.line));
$$('.tbtn[data-block]').forEach(b => b.onclick = () => prefixLine(b.dataset.block));
$$('.tbtn[data-sel]').forEach(b => b.onclick = () => {
  const k = b.dataset.sel;
  if (k === "hr") insertBlock("---");
  if (k === "table") insertBlock("| Column    | Column    |\n| :-------- | :-------- |\n| Cell      | Cell      |");
  if (k === "code") wrapSelection("```\n", "\n```", "code");
  if (k === "footnote"){
    pushUndo();
    const n = (src.value.match(/\[\^\d+\]:/g) || []).length + 1;
    insertAtCursor(`[^${n}]`);
    src.value += `\n\n[^${n}]: Footnote text`;
    scheduleRender();
  }
});

// components from the demo page
const CMP = {
  alert: () => `{% <alert icon="warning" title="Title" color="yellow"> %}\nAlert text\n{% </alert> %}`,
  image: () => `{{ <image src="${firstImage()}" alt="Alt text" class="no-hover"/> }}`,
  video: () => `{{ <video sources={["video.webm"]} alt="Alt text" controls={true}/> }}`,
  crt: () => `{% <crt label="ASCII illustration."> %}\n /\\\n/  \\\n{% </crt> %}`,
  emoji: () => `{{ <emoji name="neofox_googly_shocked"/> }}`,
  audio: () => `{{ <audio name="Party!" url="party-horn.mp3"/> }}`,
  youtube: () => `{{ <youtube id="0Da8ZhKcNKQ"/> }}`,
  vimeo: () => `{{ <vimeo id="869483483"/> }}`,
  mastodon: () => `{{ <mastodon host="vmst.io" user="daudix" id="113375516179365586"/> }}`,
  overflow: () => `{% <overflow_auto overshoot_row={true}> %}\n\n| # | Song           |\n| - | -------------- |\n| 1 | Good Morning   |\n\n{% </overflow_auto> %}`,
};
function firstImage(){
  const f = attachments.find(a => a.type.startsWith("image"));
  return f ? f.name : "image.png";
}
$$('.tbtn[data-cmp]').forEach(b => b.onclick = () => insertBlock(CMP[b.dataset.cmp]()));

// HTML-ish elements styled by the theme
const EL = {
  details: () => `<details>\n  <summary>Accordion title</summary>\n\nContents here\n\n</details>`,
  figure: () => `<figure>\n\n![Alt text](${firstImage()})\n  <figcaption>Caption of content above</figcaption>\n</figure>`,
  spoiler: () => `<span class="spoiler">Some spoiler</span>`,
  buttons: () => `<div class="buttons">\n  <a href="#top">Go to Top</a>\n  <a class="suggested external" href="https://example.org">Example</a>\n</div>`,
  kbd: () => `<kbd>⌘ Command</kbd> + <kbd>Space</kbd>`,
  inputs: () => `<label><input type="checkbox" /> Checkbox</label>\n<label><input class="switch" type="checkbox" /> Switch</label>\n<input type="range" max="100" value="33" />\n<input type="color" value="#b57edc" />`,
  aside: () => `<aside>\n\nAside contents\n\n</aside>`,
  dl: () => `<dl>\n  <dt>Name</dt>\n  <dd>Godzilla</dd>\n  <dt>Born</dt>\n  <dd>1952</dd>\n</dl>`,
  mark: () => `<mark>Marked text</mark>`,
  delins: () => `<del>Something deleted</del> <ins>Something added</ins>`,
  misc: () => `<small>Side comment.</small> <abbr title="American Standard Code for Information Interchange">ASCII</abbr> <q>Inline quote</q> <u>Underlined</u> <samp>Output</samp> <progress value="33" max="100"></progress> <strong class="title">Title-Looking Text</strong>`,
};
$$('.tbtn[data-el]').forEach(b => b.onclick = () => insertBlock(EL[b.dataset.el]()));

// ===================== dropdown menus =====================
function closeMenus(){ $$('.dropdown.open').forEach(d => d.classList.remove('open')); }
$$('.dropdown > .tbtn').forEach(b => b.onclick = e => {
  e.stopPropagation();
  const d = b.parentElement, wasOpen = d.classList.contains('open');
  closeMenus();
  if (!wasOpen) d.classList.add('open');
});
document.addEventListener('click', e => { if (!e.target.closest('.dropdown')) closeMenus(); });
document.addEventListener('keydown', e => { if (e.key === "Escape") closeMenus(); });

// --- table picker: hover grid + exact X/Y numbers ---
function tableMD(cols, rows){
  cols = Math.max(1, cols); rows = Math.max(1, rows);
  const head = "| " + Array.from({ length: cols }, (_, i) => `Col ${i + 1}`).join(" | ") + " |";
  const sep  = "| " + Array.from({ length: cols }, (_, i) => i === 0 ? ":---" : "---").join(" | ") + " |";
  const body = Array.from({ length: rows - 1 }, () => "| " + Array.from({ length: cols }, () => "Cell").join(" | ") + " |");
  return [head, sep, ...body].join("\n");
}
const tgrid = $('#tgrid');
for (let r = 1; r <= 8; r++){
  for (let c = 1; c <= 10; c++){
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.dataset.r = r; cell.dataset.c = c;
    cell.title = `${c} × ${r} table`;
    tgrid.appendChild(cell);
  }
}
function markGrid(rows, cols){
  $$('#tgrid .cell').forEach(cell =>
    cell.classList.toggle('on', +cell.dataset.r <= rows && +cell.dataset.c <= cols));
  $('#tgrid-label').textContent = rows ? `${cols} × ${rows}` : "";
}
tgrid.onmousemove = e => {
  const cell = e.target.closest('.cell');
  if (cell) markGrid(+cell.dataset.r, +cell.dataset.c);
};
tgrid.onmouseleave = () => markGrid(0, 0);
tgrid.onclick = e => {
  const cell = e.target.closest('.cell');
  if (!cell) return;
  insertBlock(tableMD(+cell.dataset.c, +cell.dataset.r));
  markGrid(0, 0);
  closeMenus();
};
$('#tcustom-open').onclick = () => {
  $('#tcustom').classList.toggle('hidden');
  $('#tc-cols').focus();
};
$('#tc-insert').onclick = () => {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, parseInt(v, 10) || lo));
  const cols = clamp($('#tc-cols').value, 1, 30);
  const rows = clamp($('#tc-rows').value, 1, 60);
  insertBlock(tableMD(cols, rows));
  $('#tcustom').classList.add('hidden');
  closeMenus();
};

// --- alert menu: GitHub alerts + custom colored alerts ---
const GH_ICON = { NOTE: "ℹ", TIP: "💡", IMPORTANT: "❗", WARNING: "⚠", CAUTION: "🛑" };
$$('#dd-alert [data-gh]').forEach(b => b.onclick = () => {
  const kind = b.dataset.gh;
  insertBlock(`> [!${kind}]\n> ${GH_ICON[kind]} Text`);
  closeMenus();
});
const ALERT_ICON = { red: "caution", orange: "warning", yellow: "warning", green: "tip", blue: "info", purple: "star" };
$$('#dd-alert [data-alert]').forEach(b => b.onclick = () => {
  const color = b.dataset.alert;
  insertBlock(`{% <alert icon="${ALERT_ICON[color]}" title="Title" color="${color}"> %}\nAlert text\n{% </alert> %}`);
  closeMenus();
});

$('#now-btn').onclick = () => {
  const d = new Date();
  const pad = n => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  insertAtCursor(stamp);
};

// ===================== front-matter =====================
function tomlStr(s){ return JSON.stringify(String(s)); }
function dtVal(input){
  // datetime-local value "2025-02-03T14:30" -> TOML datetime with offset
  if (!input.value) return null;
  const d = new Date(input.value);
  if (isNaN(d)) return null;
  const pad = n => String(n).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const oh = pad(Math.floor(Math.abs(off) / 60)), om = pad(Math.abs(off) % 60);
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${oh}:${om}`;
}
function localVal(d){
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function buildFrontMatter(){
  const L = ["+++"];
  L.push(`title = ${tomlStr($('#fm-title').value)}`);
  const desc = $('#fm-desc').value.trim();
  if (desc) L.push(`description = ${tomlStr(desc)}`);
  const date = dtVal($('#fm-date'));
  if (date) L.push(`date = ${date}`);
  if ($('#fm-upd-on').checked){
    if ($('#fm-upd-auto').checked) $('#fm-upd').value = localVal(new Date());
    const upd = dtVal($('#fm-upd'));
    if (upd) L.push(`updated = ${upd}`);
  }
  const tags = $('#fm-tags').value.split(",").map(t => t.trim()).filter(Boolean);
  if (tags.length){
    L.push("[taxonomies]");
    L.push(`tags = [${tags.map(tomlStr).join(", ")}]`);
  }
  L.push("[extra]");
  if (accentColor) L.push(`accent_color = ${tomlStr(accentColor)}`);
  const bf = bannerFileValue();
  if (bf) L.push(`banner = ${tomlStr(bf)}`);
  const styles = $('#fm-styles').value.split("\n").map(t => t.trim()).filter(Boolean);
  const scripts = $('#fm-scripts').value.split("\n").map(t => t.trim()).filter(Boolean);
  if (styles.length) L.push(`styles = [${styles.map(tomlStr).join(", ")}]`);
  if (scripts.length) L.push(`scripts = [${scripts.map(tomlStr).join(", ")}]`);
  const arch = $('#fm-archive').value.trim();
  if (arch) L.push(`archive = ${tomlStr(arch)}`);
  const trig = $('#fm-trigger').value.trim();
  if (trig) L.push(`trigger = ${tomlStr(trig)}`);
  const dis = $('#fm-disclaimer').value.trim();
  if (dis) L.push(`disclaimer = """\n${dis}\n"""`);
  if ($('#fm-toc').checked) L.push("toc = true");
  if ($('#fm-backlinks').checked) L.push("backlinks = true");
  if ($('#fm-audio-btn').checked) L.push("audio_button = true");
  L.push("+++", "");
  return L.join("\n");
}
function parseFrontMatter(text){
  const m = text.match(/^\+\+\+\n([\s\S]*?)\n\+\+\+\n?/);
  if (!m) return { fm: null, body: text };
  const raw = m[1], body = text.slice(m[0].length);
  // reset
  accentColor = null;
  $('#fm-desc').value = ""; $('#fm-tags').value = ""; $('#fm-archive').value = "";
  $('#fm-trigger').value = ""; $('#fm-disclaimer').value = ""; $('#fm-styles').value = "";
  $('#fm-scripts').value = ""; $('#fm-title').value = "";
  $('#fm-toc').checked = false; $('#fm-backlinks').checked = false; $('#fm-audio-btn').checked = false;
  $('#fm-banner').value = "";
  $('#fm-banner').removeAttribute('data-pending');
  $('#fm-upd-on').checked = false; $('#fm-upd-auto').checked = false;
  $('#fm-date').value = ""; $('#fm-upd').value = "";
  let section = "";
  const lines = raw.split("\n");
  for (let i = 0; i < lines.length; i++){
    const line = lines[i];
    if (/^\[/.test(line)){ section = line.slice(1, -1); continue; }
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*=\s*([\s\S]*)$/);
    if (!kv) continue;
    const key = kv[1]; let val = kv[2];
    if (val.startsWith('"""')){
      let buf = val.slice(3);
      if (buf.endsWith('"""') && buf.length >= 3) buf = buf.slice(0, -3);
      else {
        while (i + 1 < lines.length && !lines[i+1].includes('"""')) buf += "\n" + lines[++i];
        if (i + 1 < lines.length) buf += "\n" + lines[++i].replace('"""', '');
      }
      val = `"""${buf}"""`;
    }
    const unq = v => {
      if (v.startsWith('"""')) return v.slice(3, -3);
      if (v.startsWith('"')) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
      return v;
    };
    if (section === "" && key === "title") $('#fm-title').value = unq(val);
    else if (section === "" && key === "description") $('#fm-desc').value = unq(val);
    else if (section === "" && key === "date"){ $('#fm-date').value = toLocal(val); }
    else if (section === "" && key === "updated"){
      $('#fm-upd-on').checked = true; $('#fm-upd').value = toLocal(val);
      $('#updated-fields').classList.add('on');
    }
    else if (section === "taxonomies" && key === "tags"){
      const arr = val.match(/\[([\s\S]*)\]/);
      if (arr) $('#fm-tags').value = arr[1].split(",").map(s => unq(s.trim())).filter(Boolean).join(", ");
    }
    else if (section === "extra"){
      if (key === "styles") $('#fm-styles').value = arrVals(val).join("\n");
      else if (key === "scripts") $('#fm-scripts').value = arrVals(val).join("\n");
      else if (key === "archive") $('#fm-archive').value = unq(val);
      else if (key === "accent_color") accentColor = unq(val);
      else if (key === "banner") $('#fm-banner').setAttribute('data-pending', unq(val));
      else if (key === "trigger") $('#fm-trigger').value = unq(val);
      else if (key === "disclaimer") $('#fm-disclaimer').value = unq(val);
      else if (key === "toc") $('#fm-toc').checked = val.trim() === "true";
      else if (key === "backlinks") $('#fm-backlinks').checked = val.trim() === "true";
      else if (key === "audio_button") $('#fm-audio-btn').checked = val.trim() === "true";
    }
  }
  return { fm: raw, body };
}
function arrVals(v){
  const m = v.match(/\[([\s\S]*)\]/);
  if (!m) return [];
  return m[1].split(",").map(s => s.trim()).filter(Boolean).map(s => {
    try { return JSON.parse(s); } catch { return s.replace(/^"|"$/g, ""); }
  });
}
function toLocal(v){
  // "2025-02-03T14:30:00+03:00" or "2025-02-03 14:30:00" -> datetime-local value
  const m = String(v).match(/(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}` : "";
}
$('#fm-upd-on').onchange = e => $('#updated-fields').classList.toggle('on', e.target.checked);
// the title typed here becomes the page heading shown in the preview
$('#fm-title').oninput = scheduleRender;
// dates, tags, statements ... all show up in the preview header / body
$('#front').addEventListener('input', e => { if (e.target.id !== 'fm-raw') scheduleRender(); });
$('#front').addEventListener('change', e => { if (e.target.id !== 'fm-raw') scheduleRender(); });

// raw front-matter box mirrors the generated TOML
function syncRaw(){ $('#fm-raw').value = buildFrontMatter().trimEnd(); }
$('#btn-apply-raw').onclick = () => {
  const raw = $('#fm-raw').value.trim();
  const parsed = parseFrontMatter("+++\n" + raw.replace(/^\+\+\+/, "").replace(/\+\+\+$/, "") + "\n+++\n");
  scheduleRender();
  say("Raw front-matter applied");
};
// ===================== banner photo =====================
// Sample banners are embedded as data URIs; the marker is filled in from samples/.
const SAMPLE_IMAGES = {/*SAMPLE_IMAGES*/};

function bannerFileValue(){
  // what front-matter `banner = "…"` should contain
  const v = $('#fm-banner').value;
  if (v.startsWith('sample:')) return v.slice(7);
  if (v.startsWith('att:')) return v.slice(4);
  if (v.startsWith('missing:')) return v.slice(8);
  return "";
}
// The sample photo belongs to the demo document only: a new or opened
// project starts with "No banner" and never lists the demo's jpg.
let demoMode = true;
function syncBannerOptions(){
  const sel = $('#fm-banner');
  const pending = sel.getAttribute('data-pending');
  const cur = pending || sel.value;
  if (pending) sel.removeAttribute('data-pending');
  const resolve = name =>
    (demoMode && SAMPLE_IMAGES[name]) ? `sample:${name}` :
    attachments.some(a => a.name === name) ? `att:${name}` :
    `missing:${name}`;
  sel.innerHTML = "";
  const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); };
  opt("", "No banner");
  if (demoMode){
    for (const f of Object.keys(SAMPLE_IMAGES)) opt(`sample:${f}`, `${f} - ${SAMPLE_IMAGES[f].label} (sample)`);
  }
  attachments.filter(a => a.type.startsWith("image")).forEach(a => opt(`att:${a.name}`, `${a.name} (attached)`));
  const target = pending ? resolve(pending) : cur;
  if (target.startsWith("missing:")) opt(target, `${target.slice(8)} (not available)`);
  sel.value = [...sel.options].some(o => o.value === target) ? target : "";
}
function currentBanner(){
  const v = $('#fm-banner').value;
  if (v.startsWith('sample:')){
    const s = SAMPLE_IMAGES[v.slice(7)];
    // the credit belongs to the sample photo itself, not to the front matter
    return s ? { kind: "sample", file: v.slice(7), src: s.data, credit: s.credit || "" } : null;
  }
  if (v.startsWith('att:')){
    const name = v.slice(4);
    const a = attachments.find(x => x.name === name);
    return a ? { kind: "att", file: name, src: a.url, credit: "" } : null;
  }
  return null; // none, or a file that is not loaded
}
const MONTHS = ["January","February","March","April","May","June",
                "July","August","September","October","November","December"];
function fmtDate(v){
  // "2025-02-03T14:30" -> "03 February 2025" (theme date_format: dd MMMM y)
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d)) return null;
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
function readMinutes(){
  const words = (src.value.trim().match(/\S+/g) || []).length;
  return Math.max(1, Math.ceil(words / 200));
}
// small line icons for the meta row (calendar / clock / reading time)
const HICON = {
  calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  countdown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9.5V13l2.5 1.5M9 2.5h6"/></svg>`,
};
function pageHeader(ctx){
  const title = $('#fm-title').value.trim();
  const b = currentBanner();
  if (!title && !b) return "";
  let h = `<header id="page-head"${b ? ' class="with-banner"' : ""}>`;
  if (b){
    h += `<div id="banner"><div><img class="glow" src="${esc(b.src)}" alt="">`
       + `<img class="sharp" src="${esc(b.src)}" alt="${esc(title || "Banner")}"></div></div>`;
  }
  if (title) h += `<h1 id="page-title">${inline(esc(title), ctx)}</h1>`;
  if (b && b.credit) h += `<div id="banner-credit">${inline(esc(b.credit), ctx)}</div>`;

  // what the reader sees under the title: dates, reading time, tags
  const items = [];
  const date = fmtDate($('#fm-date').value);
  if (date) items.push(`<span class="item" title="Published date"><span class="icon">${HICON.calendar}</span><time>${date}</time></span>`);
  if ($('#fm-upd-on').checked){
    const upd = fmtDate($('#fm-upd').value);
    if (upd) items.push(`<span class="item" title="Updated date"><span class="icon">${HICON.clock}</span><time>${upd}</time></span>`);
  }
  const mins = readMinutes();
  items.push(`<span class="item" title="Reading time"><span class="icon">${HICON.countdown}</span><span>${mins} minute${mins === 1 ? "" : "s"}</span></span>`);
  const tags = $('#fm-tags').value.split(",").map(s => s.trim()).filter(Boolean);
  h += `<div class="article-details"><div class="items">${items.join("")}</div>`;
  if (tags.length){
    h += `<ul class="tags">${tags.map(t => `<li><a href="#">${esc(t)}</a></li>`).join("")}</ul>`;
  }
  h += `</div>`;
  return h + "</header>";
}
$('#fm-banner').onchange = scheduleRender;

// ===================== page color ([extra] accent_color) =====================
// off by default: the front matter carries accent_color only once a color is picked
let accentColor = null;
function hslParts(str){
  const m = String(str).match(/hsl\(\s*(-?[\d.]+)\s*[,\s]\s*(-?[\d.]+)%?\s*[,\s]\s*(-?[\d.]+)%?\s*\)/i);
  if (!m) return null;
  return { h: ((parseFloat(m[1]) % 360) + 360) % 360, s: parseFloat(m[2]), l: parseFloat(m[3]) };
}
function hslToRgb(h, s, l){
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map(v => Math.round(255 * v));
}
function rgbToHex(rgb){
  const to = v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0");
  return `#${to(rgb[0])}${to(rgb[1])}${to(rgb[2])}`;
}
function hexToHsl(hex){
  const n = parseInt(String(hex).slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d){
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s: s * 100, l: l * 100 };
}
function hexToAccent(hex){
  const p = hexToHsl(hex);
  return `hsl(${p.h.toFixed(2)}, ${p.s.toFixed(2)}%, ${p.l.toFixed(2)}%)`;
}
function syncAccent(){
  const input = $('#fm-accent'), out = $('#fm-accent-val'), reset = $('#fm-accent-reset');
  const parts = accentColor ? hslParts(accentColor) : null;
  out.textContent = accentColor || "Not set";
  out.classList.toggle("off", !accentColor);
  reset.disabled = !accentColor;
  if (parts) input.value = rgbToHex(hslToRgb(parts.h, parts.s, parts.l));
  // the preview shows what the reader sees, so tint it with the page color
  if (accentColor) preview.style.setProperty("--accent", accentColor);
  else preview.style.removeProperty("--accent");
  if (parts) preview.style.setProperty("--accent-rgb", hslToRgb(parts.h, parts.s, parts.l).join(","));
  else preview.style.removeProperty("--accent-rgb");
}
$('#fm-accent').oninput = () => { accentColor = hexToAccent($('#fm-accent').value); scheduleRender(); };
$('#fm-accent-reset').onclick = () => { accentColor = null; scheduleRender(); };
// the theme only paints the blurred page backdrop when the page has a color
// and a banner (body.has-banner), so mirror that condition here
function syncPageBackground(){
  const wrap = $('#preview-wrap');
  const id = (syncPageBackground._id = (syncPageBackground._id || 0) + 1);
  const b = accentColor ? currentBanner() : null;
  if (!b){ wrap.style.backgroundImage = ""; return; }
  const img = new Image();
  img.onload = () => {
    if (id !== syncPageBackground._id) return;   // a newer state won
    let src = b.src;
    try {
      const c = document.createElement("canvas");
      c.width = 4; c.height = 2;                 // the theme resizes the banner to 4x2
      c.getContext("2d").drawImage(img, 0, 0, 4, 2);
      src = c.toDataURL("image/png");
    } catch (e) { /* tainted canvas: fall back to the full image */ }
    wrap.style.backgroundImage = `var(--bg-overlay), url("${src}")`;
  };
  img.src = b.src;
}

// ===================== renderer =====================
const esc = s => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

// local attachment -> object URL (media travels with the .md)
const attachments = []; // {name, type, file, url}
function localURL(name){
  const a = attachments.find(a => a.name === name);
  return a ? a.url : null;
}

function slugify(t){
  return t.toLowerCase().replace(/[^\w\u0400-\u04FF]+/g, "-").replace(/^-+|-+$/g, "");
}

// --- inline formatting (order matters) ---
function inline(t, ctx){
  // code spans first
  const codes = [];
  t = t.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return `\u0000C${codes.length-1}\u0000`; });
  // escape HTML outside raw chunks handled by caller
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (m, alt, url, title) => {
    const { href, cls } = urlAnchors(url);
    const resolved = localURL(href) || href;
    const clsAttr = cls ? ` class="${cls}"` : "";
    const tAttr = title ? ` title="${esc(title)}"` : "";
    return `<img src="${esc(resolved)}" alt="${esc(alt)}"${clsAttr}${tAttr}>`;
  });
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (m, txt, url, title) => {
    const { href, cls } = urlAnchors(url);
    const resolved = localURL(href) || href;
    const ext = /^https?:\/\//.test(resolved);
    const clsAttr = cls ? ` class="${cls}"` : (ext ? ' class="external"' : "");
    const tAttr = title ? ` title="${esc(title)}"` : "";
    return `<a href="${esc(resolved)}"${clsAttr}${tAttr}>${txt}</a>`;
  });
  // footnote refs
  t = t.replace(/\[\^(\d+)\]/g, (m, n) => ctx ? `<sup class="fn"><a href="#fn-${n}" id="fnref-${n}">${n}</a></sup>` : m);
  // components inline: {{ <name .../> }}
  t = t.replace(/\{\{\s*<(\w+)([^>]*?)\/>\s*\}\}/g, (m, name, attrs) => renderInlineComponent(name, attrs));
  // emphasis (handle ***~~x~~*** combos)
  t = t.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  t = t.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  t = t.replace(/&lt;((?:https?:\/\/|mailto:)[^&\s]+)&gt;/g, '<a class="external" href="$1">$1</a>');
  t = t.replace(/\u0000C(\d+)\u0000/g, (m, i) => `<code>${esc(codes[+i])}</code>`);
  return t;
}
function urlAnchors(url){
  const anchors = ["full","start","end","pixels","has-alpha","drop-shadow","no-hover","spoiler","solid"];
  const hash = url.indexOf("#");
  if (hash === -1) return { href: url, cls: "" };
  const frag = url.slice(hash + 1).split("#").filter(Boolean);
  const href = url.slice(0, hash);
  const cls = frag.filter(f => anchors.includes(f)).join(" ");
  return { href, cls };
}

// --- block-level component rendering ---
const GITHUB_ALERTS = { NOTE:"info", TIP:"tip", IMPORTANT:"important", WARNING:"warning", CAUTION:"caution" };
function parseAttrs(s){
  const out = {};
  const re = /([\w-]+)\s*=\s*(?:"([^"]*)"|\{([^}]*)\})|([\w-]+)(?![\w-])/g;
  let m;
  while ((m = re.exec(s))){
    if (m[1]){
      if (m[2] !== undefined) out[m[1]] = m[2];
      else if (m[3] !== undefined){
        const v = m[3].trim();
        if (v === "true") out[m[1]] = true;
        else if (v === "false") out[m[1]] = false;
        else {
          const arr = v.match(/\[(.*)\]/s);
          out[m[1]] = arr ? arr[1].split(",").map(x => x.trim().replace(/^"|"$/g, "")).filter(Boolean) : v.replace(/^"|"$/g, "");
        }
      }
    } else if (m[4]) out[m[4]] = true;
  }
  return out;
}
const ICONS = {
  warning: "⚠", info: "ℹ", star: "★", fire: "🔥", question: "?",
  "box-arrow-down": "↓", tip: "💡", important: "❗", caution: "⚠", note: "ℹ",
};
function renderInlineComponent(name, attrs){
  const a = parseAttrs(attrs);
  switch (name){
    case "image": {
      const cls = [a.class || "", urlAnchors(a.src || "").cls].join(" ").trim();
      const resolved = localURL(a.src) || a.src || "";
      const inner = a.url
        ? `<a href="${esc(localURL(a.url) || a.url)}"><img src="${esc(resolved)}" alt="${esc(a.alt||"")}"${cls?` class="${esc(cls)}"`:""}></a>`
        : `<img src="${esc(resolved)}" alt="${esc(a.alt||"")}"${cls?` class="${esc(cls)}"`:""}>`;
      return a.caption ? `<figure>${inner}<figcaption>${a.caption}</figcaption></figure>` : inner;
    }
    case "video": {
      const srcs = Array.isArray(a.sources) ? a.sources : [a.sources || ""];
      const attrs2 = ["autoplay","controls","loop","muted","playsinline"].filter(k => a[k]).map(k => ` ${k}`).join("");
      return `<video${attrs2} ${a.alt?`alt="${esc(a.alt)}"`:""}>${srcs.map(s => `<source src="${esc(localURL(s) || s)}">`).join("")}</video>`;
    }
    case "emoji": {
      const host = a.host || "mastodon.social";
      const url = a.path ? (localURL(a.path) || a.path) : `https://${host}/emoji/${a.name}.png`;
      return `<img class="emoji${a.big?" big":""}" src="${esc(url)}" title="${esc(a.name||"")}" alt=":${esc(a.name||"")}:" width="24" height="24">`;
    }
    case "audio":
      return `<button class="audio" data-audio="${esc(localURL(a.url) || a.url || "")}">${esc(a.name||"")}${ICONS["speaker"]||"🔊"}</button>`;
    case "youtube": {
      const p = a.autoplay ? "&autoplay=1" : "";
      const s = a.start ? `&start=${a.start}` : "";
      return `<iframe src="https://www.youtube-nocookie.com/embed/${esc(a.id||"")}${p}${s}" title="YouTube video" allowfullscreen loading="lazy"></iframe>`;
    }
    case "vimeo":
      return `<iframe src="https://player.vimeo.com/video/${esc(a.id||"")}${a.autoplay?"?autoplay=1":""}" title="Vimeo video" allowfullscreen loading="lazy"></iframe>`;
    case "mastodon": {
      const host = a.host || "mastodon.social";
      return `<div class="mastodon-embed">🐘 Mastodon post by <a class="external" href="https://${esc(host)}/@${esc(a.user||"")}/${esc(a.id||"")}">@${esc(a.user||"")}@${esc(host)}</a> (embed loads on the published site)</div>`;
    }
    default: return "";
  }
}
function renderBlockComponent(name, attrs, body, ctx){
  const a = parseAttrs(attrs);
  switch (name){
    case "alert": {
      const color = a.color || "";
      const cls = color ? `markdown-alert markdown-alert-${color}` : "markdown-alert";
      const icon = ICONS[a.icon] || ICONS.question;
      return `<blockquote class="${cls}"><div class="ma-title">${icon} ${esc(a.title||"Note")}</div>${mdBlocks(body, ctx)}</blockquote>`;
    }
    case "crt":
      return `<pre class="crt"${a.label?` role="img" aria-label="${esc(a.label)}"`:' aria-hidden="true"'}><code>${esc(body.replace(/^\n|\n$/g, ""))}</code></pre>`;
    case "overflow_auto": {
      const cls = a.overshoot ? "overshoot" : a.overshoot_row ? "overshoot-row" : "";
      return `<div class="overflow-auto${cls?" "+cls:""}">${mdBlocks(body, ctx)}</div>`;
    }
    default: return "";
  }
}

// --- code fences ---
function renderCodeFence(info, code, ctx){
  const parts = info.split(",").map(s => s.trim());
  let lang = parts[0] || "";
  const opts = {};
  parts.slice(1).forEach(p => {
    const i = p.indexOf("=");
    if (i > -1) opts[p.slice(0, i).trim()] = p.slice(i + 1).trim();
    else opts[p] = true;
  });
  if (lang === "crt=true" || opts.crt === "true"){
    return `<pre class="crt"><code>${esc(code)}</code></pre>`;
  }
  const lines = code.split("\n");
  const start = opts.linenostart ? parseInt(opts.linenostart, 10) : 1;
  const hl = new Set();
  if (opts.hl_lines) opts.hl_lines.split(/\s+/).forEach(r => {
    const m = r.match(/^(\d+)-(\d+)$/);
    if (m) for (let i = +m[1]; i <= +m[2]; i++) hl.add(i);
    else hl.add(+r);
  });
  const hide = new Set();
  if (opts.hide_lines) opts.hide_lines.split(/\s+/).forEach(r => {
    const m = r.match(/^(\d+)-(\d+)$/);
    if (m) for (let i = +m[1]; i <= +m[2]; i++) hide.add(i);
    else hide.add(+r);
  });
  const linenos = "linenos" in opts;
  let out = "";
  lines.forEach((ln, i) => {
    const n = start + i;
    if (hide.has(i + 1)) return;
    const body = hl.has(i + 1) ? `<mark>${esc(ln) || "&nbsp;"}</mark>` : (esc(ln) || "&nbsp;");
    if (linenos) out += `<span class="hl-line"><span class="ln">${n}</span>${body}</span>\n`;
    else out += (hl.has(i + 1) ? `<span class="hl">${body}</span>` : body + "\n");
  });
  const label = lang && lang !== "text" ? ` data-lang="${esc(lang)}"` : "";
  return `<pre${label}><code>${out}</code></pre>`;
}

// --- block parser ---
function mdBlocks(text, ctx, isRoot){
  ctx = ctx || { footnotes: {}, headings: [] };
  const lines = text.split("\n");
  const out = [];
  let i = 0;
  const isBlank = l => !l || !l.trim();
  while (i < lines.length){
    const line = lines[i];
    if (isBlank(line)){ i++; continue; }

    // block component {% <name ...> %} ... {% </name> %}
    let m = line.match(/^\{%\s*<(\w+)([^>]*)>\s*%\}\s*$/);
    if (m){
      const name = m[1], attrs = m[2];
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].match(new RegExp(`\\{%\\s*</${name}>\\s*%\\}`))){
        buf.push(lines[i]); i++;
      }
      i++; // closing tag
      out.push(renderBlockComponent(name, attrs, buf.join("\n"), ctx));
      continue;
    }

    // fenced code
    m = line.match(/^(\s*)(```+|~~~+)\s*(.*)$/);
    if (m){
      const fence = m[2][0].repeat(m[2].length);
      const info = m[3];
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence)){ buf.push(lines[i]); i++; }
      i++;
      out.push(renderCodeFence(info, buf.join("\n"), ctx));
      continue;
    }

    // headings
    m = line.match(/^(#{1,6})\s+(.*)$/);
    if (m){
      const level = m[1].length;
      const raw = m[2].trim();
      const id = slugify(raw.replace(/[^\w\s-]/g, ""));
      ctx.headings.push({ level, text: raw.replace(/[*_`~]/g, ""), id });
      out.push(`<h${level} id="${esc(id)}">${inline(raw, ctx)}</h${level}>`);
      i++; continue;
    }

    // hr
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)){ out.push("<hr>"); i++; continue; }

    // GitHub alert / blockquote
    if (/^\s*>/.test(line)){
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])){
        buf.push(lines[i].replace(/^\s*>\s?/, "")); i++;
      }
      const am = buf[0] && buf[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/);
      if (am){
        const kind = am[1].toLowerCase();
        const titles = { note:"Note", tip:"Tip", important:"Important", warning:"Warning", caution:"Caution" };
        const icons = { note:ICONS.info, tip:ICONS.tip, important:ICONS.important, warning:ICONS.warning, caution:ICONS.caution };
        out.push(`<blockquote class="markdown-alert markdown-alert-${kind}"><div class="ma-title">${icons[kind]} ${titles[kind]}</div>${mdBlocks(buf.slice(1).join("\n"), ctx)}</blockquote>`);
      } else {
        out.push(`<blockquote>${mdBlocks(buf.join("\n"), ctx)}</blockquote>`);
      }
      continue;
    }

    // tables
    if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i+1]) && lines[i+1].includes("-")){
      const cells = l => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
      const head = cells(line);
      const aligns = cells(lines[i+1]).map(c =>
        c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : "left");
      i += 2;
      const rows = [];
      while (i < lines.length && /\|/.test(lines[i]) && lines[i].trim()){ rows.push(cells(lines[i])); i++; }
      let t = "<table><thead><tr>" + head.map((c, k) => `<th style="text-align:${aligns[k]||"left"}">${inline(c, ctx)}</th>`).join("") + "</tr></thead><tbody>";
      rows.forEach(r => { t += "<tr>" + r.map((c, k) => `<td style="text-align:${aligns[k]||"left"}">${inline(c, ctx)}</td>`).join("") + "</tr>"; });
      out.push(t + "</tbody></table>");
      continue;
    }

    // lists (incl. task lists and nesting by indentation)
    m = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (m){
      const items = [];
      while (i < lines.length){
        const lm = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!lm){
          // continuation line (indented, non-empty)
          if (lines[i].trim() && items.length && lines[i].startsWith("  ")){
            items[items.length-1].text += "\n" + lines[i].trim(); i++; continue;
          }
          break;
        }
        items.push({ indent: lm[1].length, text: lm[3], ordered: /\d/.test(lm[2]) });
        i++;
      }
      const base = Math.min(...items.map(it => it.indent));
      function buildList(idx, indent){
        const ordered = items[idx].ordered;
        const tag = ordered ? "ol" : "ul";
        let html = `<${tag}>`;
        while (idx < items.length && items[idx].indent >= indent){
          const it = items[idx];
          if (it.indent > indent){
            const sub = buildList(idx, it.indent);
            html += sub.html; idx = sub.idx; continue;
          }
          let body = it.text;
          let cls = "";
          const tm = body.match(/^\[([ xX])\]\s+(.*)$/);
          if (tm){
            cls = ' class="task"';
            body = `<input type="checkbox" disabled ${tm[1] !== " " ? "checked" : ""}> ${tm[2]}`;
          }
          const subCheck = (idx + 1 < items.length && items[idx+1].indent > it.indent);
          html += `<li${cls}>${inline(body, ctx)}`;
          idx++;
          if (subCheck){
            const sub = buildList(idx, items[idx].indent);
            html += sub.html; idx = sub.idx;
          }
          html += "</li>";
        }
        return { html: html + `</${tag}>`, idx };
      }
      const res = buildList(0, base);
      out.push(res.html);
      continue;
    }

    // raw HTML block: pass through until blank line (keeps <figure>, <details>, <dl>, <div class="buttons"> etc.)
    if (/^\s*<(figure|details|dl|div|aside|ul|ol|blockquote|table|p|label|small|abbr|progress|input|video|figure)/.test(line)){
      const buf = [];
      let depth = 0;
      while (i < lines.length){
        const l = lines[i];
        if (isBlank(l) && depth === 0 && buf.length) break;
        buf.push(l);
        const opens = (l.match(/<(figure|details|dl|div|aside|ul|ol|blockquote|table|p)(\s|>)/g) || []).length;
        const closes = (l.match(/<\/(figure|details|dl|div|aside|ul|ol|blockquote|table|p)>/g) || []).length;
        if (/^<(input|progress|br|hr)\b/.test(l.trim()) && !/<\/(p|div)>/.test(l)) { i++; if (buf.length && isBlank(lines[i]||"")) break; if(!/^\s*<label/.test(l)) break; }
        depth += opens - closes;
        i++;
        if (depth <= 0 && buf.length && !isBlank(lines[i] || "")) break;
      }
      // Markdown containers: their contents are Markdown in the theme
      // (<aside>, <details>, <figure>, ...), so render the inner text as Markdown
      // and keep raw sub-elements (<summary>, <figcaption>, ...) untouched.
      const ctm = buf[0] && buf[0].match(/^\s*<(aside|details|figure|div|dl|blockquote)\b[^>]*>$/);
      if (ctm){
        const tag = ctm[1];
        let closeIdx = -1, rest = "", depth = 1;
        const openRe = new RegExp(`<${tag}[\\s>]`, "g"), closeRe = new RegExp(`</${tag}>`, "g");
        for (let k = 1; k < buf.length; k++){
          const closes = (buf[k].match(closeRe) || []).length;
          if (depth === 1 && closes){
            const cm = buf[k].match(new RegExp(`^\\s*</${tag}>(.*)$`));
            closeIdx = k; rest = cm ? cm[1].trim() : ""; break;
          }
          depth += (buf[k].match(openRe) || []).length - closes;
        }
        if (closeIdx > 0){
          const inner = buf.slice(1, closeIdx);
          const isRawLine = l => /^\s*<(summary|figcaption|dt|dd|thead|tbody|tr|li|table|ul|ol|div|blockquote|p[\s>]|label|input|progress|video|a[\s>])/i.test(l)
            || /^\s*<\/(summary|figcaption|dt|dd|tr|li|table|ul|ol|div|blockquote|p|label|a)>/i.test(l);
          const runs = [];
          for (const l of inner){
            const kind = isRawLine(l) ? 1 : 0;
            if (runs.length && runs[runs.length-1].kind === kind) runs[runs.length-1].lines.push(l);
            else runs.push({ kind, lines: [l] });
          }
          const mid = runs.map(r => {
            const text = r.lines.join("\n");
            if (!text.trim()) return "";
            return r.kind ? text : mdBlocks(text, ctx, false);
          }).filter(s => s.trim()).join("\n");
          out.push(buf[0].trimEnd() + (mid ? "\n" + mid : "") + "\n</" + tag + ">");
          if (rest) out.push(mdBlocks(rest, ctx, false));
          continue;
        }
      }

      out.push(buf.join("\n"));
      continue;
    }

    // HTML comment
    if (/^\s*<!--/.test(line)){
      while (i < lines.length && !/-->/.test(lines[i])) i++;
      i++; continue;
    }

    // footnote definitions
    m = line.match(/^\[\^(\d+)\]:\s*(.*)$/);
    if (m){
      const buf = [m[2]]; i++;
      while (i < lines.length && (lines[i].startsWith("  ") || (lines[i].trim() && !/^\[\^/.test(lines[i]) && !isBlank(lines[i-1])))){
        if (/^\[\^/.test(lines[i])) break;
        buf.push(lines[i].trim()); i++;
      }
      ctx.footnotes[m[1]] = buf.join(" ");
      continue;
    }

    // paragraph
    const buf = [line]; i++;
    while (i < lines.length && !isBlank(lines[i]) &&
      !/^(#{1,6}\s|\s*>|\s*[-*+]\s|\s*\d+[.)]\s|```|~~~|\s*\||\{%\s*<|\[\^\d+\]:)/.test(lines[i])){
      buf.push(lines[i]); i++;
    }
    out.push(`<p>${inline(buf.join("\n"), ctx)}</p>`);
  }

  // statements / TOC / footnotes only at the top level (recursive calls render blocks only)
  if (!isRoot) return out.join("\n");

  // statements from front-matter
  const stmts = [];
  const arch = $('#fm-archive').value.trim();
  if (arch) stmts.push(`<div class="statement-container archive"><div class="title">${ICONS["box-arrow-down"]} Archived</div>${mdBlocks(arch, ctx)}</div>`);
  const trig = $('#fm-trigger').value.trim();
  if (trig) stmts.push(`<div class="statement-container trigger"><div class="title">${ICONS.warning} Trigger Warning</div>${mdBlocks(trig, ctx)}</div>`);
  const dis = $('#fm-disclaimer').value.trim();
  if (dis) stmts.push(`<div class="statement-container disclaimer"><div class="title">${ICONS.warning} Disclaimer</div>${mdBlocks(dis, ctx)}</div>`);

  // TOC
  let toc = "";
  if ($('#fm-toc').checked && ctx.headings.some(h => h.level >= 2)){
    const hs = ctx.headings.filter(h => h.level >= 2 && h.level <= 4);
    toc = `<nav class="toc"><div class="toc-title">Table of Contents</div><ul>` +
      hs.map(h => `<li class="l${h.level}"><a href="#${esc(h.id)}">${esc(h.text)}</a></li>`).join("") +
      `</ul></nav>`;
  }

  // footnotes
  let fns = "";
  const ids = Object.keys(ctx.footnotes);
  if (ids.length){
    fns = `<div class="footnotes"><ol>` + ids.map(n =>
      `<li id="fn-${n}">${inline(ctx.footnotes[n], ctx)} <a href="#fnref-${n}" aria-label="Back to reference ${n}">↩</a></li>`
    ).join("") + `</ol></div>`;
  }

  return stmts.join("\n") + toc + out.join("\n") + fns;
}

function render(){
  const ctx = { footnotes: {}, headings: [] };
  const body = mdBlocks(src.value, ctx, true);
  syncBannerOptions();
  syncAccent();
  syncPageBackground();
  const head = pageHeader(ctx);
  preview.innerHTML = head + (body || `<p class="empty">Nothing to preview yet.</p>`);
  // play the banner/heading entrance animation once, not on every keystroke
  const ph = preview.querySelector('#page-head');
  if (ph){
    if (render.firstHead) ph.classList.add('intro');
    else render.firstHead = true;
  }
  syncRaw();
  updateStatus();
}
let renderTimer = null;
// ---- unsaved changes: warn before the tab goes away ----
let dirty = false;
function markDirty(){
  if (dirty) return;
  dirty = true;
  updateStatus();
}
function markSaved(){
  if (!dirty) return;
  dirty = false;
  updateStatus();
}
window.addEventListener('beforeunload', e => {
  if (!dirty) return;
  e.preventDefault();
  e.returnValue = "";
  return "";
});
function scheduleRender(){
  markDirty();
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 120);
}
function updateStatus(){
  const words = (src.value.trim().match(/\S+/g) || []).length;
  $('#st-words').textContent = `${words} word${words === 1 ? "" : "s"}`;
  $('#st-read').textContent = `${Math.max(1, Math.round(words / 200))} min read`;
  $('#st-files').textContent = attachments.length
    ? `${attachments.length} attachment${attachments.length === 1 ? "" : "s"}`
    : "no attachments";
  $('#st-dirty').classList.toggle('hidden', !dirty);
}
function say(msg){
  const el = $('#st-msg');
  el.textContent = msg;
  clearTimeout(say._t);
  say._t = setTimeout(() => el.textContent = "", 3500);
}
// ===================== attachments =====================
function addAttachments(files){
  for (const f of files){
    if (attachments.some(a => a.name === f.name)){
      // de-dupe
      let n = 1, base = f.name.replace(/(\.[^.]+)$/, ""), ext = (f.name.match(/\.[^.]+$/) || [""])[0];
      while (attachments.some(a => a.name === `${base}-${n}${ext}`)) n++;
      const dup = new File([f], `${base}-${n}${ext}`, { type: f.type });
      attachments.push({ name: dup.name, type: dup.type, file: dup, url: URL.createObjectURL(dup) });
    } else {
      attachments.push({ name: f.name, type: f.type, file: f, url: URL.createObjectURL(f) });
    }
  }
  renderChips();
  scheduleRender();
}
function renderChips(){
  const list = $('#attach-list');
  list.innerHTML = "";
  attachments.forEach((a, idx) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    const label = document.createElement('span');
    label.textContent = a.name;
    const ins = document.createElement('button');
    ins.className = 'ins';
    ins.title = "Insert reference";
    ins.textContent = "＋";
    ins.onclick = () => {
      if (a.type.startsWith("image")) insertAtCursor(`![${a.name}](${a.name})`);
      else if (a.type.startsWith("video")) insertBlock(`{{ <video sources={["${a.name}"]} alt="Video" controls={true}/> }}`);
      else if (a.type.startsWith("audio")) insertBlock(`{{ <audio name="Audio" url="${a.name}"/> }}`);
      else insertAtCursor(`[${a.name}](${a.name})`);
    };
    const del = document.createElement('button');
    del.textContent = "✕";
    del.title = "Remove";
    del.onclick = () => { URL.revokeObjectURL(a.url); attachments.splice(idx, 1); renderChips(); scheduleRender(); };
    chip.append(label, ins, del);
    list.appendChild(chip);
  });
}
$('#btn-attach').onclick = () => $('#attach-input').click();
$('#attach-input').onchange = e => { addAttachments(e.target.files); e.target.value = ""; };

// drag & drop anywhere
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => {
  e.preventDefault();
  if (e.dataTransfer.files.length) addAttachments(e.dataTransfer.files);
});

// ===================== document I/O =====================
function fullDocument(){
  return buildFrontMatter() + "\n" + src.value;
}
function saySaved(name){ say(`Saved ${name}`); }

function newDocument(fillDate){
  demoMode = false;              // a fresh page has no sample photo on offer
  accentColor = null;
  while (attachments.length) URL.revokeObjectURL(attachments.pop().url);
  renderChips();
  src.value = "";
  $('#fm-title').value = ""; $('#fm-desc').value = ""; $('#fm-tags').value = "";
  $('#fm-banner').value = ""; $('#fm-banner').removeAttribute('data-pending');
  $('#fm-archive').value = ""; $('#fm-trigger').value = ""; $('#fm-disclaimer').value = "";
  $('#fm-styles').value = ""; $('#fm-scripts').value = "";
  $('#fm-date').value = fillDate ? localVal(new Date()) : "";
  $('#fm-upd').value = ""; $('#fm-upd-on').checked = false; $('#fm-upd-auto').checked = false;
  $('#updated-fields').classList.remove('on');
  $('#fm-toc').checked = true; $('#fm-backlinks').checked = true; $('#fm-audio-btn').checked = true;
  $('#fm-slug').value = "index.md";
  undoStack.length = 0; redoStack.length = 0;
  syncBannerOptions();
  render();
  markSaved();
}
$('#btn-new').onclick = () => {
  if (src.value.trim() && !confirm("Discard current document?")) return;
  newDocument(false);
};
$('#btn-save').onclick = () => {
  download(new Blob([fullDocument()], { type: "text/markdown" }), $('#fm-slug').value.trim() || "index.md");
  saySaved($('#fm-slug').value.trim() || "index.md");
  markSaved();
};
$('#btn-open').onclick = () => $('#file-input').click();
$('#file-input').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    demoMode = false;            // the demo's sample photo is not offered here
    const { fm, body } = parseFrontMatter(r.result);
    src.value = body;
    $('#fm-slug').value = f.name;
    render();
    say(`Opened ${f.name}${fm === null ? " (no front-matter found)" : ""}`);
    markSaved();
  };
  r.readAsText(f);
  e.target.value = "";
};

function download(blob, name){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ===================== ZIP (STORE, no deps) =====================
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++){
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf){
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
async function makeZip(entries){
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const e of entries){
    const nameB = enc.encode(e.name);
    const data = e.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameB.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true); dv.setUint16(8, 0, true);
    dv.setUint16(10, dosTime, true); dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
    dv.setUint16(26, nameB.length, true); dv.setUint16(28, 0, true);
    local.set(nameB, 30);
    chunks.push(local, data);
    const cen = new Uint8Array(46 + nameB.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true); cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameB.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cen.set(nameB, 46);
    central.push(cen);
    offset += local.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end], { type: "application/zip" });
}
async function exportEntries(){
  const enc = new TextEncoder();
  const slug = $('#fm-slug').value.trim() || "index.md";
  const entries = [{ name: slug, data: enc.encode(fullDocument()) }];
  for (const a of attachments){
    entries.push({ name: a.name, data: new Uint8Array(await a.file.arrayBuffer()) });
  }
  // the banner photo travels with the .md, like the theme's colocated banner
  const b = currentBanner();
  if (b && b.kind === "sample" && !entries.some(e => e.name === b.file)){
    entries.push({ name: b.file, data: dataURIBytes(b.src) });
  }
  return { entries, slug };
}
function dataURIBytes(uri){
  const bin = atob(String(uri).split(",")[1] || "");
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
$('#btn-zip').onclick = async () => {
  const { entries, slug } = await exportEntries();
  const zipName = slug.replace(/\.(md|markdown|txt)$/i, "") + ".zip";
  download(await makeZip(entries), zipName);
  say(`Exported ${zipName} (${entries.length} file${entries.length === 1 ? "" : "s"})`);
  markSaved();
};

// ===================== TAR (ustar) =====================
function strToBytes(s, len){
  const b = new Uint8Array(len);
  const e = new TextEncoder().encode(s);
  b.set(e.subarray(0, len - 1));
  return b;
}
function octal(n, len){
  return n.toString(8).padStart(len - 1, "0") + "\0";
}
async function makeTar(entries){
  const parts = [];
  const now = Math.floor(Date.now() / 1000);
  for (const e of entries){
    const header = new Uint8Array(512);
    header.set(strToBytes(e.name, 100), 0);
    header.set(strToBytes(octal(0o644, 8), 8), 100);
    header.set(strToBytes(octal(0, 8), 8), 108);
    header.set(strToBytes(octal(0, 8), 8), 116);
    header.set(strToBytes(octal(e.data.length, 12), 12), 124);
    header.set(strToBytes(octal(now, 12), 12), 136);
    header.fill(0x20, 148, 156); // checksum placeholder = spaces
    header[156] = "0".charCodeAt(0); // regular file
    header.set(strToBytes("ustar", 6), 257);
    header.set(strToBytes("00", 2), 263);
    header.set(strToBytes("root", 32), 265);
    header.set(strToBytes("root", 32), 297);
    let sum = 0;
    for (const b of header) sum += b;
    header.set(strToBytes(sum.toString(8).padStart(6, "0") + "\0 ", 8), 148);
    parts.push(header, e.data);
    const rem = e.data.length % 512;
    if (rem) parts.push(new Uint8Array(512 - rem));
  }
  parts.push(new Uint8Array(1024)); // two zero blocks
  return new Blob(parts, { type: "application/x-tar" });
}
$('#btn-tar').onclick = async () => {
  const { entries, slug } = await exportEntries();
  const tarName = slug.replace(/\.(md|markdown|txt)$/i, "") + ".tar";
  download(await makeTar(entries), tarName);
  say(`Exported ${tarName} (${entries.length} file${entries.length === 1 ? "" : "s"})`);
  markSaved();
};

// ===================== hover previews =====================
// Hovering a toolbar button shows what the feature looks like, rendered with
// the same styles as the preview pane (the preview selectors are class based
// so this box can reuse them).
const TP_IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='96'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23f6b93f'/%3E%3Cstop offset='1' stop-color='%237c5cd6'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='160' height='96' rx='8' fill='url(%23g)'/%3E%3C/svg%3E";
const TP_TEXT = {
  "**": ["Bold", "<p><strong>bold text</strong></p>"],
  "*": ["Italic", "<p><em>italic text</em></p>"],
  "~~": ["Strikethrough", "<p><del>struck text</del></p>"],
  "`": ["Inline code", "<p><code>let x = 1;</code></p>"],
  "[]": ["Link", '<p><a href="#">link text</a></p>'],
  "# ": ["Heading 1", "<h1>Heading 1</h1>"],
  "## ": ["Heading 2", "<h2>Heading 2</h2>"],
  "### ": ["Heading 3", "<h3>Heading 3</h3>"],
  "#### ": ["Heading 4", "<h4>Heading 4</h4>"],
  "##### ": ["Heading 5", "<h5>Heading 5</h5>"],
  "###### ": ["Heading 6", "<h6>Heading 6</h6>"],
  "- ": ["Unordered list", "<ul><li>Item 1</li><li>Item 2</li></ul>"],
  "1. ": ["Ordered list", "<ol><li>Item 1</li><li>Item 2</li></ol>"],
  "- [ ] ": ["Task list", '<ul><li class="task"><input type="checkbox" checked disabled> Done</li><li class="task"><input type="checkbox" disabled> Todo</li></ul>'],
  "> ": ["Blockquote", "<blockquote><p>Quote text</p></blockquote>"],
  hr: ["Horizontal rule", "<hr>"],
  code: ["Code block", "<pre><code>code block</code></pre>"],
  footnote: ["Footnote", '<p>Text with a footnote<sup class="fn">1</sup></p>'],
};
const TP_EL = {
  details: ["Accordion", '<details open><summary>Accordion title</summary><p>Contents here</p></details>'],
  figure: ["Figure + caption", `<figure><img src="${TP_IMG}" alt="" style="max-height:70px"><figcaption>Caption of content above</figcaption></figure>`],
  spoiler: ["Spoiler text", '<p><span class="spoiler">Ametrines are very pretty.</span></p>'],
  buttons: ["Buttons row", '<div class="buttons"><a href="#">Go to Top</a><a class="suggested" href="#">Example</a></div>'],
  kbd: ["Keyboard input", "<p><kbd>⌘ Command</kbd> + <kbd>Space</kbd></p>"],
  inputs: ["Form inputs", '<p><label><input type="checkbox" checked disabled> Checkbox</label> <label><input type="radio" checked disabled> Radio</label></p><p><input type="range" value="33" disabled style="width:8em"> <progress value="33" max="100"></progress></p>'],
  aside: ["Aside", '<aside style="width:46%;float:right;margin:0 0 .4rem .6rem;padding:.6rem">Quill and a parchment</aside><p>Text wraps around the aside, exactly like the theme does it.</p>'],
  dl: ["Description list", "<dl><dt>Name</dt><dd>Godzilla</dd><dt>Born</dt><dd>1952</dd></dl>"],
  mark: ["Marked text", "<p><mark>very important</mark></p>"],
  delins: ["Deleted / inserted", "<p><del>Text deleted</del> <ins>Text added</ins></p>"],
  misc: ["small, abbr, q, u, samp, progress", '<p><small>Side comment.</small> <abbr title="American Standard Code for Information Interchange">ASCII</abbr> <q>Inline quote</q> <u>Underlined</u> <samp>Output</samp></p><p><progress value="33" max="100"></progress></p>'],
};
const TP_CMP = {
  image: ["Image component", `<p><img src="${TP_IMG}" alt="" style="max-height:80px"></p>`],
  video: ["Video component", '<div class="tp-yt">video.webm</div>'],
  crt: ["CRT ASCII box", '<pre class="crt"> /\\\n/  \\</pre>'],
  emoji: ["Custom emoji", '<p style="font-size:1.5rem;line-height:1.2">😍 🎉 ✨</p>'],
  audio: ["Audio button", '<p><button class="audio">Party! 🔊</button></p>'],
  youtube: ["YouTube embed", '<div class="tp-yt"><span class="tp-play">▶</span></div>'],
  vimeo: ["Vimeo embed", '<div class="tp-yt"><span class="tp-play">▶</span></div>'],
  mastodon: ["Mastodon embed", '<div class="mastodon-embed"><b>@daudix</b><br>Post preview</div>'],
  overflow: ["Overflow auto", '<div class="overflow-auto"><table><tr><th>#</th><th>Song</th></tr><tr><td>1</td><td>Good Morning</td></tr><tr><td>2</td><td>What\'s This?</td></tr></table></div>'],
};
const TP_TABLE = ["Insert table", `<div class="tp-grid">${"<i></i>".repeat(16)}</div>`];
const TP_ALERT = ["Alerts", '<blockquote class="markdown-alert markdown-alert-note"><div class="ma-title">ℹ NOTE</div><p>Text of the note.</p></blockquote>'];

function tpEntry(btn){
  const dd = btn.closest(".dropdown");
  if (dd && dd.id === "dd-table") return TP_TABLE;
  if (dd && dd.id === "dd-alert") return TP_ALERT;
  if (btn.id === "now-btn") return ["Insert date and time", `<p><code>${esc(new Date().toLocaleString())}</code></p>`];
  if (btn.dataset.open !== undefined) return ["Small text", "<p><small>Small print for notes and disclaimers.</small></p>"];
  for (const k of ["md", "line", "sel", "block"]){
    const v = btn.dataset[k];
    if (v !== undefined && TP_TEXT[v]) return TP_TEXT[v];
  }
  if (btn.dataset.el && TP_EL[btn.dataset.el]) return TP_EL[btn.dataset.el];
  if (btn.dataset.cmp && TP_CMP[btn.dataset.cmp]) return TP_CMP[btn.dataset.cmp];
  return null;
}
const tp = $('#tp');
let tpTimer = 0;
function tpShow(btn){
  const entry = tpEntry(btn);
  if (!entry) return;
  tp.innerHTML = `<div class="tp-cap">${esc(entry[0])}</div>${entry[1]}`;
  const r = btn.getBoundingClientRect();
  tp.style.left = "0px"; tp.style.top = "0px";
  const w = tp.offsetWidth, h = tp.offsetHeight;
  let left = r.left + r.width / 2 - w / 2;
  left = Math.min(Math.max(8, left), window.innerWidth - w - 8);
  let top = r.bottom + 8;
  if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
  tp.style.left = `${Math.round(left)}px`;
  tp.style.top = `${Math.round(top)}px`;
  tp.classList.add("on");
}
function tpHide(){ clearTimeout(tpTimer); tp.classList.remove("on"); }
if (matchMedia("(hover:hover)").matches){
  $$("#toolbar .tbtn").forEach(btn => {
    const entry = tpEntry(btn);
    if (!entry) return;
    // the rich preview replaces the browser's plain title tooltip
    if (btn.title){ btn.setAttribute("aria-label", btn.title); btn.removeAttribute("title"); }
    btn.addEventListener("mouseenter", () => {
      clearTimeout(tpTimer);
      tpTimer = setTimeout(() => tpShow(btn), 140);
    });
    btn.addEventListener("mouseleave", tpHide);
    btn.addEventListener("click", tpHide);
  });
}
window.addEventListener("scroll", tpHide, true);
window.addEventListener("keydown", e => { if (e.key === "Escape") tpHide(); });

// ===================== init =====================
const DEMO = `## Markdown

Text can be **bold**, *italic*, ~~strikethrough~~, and ***~~all at the same time~~***.

[Link to another page](@/demo/page.md).

There should be whitespace between paragraphs[^1].

# Heading 1
## Heading 2
### Heading 3

This is a normal paragraph[^2] following a header.

> "Original content is original only for a few seconds before getting old"
>
> > Rule #21 of the internet

- Item 1
- Item 2
  - Item 2.1
- [ ] Milk
- [x] Eggs

| Character    | Show               | Quotes                            |
| :----------- | :----------------- | :-------------------------------- |
| Derpy Hooves | My Little Pony     | I just don't know what went wrong |
| Gir          | Invader ZIM        | GUESS WHO MADE WAAAAFFLES?!!      |

\`\`\`scss, linenos, linenostart=10, hl_lines=3-4 8-9, hide_lines=2 7
pre mark {
  // If you want your highlights to take the full width
  display: block;
  color: currentcolor;
}
pre table td:nth-of-type(1) {
  // Select a colour matching your theme
  color: #6b6b6b;
  font-style: italic;
}
\`\`\`

> [!NOTE]
> Useful information that users should know, even when skimming content.

> [!CAUTION]
> Advises about risks or negative outcomes of certain actions.

---

## Components

### Custom Alerts

{% <alert icon="warning" title="Fake Warning XD" color="yellow"> %}
Hi, I'm a fake custom alert.

- I'm a list with an [inline](https://example.org) link.
{% </alert> %}

### CRT

{% <crt label="ASCII illustration of public library halls."> %}
 _____________________________________________
|.'',        Public_Library_Halls         ,''.|
|.'.'.',                                 ,''.'.|
|.'.'.'.',                             ,''.'.'.|
|;____________/%%%%%Spicer%%%%%%\____________;|
{% </crt> %}

### Overflow Auto

{% <overflow_auto overshoot_row={true}> %}

| #   | Song                | Artist        | Duration |
| --- | ------------------- | ------------- | -------- |
| 1   | Good Morning        | gifting guide | 03:22    |
| 2   | On Little Cat Feet  | Nightmargin   | 02:35    |

{% </overflow_auto> %}

### YouTube

{{ <youtube id="0Da8ZhKcNKQ"/> }}

### Emoji

Hello there, I'm an {{ <emoji name="neofox_googly_shocked"/> }} inline custom emoji.

## Elements

<details>
  <summary>Reveal accordion</summary>

Get it? I know, it's an awful pun.

</details>

<dl>
<dt>Name</dt>
<dd>Godzilla</dd>
<dt>Born</dt>
<dd>1952</dd>
</dl>

<aside>

Quill and a parchment

![Quill and a parchment](https://upload.wikimedia.org/wikipedia/commons/thumb/b/b9/%D7%A7%D7%9C%D7%A3%2C_%D7%A0%D7%95%D7%A6%D7%94_%D7%95%D7%93%D7%99%D7%95.jpg/326px-%D7%A7%D7%9C%D7%A3%2C_%D7%A0%D7%95%D7%A6%D7%94_%D7%95%D7%93%D7%99%D7%95.jpg)

</aside>

A quill is a writing tool made from a moulted flight feather (preferably a primary wing-feather) of a large bird. Quills were used for writing with ink before the invention of the dip pen, the metal-nibbed pen, the fountain pen, and, eventually, the ballpoint pen.

As with the earlier reed pen (and later dip pen), a quill has no internal ink reservoir and therefore needs to periodically be dipped into an inkwell during writing. The hand-cut goose quill is rarely used as a calligraphy tool anymore because many papers are now derived from wood pulp that would quickly wear a quill down. However it is still the tool of choice for a few scribes who have noted that quills provide an unmatched sharp stroke as well as greater flexibility than a steel pen.

To switch the keyboard layout, press <kbd>⌘ Super</kbd> + <kbd>Space</kbd>.

You know what? I'm gonna say some <mark>very important</mark> stuff.

<label><input type="checkbox" /> Checkbox</label>
<label><input class="switch big" type="checkbox" /> Switch</label>
<label><input type="radio" name="t" /> Radio</label>
<label for="color">Color:</label> <input id="color" type="color" value="#b57edc" />
<input type="range" max="100" value="33" />

<del>Text deleted</del> <ins>Text added</ins>

<progress></progress> <progress value="33" max="100"></progress>

Blah blah <q>Inline Quote</q> hmm.

You know, <span class="spoiler">Ametrines are very pretty.</span> I know, crazy.

<div class="buttons">
  <a href="#top">Go to Top</a>
  <a class="suggested external" href="https://example.org">Example</a>
</div>

<label><input type="checkbox" /> Checkbox</label>
<label><input class="switch" type="checkbox" /> Switch</label>

[^1]: Footnote

[^2]: [Footnote (link)](https://example.org)`;

// the sample document: what the editor opens on, and what the Demo button loads
function loadDemo(){
  demoMode = true;              // the demo's sample photo is offered again
  accentColor = null;
  while (attachments.length) URL.revokeObjectURL(attachments.pop().url);
  renderChips();
  src.value = DEMO;
  $('#fm-title').value = "Demo";
  $('#fm-desc').value = "This page is in fact not archived. It is only here to demonstrate the archival statement.";
  $('#fm-archive').value = "This page is in fact not archived. It is only here to demonstrate the archival statement.";
  $('#fm-trigger').value = "This page contains blackjack and hookers, and bad jokes such as this one.";
  $('#fm-disclaimer').value = "- All tricks in this page are performed by the lab boys, don't try this at home.\n- Don't expose yourself to 4000° kelvin.\n- Don't visit [aperturescience.com](https://www.aperturescience.com).";
  $('#fm-styles').value = "@/demo/demo.css";
  $('#fm-scripts').value = "@/demo/demo.js";
  $('#fm-tags').value = "Ametrine, Demo";
  $('#fm-slug').value = "index.md";
  $('#fm-date').value = localVal(new Date());
  $('#fm-upd').value = ""; $('#fm-upd-on').checked = false; $('#fm-upd-auto').checked = false;
  $('#updated-fields').classList.remove('on');
  $('#fm-toc').checked = true; $('#fm-backlinks').checked = true; $('#fm-audio-btn').checked = true;
  $('#fm-banner').value = ""; $('#fm-banner').removeAttribute('data-pending');
  undoStack.length = 0; redoStack.length = 0;
  // banner options + default sample photo (credited in the preview)
  syncBannerOptions();
  if (!$('#fm-banner').value) $('#fm-banner').value = "sample:banner.jpg";
  render();
  markSaved();                  // a freshly loaded document is not unsaved
}
// the editor opens on an empty document; the Demo button loads the sample
newDocument(true);
$('#btn-demo').onclick = () => {
  if (src.value.trim() && !confirm("Discard current document?")) return;
  loadDemo();
  say("Loaded the sample document");
};

src.addEventListener('input', scheduleRender);
