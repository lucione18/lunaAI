// wiki.js - lets Luna look things up on Wikipedia (works online; answers are remembered for a week)
import { kv } from "./store.js";
const API = "https://en.wikipedia.org/";
const cache = () => kv.get("wiki_cache", {});
function remember(k, v) { const c = cache(); c[k] = { v, t: Date.now() }; const ks = Object.keys(c); if (ks.length > 60) { ks.sort((a, b) => c[a].t - c[b].t).slice(0, ks.length - 60).forEach(x => delete c[x]); } kv.set("wiki_cache", c); }
function recall(k) { const e = cache()[k]; return e && Date.now() - e.t < 7 * 864e5 ? e.v : undefined; }
async function jget(url) { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(url, { signal: c.signal, headers: { Accept: "application/json" } }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } }
export function firstSentences(text, max = 260) {
  const t = String(text || "").replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim(); if (t.length <= max) return t;
  const parts = t.match(/[^.!?]+[.!?]+(\s|$)/g) || [t]; let out = ""; for (const p of parts) { if ((out + p).length > max && out) break; out += p; } return (out || t.slice(0, max)).trim();
}
// returns {title, extract, url, thumb} or null (not found) or undefined (offline)
export async function lookup(query) {
  const q = String(query || "").trim(); if (!q) return null; const k = q.toLowerCase(), hit = recall(k); if (hit !== undefined) return hit;
  try {
    const s = await jget(`${API}w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=1&format=json&origin=*`);
    const t = s.query && s.query.search && s.query.search[0]; if (!t) { remember(k, null); return null; }
    const d = await jget(`${API}api/rest_v1/page/summary/${encodeURIComponent(t.title.replace(/ /g, "_"))}`);
    const out = { title: d.title, extract: d.extract || "", url: d.content_urls && d.content_urls.desktop ? d.content_urls.desktop.page : `${API}wiki/${encodeURIComponent(t.title)}`, thumb: d.thumbnail ? d.thumbnail.source : "", type: d.type };
    remember(k, out); return out;
  } catch (e) { return undefined; }
}
