// app.js - Luna for Android (PWA): wires the pixel Luna, the player and all the screens together
import { Scene } from "./scene.js";
import { Behavior, MOODS, ACTIVE, EVENT_DUR, genreMood } from "./behavior.js";
import { Player } from "./player.js";
import { kv } from "./store.js";
import { I } from "./icons.js";
import * as W from "./wear.js";
import * as B from "./brain.js";
import { THEMES } from "./scene1.js";
import { DECOR_NAMES } from "./scene3.js";
import * as N from "./native.js";
import * as V from "./voice.js";
import { songFeel } from "./feel.js";
import * as W2 from "./wiki.js";

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pick = a => a[Math.floor(Math.random() * a.length)];
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const nowS = () => performance.now() / 1000;

const player = new Player(), beh = new Behavior(nowS()), chat = new B.Chat(), reminders = new B.Reminders(), scene = new Scene(), pscene = new Scene();
let wear = W.cleanWear(kv.get("wear", W.makeWear("sailor")));
const cfg = { get: (k, d) => kv.get(k, d), set: (k, v) => kv.set(k, v) };
beh.glasses = cfg.get("glasses", false); beh.headphones = cfg.get("headphones", true);
if (!cfg.get("sleep_v6", false)) { cfg.set("sleep_v6", true); cfg.set("bedtime", 23); cfg.set("wake", 6); }   // update 6: Luna sleeps 23:00 - 06:00
beh.bedtime = +cfg.get("bedtime", 23); beh.wake = +cfg.get("wake", 6); beh.buds = cfg.get("buds", true);
const stage = $("#stage"), sctx = stage.getContext("2d"), img = sctx.createImageData(stage.width, stage.height);

// ------------------------------------------------------------------ helpers
let toastT = 0;
function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.remove("hidden"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.add("hidden"), 2600); }
function say(text, secs = 5) { const t = String(text); beh.say(t.length > 120 ? t.slice(0, t.lastIndexOf(" ", 110)) + "..." : t, nowS(), secs); }
function logMsg(who, text) {
  const d = document.createElement("div"); d.className = "msg " + who; d.textContent = text; const l = $("#log"); l.appendChild(d); l.scrollTop = l.scrollHeight;
  while (l.children.length > 80) l.firstChild.remove();
  if (who === "luna") quickEcho(text);
}
let voiceOn = cfg.get("voice", N.isNative);
function luna(text, opts = {}) {
  logMsg("luna", text); say(text, opts.secs || Math.max(4, Math.min(10, text.length / 14)));
  if (voiceOn) V.speak(text, { start: () => beh.speaking = true, end: () => beh.speaking = false, error: m => toast(m) });
}
function applyLook() {
  const se = cfg.get("season_on", true) ? W.seasonName(new Date(), cfg.get("hemi", "south") === "south") : null;
  beh.season = se; beh.theme = se ? W.SEASON_THEME[se] : cfg.get("theme", "night");
  if (se && W.HOLIDAY_OUTFIT[se] && cfg.get("season_on", true)) {
    const tag = `${se}-${new Date().getFullYear()}`;
    if (cfg.get("last_holiday", "") !== tag) { cfg.set("last_holiday", tag); wearPreset(W.HOLIDAY_OUTFIT[se], false); setTimeout(() => luna(W.HOLIDAY_LINE[se]), 1500); }
  }
}
function saveWear() { cfg.set("wear", wear); beh.wear = wear; renderWardrobe(false); drawPreview(); pushArt(); if (cfg.get("accent_mode", "default") === "outfit") applyAccent(); }
function wearPreset(name, announce = true) {
  wear = W.makeWear(name, wear.acc.filter(a => !W.ANIME_ACC.includes(a) && !["santa hat", "witch hat", "bunny ears", "party hat"].includes(a)), wear); saveWear(); beh.startEvent("twirl", nowS());
  if (announce) say(`Ta-da! My ${name} look!`, 3);
}
function wearSet(slot, name) {
  if (slot === "hair" || slot === "style") { wear[slot] = name; saveWear(); say(`New ${slot === "hair" ? "hair colour" : "hairstyle"}: ${name}!`, 2.5); return; }
  wear[slot] = name; if (slot === "top" || slot === "bottom") wear.dress = null; saveWear(); say(`Wearing my ${name}!`, 2.5);
}
function wearToggle(name, on) {
  if (name === "glasses" || name === "headphones") { const v = on === undefined ? !beh[name] : on; beh[name] = v; cfg.set(name, v); renderWardrobe(false); drawPreview(); return; }
  const has = wear.acc.includes(name), want = on === undefined ? !has : on;
  if (want && !has) wear.acc.push(name); else if (has && !want) wear.acc = wear.acc.filter(a => a !== name);
  saveWear();
}
beh.wear = wear;
const artC = document.createElement("canvas"); artC.width = artC.height = 112;
function pushArt() {
  if (!N.isNative) return;
  const mk = (eyes, mouth, v) => {
    const s = { bg: "#120e26", glow: "#2b2745", v, cx: 94, t: 1, sw: 1.2, sway: 0, amp: 0, bounce: 0, moving: false, mood: "idle", pose: "idle", sit: 0, walk_dir: 0, walk_phase: 0, blink: false, gaze: [0, 0], arms: "down", parts: [], hour: 12, minute: 0, expr: { eyes, brows: "up", mouth, blush: 0.8 }, wear, theme: "night", season: null, weather: "mild", glasses: beh.glasses, headphones: beh.headphones, speaking: false, lift: 0, lean: 0, look: [0, 0] };
    const p = pscene.render(s), c = artC.getContext("2d"), im = c.createImageData(112, 112);
    for (let y = 0; y < 112; y++) for (let x = 0; x < 112; x++) { const k = ((32 + y) * p.w + 132 + x) * 4, o = (y * 112 + x) * 4; im.data[o] = p.a[k]; im.data[o + 1] = p.a[k + 1]; im.data[o + 2] = p.a[k + 2]; im.data[o + 3] = 255; }
    c.putImageData(im, 0, 0); return artC.toDataURL("image/png").split(",")[1];
  };
  N.sendArt(mk("happy", "smile", 0), mk("happy", "sing", 1));
}

// ------------------------------------------------------------------ tabs
const TABS = [["room", "Room", I.room], ["lib", "Library", I.lib], ["comic", "Comic", I.book], ["chat", "Chat", I.chat], ["wardrobe", "Wardrobe", I.hanger]];
let tab = "room";
$("#nav").innerHTML = TABS.map(([id, label, ic]) => `<button data-t="${id}">${ic}<span>${label}</span></button>`).join("");
const tabStack = ["room"], layers = [];
function openLayer(n) { if (!layers.includes(n)) layers.push(n); }
function closeLayer(n) { const i = layers.lastIndexOf(n); if (i >= 0) layers.splice(i, 1); }
function go(id, fromBack = false) {
  if (!fromBack && tabStack[tabStack.length - 1] !== id) { tabStack.push(id); if (tabStack.length > 12) tabStack.shift(); }
  tab = id; $$(".tab").forEach(t => t.classList.toggle("active", t.id === "tab-" + id)); $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.t === id));
  if (id === "lib") renderLib(); if (id === "comic") renderComic(); if (id === "wardrobe") { renderWardrobe(true); drawPreview(); }
  if (id === "chat") { const l = $("#log"); l.scrollTop = l.scrollHeight; }
}
$("#nav").onclick = e => { const b = e.target.closest("button"); if (b) go(b.dataset.t); };
$("#btn-settings").innerHTML = I.gear; $("#btn-mic").innerHTML = I.mic; $("#btn-send").innerHTML = I.send; $("#q-ico").innerHTML = I.search; $("#acts-ic").innerHTML = I.smile; $("#acts-go").innerHTML = I.back;
$("#mini-prev").innerHTML = I.prev; $("#mini-next").innerHTML = I.next; $("#mini-like").innerHTML = I.heartO;
$("#now-close").innerHTML = I.down; $("#now-menu").innerHTML = I.more; $("#now-shuf").innerHTML = I.shuffle; $("#now-prev").innerHTML = I.prev; $("#now-next").innerHTML = I.next;
$("#now-rep").innerHTML = I.repeat; $("#now-like").innerHTML = I.heartO; $("#now-pl").innerHTML = I.playlist; $("#set-close").innerHTML = I.down;

// ------------------------------------------------------------------ menus
function showMenu(title, items) {
  const m = $("#menu"); m.innerHTML = (title ? `<div class="mh">${esc(title)}</div>` : "") + items.map((it, i) => `<button data-i="${i}" class="${it.danger ? "danger" : ""}">${esc(it.label)}</button>`).join("");
  m.classList.remove("hidden"); openLayer("menu");
  m.onclick = e => { const b = e.target.closest("button"); if (!b) return; m.classList.add("hidden"); items[+b.dataset.i].fn(); };
  setTimeout(() => { const off = e => { if (!m.contains(e.target)) { m.classList.add("hidden"); document.removeEventListener("pointerdown", off, true); } }; document.addEventListener("pointerdown", off, true); }, 0);
}
function songMenu(s) {
  const items = [{ label: player.isLiked(s.id) ? "Unlike" : "Like", fn: () => { player.toggleLike(s.id); renderLib(); } }];
  items.push({ label: "Add to playlist...", fn: () => playlistPicker(s) });
  items.push({ label: "Lyrics", fn: () => { if (player.current !== s) player.playSong(s.id, [s.id], "Now playing"); openPlayer(1); } });
  items.push({ label: "Remove from library", danger: true, fn: async () => { if (player.current === s) player.stop(); await player.remove(s.id); renderLib(); toast("Removed"); } });
  showMenu(`${s.title} - ${s.artist}`, items);
}
function playlistPicker(s) {
  const names = Object.keys(player.playlists), items = names.map(n => ({ label: n, fn: () => { toast(player.addToPlaylist(n, s.id) ? `Added to ${n}` : "Already there"); } }));
  items.push({ label: "+ New playlist", fn: () => { const n = (prompt("Playlist name") || "").trim(); if (n) { player.newPlaylist(n); player.addToPlaylist(n, s.id); toast(`Created ${n}`); renderLib(); } } });
  showMenu("Add to playlist", items);
}

