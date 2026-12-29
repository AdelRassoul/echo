/* Writing help that needs the server. Only what is passed here is sent, and only on a click. */
import { request } from './client';
import { readSession } from './session';

export const MAX_TEXT = 4000;
export const canAskAi = () => !!readSession()?.token;
const ask = (path, body) => request(`/ai/${path}`, { body: { token: readSession()?.token || '', ...body }, timeoutMs: 120000 });

export const rephrase = (text) => ask('rephrase', { text });
export const continueText = (text) => ask('continue', { text });
export const inspire = (text) => ask('inspire', { text });
export const webSnippets = (text) => ask('snippets', { text });

/* A summary worked out on this computer; the text itself stays here. */
export const suggestBooks = (analysis, skip) => ask('books', {
  kinds: [...(analysis.types || []), ...(analysis.genres || [])].filter(k => k.certainty !== 'uncertain').map(k => k.name).slice(0, 8),
  topics: analysis.topics.slice(0, 12),
  words_per_sentence: analysis.style.words_per_sentence,
  skip: skip.slice(-60)
});
