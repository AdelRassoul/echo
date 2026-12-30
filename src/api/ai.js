/* Writing help that needs the server. Only what is passed here is sent, and only on a click. */
import { request } from './client';
import { helperFetch } from './helper';
import { readSession } from './session';

export const MAX_TEXT = 4000;
export const canAskAi = () => !!readSession()?.token;

export const SERVICES = [
  { id: 'gemini', label: 'Google Gemini', site: 'https://aistudio.google.com/apikey', suggest: /^gemini-[\d.]+-flash-lite$/ },
  { id: 'openai', label: 'OpenAI', site: 'https://platform.openai.com/api-keys', suggest: /mini$/ },
  { id: 'groq', label: 'Groq', site: 'https://console.groq.com/keys', suggest: /llama.*versatile/ },
  { id: 'openrouter', label: 'OpenRouter', site: 'https://openrouter.ai/keys', suggest: /:free$/ },
  { id: 'claude', label: 'Claude', site: 'https://platform.claude.com/', suggest: /^claude-haiku/ }
];

/* The writer's own key stays in this browser, for this account. It travels with each request
   to be used once, and is not stored on the server. */
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const keyName = () => `echo_ai_key:${readSession()?.username || ''}`;
const countName = () => `echo_ai_used:${readSession()?.username || ''}`;
/* Google's day ends at midnight in California; the others count by UTC. */
const today = (service) => new Intl.DateTimeFormat('en-CA', { timeZone: service === 'gemini' ? 'America/Los_Angeles' : 'UTC' }).format(new Date());
const leftName = () => `echo_ai_left:${readSession()?.username || ''}`;
const idOf = (own) => `${own.service} ${own.model}`;   // services limit each model by itself

export const readOwnKey = () => read(keyName());
export const saveOwnKey = (own) => localStorage.setItem(keyName(), JSON.stringify(own));
export const removeOwnKey = () => localStorage.removeItem(keyName());
export const ownUsedToday = (own = readOwnKey()) => { const c = read(countName()); return own && c?.day === today(own.service) && c.id === idOf(own) ? c.used : 0; };
const keepLeft = (own, left) => { try { localStorage.setItem(leftName(), JSON.stringify({ ...left, id: idOf(own), day: today(own.service) })); } catch { /* only a display */ } };

/* What is left on the writer's own key: { left, limit, per: 'day' | 'window' | 'usd', counted }, or null.
   Groq and OpenAI say it with each answer, OpenRouter when asked. Google does not, so there
   Echo subtracts its own count from the limit the writer copied. */
export const getKeyLeft = async () => {
  const own = readOwnKey();
  if (!own) return null;
  if (own.service === 'gemini') return own.daily ? { left: Math.max(0, own.daily - ownUsedToday(own)), limit: own.daily, per: 'day', counted: true } : null;
  if (own.service === 'openrouter') return (await cloud('key-left', { own: { service: own.service, key: own.key, model: own.model } })).key_left;
  const last = read(leftName());
  return last?.id === idOf(own) && last.day === today(own.service) ? last : null;
};

const cloud = (path, body, timeoutMs = 120000) => request(`/ai/${path}`, { body: { token: readSession()?.token || '', ...body }, timeoutMs });

const ask = async (path, body) => {
  const own = readOwnKey();
  onTheWay++;
  let r;
  try { r = await cloud(path, own ? { ...body, own: { service: own.service, key: own.key, model: own.model } } : body); }
  finally { onTheWay--; }
  if (own) {
    try { localStorage.setItem(countName(), JSON.stringify({ day: today(own.service), id: idOf(own), used: ownUsedToday(own) + 1 })); } catch { /* only a counter */ }
    if (r.key_left) keepLeft(own, r.key_left);
  }
  return r;
};

export const listModels = async (service, key) => (await cloud('models', { service, key })).models;
export const getQuota = async () => { const r = await cloud('status', {}); return { ready: r.ready, left: r.left_today, limit: r.limit }; };

/* `refs`: passages from the writer's books and projects. Sent only in the mode that says so. */
const forModel = (refs) => refs.map(r => ({ text: r.text.slice(0, 1500), source: r.label.slice(0, 200), own: r.own }));
/* The server counts a long request as several, one for each ten thousand letters around the text. */
export const MOST_AROUND = 60000;
export const costOf = ({ before = '', after = '' }) => Math.max(1, Math.ceil((before.length + after.length) / 10000));

/* path: rephrase | continue | longer | summary | inspire | custom.
   `given`: { text, before, after, ask, refs }. What is absent was not sent. */
export const write = async (path, { text, before = '', after = '', ask: wish = '', insert = false, refs = [] }, kind) => {
  const r = await ask(path, { text, before, after, ask: wish, insert, kind, refs: forModel(refs) });
  return { ...r, texts: r.options || r.ideas };
};

/* A run of eight words taken from a book as they are: the writer should know. */
const plainWords = (t) => t.replace(/[\u064b-\u065f\u0670\u0640]/g, '').match(/[\p{L}\p{N}]+/gu) || [];
export const copiedFrom = (text, refs) => {
  const words = plainWords(text);
  return refs.find(r => {
    if (r.own) return false;
    const book = ` ${plainWords(r.text).join(' ')} `;
    return words.some((_, i) => i + 8 <= words.length && book.includes(` ${words.slice(i, i + 8).join(' ')} `));
  });
};
export const webSnippets = (text, kind) => ask('snippets', { text, kind });

