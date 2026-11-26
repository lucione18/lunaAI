// feel.js - decides if a song feels romantic or sad (from its words, title and genre), so Luna can react to the song
const ROM = ["love", "lover", "loving", "heart", "kiss", "romance", "romantic", "baby", "darling", "valentine", "angel", "sweetheart", "forever", "hold me", "be mine", "crush", "marry", "adore", "desire", "my girl", "my boy", "cupid", "amor", "corazon", "cherish", "tonight", "together", "touch", "beautiful", "perfect", "honey", "sugar", "sweet", "r&b", "rnb", "slow jam", "ballad", "soul"];
const SAD = ["sad", "cry", "crying", "tears", "tear", "lonely", "alone", "goodbye", "miss you", "missing", "hurt", "pain", "broken", "lost", "gone", "die", "dead", "grief", "sorrow", "blue", "rain", "empty", "regret", "sorry", "leave me", "left me", "never again", "heartbreak", "heartbroken", "melancholy", "blues", "funeral", "farewell", "memories", "without you"];
const count = (text, words) => { let n = 0; for (const w of words) { const re = new RegExp("(^|[^a-z])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z])", "g"); const m = text.match(re); if (m) n += Math.min(m.length, 6) * (w.length > 4 ? 1.2 : 1); } return n; };
// returns "romantic", "sad" or null
export function songFeel(s, lyrics = "") {
  if (!s) return null;
  const head = `${s.title || ""} ${s.album || ""} ${s.genre || ""}`.toLowerCase(), body = String(lyrics || s.lyrics || "").toLowerCase().replace(/\[[^\]]*\]/g, " ").slice(0, 6000);
  const r = count(head, ROM) * 3 + count(body, ROM), d = count(head, SAD) * 3 + count(body, SAD);
  const len = body.length / 1000;
  const rs = r / (1 + len * 0.25), ds = d / (1 + len * 0.25);
  if (rs < 2.5 && ds < 2.5) return null;
  return rs >= ds * 1.1 ? "romantic" : ds > rs ? "sad" : null;
}
export const FEEL_LABEL = { romantic: "Romantic", sad: "Sad", null: "Just vibing" };