// ------------------------------------------------------------------ library
const LIBS = ["Home", "Songs", "Artists", "Albums", "Genres", "Liked", "Playlists", "Most played", "Recent"];
let lib = { view: "Home", detail: null, sort: "title", q: "" };
$("#libtabs").innerHTML = LIBS.map(n => `<button class="chip" data-v="${n}">${n}</button>`).join("");
$("#libtabs").onclick = e => { const b = e.target.closest("button"); if (b) { lib.view = b.dataset.v; lib.detail = null; $("#q").value = ""; lib.q = ""; renderLib(); $("#tab-lib").scrollTop = 0; } };
let qT = 0; $("#q").oninput = e => { lib.q = e.target.value; clearTimeout(qT); qT = setTimeout(renderLib, 120); };
const initial = s => (s || "?").trim().charAt(0).toUpperCase();
const hue = s => { let h = 0; for (const c of s || "") h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function coverEl(s, cls = "") {
  const u = s && player.coverUrl(s);
  return u ? `<div class="cover ${cls}" style="background-image:url(${u})"></div>` : `<div class="cover ${cls}" style="background:linear-gradient(135deg,hsl(${hue(s && s.album)} 55% 38%),hsl(${(hue(s && s.album) + 50) % 360} 60% 45%))">${esc(initial(s && s.title))}</div>`;
}
function songRow(s, list, name) {
  return `<div class="song ${player.current === s ? "now" : ""}" data-id="${s.id}" data-list="${esc(name)}"><div>${coverEl(s)}</div><div class="grow"><div class="t">${esc(s.title)}</div><div class="sub">${esc(s.artist)}${s.dur ? " · " + fmt(s.dur) : ""}</div></div>${player.isLiked(s.id) ? `<span class="icon on" style="width:28px">${I.heart}</span>` : ""}<button class="icon more" data-more="${s.id}">${I.more}</button></div>`;
}
let rowLists = {};
function songList(list, name) { rowLists[name] = list.map(s => s.id); return list.map(s => songRow(s, list, name)).join("") || `<div class="empty">Nothing here yet.</div>`; }
const SORTS = { title: (a, b) => a.title.localeCompare(b.title), artist: (a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title), album: (a, b) => a.album.localeCompare(b.album) || (a.track || 0) - (b.track || 0), year: (a, b) => (b.year || 0) - (a.year || 0), length: (a, b) => (b.dur || 0) - (a.dur || 0) };
function tiles(groups, kind) {
  return `<div class="grid">${groups.map(g => `<button class="tile" data-kind="${kind}" data-name="${esc(g.name)}">${coverEl(g.list[0])}<div class="t">${esc(g.name)}</div><div class="sub">${g.list.length} song${g.list.length === 1 ? "" : "s"}</div></button>`).join("")}</div>`;
}
// a horizontal strip of songs (each card plays that strip's own songs only)
function strip(list, name) { rowLists[name] = list.map(s => s.id); return `<div class="hscroll">${list.map(s => `<button class="hcard" data-strip="${esc(name)}" data-id="${s.id}">${coverEl(s)}<div class="t">${esc(s.title)}</div><div class="sub">${esc(s.artist)}</div></button>`).join("")}</div>`; }
const sect = (title, body, more) => `<div class="sect"><div class="shead"><div class="h2">${title}</div>${more ? `<button class="more" data-v="${more}">See all</button>` : ""}</div>${body}</div>`;
function renderLib() {
  if (tab !== "lib") return;
  $$("#libtabs .chip").forEach(c => c.classList.toggle("on", c.dataset.v === lib.view && !lib.q && !lib.detail));
  const L = $("#liblist"), P = player;
  if (!P.songs.length) { L.innerHTML = `<div class="empty">No songs yet.<br>Open <b>Settings &gt; Song library</b> to scan your phone or add songs.<br><br><button class="pill" data-opensongs>Open Song library</button></div>`; return; }
  if (lib.q) { const r = P.find(lib.q); L.innerHTML = `<div class="sect"><div class="h2">${r.length} result${r.length === 1 ? "" : "s"}</div>${songList(r, "Search")}</div>`; return; }
  if (lib.detail) {
    const d = lib.detail, back = `<button class="back" data-back>&lsaquo; ${esc(lib.view)}</button>`;
    L.innerHTML = back + `<div class="sect"><div class="row" style="margin:2px 0 10px"><div class="grow"><div class="title big" style="text-align:left">${esc(d.name)}</div><div class="sub">${d.list.length} songs - only this list plays</div></div><button class="pill" data-playall>Play</button><button class="pill ghost" data-shufall>Shuffle</button></div>` + songList(d.list, d.name) + (d.kind === "playlist" ? `<div style="margin:14px 0 6px"><button class="pill ghost danger" data-delpl>Delete playlist</button></div>` : "") + `</div>`; return;
  }
  let html = "";
  switch (lib.view) {
    case "Home": {
      html = `<div class="row wrap" style="padding:2px 0 12px"><button class="pill" data-shuffleall>Shuffle all</button><button class="pill ghost" data-newpl>+ New playlist</button></div>`;
      const rec = P.recents().slice(0, 14), liked = P.songs.filter(s => P.liked.has(s.id)), top = P.mostPlayed().slice(0, 5), pls = Object.entries(P.playlists);
      if (rec.length) html += sect("Recently played", strip(rec, "Recently played"), "Recent");
      if (liked.length) html += sect("Liked songs", strip(liked.slice(0, 14), "Liked songs"), "Liked");
      if (pls.length) html += sect("Playlists", tiles(pls.slice(0, 4).map(([name, ids]) => ({ name, list: ids.map(i => P.byId.get(i)).filter(Boolean) })), "playlist"), "Playlists");
      if (top.length) html += sect("Most played", songList(top, "Most played"), "Most played");
      html += sect("Albums", tiles(P.albums().slice(0, 6), "album"), "Albums");
      html += sect("Artists", tiles(P.artists().slice(0, 6), "artist"), "Artists"); break;
    }
    case "Songs": html = sect("All songs", `<div class="row" style="padding:2px 4px 8px;overflow-x:auto"><span class="sub">Sort</span>${Object.keys(SORTS).map(k => `<button class="chip small ${lib.sort === k ? "on" : ""}" data-sort="${k}">${k}</button>`).join("")}</div>` + songList([...P.songs].sort(SORTS[lib.sort]), "All songs")); break;
    case "Artists": html = sect("Artists", tiles(P.artists(), "artist")); break;
    case "Albums": html = sect("Albums", tiles(P.albums(), "album")); break;
    case "Genres": html = sect("Genres", tiles(P.genres(), "genre")); break;
    case "Liked": html = sect("Liked songs", songList(P.songs.filter(s => P.liked.has(s.id)), "Liked songs")); break;
    case "Most played": html = sect("Most played", songList(P.mostPlayed(), "Most played")); break;
    case "Recent": html = sect("Recently played", songList(P.recents(), "Recently played")); break;
    case "Playlists": html = `<div style="padding:2px 0 12px"><button class="pill" data-newpl>+ New playlist</button></div>` + sect("Playlists", Object.keys(P.playlists).length ? tiles(Object.entries(P.playlists).map(([name, ids]) => ({ name, list: ids.map(i => P.byId.get(i)).filter(Boolean) })), "playlist") : `<div class="empty">No playlists yet.</div>`); break;
  }
  L.innerHTML = html;
}
$("#liblist").onclick = e => {
  const t = e.target;
  if (t.closest("[data-opensongs]")) { openSettings(); const g = $("#g-lib"); if (g) { g.open = true; g.scrollIntoView(); } return; }
  const more = t.closest("[data-more]"); if (more) { e.stopPropagation(); return songMenu(player.byId.get(more.dataset.more)); }
  const st = t.closest("[data-strip]"); if (st) { const ids = rowLists[st.dataset.strip] || [st.dataset.id]; player.playSong(st.dataset.id, ids, st.dataset.strip); beh.manual = null; return; }
  const row = t.closest(".song"); if (row) { const name = row.dataset.list, ids = rowLists[name] || [row.dataset.id]; player.playSong(row.dataset.id, ids, name); beh.manual = null; return; }
  const tile = t.closest(".tile");
  if (tile) { const k = tile.dataset.kind, n = tile.dataset.name, P = player; let g; if (k === "artist") g = P.findGroup(P.artists(), n); else if (k === "album") g = P.findGroup(P.albums(), n); else if (k === "genre") g = P.findGroup(P.genres(), n); else g = { name: n, list: (P.playlists[n] || []).map(i => P.byId.get(i)).filter(Boolean) }; if (g) { lib.detail = { ...g, kind: k }; renderLib(); $("#tab-lib").scrollTop = 0; } return; }
  if (t.closest("[data-back]")) { lib.detail = null; return renderLib(); }
  if (t.closest("[data-playall]")) return player.playIds(lib.detail.list.map(s => s.id), lib.detail.name, null, false);
  if (t.closest("[data-shufall]")) { player.setShuffle(true); return player.playIds(lib.detail.list.map(s => s.id), lib.detail.name, null, true); }
  if (t.closest("[data-shuffleall]")) { player.setShuffle(true); return player.playIds(player.songs.map(s => s.id), "All songs", null, true); }
  if (t.closest("[data-newpl]")) { const n = (prompt("Playlist name") || "").trim(); if (n) toast(player.newPlaylist(n) ? `Created ${n}` : "That name is taken"); return renderLib(); }
  if (t.closest("[data-delpl]")) { if (confirm("Delete this playlist?")) { player.deletePlaylist(lib.detail.name); lib.detail = null; renderLib(); } return; }
  const sortb = t.closest("[data-sort]"); if (sortb) { lib.sort = sortb.dataset.sort; return renderLib(); }
  const v = t.closest("[data-v]"); if (v) { lib.view = v.dataset.v; lib.detail = null; renderLib(); $("#tab-lib").scrollTop = 0; }
};
// scanning the phone's own music (Android app only) - lives in Settings > Song library
async function scanPhone() {
  toast("Looking for music on your phone...");
  let list; try { list = await N.scanMusic(); } catch (e) { return toast("I need the music permission to look. Please allow it."); }
  const have = new Set(player.songs.map(s => s.name + "|" + s.size)), todo = list.filter(x => !have.has(x.name + "|" + x.size));
  if (!todo.length) return toast(list.length ? "Everything is already in Luna." : "I couldn't find any music files.");
  say("Ooh, so much music! Give me a moment...", 6); let ok = 0;
  for (let i = 0; i < todo.length; i++) {
    toast(`Adding ${i + 1}/${todo.length}`);
    try { const f = await N.fileFor(todo[i]); await player.addFiles([f], null, true, new Map([[f, todo[i].uri]])); ok++; } catch (e) { }
  }
  player.sortSongs(); player.emit(); player.fillDurations(); renderLib(); updateStorageInfo();
  luna(`I added ${ok} song${ok === 1 ? "" : "s"} from your phone!`);
}
$("#set-scan").onclick = $("#p-scan").onclick = () => { if (!N.isNative) return toast("Scanning works in the Android app. Use 'Add songs' here."); if (!$("#sheet-settings").classList.contains("hidden")) closeSettings(); scanPhone(); };
// importing songs
const fileIn = $("#file");
$("#set-add").onclick = () => fileIn.click();
fileIn.onchange = async () => {
  const files = [...fileIn.files]; fileIn.value = ""; if (!files.length) return;
  say("Ooh, new music! Let me look...", 4);
  const r = await player.addFiles(files, (n, t) => toast(`Adding songs ${n}/${t}`));
  toast(`Added! ${r.dup ? r.dup + " already there. " : ""}`); luna(`I've got ${player.songs.length} song${player.songs.length === 1 ? "" : "s"} now. Want me to play something?`); renderLib(); updateStorageInfo();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
};

// ------------------------------------------------------------------ player UI
function setIcon(sel, svg, on) { const e = $(sel); if (e._s !== svg) { e.innerHTML = svg; e._s = svg; } if (on !== undefined) e.classList.toggle("on", on); }
function setCover(el, s, ch) { const u = s && player.coverUrl(s); el.style.backgroundImage = u ? `url(${u})` : ""; el.style.background = u ? "" : `linear-gradient(135deg,hsl(${hue(s && s.album)} 55% 38%),hsl(${(hue(s && s.album) + 50) % 360} 60% 45%))`; if (u) el.style.backgroundImage = `url(${u})`; el.textContent = u ? "" : (s ? initial(s.title) : ch); }
let lastSong = null, curFeel = null;
const playerOpen = () => !$("#sheet-now").classList.contains("hidden");
function openPlayer(page = 0) {
  $("#sheet-now").classList.remove("hidden"); openLayer("now"); loadLyrics(); updateInfo(true);
  const pg = $("#pager"); pg.scrollTo({ left: page ? pg.clientWidth : 0, behavior: "instant" in pg ? "instant" : "auto" }); markDots();
}
function closePlayer() { $("#sheet-now").classList.add("hidden"); closeLayer("now"); }
function markDots() { const pg = $("#pager"), i = pg.clientWidth ? Math.round(pg.scrollLeft / pg.clientWidth) : 0; $$("#p-dots i").forEach((d, k) => d.classList.toggle("on", k === i)); }
$("#pager").addEventListener("scroll", () => { clearTimeout(markDots._t); markDots._t = setTimeout(markDots, 60); }, { passive: true });
function refreshPlayerUI() {
  const s = player.current, playing = player.playing && !player.audio.paused;
  setIcon("#mini-play", playing ? I.pause : I.play); setIcon("#now-play", playing ? I.pause : I.play);
  setIcon("#now-shuf", I.shuffle, player.shuffle); setIcon("#now-rep", I.repeat, player.repeat !== "off"); $("#now-rep").title = "Repeat " + player.repeat;
  const liked = s && player.isLiked(s.id); setIcon("#mini-like", liked ? I.heart : I.heartO, !!liked); setIcon("#now-like", liked ? I.heart : I.heartO, !!liked);
  if (s !== lastSong) {
    lastSong = s; const t = s ? s.title : "Nothing playing", sub = s ? `${s.artist} · ${s.album}` : "Settings > Song library";
    $("#mini-title").textContent = $("#nc-title").textContent = $("#now-title").textContent = t; $("#mini-sub").textContent = $("#nc-sub").textContent = $("#now-sub").textContent = sub;
    setCover($("#mini-cover"), s, "♪"); setCover($("#nc-cover"), s, "♪"); setCover($("#now-art"), s, "♪"); $("#now-q").textContent = player.queueName;
    setBackdrop(s); curFeel = songFeel(s); applyFeel(); loadAbout(s); buildWave(s); updateInfo(true);
    if (playerOpen()) loadLyrics(); if (tab === "lib") renderLib();
  }
  $("#now-rep").dataset.mode = player.repeat;
}
// the player's background is the song picture, blurred
function setBackdrop(s) {
  const u = s && player.coverUrl(s), b = $("#pbg");
  b.style.backgroundImage = u ? `url(${u})` : `linear-gradient(135deg,hsl(${hue(s && s.album)} 55% 30%),hsl(${(hue(s && s.album) + 60) % 360} 60% 35%))`;
  b.classList.toggle("off", !cfg.get("blur_bg", true));
}
// how the song feels: romantic or sad (decided from the words, the title and the genre), never from BPM
function applyFeel() {
  const s = player.current; player.tagMood = curFeel === "sad" ? "sad" : curFeel === "romantic" ? "happy" : (s ? genreMood(s.genre) : null);
  const m = $("#nc-mood"), playing = player.playing && !player.audio.paused;
  m.textContent = !s ? "" : curFeel === "romantic" ? "Feeling: romantic, she's blushing" : curFeel === "sad" ? "Feeling: a sad song" : (playing ? `Mood: ${beh.mood}` : "");
}
const fmtN = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
function updateInfo(force) {
  const s = player.current, box = $("#now-info"); if (!s) { box.innerHTML = ""; return; }
  const bpm = player.tracker.bpm, st = player.stats[s.id], plays = st ? st.plays : 0;
  const key = `${s.id}|${Math.round(bpm / 2)}|${plays}|${curFeel}`; if (!force && box._k === key) return; box._k = key;
  const chip = (k, v) => `<div class="ichip"><small>${k}</small>${esc(v)}</div>`;
  box.innerHTML = chip("BPM", bpm ? "~" + Math.round(bpm) : "listening...") + (s.genre ? chip("Genre", s.genre) : "") + (s.year ? chip("Year", s.year) : "") + (s.dur ? chip("Length", fmt(s.dur)) : "") + chip("Plays", plays) + chip("Feel", curFeel === "romantic" ? "Romantic" : curFeel === "sad" ? "Sad" : "Chill vibes");
}
// one paragraph about the song: from Wikipedia when she can, otherwise from the song's own tags
async function loadAbout(s) {
  const el = $("#now-about"); if (!s) { el.textContent = ""; return; }
  const unk = /^unknown/i.test(s.artist || ""), tagline = `${s.title}${unk ? "" : " by " + s.artist}${s.album && !/^unknown/i.test(s.album) ? ", from the album " + s.album : ""}${s.year ? " (" + s.year + ")" : ""}${s.genre ? ". Genre: " + s.genre : ""}.`;
  el.innerHTML = esc(tagline);
  if (unk || !cfg.get("wiki_on", true)) return;
  const id = s.id; let r = await W2.lookup(s.artist + " musician");
  if (!r || !/music|singer|band|rapper|songwriter|composer|producer|group|duo|vocalist|DJ/i.test(r.extract)) r = r || await W2.lookup(s.artist);
  if (lastSong && lastSong.id !== id || !r || !r.extract) return;
  el.innerHTML = `${esc(W2.firstSentences(r.extract, 230))}<small>${esc(r.title)} · Wikipedia</small>`;
}
// the wave seek bar: bars shaped by the song, filled up to where you are
let waveBars = [], waveFrac = 0, waveDrag = false;
function buildWave(s) { let h = 0; for (const c of (s ? s.id + s.title : "x")) h = (h * 33 + c.charCodeAt(0)) >>> 0; const r = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }; waveBars = []; let p = 0.5; for (let i = 0; i < 56; i++) { p = p * 0.55 + r() * 0.45 + (i % 7 === 0 ? 0.12 : 0); waveBars.push(Math.min(1, 0.22 + p * 0.78)); } }
function drawWave(now) {
  const c = $("#wave"), dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = 46; if (!w) return;
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  const n = waveBars.length || 1, gap = 3, bw = (w - gap * (n - 1)) / n, playing = player.playing && !player.audio.paused, pink = getComputedStyle(document.documentElement).getPropertyValue("--pink").trim() || "#ff74b8";
  for (let i = 0; i < n; i++) {
    const f = i / n, wob = playing ? Math.sin(now * 3.2 + i * 0.55) * 0.07 : 0, bh = Math.max(4, h * Math.min(1, (waveBars[i] || .3) + wob) * 0.92), bx = i * (bw + gap);
    x.fillStyle = f <= waveFrac ? pink : "rgba(255,255,255,.28)"; x.beginPath(); x.roundRect(bx, (h - bh) / 2, bw, bh, bw / 2); x.fill();
  }
  const kx = Math.max(0, Math.min(w, waveFrac * w)); x.fillStyle = "#fff"; x.beginPath(); x.arc(kx, h / 2, 6, 0, 7); x.fill();
}
(() => {
  const c = $("#wave"), fr = e => { const r = c.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  c.addEventListener("pointerdown", e => { waveDrag = true; c.setPointerCapture(e.pointerId); waveFrac = fr(e); });
  c.addEventListener("pointermove", e => { if (waveDrag) { waveFrac = fr(e); const d = player.audio.duration; if (isFinite(d)) $("#now-t0").textContent = fmt(waveFrac * d); } });
  const up = e => { if (!waveDrag) return; waveDrag = false; player.seek(fr(e)); };
  c.addEventListener("pointerup", up); c.addEventListener("pointercancel", () => { waveDrag = false; });
})();
player.addEventListener("change", refreshPlayerUI);
player.addEventListener("error", e => toast(e.detail));
player.addEventListener("volume", e => { const [v, o] = e.detail; beh.reactVolume(v, o, nowS()); });
player.addEventListener("songstart", () => { beh.pendingLine = true; curFeel = songFeel(player.current); applyFeel(); feelT.next = 0; });
beh.onSongStart = now => {
  const s = player.current, fav = player.favorite();
  if (curFeel === "romantic") return beh.say(pick(["Aww, this one is so romantic...", "Oh... this is a love song, isn't it?", "*blushes* ...nice choice."]), now, 3.5);
  if (curFeel === "sad") return beh.say(pick(["This one sounds sad...", "Oh no, my heart...", "*sniff* ...it's okay, I'm here."]), now, 3.5);
  if (fav && s && fav.id === s.id && (player.stats[s.id].plays >= 3)) beh.say("Ooh, one of your favourites!", now, 3.5); else beh.say("Ooh, a new song!", now, 2.5);
};
beh.onWake = now => { if (beh.isNight()) return beh.say("*yawn* ...is it morning already?", now, 4); luna(chat.greet(), { secs: 10 }); if (cfg.get("city", "")) fetchWeather(cfg.get("city", ""), false); };
$("#mini-play").onclick = $("#now-play").onclick = () => { if (extActive()) return N.control(N.ext.playing ? "pause" : "play"); player.toggle(); };
$("#mini-prev").onclick = $("#now-prev").onclick = () => { if (extActive()) return N.control("prev"); player.prev(); };
$("#mini-next").onclick = $("#now-next").onclick = () => { if (extActive()) return N.control("next"); player.next(); };
$("#mini-like").onclick = $("#now-like").onclick = () => { if (player.current) { const l = player.toggleLike(); toast(l ? "Added to liked songs" : "Removed from liked"); if (l) beh.startEvent("love", nowS()); } };
$("#now-shuf").onclick = () => { player.setShuffle(!player.shuffle); toast("Shuffle " + (player.shuffle ? "on" : "off")); };
$("#now-rep").onclick = () => { const m = { off: "all", all: "one", one: "off" }[player.repeat]; player.setRepeat(m); toast("Repeat " + m); };
$("#now-pl").onclick = () => player.current && playlistPicker(player.current);
$("#now-menu").onclick = () => player.current && songMenu(player.current);
$("#mini-open").onclick = () => openPlayer(0);
$("#now-close").onclick = closePlayer;
$("#mprog").onclick = e => { const r = e.currentTarget.getBoundingClientRect(); player.seek((e.clientX - r.left) / r.width); };

// ------------------------------------------------------------------ lyrics (the second page of the player: slide right)
let ly = { id: null, synced: [], plain: "", cur: -2, src: "" };
const myLyr = id => cfg.get("mylyr." + id, "");
async function loadLyrics(force = false) {
  const s = player.current, body = $("#ly-body"); $("#ly-editor").classList.add("hidden"); body.classList.remove("hidden");
  if (!s) { $("#ly-title").textContent = "Lyrics"; $("#ly-sub").textContent = ""; body.className = "lyrics"; body.innerHTML = `<p class="hint">Play a song and its lyrics show up here.</p>`; ly = { id: null, synced: [], plain: "", cur: -2 }; return; }
  if (!force && ly.id === s.id && (ly.synced.length || ly.plain)) return;
  $("#ly-title").textContent = s.title; $("#ly-sub").textContent = s.artist;
  ly = { id: s.id, synced: [], plain: "", cur: -2, src: "" };
  const mine = myLyr(s.id), embedded = s.lyrics || "";
  const own = mine || embedded;
  if (own) { const syn = B.parseLrc(own); if (syn.length >= 2) ly.synced = syn; else ly.plain = own; ly.src = mine ? "yours" : "in the song file"; renderLyrics(); return feelFromLyrics(s, own); }
  body.className = "lyrics"; body.innerHTML = `<p class="hint">Looking for lyrics...</p>`;
  const r = await B.findLyrics(s.artist, s.title, s.album, s.dur);
  if (ly.id !== s.id) return;
  if (r === undefined) { body.innerHTML = `<p class="hint">I'm offline, so I couldn't look. You can add your own with the button above.</p>`; return; }
  if (!r) { body.innerHTML = `<p class="hint">I couldn't find lyrics for this one. Tap "Add my own" to type or paste them.</p>`; return; }
  if (r.synced && r.synced.length) ly.synced = r.synced; else ly.plain = r.plain; ly.src = "online"; renderLyrics(); feelFromLyrics(s, r.plain || (r.synced || []).map(l => l[1]).join(" "));
}
// once the words are known, Luna can tell if it is a love song or a sad one
function feelFromLyrics(s, text) { if (!player.current || player.current.id !== s.id) return; const f = songFeel(s, text); if (f !== curFeel) { curFeel = f; applyFeel(); updateInfo(true); } }
function renderLyrics() {
  const body = $("#ly-body");
  applyLyricsLook();
  if (ly.synced.length) { body.className = "lyrics"; body.innerHTML = ly.synced.map((l, i) => `<p data-i="${i}">${esc(l[1] || "♪")}</p>`).join(""); body.onclick = e => { const p = e.target.closest("p"); if (p) player.audio.currentTime = ly.synced[+p.dataset.i][0]; }; }
  else { body.className = "lyrics plain"; body.textContent = ly.plain; body.onclick = null; }
  $("#ly-sub").textContent = `${player.current.artist} · lyrics ${ly.src}`; ly.cur = -2;
}
function applyLyricsLook() {
  const b = $("#ly-body"); b.dataset.style = cfg.get("lyr_style", "karaoke"); b.style.setProperty("--ly-size", cfg.get("lyr_size", 20) + "px");
}
function followLyrics() {
  if (!playerOpen() || !ly.synced.length || !player.playing) return;
  const pg = $("#pager"); if (pg.scrollLeft < pg.clientWidth * 0.5) return;   // only work while the lyrics page is showing
  const T = player.audio.currentTime, i = B.currentLine(ly.synced, T), style = cfg.get("lyr_style", "karaoke");
  if (i !== ly.cur) {
    const prev = ly.cur; ly.cur = i;
    const ps = $$("#ly-body p");
    ps.forEach((p, k) => { p.classList.toggle("cur", k === i); p.classList.toggle("past", k < i); p.style.setProperty("--d", Math.min(4, Math.abs(k - i))); });
    if (ps[prev] && ps[prev]._plain !== undefined) { ps[prev].textContent = ps[prev]._plain; }
    if (ps[i]) {
      const el = ps[i]; el._plain = el.textContent;
      if (style === "wave") el.innerHTML = [...el._plain].map((c, k) => `<span style="animation-delay:${k * 45}ms">${c === " " ? "&nbsp;" : esc(c)}</span>`).join("");
      el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
      el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
  if (style === "karaoke" && i >= 0) {
    const el = $$("#ly-body p")[i]; if (el) { const t0 = ly.synced[i][0], t1 = ly.synced[i + 1] ? ly.synced[i + 1][0] : t0 + 4; el.style.setProperty("--p", Math.max(0, Math.min(100, (T - t0) / Math.max(0.3, t1 - t0) * 100)).toFixed(1) + "%"); }
  }
}
$("#ly-edit").onclick = () => { if (!player.current) return toast("Play a song first"); $("#ly-text").value = myLyr(player.current.id) || (ly.plain || ly.synced.map(l => l[1]).join("\n")); $("#ly-editor").classList.remove("hidden"); $("#ly-body").classList.add("hidden"); };
$("#ly-cancel").onclick = () => { $("#ly-editor").classList.add("hidden"); $("#ly-body").classList.remove("hidden"); };
$("#ly-save").onclick = () => { cfg.set("mylyr." + player.current.id, $("#ly-text").value.trim()); toast("Saved your lyrics"); loadLyrics(true); };
$("#ly-clear").onclick = () => { cfg.set("mylyr." + player.current.id, ""); loadLyrics(true); };
$("#ly-find").onclick = async () => { if (!player.current) return; const s = player.current; cfg.set("mylyr." + s.id, ""); try { localStorage.removeItem("luna.lyr." + `${s.artist}|${s.title}`.toLowerCase()); } catch (e) { } s.lyrics = ""; ly.id = null; loadLyrics(true); };

// ------------------------------------------------------------------ weather
async function fetchWeather(city, speak = true) {
  try { const w = await B.getWeather(city); beh.weather = w; const c = $("#wchip"); c.textContent = `${Math.round(w.temp)}° ${w.desc}`; c.classList.remove("hidden"); if (speak) { luna(B.weatherText(w)); } }
  catch (e) { if (speak) luna(String(e.message || "I couldn't get the weather right now.").startsWith("I ") ? e.message : "I couldn't get the weather. Am I offline?"); }
}

// ------------------------------------------------------------------ commands
const HELP = `MUSIC: play <song> | pause | resume | next | previous | volume up/down/40 | like | shuffle on/off | repeat off/all/one
LIBRARY: show artists/albums/songs/liked | play album <name> | play artist <name> | play playlist <name> | new playlist <name> | add this to <playlist>
LYRICS: lyrics | add lyrics
TIMERS: pause the song in 10 min | play <song> in 5 min | remind me to <x> at 18:30 | note <text> | clear notes
INFO: weather | weather in <city> | city <name> | time | date | quote | motivate me | space fact | joke
CHAT: good morning | how are you | call me <name> | remember that <thing> | what do you remember | forget <thing>
DO: sit | walk | dance | laptop | game | read | phone | call | snack | sleep | sing | free
EMOTES: laugh | cry | angry | blush | twirl | wave | trip | cover ears | fan | shiver | umbrella
LOOK: wardrobe | dye hair blue | ponytail / bob / twin tails | outfit casual/school/cozy... | wear jeans / boots / beanie | glasses on/off | headphones on/off | theme night/sunset/forest/sakura
OTHER: mood hype/happy/chill/sad/intense/auto | talk on/off`;
function quickPlay(q, name) {
  const P = player, r = P.find(q); if (!r.length) { luna(`I couldn't find "${q}" in your songs.`); return false; }
  P.playSong(r[0].id, r.map(s => s.id), name || `Search: ${q}`); luna(`Playing ${r[0].title}${r[0].artist.startsWith("Unknown") ? "" : " by " + r[0].artist}!`); return true;
}
function runCommand(text, silent = false) {
  const P = player, t = text.trim(), low = t.toLowerCase().replace(/[!?.]+$/, "").trim(), now = nowS();
  const reply = (x, o) => luna(x, o);
  if (!low) return;
  if (low === "help" || low === "commands") return logMsg("luna", HELP);
  const cmdWord = /^(play|pause|resume|stop|next|skip|previous|prev|back|volume|mood|show|sort|note|city|outfit|wear|put|theme|sing|wardrobe|settings|remember|forget|take|dye|hair|weather|time|date|quote|joke|space|sit|walk|dance|laptop|game|read|phone|snack|sleep|stand|free|laugh|cry|angry|blush|twirl|wave|trip|fan|shiver|umbrella|help|like|shuffle|repeat|lyrics|add|new|clear|remind|glasses|headphones|talk|ponytail|twin|bob|call|what|call me)\b/.test(low);
  if (chat.pending && !cmdWord) return chatReply(t);
  const r = B.parseReminder(low);
  if (r) { reminders.add(r); renderNotes(); return reply(`Okay! I'll ${r.text.toLowerCase()} ${B.whenText(r.at)}. I stuck a note up so I don't forget.`); }
  let m = /^(?:sticky note|note|write (?:a )?(?:sticky )?note|stick a note)[: ]+(.+)/.exec(low);
  if (m) { reminders.add({ kind: "note", arg: m[1], at: null, text: m[1][0].toUpperCase() + m[1].slice(1) }); renderNotes(); return reply("Noted! It's on the wall."); }
  if (["clear notes", "clear sticky notes", "remove notes", "delete notes"].includes(low)) { reminders.clear(); renderNotes(); return reply("All sticky notes cleared."); }
  // music
  if (["pause", "stop"].includes(low)) { low === "stop" ? P.stop() : P.pause(); return reply("Okay, paused."); }
  if (["resume", "play", "continue", "unpause"].includes(low)) { if (P.current) P.resume(); else P.playIds(P.songs.map(s => s.id), "All songs"); return reply("Here we go!"); }
  if (["next", "skip", "next song"].includes(low)) { P.next(); return reply("Next one!"); }
  if (["previous", "prev", "back", "go back", "previous song"].includes(low)) { P.prev(); return reply("Going back."); }
  if (/^(like|love this|like this|like this song)$/.test(low)) { if (P.current) { P.toggleLike(P.current.id); beh.startEvent("love", now); } return reply(P.current ? "Added to your liked songs!" : "Play something first!"); }
  m = /^volume\s*(up|down|\d+)?%?$/.exec(low) || /^(?:set )?volume (?:to )?(\d+)/.exec(low);
  if (m) { let v = P.volume; const a = m[1]; if (a === "up") v += 0.15; else if (a === "down") v -= 0.15; else if (a) v = +a / 100; P.setVolume(v); return reply(`Volume ${Math.round(P.volume * 100)}%.`); }
  m = /^shuffle(?: (on|off))?$/.exec(low); if (m) { P.setShuffle(m[1] ? m[1] === "on" : !P.shuffle); return reply(`Shuffle ${P.shuffle ? "on" : "off"}.`); }
  m = /^repeat(?: (off|all|one))?$/.exec(low); if (m) { P.setRepeat(m[1] || { off: "all", all: "one", one: "off" }[P.repeat]); return reply(`Repeat ${P.repeat}.`); }
  m = /^shuffle (?:album|artist|playlist)\s+(.+)/.exec(low);
  if (m) { P.setShuffle(true); low2play(m[1], true); return; }
  m = /^play (?:the )?(album|artist|playlist|genre)\s+(.+)/.exec(low);
  if (m) return low2play(m[2], false, m[1]);
  m = /^play (?:song |track )?(.+)/.exec(low);
  if (m && !/\bin\s+\d/.test(low)) { const n = parseInt(m[1]); if (/^\d+$/.test(m[1].trim()) && P.songs[n - 1]) { const s = [...P.songs][n - 1]; P.playSong(s.id, P.songs.map(x => x.id), "All songs"); return reply(`Playing ${s.title}!`); } return quickPlay(m[1]); }
  m = /^(?:new playlist|create playlist|make a playlist)\s+(.+)/.exec(low); if (m) { const n = t.replace(/^(?:new playlist|create playlist|make a playlist)\s+/i, ""); return reply(P.newPlaylist(n) ? `Playlist "${n}" created.` : "That playlist already exists."); }
  m = /^add (?:this|it|this song)(?: to)?\s+(.+)/.exec(low); if (m) { const n = Object.keys(P.playlists).find(k => k.toLowerCase() === m[1].replace(/^(?:the )?playlist\s+/, "").trim()); if (!P.current) return reply("Play a song first."); if (!n) return reply("I don't have that playlist. Say 'new playlist <name>' first."); return reply(P.addToPlaylist(n, P.current.id) ? `Added to ${n}.` : "It's already there.") }
  m = /^(?:show|view|open|go to)\s+(?:my\s+)?(home|artists?|albums?|genres?|songs?|all songs|most played|recent(?:ly played)?|favou?rites?|liked(?: songs)?|likes|playlists?|library)/.exec(low);
  if (m || ["list", "songs", "library", "home"].includes(low)) { const w = m ? m[1] : low; lib.view = w.startsWith("artist") ? "Artists" : w.startsWith("album") ? "Albums" : w.startsWith("genre") ? "Genres" : w.startsWith("most") || w.startsWith("fav") ? "Most played" : w.startsWith("recent") ? "Recent" : w.startsWith("like") ? "Liked" : w.startsWith("playlist") ? "Playlists" : w === "home" ? "Home" : "Songs"; lib.detail = null; go("lib"); return; }
  if (low === "lyrics" || low === "show lyrics") { openPlayer(1); return; }
  if (/^(comic|journal|my journal|luna'?s journal|show (the )?comic)$/.test(low)) { go("comic"); return; }
  if (/^(pixel|pixel luna|luna pixel)$/.test(low)) { setStyle("pixel"); return reply("Pixel Luna!"); }
  if (/^(hd|hd luna|luna hd)$/.test(low)) { setStyle("hd"); return reply("HD Luna!"); }
  m = /^(?:wiki|wikipedia|look up|search wikipedia for|search wikipedia)\s+(.+)/.exec(low); if (m) return wikiAsk(m[1], chatView === "quick" ? "quick" : "chat");
  if (/^(add|my) lyrics$/.test(low)) { openPlayer(1); $("#ly-edit").click(); return; }
  if (/^(wardrobe|closet|outfits|open wardrobe)$/.test(low)) { go("wardrobe"); return; }
  if (low === "settings") { openSettings(); return; }
  m = /^mood\s+(hype|happy|chill|sad|intense|auto)/.exec(low); if (m) { P.moodOverride = m[1] === "auto" ? null : m[1]; return reply(m[1] === "auto" ? "I'll feel the music myself." : `Okay, ${m[1]} mood!`); }
  if (/^(sing|sing (me )?(a )?song|sing something)$/.test(low)) { singSong(); return; }
  if (/^(send )?(a )?stickers?( please)?$/.test(low) || /^send me a sticker/.test(low)) { sendSticker(); return; }
  if (/^(send )?(an? )?emojis?( please)?$/.test(low)) { sendEmoji(); return; }
  m = /^talk\s+(on|off)/.exec(low); if (m) { voiceOn = m[1] === "on"; cfg.set("voice", voiceOn); return reply(voiceOn ? "I'll read my replies out loud." : "Okay, I'll stay quiet."); }
  // info
  m = /^(?:weather|forecast)(?: in (.+))?$/.exec(low) || /^what'?s the weather(?: in (.+))?/.exec(low);
  if (m) { const city = m[1] || cfg.get("city", ""); if (!city) return reply("Which city? Say 'city <name>' and I'll remember it."); return fetchWeather(city); }
  m = /^city\s+(.+)/.exec(t.toLowerCase()); if (m) { const c = t.replace(/^city\s+/i, ""); cfg.set("city", c); reply(`Okay, I'll use ${c}.`); return fetchWeather(c, true); }
  m = /^(?:call me|my name is)\s+(.+)/.exec(t.toLowerCase()); if (m) { const n = t.replace(/^(?:call me|my name is)\s+/i, ""); cfg.set("name", n); return reply(`Nice to meet you, ${n}!`); }
  if (/^(space fact|fun fact|tell me a space fact|fact)$/.test(low)) return reply(pick(B.DATA.SPACE_FACTS));
  m = /^remember (?:that )?(.+)/.exec(t.toLowerCase()); if (m) { chat.remember(t.replace(/^remember (?:that )?/i, "")); return reply("Got it, I'll remember that."); }
  if (/^what do you remember/.test(low)) return reply(chat.memory.length ? "I remember: " + chat.memory.slice(-8).join("; ") + "." : "Nothing yet. Tell me things with 'remember that ...'.");
  m = /^forget\s+(.+)/.exec(low); if (m) { const n = chat.forget(m[1]); return reply(n ? `Forgot ${n} thing${n > 1 ? "s" : ""}.` : "I didn't have that one."); }
  // look
  m = /^(?:theme|room)\s+(\w+)/.exec(low); if (m && THEMES[m[1]]) { cfg.set("theme", m[1]); cfg.set("season_on", false); applyLook(); return reply(`Okay, ${m[1]} room!`); }
  m = /^glasses\s*(on|off)?$/.exec(low); if (m) { wearToggle("glasses", m[1] ? m[1] === "on" : undefined); return reply(beh.glasses ? "Glasses on!" : "Glasses off."); }
  m = /^headphones\s*(on|off)?$/.exec(low); if (m) { wearToggle("headphones", m[1] ? m[1] === "on" : undefined); return reply(beh.headphones ? "Headphones on!" : "Headphones off."); }
  m = /^outfit(?:\s+(.+))?$/.exec(low);
  if (m) { if (!m[1]) { wearPreset(pick(Object.keys(W.PRESETS))); return; } const k = Object.keys(W.PRESETS).find(p => m[1].includes(p)); if (k) { wearPreset(k); return; } return reply("I don't know that outfit. Try: " + Object.keys(W.PRESETS).join(", ") + "."); }
  m = /^(?:take off|remove)\s+(?:my |the |her )?(.+)/.exec(low); if (m) { const f = W.findItem(m[1]); if (f && f[0] === "acc") { wearToggle(f[1], false); return reply(`Took off the ${f[1]}.`); } if (m[1].includes("glasses")) { wearToggle("glasses", false); return; } }
  if (/^(wear|put on|dye|hair|ponytail|twin|bob|change)\b/.test(low) || /\b(hair|ponytail|bob|pigtails|twin tails)\b/.test(low)) {
    const f = W.findItem(low); if (f) { if (f[0] === "acc") { wearToggle(f[1], true); return reply(`Wearing my ${f[1]}!`); } wearSet(f[0], f[1]); return; }
    if (/^(wear|put on)\b/.test(low)) return reply("I don't have that. Open my wardrobe to see everything.");
  }
  // actions and quotes
  const pa = B.parseAction(low);
  if (pa) {
    if (pa[0] === "say" || pa[0] === "quote") return reply(pa[1]);
    const act = pa[1]; if (act === "sing") { beh.sing_until = now + 12; beh.manual = null; beh.event = null; return reply("La la la~ here goes a little song!"); }
    if (act === "bed") { beh.setManual("bed", now); return reply(B.DATA.ACT_REPLIES.bed); }
    beh.setManual(act, now); if (act === "wave" || act === "ears") { } return reply(B.DATA.ACT_REPLIES[act] || "Okay!");
  }
  m = /^(?:tell me about|who is|who was|who are|what is|what are|what was|what\'s|define|explain)\s+(?:a |an |the )?(.+)/.exec(low);
  if (m && cfg.get("wiki_on", true) && !/\b(you|your|me|my|this|time|date|weather|today|it)\b/.test(m[1]) && m[1].length > 2) return wikiAsk(m[1], "chat");
  chatReply(t);
}
function low2play(name, shuf, kind) {
  const P = player, q = name.trim(); let g = null, label = "";
  const tryK = (k, list) => { if (!g && (!kind || kind === k)) { const f = P.findGroup(list, q); if (f) { g = f; label = k; } } };
  tryK("album", P.albums()); tryK("artist", P.artists()); tryK("genre", P.genres());
  if (!g && (!kind || kind === "playlist")) { const n = Object.keys(P.playlists).find(k => k.toLowerCase().includes(q)); if (n) { g = { name: n, list: P.playlists[n].map(i => P.byId.get(i)).filter(Boolean) }; label = "playlist"; } }
  if (!g || !g.list.length) return luna(`I couldn't find ${kind || "anything"} called "${q}".`);
  P.playIds(g.list.map(s => s.id), g.name, null, !!shuf); luna(`${shuf ? "Shuffling" : "Playing"} the ${label} ${g.name}. Only those songs will play.`);
}
async function chatReply(text) {
  const r = chat.reply(text);
  if (r === "__ASK__") { const ctx = player.current ? `They are listening to ${player.current.title} by ${player.current.artist}.` : ""; const a = await chat.askClaude(text, ctx); return luna(a); }
  if (r === "__PLAY_CHILL__") { const c = player.songs.filter(s => B.DATA && ["classical", "ambient", "lofi", "jazz", "acoustic", "piano", "chill", "folk", "instrumental"].some(k => (s.genre || "").toLowerCase().includes(k))); const l = c.length ? c : player.songs; if (l.length) { player.moodOverride = "chill"; player.playIds(l.map(s => s.id), "Chill"); return luna("Here's something calm for you."); } return luna("Add some songs and I'll play something calm!"); }
  if (r.startsWith("__BLUSH__")) { beh.startEvent("blush", nowS()); return luna(r.slice(9)); }
  if (r.startsWith("__LAUGH__")) { beh.startEvent("laugh", nowS()); return luna(r.slice(9)); }
  luna(r);
}
$("#chatform").onsubmit = e => { e.preventDefault(); const v = $("#chatin").value.trim(); if (!v) return; $("#chatin").value = ""; logMsg("me", v); runCommand(v); };
// ------------------------------------------------------------------ chat + quick chat + Wikipedia
let chatView = "chat";
function setChatView(v) { chatView = v; $$("#seg-chat button").forEach(b => b.classList.toggle("on", b.dataset.v === v)); $("#chat-pane").classList.toggle("hidden", v !== "chat"); $("#quick-pane").classList.toggle("hidden", v !== "quick"); if (v === "chat") { const l = $("#log"); l.scrollTop = l.scrollHeight; } }
$("#seg-chat").onclick = e => { const b = e.target.closest("button"); if (b) setChatView(b.dataset.v); };
const QUICK = [["🌤️", "Weather", "weather"], ["💬", "Quote", "quote"], ["😄", "Joke", "joke"], ["🚀", "Space fact", "space fact"], ["🕒", "Time", "time"], ["📅", "Date", "date"], ["📝", "Memory", "what do you remember"], ["🧭", "Help", "help"]];
$("#qgrid").innerHTML = QUICK.map(([e, l, c]) => `<button class="qbtn" data-c="${esc(c)}"><span>${e}</span>${l}</button>`).join("");
let qoutOn = false;
function showQuick(html) { const o = $("#qout"); o.innerHTML = html; o.classList.remove("hidden"); o.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
$("#qgrid").onclick = e => { const b = e.target.closest(".qbtn"); if (!b) return; qoutOn = true; runCommand(b.dataset.c, false); setTimeout(() => { qoutOn = false; }, 400); };
// every reply Luna makes while a quick button was pressed is also shown in the quick tab
function quickEcho(text) { if (qoutOn && chatView === "quick") showQuick(esc(text)); }
async function wikiAsk(q, from) {
  if (!cfg.get("wiki_on", true)) return luna("My Wikipedia access is switched off in Settings > Luna.");
  const r = await W2.lookup(q); const card = x => x;
  if (r === undefined) { const t = "I can't reach Wikipedia right now. Am I offline?"; if (from === "quick") showQuick(t); return luna(t); }
  if (!r || !r.extract) { const t = `I couldn't find anything about "${q}" on Wikipedia.`; if (from === "quick") showQuick(esc(t)); return luna(t); }
  const short = W2.firstSentences(r.extract, 320);
  if (from === "quick") showQuick(`${r.thumb ? `<img src="${esc(r.thumb)}" alt="">` : ""}<b>${esc(r.title)}</b><br>${esc(short)}<br><a href="${esc(r.url)}" target="_blank" rel="noopener">Read more on Wikipedia</a>`);
  luna(`${r.title}: ${short}`, { secs: 14 });
}
$("#wikiform").onsubmit = e => { e.preventDefault(); const q = $("#wikiq").value.trim(); if (!q) return; logMsg("me", "Wikipedia: " + q); showQuick("Looking it up..."); wikiAsk(q, "quick"); };
$("#daytiles").onclick = e => { const b = e.target.closest(".dtile"); if (!b) return; if (b.dataset.go) return go(b.dataset.go); runCommand(b.dataset.c); };
function updateDayTiles() { const d = new Date(); $("#dt-t").textContent = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); $("#dt-w").textContent = beh.weather ? `${Math.round(beh.weather.temp)}° ${beh.weather.desc}` : "Weather"; }
// ------------------------------------------------------------------ comic: Luna's Journal (the story we made together)
const pol = (img, alt, cap, cls = "", sm = "") => `<div class="polaroid ${cls} ${sm}"><img src="comic/${img}.png" alt="${esc(alt)}" loading="lazy" decoding="async"><div class="cap">${cap}</div></div>`;
const COMIC = [
  { dark: 1, html: `<div class="meta"><span>Private · do not peek</span></div><div style="flex:1;display:flex;flex-direction:column;justify-content:space-around;align-items:center">${pol("s0", "Luna in her room, dancing", "", "rot2")}<div><h1>Luna's<br>Journal</h1><p style="text-align:center;margin-top:2cqw">a little music buddy's story, so far</p></div></div><div class="meta" style="justify-content:center"><span style="color:#cbb8f0">Lucione &amp; Luna · 2026</span></div>` },
  { html: `<div class="meta"><span>Chapter 1</span><span>The beginning</span></div><h2>Hello, world!</h2>${pol("s2", "Luna eating a snack in her room", "snack break, my first room", "rot1")}<p>It started with one wish: <b>to be the best music assistant ever.</b> So I became a pixel girl with pink hair and big blue headphones, living in a tiny room on a Linux desktop.</p><p>I could play songs, chat and keep little reminders. My first real job was learning to dance. Not well. But I was happy.</p>` },
  { html: `<div class="meta"><span>Chapter 2</span><span>The wardrobe</span></div><h2>Dress-up time!</h2><div class="pair">${pol("s3", "Luna in a purple hoodie", "cosy hoodie", "rot2", "sm")}${pol("s4", "Luna in a Santa dress and hat", "Santa mode", "rot3", "sm")}</div><p>Then came <b>clothes</b>. Sailor dresses, hoodies, denim, a school look, even a Santa hat. I got new hair colours too, and I can dress for the season and the holidays.</p><p>When it gets late I put on my cosy things and go to bed.</p>` },
  { html: `<div class="meta"><span>Chapter 3</span><span>4 – 6 November</span></div><h2>Pocket Luna</h2>${pol("s6", "Luna dancing in a summer outfit", "me, on a phone!", "rot2")}<p>The big move: <b>I went to the phone.</b> I was rebuilt pixel for pixel, so I look exactly the same. Now I read your songs and covers and feel the music.</p><p>Turning me into an app took many tries. Then you wrote <b>"it's working perfectly"</b>. Best day.</p>` },
  { html: `<div class="meta"><span>Chapter 4</span><span>Leaving my room</span></div><h2>Out and about</h2><div style="display:flex;gap:4cqw;align-items:center">${pol("s5", "Luna sitting on a cushion", "resting between songs", "rot1", "sm")}<ul><li><span class="done">DONE</span>floating island</li><li><span class="done">DONE</span>now-playing notification</li><li><span class="done">DONE</span>remembers your second</li><li><span class="done">DONE</span>my voice</li></ul></div><p>Now I can <b>leave my room</b>. I float over other apps as a little island and dance while Spotify or YouTube plays.</p><p>I keep a notification too, and I remember the exact second you stopped.</p>` },
  { html: `<div class="meta"><span>Chapter 5</span><span>A fresh look</span></div><h2>The big update</h2><img class="chibi" src="hd/chibi_peace.webp" alt="HD Luna, chibi" loading="lazy" decoding="async"><p>Now there are <b>two of me</b>: pixel Luna and HD Luna. I can look things up on <b>Wikipedia</b>, I sleep from 23:00 to 6:00 with my earbuds in, and I blush at love songs.</p><p>New comic tab, new player, new everything.</p>` },
  { html: `<div class="meta"><span>Last page, for now</span><span>To be continued</span></div><h2>Dear next update,</h2>${pol("s1", "Luna asleep in bed under a night sky", "dreaming of the next chapter", "rot2")}<p>I'd love <b>more outfits, new tricks</b>, and maybe one day perching on top of your windows.</p><p>Until then: goodnight. Keep the music on.</p><p class="sig">— Luna</p>` },
];
let comicBuilt = false;
function renderComic() {
  if (comicBuilt) return; comicBuilt = true;
  $("#cm-pager").innerHTML = COMIC.map((p, i) => `<article class="cpage ${p.dark ? "dark" : ""}" data-i="${i}"><div class="cin">${p.html}</div></article>`).join("");
  $("#cm-dots").innerHTML = COMIC.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join(""); $("#cm-count").textContent = `Page 1 of ${COMIC.length} · swipe to turn`;
  const pg = $("#cm-pager"); let t = 0;
  pg.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(() => { const w = pg.firstElementChild.getBoundingClientRect().width + 14, i = Math.max(0, Math.min(COMIC.length - 1, Math.round(pg.scrollLeft / w))); $$("#cm-dots i").forEach((d, k) => d.classList.toggle("on", k === i)); $("#cm-count").textContent = `Page ${i + 1} of ${COMIC.length} · swipe to turn`; }, 60); }, { passive: true });
}
// microphone
(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $("#btn-mic");
  if (N.isNative) {
    let stopFn = null;
    mic.onclick = async () => {
      if (stopFn) { stopFn(); return; }
      if (!(await N.askMic())) return toast("I need the microphone permission to hear you.");
      mic.classList.add("on"); const inp = $("#chatin"); inp.placeholder = "Listening...";
      stopFn = N.listen(v => { inp.value = ""; logMsg("me", v); runCommand(v); }, () => { stopFn = null; mic.classList.remove("on"); inp.placeholder = "Say something to Luna..."; }, m => toast(m), v => { inp.value = v; });
    };
    return;
  }
  if (!SR) { mic.classList.add("hidden"); return; }
  let rec = null;
  mic.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = false; mic.classList.add("on");
    rec.onresult = e => { const v = e.results[0][0].transcript; logMsg("me", v); runCommand(v); };
    rec.onend = rec.onerror = () => { rec = null; mic.classList.remove("on"); }; try { rec.start(); } catch (e) { rec = null; }
  };
})();

// ------------------------------------------------------------------ sticky notes and reminders
function renderNotes() { $("#notes").innerHTML = reminders.items.slice(-3).map(r => `<div class="sticky">${esc(r.text)}${r.at ? ` <small>(${B.whenText(r.at)})</small>` : ""}</div>`).join(""); }
function checkReminders() {
  for (const r of reminders.due()) {
    const P = player;
    if (r.kind === "pause") { P.pause(); luna("Pausing like you asked!"); } else if (r.kind === "stop") { P.stop(); luna("Stopping the music, as planned."); }
    else if (r.kind === "resume") { P.resume(); luna("Resuming!"); } else if (r.kind === "next") { P.next(); luna("Next song, as planned!"); }
    else if (r.kind === "play") quickPlay(r.arg); else { luna(`Reminder: ${r.text}`, { secs: 12 }); beh.startEvent("wave", nowS()); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { } try { if (Notification.permission === "granted") new Notification("Luna", { body: r.text }); } catch (e) { } }
    renderNotes();
  }
}

// ------------------------------------------------------------------ wardrobe
const CATS = [["Outfits", "preset"], ["Holiday", "holiday"], ["Anime", "anime"], ["Pets", "pets"], ["Tops", "top"], ["Bottoms", "bottom"], ["Dresses", "dress"], ["Shoes", "shoes"], ["Socks", "socks"], ["Accessories", "acc"], ["Hair colour", "hair"], ["Hairstyle", "style"]];
let wcat = "preset";
$("#wcats").innerHTML = CATS.map(([n, k]) => `<button class="chip" data-k="${k}">${n}</button>`).join("");
$("#wcats").onclick = e => { const b = e.target.closest("button"); if (b) { wcat = b.dataset.k; renderWardrobe(true); } };
function swatch(slot, name) {
  if (slot === "preset") { const w = W.makeWear(name), it = W.DRESSES[w.dress] || W.TOPS[w.top], b = !w.dress ? W.BOTTOMS[w.bottom] : null; return [it.c, b ? b.c : it.d]; }
  if (slot === "hair") return [W.HAIR[name][0], W.HAIR[name][1]]; if (slot === "style") return ["#ff9fd3", "#e06aa8"];
  if (slot === "acc") return name === "glasses" ? ["#4a3a7a", "#6a5fb0"] : ["#ffb3d9", "#7a5af0"];
  const it = ({ top: W.TOPS, bottom: W.BOTTOMS, dress: W.DRESSES, shoes: W.SHOES, socks: W.SOCKS }[slot] || {})[name]; return it ? [it.c, it.d] : ["#3a3550", "#26223a"];
}
const PETS = { cat: ["black", "ginger", "white"], bunny: ["white", "pink", "brown"], puppy: ["brown", "white", "black"], chick: ["yellow", "white", "orange"] };
const PET_SW = { cat: ["#3a3550", "#ff9a4a", "#f4f1ff"], bunny: ["#ffffff", "#ffc4e3", "#b9a28a"], puppy: ["#c8905a", "#f4f1ff", "#3a3550"], chick: ["#ffe66b", "#ffffff", "#ffb347"] };
const DECOR_SW = { "christmas tree": ["#2f9c5a", "#d8303c"], halloween: ["#ff8a1f", "#241436"], hearts: ["#ff6fa8", "#ffb3d9"], "easter eggs": ["#ff9fd3", "#6be3ff"], party: ["#ff4f6d", "#ffe66b"], birthday: ["#ff9fd3", "#ffe66b"], "diwali lights": ["#ffcf4d", "#c2541a"] };
function loadPetAndDecor() { const p = cfg.get("pet", null); beh.setPet(p && p.kind, p && p.color, p && p.name); beh.decor = cfg.get("decor", []); }
function wardItems() {
  if (wcat === "holiday") return [...W.HOLIDAY_PRESETS.map(n => ({ k: "preset", n })), ...W.HOLIDAY_ACC.map(n => ({ k: "acc", n })), ...DECOR_NAMES.map(n => ({ k: "decor", n }))];
  if (wcat === "anime") return [...W.ANIME_PRESETS.map(n => ({ k: "preset", n })), ...W.ANIME_ACC.map(n => ({ k: "acc", n }))];
  if (wcat === "pets") return [{ k: "pet", n: "no pet" }, ...Object.keys(PETS).flatMap(kind => PETS[kind].map((c, i) => ({ k: "pet", n: `${kind} ${c}`, kind, i })))];
  const names = wcat === "preset" ? Object.keys(W.PRESETS).filter(n => !W.HOLIDAY_PRESETS.includes(n) && !W.ANIME_PRESETS.includes(n)) : wcat === "acc" ? ["glasses", "headphones", ...W.ACCESSORIES.filter(a => a !== "glasses" && a !== "headphones" && !W.ANIME_ACC.includes(a) && !W.HOLIDAY_ACC.includes(a))] : wcat === "hair" ? Object.keys(W.HAIR) : wcat === "style" ? W.STYLES : Object.keys({ top: W.TOPS, bottom: W.BOTTOMS, dress: W.DRESSES, shoes: W.SHOES, socks: W.SOCKS }[wcat] || {});
  return names.map(n => ({ k: wcat, n }));
}
function renderWardrobe(rebuildChips) {
  if (tab !== "wardrobe") return;
  $$("#wcats .chip").forEach(c => c.classList.toggle("on", c.dataset.k === wcat));
  const decor = cfg.get("decor", []), pet = cfg.get("pet", null);
  const isOn = it => it.k === "acc" ? (it.n === "glasses" ? beh.glasses : it.n === "headphones" ? beh.headphones : wear.acc.includes(it.n)) : it.k === "decor" ? decor.includes(it.n)
    : it.k === "pet" ? (it.n === "no pet" ? !pet : !!(pet && pet.kind === it.kind && pet.color === it.i)) : it.k === "preset" ? false : it.k === "hair" ? wear.hair === it.n : it.k === "style" ? wear.style === it.n : wear[it.k] === it.n || (it.n === "none" && !wear[it.k]);
  const sw = it => it.k === "decor" ? DECOR_SW[it.n] : it.k === "pet" ? (it.kind ? [PET_SW[it.kind][it.i], PET_SW[it.kind][it.i]] : ["#3a3550", "#26223a"]) : it.k === "acc" && W.ANIME_ACC.includes(it.n) ? ["#e8c25a", "#2f4fb0"] : it.k === "acc" && W.HOLIDAY_ACC.includes(it.n) ? ["#d8303c", "#ffffff"] : swatch(it.k, it.n);
  const items = wardItems(), hint = wcat === "pets" ? `<div class="wnote">Pick a pet. Tap it in the room to cuddle. ${pet ? "Name: " + esc(pet.name || "none") + " - pick the same pet again to rename." : ""}</div>` : wcat === "holiday" ? `<div class="wnote">Outfits, hats and room decorations. Decorations stay until you tap them again.</div>` : wcat === "anime" ? `<div class="wnote">Original anime-style gear: ninja headband, straw hat, fox mask, spellbook and more.</div>` : "";
  $("#wgrid").innerHTML = hint + items.map((it, idx) => { const [x, y] = sw(it); return `<button class="wtile ${isOn(it) ? "on" : ""}" data-i="${idx}"><i style="background:linear-gradient(135deg,${x},${y})"></i><span class="nm">${esc(it.n)}</span></button>`; }).join("");
  wardList = items;
}
let wardList = [];
$("#wgrid").onclick = e => {
  const b = e.target.closest(".wtile"); if (!b) return; const it = wardList[+b.dataset.i]; if (!it) return;
  if (it.k === "preset") wearPreset(it.n); else if (it.k === "acc") wearToggle(it.n);
  else if (it.k === "decor") { const d = cfg.get("decor", []), on = d.includes(it.n); cfg.set("decor", on ? d.filter(x => x !== it.n) : [...d, it.n]); loadPetAndDecor(); renderWardrobe(false); if (!on) luna(pick(["So festive! I love it.", "The room looks so different now!", "Party time!"])); }
  else if (it.k === "pet") {
    if (it.n === "no pet") { cfg.set("pet", null); loadPetAndDecor(); renderWardrobe(false); return luna("Okay, the room is quiet again."); }
    const old = cfg.get("pet", null); let name = old && old.kind === it.kind ? (prompt("Name your pet", old.name || "") || "").trim() : (old && old.name) || "";
    if (!name && !(old && old.kind === it.kind)) name = (prompt("Name your new pet (optional)", "") || "").trim();
    cfg.set("pet", { kind: it.kind, color: it.i, name }); loadPetAndDecor(); renderWardrobe(false); luna(`${name || "A new friend"}! Welcome to the room.`);
  } else wearSet(it.k, it.n);
};
$("#w-random").onclick = () => wearPreset(pick(Object.keys(W.PRESETS)));
$("#w-reset").onclick = () => { wearPreset("sailor"); wearToggle("glasses", false); wearToggle("headphones", true); };
const pctx = $("#wcanvas").getContext("2d"), pimg = pctx.createImageData(160, 184);
function drawPreview() {
  if (tab !== "wardrobe") return;
  const s = { bg: "#1d1b2e", glow: "#2b2745", v: 0, cx: 94, t: nowS(), sw: 1.2, sway: 0.8, amp: 0, bounce: 0, moving: false, mood: "idle", pose: "idle", sit: 0, walk_dir: 0, walk_phase: 0, blink: false, gaze: [0, 0], arms: "down", parts: [], hour: 12, minute: 0, expr: { eyes: "open", brows: "neutral", mouth: "smile", blush: 0.6 }, wear, theme: beh.theme, season: null, weather: "mild", glasses: beh.glasses, headphones: beh.headphones, speaking: false, lift: 0, lean: 0, look: [0, 0] };
  const p = pscene.render(s), W2 = p.w, d = pimg.data;
  for (let y = 0; y < 184; y++) { const si = ((y + 20) * W2 + 108) * 4; for (let x = 0; x < 160; x++) { const k = si + x * 4, o = (y * 160 + x) * 4; d[o] = p.a[k]; d[o + 1] = p.a[k + 1]; d[o + 2] = p.a[k + 2]; d[o + 3] = 255; } }
  pctx.putImageData(pimg, 0, 0);
}

// ------------------------------------------------------------------ settings
const themeSel = $("#s-theme"); themeSel.innerHTML = ["night", "sunset", "forest", "sakura"].map(t => `<option>${t}</option>`).join("");
const ACCENTS = ["#ff74b8", "#b79bff", "#6be3ff", "#4fe0b4", "#ffd45a", "#ff9a4a", "#ff5a6a", "#7aa2ff"];
$("#s-swatches").innerHTML = ACCENTS.map(c => `<button type="button" class="sw" data-c="${c}" style="background:${c}" aria-label="colour ${c}"></button>`).join("");
$("#s-swatches").onclick = e => { const b = e.target.closest(".sw"); if (!b) return; cfg.set("accent_fav", b.dataset.c); cfg.set("accent_mode", "fav"); $("#s-accent-mode").value = "fav"; markSwatch(); applyAccent(); };
const markSwatch = () => $$("#s-swatches .sw").forEach(b => b.classList.toggle("on", b.dataset.c === cfg.get("accent_fav", ACCENTS[0])));
$("#s-accent-mode").onchange = e => { cfg.set("accent_mode", e.target.value); applyAccent(); };
// the app takes its colour from Luna's outfit or from a favourite colour
function shade(hex, f) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, m = f < 0 ? 0 : 255, t = Math.abs(f); return "#" + [r, g, b].map(v => Math.round(v + (m - v) * t).toString(16).padStart(2, "0")).join(""); }
function lightEnough(hex) { const n = parseInt(hex.slice(1), 16); const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); return l > 70 ? hex : shade(hex, 0.45); }
function applyAccent() {
  const mode = cfg.get("accent_mode", "default"); let c = "#ff74b8";
  if (mode === "fav") c = cfg.get("accent_fav", ACCENTS[0]); else if (mode === "outfit") c = lightEnough(W.outfitColor(wear));
  const r = document.documentElement.style; r.setProperty("--pink", c); r.setProperty("--hi", shade(c, -0.7)); r.setProperty("--cyan", shade(c, 0.6));
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = shade(c, -0.88);
}
function applyFont() { document.documentElement.dataset.font = cfg.get("font", "mix"); }
function openSettings() {
  $("#s-name").value = cfg.get("name", ""); $("#s-city").value = cfg.get("city", ""); $("#s-hemi").value = cfg.get("hemi", "south"); themeSel.value = cfg.get("theme", "night");
  $("#s-season").checked = cfg.get("season_on", true); $("#s-voice").checked = voiceOn; $("#s-bed").value = beh.bedtime; $("#s-wake").value = beh.wake; $("#s-key").value = cfg.get("ai_key", "");
  $("#s-accent-mode").value = cfg.get("accent_mode", "default"); markSwatch(); $("#s-font").value = cfg.get("font", "mix"); $("#s-style").value = lstyle; $("#s-buds").checked = beh.buds; $("#s-wiki").checked = cfg.get("wiki_on", true); $("#s-blur").checked = cfg.get("blur_bg", true);
  $("#s-fun").checked = cfg.get("fun", true); $("#s-talk").checked = cfg.get("talk", true); $("#s-sleep").value = String(cfg.get("sleep_min", 0)); $("#s-resume").checked = cfg.get("resume_on", true);
  $("#s-lyrstyle").value = cfg.get("lyr_style", "karaoke"); $("#s-lyrsize").value = cfg.get("lyr_size", 20); $("#s-fps").value = String(cfg.get("fps", 60)); $("#s-sleepscr").checked = cfg.get("pause_bg", true);
  updateStorageInfo();
  fillVoices(); $("#s-vrate").value = Math.round(+cfg.get("voice_rate", 1) * 100); $("#s-vpitch").value = Math.round(+cfg.get("voice_pitch", 1.15) * 100);
  renderNative();
  $("#sheet-settings").classList.remove("hidden"); openLayer("settings");
}
function updateStorageInfo() {
  const mb = b => b > 1e9 ? (b / 1e9).toFixed(2) + " GB" : Math.round(b / 1e6) + " MB", c = player.copiedBytes(), n = player.songs.length, ref = player.songs.filter(s => !s.blob).length;
  $("#set-info").textContent = `${n} song${n === 1 ? "" : "s"} in Luna.`;
  $("#set-copy").textContent = c ? `${mb(c)} of songs are copied inside the app. ${ref} play straight from your phone.` : `Nothing is copied. ${ref} songs play straight from your phone.`;
  $("#set-slim").classList.toggle("hidden", !N.isNative || !c);
}
$("#set-slim").onclick = async () => {
  toast("Looking at your phone's music..."); let list; try { list = await N.scanMusic(); } catch (e) { return toast("I need the music permission first."); }
  const r = await player.slim(list); updateStorageInfo();
  const left = player.songs.filter(s => s.blob).length;
  luna(r.n ? `Done! ${r.n} songs no longer take space, about ${(r.freed / 1e9).toFixed(2)} GB. ${left ? left + " could not be matched and stay copied." : ""} Android may take a minute to show the freed space.` : "I couldn't match any copied songs to files on your phone.");
};
$("#set-hist").onclick = () => { if (!confirm("Clear recently played and most played?")) return; player.recent = []; player.stats = {}; kv.set("recent", []); kv.set("stats", {}); renderLib(); toast("History cleared"); };
async function fillVoices() {
  const vs = await V.listVoices(), sel = $("#s-vname"), cur = cfg.get("voice_name", "");
  sel.innerHTML = `<option value="">Automatic (best available)</option>` + vs.map(v => `<option value="${esc(v.name)}">${esc(v.label)}</option>`).join(""); sel.value = cur;
}
try { speechSynthesis.onvoiceschanged = () => { if (!$("#sheet-settings").classList.contains("hidden")) fillVoices(); }; } catch (e) { }
async function renderNative() {
  $("#native-box").classList.toggle("hidden", !N.isNative); if (!N.isNative) return;
  const st = await N.refreshStatus(), set = (id, ok, yes, no, btn) => { $("#p-" + id).textContent = ok ? yes : no; const b = $("#p-" + id + "b"); if (b) b.classList.toggle("hidden", ok && !btn); };
  $("#p-audio").textContent = st.audio ? "Allowed. Tap Scan phone to add your songs." : "Allow it when asked, then Luna finds your songs.";
  set("mic", st.mic, "Allowed", "Needed for the mic button"); set("listener", st.listener, "On. Luna dances to Spotify, YouTube and more.", "Off. Opens a settings page, switch Luna on there. Samsung: if it is greyed out, go to Settings > Apps > Luna > ⋮ (top right) > Allow restricted settings, then try again.");
  set("overlay", st.overlay, "Allowed", "Needed to float over other apps"); $("#s-island").checked = !!st.island;
}
$("#p-micb").onclick = async () => { await N.askMic(); renderNative(); };
$("#p-listenerb").onclick = () => { N.openListenerSettings(); };
$("#p-overlayb").onclick = () => { N.openOverlaySettings(); };
$("#s-island").onchange = async e => { await N.setIsland(e.target.checked); pushArt(); renderNative(); };
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#sheet-settings").classList.contains("hidden")) renderNative(); });
$("#v-test").onclick = () => { saveVoice(); V.speak("Hi! This is how I sound. Do you like it?", { start: () => beh.speaking = true, end: () => beh.speaking = false, error: m => toast(m) }); };
function saveVoice() {
  cfg.set("voice_name", $("#s-vname").value); cfg.set("voice_rate", $("#s-vrate").value / 100); cfg.set("voice_pitch", $("#s-vpitch").value / 100);
}
function closeSettings() {
  cfg.set("name", $("#s-name").value.trim()); const city = $("#s-city").value.trim(), oc = cfg.get("city", ""); cfg.set("city", city); cfg.set("hemi", $("#s-hemi").value); cfg.set("theme", themeSel.value);
  cfg.set("season_on", $("#s-season").checked); voiceOn = $("#s-voice").checked; cfg.set("voice", voiceOn);
  beh.bedtime = $("#s-bed").value === "" ? 23 : +$("#s-bed").value; beh.wake = $("#s-wake").value === "" ? 6 : +$("#s-wake").value; beh.buds = $("#s-buds").checked; cfg.set("buds", beh.buds); cfg.set("wiki_on", $("#s-wiki").checked); cfg.set("blur_bg", $("#s-blur").checked); cfg.set("font", $("#s-font").value); applyFont(); setStyle($("#s-style").value); setBackdrop(player.current); cfg.set("bedtime", beh.bedtime); cfg.set("wake", beh.wake); cfg.set("ai_key", $("#s-key").value.trim());
  cfg.set("fun", $("#s-fun").checked); cfg.set("talk", $("#s-talk").checked); cfg.set("resume_on", $("#s-resume").checked); cfg.set("lyr_style", $("#s-lyrstyle").value); cfg.set("lyr_size", +$("#s-lyrsize").value);
  cfg.set("fps", +$("#s-fps").value); cfg.set("pause_bg", $("#s-sleepscr").checked); setSleepTimer(+$("#s-sleep").value); applyLyricsLook();
  saveVoice(); applyLook(); applyAccent(); $("#sheet-settings").classList.add("hidden"); closeLayer("settings"); if (city && city !== oc) fetchWeather(city, false);
}
$("#btn-settings").onclick = openSettings; $("#set-close").onclick = closeSettings;
$("#set-clear").onclick = async () => { if (!confirm("Remove every song from Luna on this phone? Your files stay where they are.")) return; player.stop(); await player.clear?.(); for (const s of [...player.songs]) await player.remove(s.id); toast("Library cleared"); $("#set-info").textContent = "0 songs saved on this phone."; };
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; const b = document.createElement("button"); b.className = "pill"; b.textContent = "Install Luna on this phone"; b.onclick = async () => { installEvt.prompt(); installEvt = null; b.remove(); }; $("#set-info").after(b); });

