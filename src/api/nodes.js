/* ============================================================
   File tree + content resource — local helper.
   Lists are metadata only; content loads when a file opens.
   Owns base_revision so no screen has to track it.
   ============================================================ */

import { helperFetch, helperForm, helperBlob, HelperError, arabicForCode } from './helper';
import { pruneTabs } from './tabs';

const MAX_TEXT_BYTES = 5 * 1024 * 1024;    // contract: content max 5 MB
const MAX_FILE_BYTES = 50 * 1024 * 1024;   // contract: upload max 50 MB

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const parentOf = (v) => (v === null || v === undefined ? null : num(v));

const toMs = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Date.now();
};

const byteLength = (text) => {
  try { return new TextEncoder().encode(text).length; }
  catch { return text.length * 2; }
};

/* nodeId -> revision of the text this tab last loaded or saved. Sent as
   base_revision on save. Only content responses may update it: taking it from
   a rename or a move would hide an edit made in another tab. */
const baseRev = new Map();
export const rememberBase = (id, revision) => {
  if (Number.isInteger(revision)) baseRev.set(Number(id), revision);
};

/* No `content` key: Workspace treats undefined as "must fetch on open". */
const mapMeta = (n) => ({
  id: n.node_id,
  projectId: n.project_id,
  parentId: n.parent_id ?? null,
  name: n.name,
  type: n.kind,
  position: n.position ?? 0,
  hasFile: !!n.has_file,
  createdAt: toMs(n.created_at),
  updatedAt: toMs(n.updated_at)
});

/* GET /nodes?project_id= — metadata only. */
export const getTree = async (projectId) => {
  const r = await helperFetch(`/nodes?project_id=${num(projectId)}`);
  return (r?.nodes || []).map(mapMeta);
};

/* GET /nodes/{id} then GET /nodes/{id}/content — the only place content loads. */
export const getNode = async (projectId, nodeId) => {
  const id = num(nodeId);
  const meta = mapMeta(await helperFetch(`/nodes/${id}`));
  if (meta.type === 'folder') return meta;

  const full = await helperFetch(`/nodes/${id}/content`);
  rememberBase(id, full?.revision);
  return {
    ...meta,
    content: full?.content ?? '',
    url: full?.url ?? null,
    filePath: full?.file_path ?? null,
    updatedAt: toMs(full?.updated_at)
  };
};

/* POST /nodes */
export const createNode = async (projectId, parentId, name, type) => {
  const body = {
    project_id: num(projectId),
    parent_id: parentOf(parentId),
    kind: type,
    name: String(name || '').trim()
  };
  if (type === 'txt' || type === 'md') body.content = '';

  const n = await helperFetch('/nodes', { method: 'POST', body });
  rememberBase(n.node_id, n.revision);
  return { ...mapMeta(n), content: n.content ?? '', url: n.url ?? null };
};

/* POST /nodes for link/pdf/png. Binary follows via uploadNodeFile. */
export const attachFileToNode = async (projectId, parentId, { name, type, size, url }) => {
  const body = {
    project_id: num(projectId),
    parent_id: parentOf(parentId),
    kind: type,
    name: String(name || '').trim()
  };
  if (type === 'link') body.url = String(url || '');

  const n = await helperFetch('/nodes', { method: 'POST', body });
  rememberBase(n.node_id, n.revision);
  return { ...mapMeta(n), content: n.content ?? '', url: n.url ?? null, size: size || null };
};

/* POST /nodes/{id}/upload — multipart, magic bytes validated server-side. */
export const uploadNodeFile = async (nodeId, file) => {
  if (!file) throw new HelperError(arabicForCode('invalid_body'), { code: 'invalid_body' });
  if (file.size > MAX_FILE_BYTES) {
    throw new HelperError(arabicForCode('payload_too_large'), { code: 'payload_too_large' });
  }
  const fd = new FormData();
  fd.append('file', file, file.name);
  const r = await helperForm(`/nodes/${num(nodeId)}/upload`, fd);
  rememberBase(nodeId, r?.revision);
  return { filePath: r?.file_path ?? null, updatedAt: toMs(r?.updated_at) };
};