/* A summary worked out on this computer; the text itself stays here. */
export const suggestBooks = (analysis, skip) => ask('books', {
  kinds: [...(analysis.types || []), ...(analysis.genres || [])].filter(k => k.certainty !== 'uncertain').map(k => k.name).slice(0, 8),
  topics: analysis.topics.slice(0, 12),
  words_per_sentence: analysis.style.words_per_sentence,
  skip: skip.slice(-60)
});

/* ---- results kept with their file, on this device ---- */
const KINDS = { rephrase: 'alternative_phrasing', continue: 'continue', inspire: 'inspire', web: 'web_snippet', books: 'recommendation' };
const ACTION_OF = Object.fromEntries(Object.entries(KINDS).map(([a, k]) => [k, a]));
/* Kinds the helper's table does not know are kept as rewordings, named in front of the text. */
const REWORDED = ['longer', 'summary', 'custom'];
const nameOf = (b) => { const m = /^#(\w+)# ?/.exec(b.about || ''); return m && REWORDED.includes(m[1]) ? { action: m[1], about: b.about.slice(m[0].length) } : { action: ACTION_OF[b.kind], about: b.about }; };

export const keepResults = async (nodeId, action, about, items) => {
  const r = await helperFetch(`/nodes/${nodeId}/suggestions`, {
    method: 'POST',
    body: {
      kind: KINDS[action] || KINDS.rephrase, about: (REWORDED.includes(action) ? `#${action}# ${about}` : about).slice(0, 300),
      items: items.map(i => ({
        body: action === 'books' ? (i.why || i.title) : i.text, source_title: i.title ?? null, source_author: (action === 'books' ? i.author : i.site) ?? null, source_url: i.url ?? null
      }))
    }
  });
  return items.map((i, n) => ({ ...i, savedId: r.suggestion_ids[n] }));
};

/* An answer costs quota, so it is kept the moment it arrives, before anything is shown and
   whichever file is open by then. If the helper is away, it waits here and is kept later. */
export const RESULT_LABELS = { continue: 'أكمل', rephrase: 'صياغة بديلة', longer: 'أطِل', inspire: 'إلهام', summary: 'لخّص', custom: 'نفّذ طلبي', web: 'من الويب', books: 'كتب للإلهام' };
export const RESULTS_CHANGED = 'echo-results';
const waitingName = () => `echo_ai_waiting:${readSession()?.username || ''}`;
const setWaiting = (list) => { if (list.length) localStorage.setItem(waitingName(), JSON.stringify(list)); else localStorage.removeItem(waitingName()); };
export const saveResults = async (nodeId, action, about, items) => {
  let kept = items;
  try { kept = await keepResults(nodeId, action, about, items); }
  catch { try { setWaiting([...(read(waitingName()) || []), { nodeId, action, about, items }]); } catch { /* no room: it is still on screen */ } }
  window.dispatchEvent(new Event(RESULTS_CHANGED));
  return kept;
};
let flushing = null;
const keepWaiting = () => {
  flushing ??= (async () => {
    for (let list = read(waitingName()) || []; list.length; list = read(waitingName()) || []) {
      const w = list[0];
      try { await keepResults(w.nodeId, w.action, w.about, w.items); }
      catch (err) { if (![400, 404, 422].includes(err?.status)) throw err; /* such as a file deleted since */ }
      setWaiting((read(waitingName()) || []).slice(1));
    }
  })().catch(() => {}).finally(() => { flushing = null; });
  return flushing;
};

/* Leaving while an answer is on its way would lose it, so the browser asks first. */
let onTheWay = 0;
window.addEventListener('beforeunload', (e) => { if (onTheWay) e.preventDefault(); });

export const listKept = async (nodeId) => { await keepWaiting(); return readKept(nodeId); };
const readKept = async (nodeId) => (await helperFetch(`/nodes/${nodeId}/suggestions`)).batches.map(b => ({
  id: b.batch, ...nameOf(b), at: Date.parse(b.created_at),
  items: b.items.map(i => {
    const base = { id: `s${i.suggestion_id}`, savedId: i.suggestion_id, used: i.outcome === 'accepted', text: i.body, title: i.source_title, url: i.source_url };
    if (b.kind === 'web_snippet') return { ...base, site: i.source_author, source: `${i.source_author} · ${i.source_title}` };
    if (b.kind === 'recommendation') return { ...base, why: i.body, author: i.source_author, catalogue: /openlibrary/.test(i.source_url) ? 'Open Library' : 'Google Books' };
    return base.title ? { ...base, source: base.title } : base;   // the references it was written with
  })
}));

export const markUsed = (nodeId, savedId) => helperFetch(`/nodes/${nodeId}/suggestions/${savedId}`, { method: 'PUT', body: { outcome: 'accepted' } });
export const forgetKept = (nodeId, batch) => helperFetch(`/nodes/${nodeId}/suggestions/${batch}`, { method: 'DELETE' });
