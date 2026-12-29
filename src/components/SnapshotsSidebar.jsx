import { useState, useEffect } from 'react';
import { listSnapshots, createSnapshot, restoreSnapshot, deleteSnapshot, renameSnapshot } from '../api/snapshots';
import { getRelativeTime, toArabicDigits } from '../utils';
import CompareSnapshots from './CompareSnapshots';
import ConfirmDialog from './ConfirmDialog';

/* Expanded state: chevron points to the left edge, the direction this column
   collapses toward in RTL. The collapsed rail in Workspace points right, so the
   two states are never the same glyph. */
const ChevLeft = () => (
  <svg width="13" height="13" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="M7.5 2.5 L4 6 L7.5 9.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function SnapshotsSidebar({ nodeId, currentContent, refreshKey, onBeforeRead, onRestored, onCollapse }) {
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [compare, setCompare] = useState(null);
  const [confirmReq, setConfirmReq] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameVal, setRenameVal] = useState('');

  useEffect(() => {
    if (!nodeId) { setSnapshots([]); return; }
    let alive = true;
    (async () => {
      setLoading(true); setError('');
      try {
        const rows = await listSnapshots(nodeId);
        if (alive) setSnapshots([...rows].sort((a, b) => b.createdAt - a.createdAt));
      } catch { if (alive) setError('تعذّر تحميل اللقطات'); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [nodeId, refreshKey]);

  const reload = async () => {
    const rows = await listSnapshots(nodeId);
    setSnapshots([...rows].sort((a, b) => b.createdAt - a.createdAt));
  };

  /* The helper works on the saved text, so what was just typed is saved first. */
  const saveFirst = async () => {
    if (onBeforeRead && !(await onBeforeRead())) throw new Error('save failed');
  };

  const openCompare = async (s) => {
    try { await saveFirst(); setCompare(s); }
    catch { setError('تعذّر حفظ النص الحالي قبل المقارنة'); }
  };

  const addSnapshot = async () => {
    try {
      await saveFirst();
      const count = snapshots.filter(s => !s.isAuto).length;
      await createSnapshot(nodeId, `لقطة ${toArabicDigits(count + 1)}`, false, 'manual');
      await reload();
    } catch { setError('تعذّر إنشاء اللقطة'); }
  };

  const restore = (s) => {
    setConfirmReq({
      title: 'استرجاع لقطة',
      body: `سيُستبدل النص الحالي بمحتوى «${s.name}».`,
      confirmLabel: 'استرجاع',
      danger: false,
      onConfirm: async () => {
        try { await saveFirst(); await restoreSnapshot(nodeId, s.id); await onRestored(s.name); }
        catch { setError('تعذّر الاسترجاع'); }
      }
    });
  };

  const remove = (s) => {
    setConfirmReq({
      title: 'حذف لقطة',
      body: `ستُحذف «${s.name}» نهائيًا. لا يمكن التراجع.`,
      confirmLabel: 'حذف',
      onConfirm: async () => {
        try { await deleteSnapshot(nodeId, s.id); await reload(); }
        catch { setError('تعذّر الحذف'); }
      }
    });
  };

  const startRename = (s) => {
    setRenamingId(s.id);
    setRenameVal(s.name);
  };

  const commitRename = async (s) => {
    const name = renameVal.trim();
    setRenamingId(null);
    if (name && name !== s.name) {
      try {
        await renameSnapshot(nodeId, s.id, name);
        await reload();
      } catch { setError('تعذّر تغيير الاسم'); }
    }
  };

  return (
    <>
      <div className="side-head">
        <span className="side-title">لقطات هذا الملف</span>
        <span className="side-actions">
          <button type="button" className="side-link" disabled={!nodeId} onClick={addSnapshot}>
            + إضافة
          </button>
          {onCollapse && (
            <button type="button" className="side-collapse" onClick={onCollapse} aria-label="طي عمود اللقطات" title="طي">
              <ChevLeft />
            </button>
          )}
        </span>
      </div>

      {error && <div className="warning snap-warn" role="alert">{error}</div>}

      {!nodeId ? (
        <p className="snap-empty">اختر ملفًا لعرض لقطاته</p>
      ) : loading ? (
        <div className="snap-loading"><span className="loading-spinner" /></div>
      ) : snapshots.length === 0 ? (
        <p className="snap-empty">لا توجد لقطات بعد</p>
      ) : (
        snapshots.map(s => (
          <div key={s.id} className="snap-card">
            <div className="snap-top">
              {renamingId === s.id ? (
                <input
                  className="snap-rename-input"
                  value={renameVal}
                  autoFocus
                  onChange={(e) => setRenameVal(e.target.value)}
                  onBlur={() => commitRename(s)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(s);
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                />
              ) : (
                <span className="snap-name">{s.name}</span>
              )}
              <span className={s.isAuto ? 'tag' : 'tag n'}>
                {s.isAuto ? 'تلقائية' : 'جديدة'}
              </span>
            </div>
            <div className="snap-time">{getRelativeTime(s.createdAt)}</div>
            <div className="snap-acts">
              <button type="button" onClick={() => openCompare(s)}>مقارنة</button>
              <button type="button" onClick={() => restore(s)}>استرجاع</button>
              <button type="button" onClick={() => startRename(s)}>تسمية</button>
              <button type="button" className="danger" onClick={() => remove(s)}>حذف</button>
            </div>
          </div>
        ))
      )}

      {compare && (
        <CompareSnapshots nodeId={nodeId} snapshot={compare} currentContent={currentContent} onClose={() => setCompare(null)} />
      )}

      <ConfirmDialog
        open={!!confirmReq}
        title={confirmReq?.title}
        body={confirmReq?.body}
        confirmLabel={confirmReq?.confirmLabel}
        danger={confirmReq?.danger !== false}
        onConfirm={() => { const r = confirmReq; setConfirmReq(null); r?.onConfirm?.(); }}
        onCancel={() => setConfirmReq(null)}
      />
    </>
  );
}