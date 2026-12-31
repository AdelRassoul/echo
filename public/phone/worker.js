/* The helper, running in this browser. Requests come in as messages and leave as answers, one at a
   time; between them the waiting work (preparing books, reading paragraphs) goes on in small steps.
   Everything is in /data, which the browser keeps on this device. */
import { loadPyodide } from './py/pyodide.mjs';

let py, helper, queue = Promise.resolve(), stepping = false, dirty = false;
const sync = (load) => new Promise((done, failed) => py.FS.syncfs(load, e => (e ? failed(e) : done())));
const save = async () => { if (dirty) { dirty = false; await sync(false); } };

async function start({ space, marks }) {
  const get = async (name) => {
    const r = await fetch(`./${name}`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const say = (part) => postMessage({ progress: part });
  say(1);
  const [parts, language] = [get(`helper.zip?${marks.helper}`), get(`language.zip?${marks.language}`)];
  py = await loadPyodide({ indexURL: new URL('./py/', import.meta.url).href });
  say(2);
  py.unpackArchive(await parts, 'zip', { extractDir: '/' });
  py.unpackArchive(await language, 'zip', { extractDir: '/' });
  py.FS.mkdirTree('/data');
  py.FS.mount(py.FS.filesystems.IDBFS, {}, '/data');
  await sync(true);
  say(3);
  py.setStdout({ batched: () => {} });
  py.setStderr({ batched: (text) => console.warn('helper:', text) });
  py.runPython("import sys; sys.path[:0] = ['/app', '/pkg']");
  helper = py.pyimport('browser');
  helper.configure(space, () => navigator.onLine);
  dirty = true;
  await save();
  postMessage({ ready: true });
  rest();
}

/* Asks the models in the background. Python is free meanwhile, so saving never waits for the internet. */
async function askModels(wanted) {
  let text = '';
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), 90000);
  const [address, body] = questionOf(wanted);
  try {
    const started = await (await fetch(address, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: late.signal })).json();
    text = await (await fetch(`${address}/${started.event_id}`, { signal: late.signal })).text();
  } catch { /* told to the helper as no answer */ } finally { clearTimeout(timer); }
  helper.answered(wanted, text);
}
const questionOf = (wanted) => { const q = helper.question(wanted); const out = q.toJs(); q.destroy(); return out; };

/* Work that waits, one piece whenever no request does. */
function rest() {
  if (stepping || !helper.busy()) return;
  stepping = true;
  setTimeout(() => {
    let wanted;
    queue = queue.then(async () => {
      try { wanted = helper.step(); dirty = true; await save(); } catch (e) { console.warn('helper step:', e); }
    }).then(() => {   // outside the queue: requests go on while the models think
      Promise.resolve(wanted && askModels(wanted)).finally(() => { wanted?.destroy?.(); stepping = false; rest(); });
    });
  }, 30);
}

async function answer(message, again = 0) {
  const { id, method, path, headers, body } = message;
  try {
    const input = py.toPy(new Uint8Array(body || 0));
    const list = py.toPy(headers);
    const pending = helper.call(method, path, list, input.tobytes());
    const result = await pending;
    const status = result.get(0);
    if (status === 0) {   // a model has to answer first; the same request is sent again after it
      const wanted = result.get(1);
      [input, list, pending, result].forEach(p => { try { p.destroy(); } catch { /* already gone */ } });
      if (again > 12) throw new Error('models');
      askModels(wanted).finally(() => { wanted.destroy(); queue = queue.then(() => answer(message, again + 1)); });
      return;
    }
    const [heads, bytes] = [result.get(1).toJs(), result.get(2).toJs()];
    [input, list, pending, result].forEach(p => { try { p.destroy(); } catch { /* already gone */ } });
    if (method !== 'GET') { dirty = true; await save(); }   // answered only once it is kept
    postMessage({ id, status, headers: heads, body: bytes.buffer }, [bytes.buffer]);
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
  rest();
}

onmessage = ({ data }) => {
  if (data.start) start(data.start).catch(e => postMessage({ failed: String(e?.message || e) }));
  else if (data.wake) { if (helper) rest(); }
  else queue = queue.then(() => answer(data));
};
addEventListener('online', () => { if (helper) { queue = queue.then(() => { helper.internet_back(); }); queue.then(rest); } });
