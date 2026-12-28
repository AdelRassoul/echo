/* ============================================================
   Projects resource — local helper.
   Returns exactly the shape ProjectList already consumes, so no
   screen markup, class or styling changes.
   ============================================================ */

import { helperFetch, HelperError, arabicForCode, readHelperLink } from './helper';
import { readSession } from './session';

/* Contract timestamps are ISO 8601 UTC with Z, no milliseconds. */
const isoNow = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

const toMs = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Date.now();
};

const mapProject = (p) => ({
  id: p.project_id,
  name: p.title,
  quote: p.quote ?? '',
  lastEdited: toMs(p.updated_at),
  createdAt: toMs(p.created_at),
  lastOpenedAt: p.last_opened_at ? toMs(p.last_opened_at) : null,
  fileCount: p.file_count ?? 0,
  snapshotCount: p.snapshot_count ?? 0
});

/* Screens pass the username, exactly as before. The numeric local user_id
   comes from the session written at login, or the persisted link cache. */
export const localUserIdFor = (cloudUserId) => {
  const sess = readSession();
  const username = cloudUserId || sess?.username || null;

  if (Number.isInteger(sess?.localUserId) && sess.localUserId > 0 && (!username || sess.username === username)) {
    return sess.localUserId;
  }
  const cached = readHelperLink(username)?.localUserId;
  if (Number.isInteger(cached) && cached > 0) return cached;

  throw new HelperError(arabicForCode('helper_not_linked'), { code: 'helper_not_linked' });
};

const cleanQuote = (q) => {
  const s = typeof q === 'string' ? q.trim().slice(0, 120) : '';
  return s === '' ? null : s;
};

/* GET /projects?user_id= — server already orders by updated_at DESC. */
export const listProjects = async (cloudUserId) => {
  const uid = localUserIdFor(cloudUserId);
  const r = await helperFetch(`/projects?user_id=${uid}`);
  return (r?.projects || []).map(mapProject);
};

/* POST /projects */
export const createProject = async (cloudUserId, name, quote = '') => {
  const uid = localUserIdFor(cloudUserId);
  const p = await helperFetch('/projects', {
    method: 'POST',
    body: { user_id: uid, title: String(name || '').trim(), quote: cleanQuote(quote) }
  });
  return mapProject(p);
};

/* PUT /projects/{id} — title only. */
export const renameProject = async (cloudUserId, projectId, name) => {
  localUserIdFor(cloudUserId);
  const p = await helperFetch(`/projects/${projectId}`, {
    method: 'PUT',
    body: { title: String(name || '').trim() }
  });
  return mapProject(p);
};

/* PUT /projects/{id} — quote only; does not bump updated_at. */
export const updateProjectQuote = async (cloudUserId, projectId, newQuote) => {
  localUserIdFor(cloudUserId);
  const p = await helperFetch(`/projects/${projectId}`, {
    method: 'PUT',
    body: { quote: cleanQuote(newQuote) }
  });
  return mapProject(p);
};

/* DELETE /projects/{id} — cascades nodes, snapshots, uploaded files. */
export const deleteProject = async (cloudUserId, projectId) => {
  localUserIdFor(cloudUserId);
  await helperFetch(`/projects/${projectId}`, { method: 'DELETE' });
};

/* PUT /projects/{id} — stamp the open; does not bump updated_at. */
export const touchProject = async (projectId) => {
  if (projectId === undefined || projectId === null) return;
  await helperFetch(`/projects/${projectId}`, {
    method: 'PUT',
    body: { last_opened_at: isoNow() }
  });
};