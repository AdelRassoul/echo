/* The helper's update, followed in one place, so every screen shows the same progress: changing
   screens, refreshing, or the helper restarting never looks like an update that was not started. */
import { checkHelper, getHelperState, getUpdate, subscribeHelper, updateHelper } from './helper';

const KEY = 'echo_updating';
const TRIES = 60;                 // a slow connection drops; the helper goes on from the byte it reached
const INSTALLING_AT_MOST = 6 * 60000;
const FORGET = 20 * 60000;

const IDLE = { state: 'idle', done: 0, total: 0 };
const kept = () => { try { const k = JSON.parse(localStorage.getItem(KEY) || 'null'); return k && Date.now() - k.at < FORGET ? k : null; } catch { return null; } };
let now = kept() || IDLE;
let tries = 0, timer = null, missing = 0;
const listeners = new Set();

export const getUpdateState = () => now;
export const isUpdating = (u = now) => ['downloading', 'paused', 'installing'].includes(u.state);
export const subscribeUpdate = (cb) => { listeners.add(cb); if (isUpdating()) follow(); return () => listeners.delete(cb); };

const set = (next) => {
  const state = { ...now, ...next };
  now = isUpdating(state) ? { ...state, at: Date.now(), since: state.state === now.state ? now.since : Date.now() } : { ...IDLE, state: state.state };
  try { if (isUpdating()) localStorage.setItem(KEY, JSON.stringify(now)); else localStorage.removeItem(KEY); } catch { /* only this tab knows */ }
  listeners.forEach(cb => cb());
};

const stop = (state) => { clearTimeout(timer); timer = null; tries = 0; missing = 0; set({ state }); };

async function look() {
  timer = null;
  try {
    const u = now.state === 'paused' ? await updateHelper() : await getUpdate();
    missing = 0;
    if (u.state === 'downloading' || u.state === 'installing') set({ state: u.state, done: u.done, total: u.total });
    else if (u.state === 'failed') { if (++tries > TRIES) { stop('failed'); return; } set({ state: 'paused', done: u.done, total: u.total }); }
    else {   // a helper that has nothing to do: it is the new one, or it was restarted before finishing
      await checkHelper({ quiet: true });
      stop(getHelperState().outdated ? 'failed' : 'idle');
      return;
    }
  } catch {
    /* It leaves for a moment while the new version takes its place. */
    if (++missing >= 2 && now.state !== 'installing') set({ state: 'installing' });
    await checkHelper({ quiet: true });
    const h = getHelperState();
    if (h.status === 'ok' && !h.outdated) { stop('idle'); return; }
    if (now.state === 'installing' && Date.now() - now.since > INSTALLING_AT_MOST) { stop('failed'); return; }
  }
  follow();
}
function follow() { if (!timer) timer = setTimeout(look, now.state === 'paused' ? 4000 : 1500); }

export async function startUpdate() {
  tries = 0; missing = 0;
  set({ state: 'downloading', done: 0, total: 0 });
  try { await updateHelper(); follow(); } catch { stop('failed'); }
}

/* Another tab may have started it. */
let asked = false;
subscribeHelper(() => {
  const h = getHelperState();
  if (asked || h.status !== 'ok' || !h.outdated || !h.health?.can_update || isUpdating()) return;
  asked = true;
  getUpdate().then(u => { if (u.state === 'downloading' || u.state === 'installing') { set({ state: u.state, done: u.done, total: u.total }); follow(); } }).catch(() => {});
});