/* GET /nodes/{id}/file — fetched with loopback addressing, handed back as a
   blob URL. The localhost address never reaches an img/iframe src. */
export const fetchNodeFile = async (nodeId) => {
  const blob = await helperBlob(`/nodes/${num(nodeId)}/file`);
  return URL.createObjectURL(blob);
};

/* PUT /nodes/{id} — name only. */
export const renameNode = async (projectId, nodeId, newName) => {
  const n = await helperFetch(`/nodes/${num(nodeId)}`, {
    method: 'PUT',
    body: { name: String(newName || '').trim() }
  });
  return mapMeta(n);
};

/* PUT /nodes/{id} — move and/or reorder. */
export const moveNode = async (projectId, nodeId, newParentId, position) => {
  const body = { parent_id: parentOf(newParentId) };
  if (Number.isInteger(position)) body.position = position;
  const n = await helperFetch(`/nodes/${num(nodeId)}`, { method: 'PUT', body });
  return mapMeta(n);
};

/* DELETE /nodes/{id} — server cascades children, snapshots and files. */
export const deleteNode = async (projectId, nodeId) => {
  const id = num(nodeId);
  let ids = [id];
  try {
    const r = await helperFetch(`/nodes?project_id=${num(projectId)}`);
    const all = r?.nodes || [];
    const walk = (pid) => all.filter(n => n.parent_id === pid).forEach(n => { ids.push(n.node_id); walk(n.node_id); });
    walk(id);
  } catch { /* tab pruning is best-effort */ }

  await helperFetch(`/nodes/${id}`, { method: 'DELETE' });
  ids.forEach(i => baseRev.delete(Number(i)));
  pruneTabs(projectId, ids);
};

/* Derived from the metadata list — no dedicated endpoint in the contract. */
export const siblingNames = async (projectId, parentId) => {
  const r = await helperFetch(`/nodes?project_id=${num(projectId)}`);
  const pid = parentOf(parentId);
  return (r?.nodes || []).filter(n => (n.parent_id ?? null) === pid).map(n => n.name);
};

/* PUT /nodes/{id}/content — guarded, optimistic-concurrency aware.
   On 409 stale_write the server's current text comes back on the error. The
   base revision is NOT advanced here: the caller does that with rememberBase
   once this tab's own text is safe in a snapshot. */
export const saveNodeContent = async (projectId, nodeId, content) => {
  const id = num(nodeId);
  const text = String(content ?? '');

  if (byteLength(text) > MAX_TEXT_BYTES) {
    throw new HelperError(arabicForCode('payload_too_large'), { code: 'payload_too_large' });
  }

  const body = { content: text };
  const base = baseRev.get(id);
  if (base !== undefined) body.base_revision = base;

  try {
    const r = await helperFetch(`/nodes/${id}/content`, { method: 'PUT', body });
    rememberBase(id, r?.revision);
    return { updatedAt: toMs(r?.updated_at) };
  } catch (err) {
    if (err?.code !== 'stale_write') throw err;

    const fresh = await helperFetch(`/nodes/${id}/content`);
    const e = new HelperError(arabicForCode('stale_write'), {
      code: 'stale_write', status: 409, raw: err.raw
    });
    e.freshContent = fresh?.content ?? '';
    e.freshRevision = fresh?.revision ?? null;
    throw e;
  }
};

/* PUT /nodes/{id}/content — link target. */
export const setNodeUrl = async (projectId, nodeId, url) => {
  const r = await helperFetch(`/nodes/${num(nodeId)}/content`, {
    method: 'PUT',
    body: { url: String(url || '') }
  });
  rememberBase(nodeId, r?.revision);
  return { updatedAt: toMs(r?.updated_at) };
};