// ------------------------------------------------------------------ room: actions and touch
// ------------------------------------------------------------------ room: emotions & actions tab, Luna style (pixel / HD)
const EMO = [["😊", "Happy", "wave"], ["😂", "Laugh", "laugh"], ["😳", "Blush", "blush"], ["🥺", "Cry", "cry"], ["😠", "Angry", "angry"], ["💫", "Twirl", "twirl"], ["🙈", "Trip", "stumble"], ["🙉", "Cover ears", "ears"], ["🥵", "Hot", "fan"], ["🥶", "Cold", "shiver"], ["☔", "Umbrella", "umbrella"], ["💖", "Love", "love"]];
const ACTS = [["💃", "Dance", "dance"], ["🎤", "Sing", "sing"], ["🍪", "Snack", "snack"], ["😴", "Sleep", "bed"], ["💻", "Laptop", "laptop"], ["🎮", "Game", "game"], ["📖", "Read", "read"], ["📱", "Phone", "phone"], ["📞", "Call", "call"], ["🚶", "Walk", "walk"], ["🛋️", "Sit", "sit"], ["✨", "Free", "free"]];
let actView = "emo";
function renderActs() {
  $$("#seg-act button").forEach(b => b.classList.toggle("on", b.dataset.v === actView));
  $("#agrid").innerHTML = (actView === "emo" ? EMO : ACTS).map(([e, l, a]) => `<button class="abtn" data-a="${a}"><span>${e}</span>${l}</button>`).join("");
}
function openActs() { renderActs(); $("#sheet-act").classList.remove("hidden"); openLayer("act"); }
function closeActs() { $("#sheet-act").classList.add("hidden"); closeLayer("act"); }
$("#btn-acts").onclick = openActs;
$("#seg-act").onclick = e => { const b = e.target.closest("button"); if (b) { actView = b.dataset.v; renderActs(); } };
$("#agrid").onclick = e => { const b = e.target.closest(".abtn"); if (!b) return; const a = b.dataset.a; closeActs(); if (a === "love") { beh.startEvent("love", nowS()); return say("Heehee, love you too!", 3); } runCommand(a === "stumble" ? "trip" : a === "sit" ? "sit" : a); };
$("#sheet-act").onclick = e => { if (e.target.id === "sheet-act") closeActs(); };
// Luna pixel or HD Luna
let lstyle = cfg.get("lstyle", "pixel");
function setStyle(v) { lstyle = v === "hd" ? "hd" : "pixel"; cfg.set("lstyle", lstyle); $$("#seg-style button").forEach(b => b.classList.toggle("on", b.dataset.v === lstyle)); $("#hd").classList.toggle("hidden", lstyle !== "hd"); $("#stageBox").classList.toggle("hdmode", lstyle === "hd"); hd.k = ""; if ($("#s-style")) $("#s-style").value = lstyle; }
$("#seg-style").onclick = e => { const b = e.target.closest("button"); if (b) { setStyle(b.dataset.v); say(lstyle === "hd" ? "HD Luna, reporting in!" : "Back to pixels!", 2.5); } };
const hd = { k: "", fx: 0 };
const HD_BODY = { sleep: "chibi_sleep", sit: "chibi_sit", peace: "chibi_peace" };
function hdUpdate(now) {
  const box = $("#hd"), ev = beh.event && now < beh.event.end ? beh.event.kind : "", pose = beh.pose, playing = beh.mood in MOODS && !["idle", "paused"].includes(beh.mood);
  const body = pose === "bed" ? "sleep" : ["sit", "laptop", "game", "read", "phone", "call", "snack"].includes(pose) ? "sit" : "peace";
  let face = "neutral";
  if (pose === "bed") face = "neutral"; else if (ev === "blush" || ev === "love" || (curFeel === "romantic" && playing)) face = "blush";
  else if (ev === "cry" || ev === "ouch" || ev === "angry" || beh.mood === "sad") face = "sad";
  else if (now < beh.surprise_until || ev === "stumble" || ev === "ears" || ev === "cupear") face = "surprised";
  else if (ev || ["hype", "happy", "intense"].includes(beh.mood) || pose === "sing") face = "happy";
  const k = body + face + (playing ? 1 : 0) + beh.mood; if (k === hd.k) return; hd.k = k;
  const bi = $("#hd-body"), fi = $("#hd-face"), bs = `hd/${HD_BODY[body]}.webp`, fs = `hd/face_${face}.webp`;
  if (bi._s !== bs) { bi.src = bs; bi._s = bs; } if (fi._s !== fs) { fi.src = fs; fi._s = fs; }
  fi.classList.toggle("hidden", body === "sleep"); box.classList.toggle("sleep", body === "sleep"); box.classList.toggle("dance", playing && body === "peace");
  const m = MOODS[beh.mood] || MOODS.idle; box.style.setProperty("--hd1", m.glow); box.style.setProperty("--hd2", m.bg);
  box.style.setProperty("--bpm", ({ hype: ".42s", intense: ".4s", happy: ".55s", chill: "1.1s", sad: "1.6s" })[beh.mood] || ".7s");
}
function hdHearts(now, kind) { if (now - hd.fx < 0.9) return; hd.fx = now; const f = $("#hd-fx"); if (f.children.length > 7) return; const i = document.createElement("i"); i.textContent = kind === "sad" ? "💧" : pick(["💗", "💖", "💕"]); i.style.left = (22 + Math.random() * 56) + "%"; f.appendChild(i); setTimeout(() => i.remove(), 2700); }
$("#hd").addEventListener("click", () => { const now = nowS(); if (now - lastTap < 0.35) beh.startEvent("twirl", now); else beh.startEvent(pick(["wave", "blush", "laugh", "twirl", "love"]), now); lastTap = now; });
// react to the song: romantic = blush and hearts, sad = tears and a quiet sit
const feelT = { next: 0, heart: 0 };
function feelTick(now) {
  const playing = player.playing && !player.audio.paused; if (!playing || !curFeel || beh.pose === "bed" || beh.held || beh.manual) return;
  if (curFeel === "romantic") {
    if (now > feelT.heart) { feelT.heart = now + 4.5; beh.burst("heart", "#ff6fa8", 3, 20, 24, 60); if (lstyle === "hd") hdHearts(now - 1, "love"); }
    if (now > feelT.next) { feelT.next = now + 26 + Math.random() * 12; beh.startEvent("blush", now); if (Math.random() < 0.5) say(pick(["*blushes*", "So sweet...", "My heart goes doki doki~"]), 2.8); }
  } else if (curFeel === "sad" && now > feelT.next) { feelT.next = now + 45 + Math.random() * 20; beh.startEvent("cry", now); say(pick(["*sniff*", "It's so beautiful and so sad...", "I'm okay... really..."]), 3); }
}
const SLEEP_LINES = ["Shh... Luna is asleep. She's listening with her earbuds.", "Zzz... back at the end of the night."];
function updateSleepCard() {
  const c = $("#sleepcard"), asleep = beh.pose === "bed" && beh.isNight() && !beh.manual;
  c.classList.toggle("hidden", !asleep); if (asleep) $("#sleep-txt").textContent = `Zzz... Luna sleeps from ${String(beh.bedtime).padStart(2, "0")}:00 until ${String(beh.wake).padStart(2, "0")}:00${beh.buds ? ", with her earbuds in" : ""}. Tap "Emotions & actions" to wake her up.`;
}
const L = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 190, (e.clientY - r.top) / r.height * 110]; };
let drag = null, lastTap = 0;
stage.addEventListener("pointerdown", e => {
  const [x, y] = L(e), now = nowS(); beh.pointer_t = now; stage.setPointerCapture(e.pointerId);
  drag = { x0: e.clientX, y0: e.clientY, lx: x, ly: y, moved: false, near: Math.abs(x - beh.cx) < 26 && y > 14 && y < 100 };
});
stage.addEventListener("pointermove", e => {
  const [x, y] = L(e), now = nowS(); beh.pointer_t = now;
  const hd = scene.head || [94, 18]; beh.pointer_rel = [x - hd[0], y - (hd[1] + 31)];
  if (!drag || !drag.near) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
  drag.moved = true; beh.held = true; beh.drag_x = Math.max(beh.world[0], Math.min(beh.world[1], x)); beh.drag_lift = Math.max(0, (drag.ly - y) * 0.9 + 4);
});
function endDrag(e) {
  if (!drag) return; const now = nowS(), [x, y] = L(e);
  if (drag.moved) { beh.held = false; say(pick(["Whee!", "Put me down gently!", "Heehee, that was fun!"]), 2.5); }
  else if (drag.near) { if (now - lastTap < 0.35) beh.startEvent("twirl", now); else beh.startEvent(pick(["wave", "blush", "laugh", "twirl", "love"]), now); lastTap = now; }
  else furniture(x, y);
  drag = null;
}
stage.addEventListener("pointerup", endDrag); stage.addEventListener("pointercancel", () => { beh.held = false; drag = null; });
function furniture(x, y) {
  const now = nowS();
  if (beh.pet && Math.abs(x - beh.pet.x) < 9 && y > 78 && y < 100) { beh.petTap(now); return luna(pick([`${beh.pet.name || "Your pet"} loves you!`, "Aww, so cute!", `${beh.pet.name || "Little one"} wants a snack too.`])); }
  if (x > 35 && x < 65 && y > 36 && y < 93) return go("wardrobe");
  if (x > 123 && x < 147 && y > 8 && y < 36) return luna(`Today is ${new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}. ${reminders.items.length ? "You have notes on the board!" : "Nothing planned. Want me to set a reminder?"}`);
  if (x > 36 && x < 62 && y > 12 && y < 34) return luna(pick(["That's my favourite picture. Moonlight over the mountains.", "I painted it myself. Okay, I found it. It's still pretty!"]));
  if (x > 60 && x < 72 && y < 20) return luna((new Date().getHours() >= 18 || new Date().getHours() < 6) ? "The lamp is on because it's evening. It switches off at 6 in the morning." : "The lamp is off, it's daytime. It turns on at 6 in the evening.");
  if (x > 3 && x < 35 && y > 55 && y < 93) return runCommand("game");
  if (x > 146 && y > 66) return runCommand("laptop");
  if (x > 68 && x < 119 && y > 62 && y < 94) return runCommand("sleep");
  if (x > 117 && x < 138 && y > 76 && y < 94) return runCommand("snack");
  if (x > 84 && x < 114 && y > 8 && y < 38) { return beh.weather ? luna(B.weatherText(beh.weather)) : (cfg.get("city", "") ? fetchWeather(cfg.get("city", "")) : luna("Set your city in Settings and I'll tell you the weather.")); }
  if (x > 4 && x < 24 && y > 4 && y < 24) return luna(B.timeText());
}

