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
  { id: 'openrouter', label: 'OpenRouter', site: 'https://openrouter.ai/keys', suggest: /:free$/ }
];

/* The writer's own key stays in this browser, for this account. It travels with each request
   to be used once, and is not stored on the server. */
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const keyName = () => `echo_ai_key:${readSession()?.username || ''}`;
const countName = () => `echo_ai_used:${readSession()?.username || ''}`;
const today = () => new Date().toISOString().slice(0, 10);

export const readOwnKey = () => read(keyName());
export const saveOwnKey = (own) => localStorage.setItem(keyName(), JSON.stringify(own));
export const removeOwnKey = () => localStorage.removeItem(keyName());
export const ownUsedToday = () => { const c = read(countName()); return c?.day === today() ? c.used : 0; };

const cloud = (path, body, timeoutMs = 120000) => request(`/ai/${path}`, { body: { token: readSession()?.token || '', ...body }, timeoutMs });

const ask = async (path, body) => {
  const own = readOwnKey();
  const r = await cloud(path, own ? { ...body, own: { service: own.service, key: own.key, model: own.model } } : body);
  if (own) { try { localStorage.setItem(countName(), JSON.stringify({ day: today(), used: ownUsedToday() + 1 })); } catch { /* only a counter */ } }
  return r;
};

export const listModels = async (service, key) => (await cloud('models', { service, key })).models;
export const getQuota = async () => { const r = await cloud('status', {}); return { ready: r.ready, left: r.left_today, limit: r.limit }; };

export const rephrase = (text, kind) => ask('rephrase', { text, kind });
export const continueText = (text, kind) => ask('continue', { text, kind });
export const inspire = (text, kind) => ask('inspire', { text, kind });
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

export const keepResults = async (nodeId, action, about, items) => {
  const r = await helperFetch(`/nodes/${nodeId}/suggestions`, {
    method: 'POST',
    body: {
      kind: KINDS[action], about: about.slice(0, 300),
      items: items.map(i => ({
        body: action === 'books' ? (i.why || i.title) : i.text, source_title: i.title ?? null, source_author: (action === 'books' ? i.author : i.site) ?? null, source_url: i.url ?? null
      }))
    }
  });
  return items.map((i, n) => ({ ...i, savedId: r.suggestion_ids[n] }));
};

export const listKept = async (nodeId) => (await helperFetch(`/nodes/${nodeId}/suggestions`)).batches.map(b => ({
  id: b.batch, action: ACTION_OF[b.kind], about: b.about, at: Date.parse(b.created_at),
  items: b.items.map(i => {
    const base = { id: `s${i.suggestion_id}`, savedId: i.suggestion_id, used: i.outcome === 'accepted', text: i.body, title: i.source_title, url: i.source_url };
    if (b.kind === 'web_snippet') return { ...base, site: i.source_author, source: `${i.source_author} · ${i.source_title}` };
    if (b.kind === 'recommendation') return { ...base, why: i.body, author: i.source_author, catalogue: /openlibrary/.test(i.source_url) ? 'Open Library' : 'Google Books' };
    return base;
  })
}));

export const markUsed = (nodeId, savedId) => helperFetch(`/nodes/${nodeId}/suggestions/${savedId}`, { method: 'PUT', body: { outcome: 'accepted' } });
export const forgetKept = (nodeId, batch) => helperFetch(`/nodes/${nodeId}/suggestions/${batch}`, { method: 'DELETE' });
