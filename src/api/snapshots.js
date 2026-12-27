/* ============================================================
   Snapshots resource — local helper.
   Returns exactly the snapshot shape SnapshotsSidebar already uses.
   ============================================================ */

import { helperFetch } from './helper';

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const toMs = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Date.now();
};

const AUTO_LABEL = {
  auto_before_ai: 'قبل قبول المساعد',
  auto_before_restore: 'قبل الاسترجاع'
};

const labelOf = (s) => s.label ?? (s.origin === 'manual' ? 'لقطة' : (AUTO_LABEL[s.origin] || 'لقطة'));

const mapSnapshot = (s) => ({
  id: s.snapshot_id,
  name: labelOf(s),
  label: s.label ?? null,
  isAuto: s.origin !== 'manual',
  origin: s.origin,
  createdAt: toMs(s.created_at)
});

/* GET /nodes/{id}/snapshots */
export const listSnapshots = async (nodeId) => {
  const r = await helperFetch(`/nodes/${num(nodeId)}/snapshots`);
  return (r?.snapshots || []).map(mapSnapshot);
};

/* POST /nodes/{id}/snapshots. Omitting content snapshots the saved text. */
export const createSnapshot = async (nodeId, name, isAuto = false, origin = 'manual', content) => {
  const body = { origin, label: String(name || '').trim() || null };
  if (typeof content === 'string') body.content = content;
  const r = await helperFetch(`/nodes/${num(nodeId)}/snapshots`, { method: 'POST', body });
  return { id: r?.snapshot_id ?? null, skipped: !!r?.skipped };
};

/* GET /nodes/{id}/snapshots/{sid} — the only endpoint carrying content. */
export const getSnapshot = async (nodeId, snapshotId) => {
  const s = await helperFetch(`/nodes/${num(nodeId)}/snapshots/${num(snapshotId)}`);
  return { ...mapSnapshot(s), content: s?.content ?? '' };
};

/* GET /nodes/{id}/snapshots/compare?snapshot_a=&snapshot_b=
   snapshot_b may be the literal 'current'. */
export const compareSnapshots = async (nodeId, snapshotA, snapshotB = 'current') => {
  const b = snapshotB === 'current' ? 'current' : num(snapshotB);
  const r = await helperFetch(
    `/nodes/${num(nodeId)}/snapshots/compare?snapshot_a=${num(snapshotA)}&snapshot_b=${b}`
  );
  return {
    unifiedDiff: r?.unified_diff ?? '',
    parts: Array.isArray(r?.word_level_diff?.parts) ? r.word_level_diff.parts : []
  };
};

/* POST /nodes/{id}/snapshots/{sid}/restore — server takes auto_before_restore first. */
export const restoreSnapshot = async (nodeId, snapshotId) => {
  const r = await helperFetch(`/nodes/${num(nodeId)}/snapshots/${num(snapshotId)}/restore`, { method: 'POST' });
  return { content: r?.content ?? '', updatedAt: toMs(r?.updated_at) };
};

/* PUT /nodes/{id}/snapshots/{sid} */
export const renameSnapshot = async (nodeId, snapshotId, newName) => {
  await helperFetch(`/nodes/${num(nodeId)}/snapshots/${num(snapshotId)}`, {
    method: 'PUT',
    body: { label: String(newName || '').trim() }
  });
};

/* DELETE /nodes/{id}/snapshots/{sid} */
export const deleteSnapshot = async (nodeId, snapshotId) => {
  await helperFetch(`/nodes/${num(nodeId)}/snapshots/${num(snapshotId)}`, { method: 'DELETE' });
};