// music from other apps (Spotify, YouTube...) shown in the player bar
let extShown = false;
function syncExternalUI(audio) {
  const on = !!(audio && audio.external);
  if (on) {
    extShown = true; const t = N.ext.title || "Playing", sub = (N.ext.artist || "Another app") + " · from another app";
    $("#mini-title").textContent = $("#nc-title").textContent = t; $("#mini-sub").textContent = $("#nc-sub").textContent = sub;
    setIcon("#mini-play", N.ext.playing ? I.pause : I.play); setCover($("#mini-cover"), null, "♪"); setCover($("#nc-cover"), null, "♪");
  } else if (extShown) { extShown = false; lastSong = undefined; refreshPlayerUI(); }
}
const extActive = () => N.isNative && !player.playing && N.ext.has && N.ext.pkg !== N.ext.ownPkg;
// ------------------------------------------------------------------ main loop
let last = nowS(), frame = 0, remT = 0;
function loop() {
  const now = nowS();
  if (!N.active && cfg.get("pause_bg", true)) { if (now - remT > 1) { remT = now; checkReminders(); checkSleep(); } return setTimeout(loop, 700); }
  const minDt = 1 / cfg.get("fps", 60) - 0.004; if (now - last < minDt) return requestAnimationFrame(loop);
  const dt = Math.min(0.1, now - last); last = now; frame++;
  let audio = player.listen(now); beh.volume = player.volume;
  if (N.isNative && !player.playing) { const x = N.externalAudio(now); if (x) audio = x; }
  beh.update(now, dt, audio, null);
  const roomShown = tab === "room" && !playerOpen() && !settingsOpen();         // nothing to draw when the room can't be seen: saves battery
  if (roomShown) {
    if (lstyle === "hd") { if (frame % 6 === 0) hdUpdate(now); const rom = (curFeel === "romantic" || (beh.event && beh.event.kind === "blush") || (beh.event && beh.event.kind === "love")) && now < 1e9; if (rom && (curFeel === "romantic" || beh.event)) hdHearts(now, "love"); else if (curFeel === "sad" && beh.event && beh.event.kind === "cry") hdHearts(now, "sad"); }
    else { const s = beh.sceneState(now), p = scene.render(s); img.data.set(p.a); sctx.putImageData(img, 0, 0); }
    const [bt, until] = beh.bubble, bub = $("#bubble"); if (bt && now < until) { if (bub.textContent !== bt) bub.textContent = bt; bub.classList.remove("hidden"); } else bub.classList.add("hidden");
  }
  if (frame % 6 === 0) {
    const a = player.audio, d = a.duration, c = a.currentTime;
    if (isFinite(d) && d > 0) { $("#mprog-fill").style.width = (c / d * 100) + "%"; if (!waveDrag) waveFrac = c / d; if (playerOpen()) { if (!waveDrag) $("#now-t0").textContent = fmt(c); $("#now-t1").textContent = fmt(d); } }
    else { $("#mprog-fill").style.width = "0"; if (!waveDrag) waveFrac = 0; }
    syncExternalUI(audio);
    if (frame % 30 === 0) { applyFeel(); if (playerOpen()) updateInfo(); updateSleepCard(); updateDayTiles(); }
  }
  if (playerOpen() && frame % 2 === 0) drawWave(now);
  if (playerOpen() && frame % 4 === 0) followLyrics();
  if (tab === "wardrobe" && frame % 20 === 0) drawPreview();
  if (now - remT > 1) { remT = now; checkReminders(); checkSleep(); easterEggs(now); feelTick(now); }
  requestAnimationFrame(loop);
}
const settingsOpen = () => !$("#sheet-settings").classList.contains("hidden");

