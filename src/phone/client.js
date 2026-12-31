/* Speaks to the helper that runs in this browser (public/phone/worker.js), in the same way the rest of
   the site speaks to the installed one. */

const SPACE = import.meta.env.VITE_MODELS_URL || 'https://limit7-echo-models.hf.space';
const agent = navigator.userAgent;
export const isPhone = /Android|iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);

/* Several tabs would each write their own copy of the file: only one may work at a time. */
const lock = () => new Promise(done => {
  if (!navigator.locks) { done(true); return; }
  navigator.locks.request('echo-phone', { ifAvailable: true }, held => { done(!!held); return held ? new Promise(() => {}) : undefined; }).catch(() => done(true));
});

let worker = null, starting = null, count = 0;
const waiting = new Map();
let progress = 0;
const listeners = new Set();
export const getProgress = () => progress;
export const subscribeProgress = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };
const setProgress = (n) => { progress = n; listeners.forEach(cb => cb()); };

export class OtherTab extends Error {}

function begin() {
  starting ??= (async () => {
    if (!await lock()) throw new OtherTab();
    navigator.storage?.persist?.().catch(() => {});   // ask the browser not to clear it when space is short
    const marks = await (await fetch('/phone/parts.json')).json();
    await new Promise((ready, failed) => {
      worker = new Worker('/phone/worker.js', { type: 'module' });
      worker.onerror = (e) => failed(new Error(e.message || 'worker'));
      worker.onmessage = ({ data }) => {
        if (data.progress) setProgress(data.progress);
        else if (data.ready) { setProgress(4); ready(); }
        else if (data.failed) failed(new Error(data.failed));
        else {
          const w = waiting.get(data.id);
          waiting.delete(data.id);
          if (!w) return;
          if (data.error) w.failed(new Error(data.error));
          else w.done(new Response([204, 304].includes(data.status) ? null : data.body, { status: data.status, headers: data.headers }));
        }
      };
      worker.postMessage({ start: { space: SPACE, marks } });
    });
  })().catch(e => { worker?.terminate(); worker = null; starting = null; throw e; });
  return starting;
}

/* Like fetch, for the helper in this browser. */
export async function phoneFetch(path, { method = 'GET', headers = {}, body } = {}) {
  await begin();
  /* A form is written out by the browser itself, with its own boundary. */
  const asked = body === undefined || body === null ? null : new Response(body);
  const type = asked?.headers.get('content-type');
  const all = { ...(type ? { 'Content-Type': type } : {}), ...headers };
  const bytes = asked ? await asked.arrayBuffer() : null;
  return new Promise((done, failed) => {
    const id = ++count;
    waiting.set(id, { done, failed });
    worker.postMessage({ id, method, path, headers: Object.entries(all), body: bytes }, bytes ? [bytes] : []);
  });
}