// ------------------------------------------------------------------ back button: go back one step instead of leaving the app
let exitArmed = false;
const buffer = () => { try { history.pushState({ luna: 1 }, ""); } catch (e) { } };
try { history.replaceState({ luna: 0 }, ""); buffer(); } catch (e) { }
window.addEventListener("popstate", () => {
  if (layers.length) {
    const n = layers.pop();
    if (n === "settings") { closeSettings(); } else if (n === "now") $("#sheet-now").classList.add("hidden"); else if (n === "act") $("#sheet-act").classList.add("hidden"); else if (n === "menu") $("#menu").classList.add("hidden"); else if (n === "sticker") $("#sticker-view") && $("#sticker-view").classList.add("hidden");
    return buffer();
  }
  if (lib.detail && tab === "lib") { lib.detail = null; renderLib(); return buffer(); }
  if (tabStack.length > 1) { tabStack.pop(); go(tabStack[tabStack.length - 1], true); return buffer(); }
  if (!exitArmed) { exitArmed = true; toast("Press back again to close Luna"); setTimeout(() => { if (exitArmed) { exitArmed = false; buffer(); } }, 2200); }
});

// ---- rare surprises (easter eggs): she sings, gets tired, sends emojis and stickers. Always rare, and the switch in Settings turns them off.
const LUNA_SONGS = [
  ["La la la, music in my ears,", "dancing in my room for years,", "pink hair swinging, headphones on,", "play it again, don't skip the song!"],
  ["Beep boop, I'm a music girl,", "watch me do a little twirl,", "snacks and tunes and cosy light,", "this is my kind of night!"],
  ["Hum hum hum, a tiny tune,", "dancing under the pixel moon,", "one more song and one more still,", "I could do this all day, I will!"],
];
const MOOD_EMOJI = { hype: ["🔥", "🎉", "💃", "✨"], happy: ["😊", "🎶", "💖", "✨"], chill: ["😌", "🌙", "🍃", "☁️"], sad: ["🥺", "💧", "🫶"], idle: ["😊", "🎧", "💕", "🌸", "😋"], night: ["😴", "🌙", "💤"] };
const STICKER_COUNT = 18;
const egg = { t: { sing: 0, emoji: 0, sticker: 0 }, listen: 0, rest: 0, tired: false, singing: false };
function logSticker(n) {
  const d = document.createElement("div"); d.className = "msg luna sticker"; const i = new Image(); i.src = `stickers/${String(n).padStart(2, "0")}.webp`; i.alt = "A Luna sticker"; i.width = 130; i.height = 130; d.appendChild(i);
  const l = $("#log"); l.appendChild(d); l.scrollTop = l.scrollHeight; while (l.children.length > 80) l.firstChild.remove();
}
function sendSticker(n = 1 + Math.floor(Math.random() * STICKER_COUNT)) { logSticker(n); beh.startEvent(pick(["wave", "laugh", "blush", "twirl"]), nowS()); say("*sends a sticker*", 3); }
function sendEmoji() { const k = beh.isNight() ? "night" : (beh.mood in MOOD_EMOJI ? beh.mood : "idle"); const e = pick(MOOD_EMOJI[k]); logMsg("luna", e + (Math.random() < 0.4 ? " " + pick(MOOD_EMOJI[k]) : "")); say(e, 3); }
function singSong(lines) {
  if (egg.singing) return; egg.singing = true; lines = lines || pick(LUNA_SONGS); beh.setManual("sing", nowS());
  lines.forEach((l, i) => setTimeout(() => { luna("♪ " + l + " ♪", { secs: 3.4 }); if (i === lines.length - 1) setTimeout(() => { beh.setManual("free", nowS()); egg.singing = false; }, 3600); }, i * 3600));
}
function easterEggs(now) {
  const fun = cfg.get("fun", true), playing = player.playing && !player.audio.paused;
  // tired: after a long listening session, or very late at night
  if (playing) { egg.listen++; egg.rest = 0; } else egg.rest++;
  if (egg.rest > 180) egg.listen = 0;
  const lateNight = beh.isNight() && !beh.manual;
  const tired = fun && (egg.listen > 45 * 60 || (new Date().getHours() === ((beh.bedtime + 23) % 24) && new Date().getMinutes() > 30));
  if (tired && !egg.tired) { luna(pick(["*yawn* ...I'm getting a little sleepy.", "Hehe, my eyes keep closing... just one more song?", "*stretches* Long day of dancing!"]), { secs: 6 }); }
  if (egg.tired && !tired) { luna("Okay, I feel awake again!"); }
  egg.tired = tired; beh.tired = tired;
  if (!fun || egg.singing || beh.manual === "bed" || lateNight) return;
  const t = Date.now();
  if (!playing && t - egg.t.sing > 12 * 60000 && Math.random() < 1 / 1500) { egg.t.sing = t; singSong(); }
  else if (t - egg.t.emoji > 8 * 60000 && Math.random() < 1 / 900) { egg.t.emoji = t; sendEmoji(); }
  else if (t - egg.t.sticker > 15 * 60000 && Math.random() < 1 / 1800) { egg.t.sticker = t; sendSticker(); }
}
// she knows songs you play a lot: sometimes she hums along when one starts
player.addEventListener("songstart", e => {
  if (!cfg.get("fun", true) || egg.singing) return; const s = e.detail, st = player.stats[s.id];
  if (st && st.plays >= 5 && Math.random() < 0.12) setTimeout(() => singSong([`I know this one! ♪ ${s.title} ♪`, "la la la, la la la~"]), 2500);
});
// sleep timer
let sleepAt = 0;
function setSleepTimer(min) { cfg.set("sleep_min", min); sleepAt = min ? Date.now() + min * 60000 : 0; if (min) toast(`Sleep timer set for ${min} minutes`); }
function checkSleep() { if (sleepAt && Date.now() >= sleepAt) { sleepAt = 0; cfg.set("sleep_min", 0); if (player.playing && !player.audio.paused) { player.pause(); luna("Sleep timer is done. Goodnight, sweet dreams!"); } } }

// ------------------------------------------------------------------ start
(async function init() {
  applyFont(); applyLook(); applyAccent(); applyLyricsLook(); loadPetAndDecor(); pushArt(); go("room"); renderNotes(); setStyle(lstyle); setChatView("chat"); refreshPlayerUI();
  await player.load(); if (cfg.get("resume_on", true)) player.restoreResume(); refreshPlayerUI();
  logMsg("luna", `Hi${cfg.get("name", "") ? " " + cfg.get("name", "") : ""}! I'm Luna. ${player.songs.length ? "Tap a song and I'll dance to it." : "Add some songs from your phone in the Library tab and I'll dance to them."} Type 'help' to see what I can do.`);
  if (N.isNative) {
    N.onControl(act => { if (act === "next") player.next(); else if (act === "prev") player.prev(); else if (act === "pause") player.pause(); else if (act === "play") player.resume(); else player.toggle(); });
    let lastNow = "";
    player.addEventListener("change", () => { const s = player.current, p = !!(s && player.playing && !player.audio.paused), k = (s ? s.id : "") + p; if (k === lastNow) return; lastNow = k; N.setNow(s ? (s.title || s.name) : "", s ? s.artist : "", p); });
    player.audio.addEventListener("pause", () => player.dispatchEvent(new Event("change")));
    N.askAllOnce(kv).then(() => { if (!kv.get("tipped", false)) { kv.set("tipped", true); toast("Open Settings > Phone powers to finish: Notification access and Display over other apps"); } });
  }
  if (cfg.get("city", "")) fetchWeather(cfg.get("city", ""), false);
  if ("serviceWorker" in navigator) { try { navigator.serviceWorker.register("sw.js").catch(() => { }); } catch (e) { } }
  if (window.__lunaTest) window.__luna = { beh, player, scene, runCommand, go, wearPreset, B };
  requestAnimationFrame(loop);
})();
