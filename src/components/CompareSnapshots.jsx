import { useEffect, useState } from 'react';
import { getSnapshot, compareSnapshots } from '../api/snapshots';

export default function CompareSnapshots({ nodeId, snapshot, currentContent, onClose }) {
  const [snapshotText, setSnapshotText] = useState(snapshot.content ?? null);
  const [parts, setParts] = useState(null);

  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [full, diff] = await Promise.all([
          snapshot.content === undefined ? getSnapshot(nodeId, snapshot.id) : Promise.resolve(null),
          compareSnapshots(nodeId, snapshot.id, 'current')
        ]);
        if (!alive) return;
        if (full) setSnapshotText(full.content);
        setParts(diff.parts);
      } catch { /* plain side-by-side text stays as the fallback */ }
    })();
    return () => { alive = false; };
  }, [nodeId, snapshot.id, snapshot.content]);

  const renderSide = (keep) => {
    if (!parts || parts.length === 0) return null;
    return parts.map((p, i) => {
      if (p.type === 'equal') return <span key={i}>{p.text}</span>;
      if (p.type !== keep) return null;
      return <span key={i} className={keep === 'delete' ? 'cmp-del' : 'cmp-ins'}>{p.text}</span>;
    });
  };

  const leftParts = renderSide('delete');
  const rightParts = renderSide('insert');

  return (
    <div className="compare-scrim" onClick={onClose}>
      <div className="compare-box" onClick={(e) => e.stopPropagation()}>
        <div className="compare-head">
          <div className="compare-title">مقارنة مع «{snapshot.name}»</div>
          <button type="button" className="compare-close" onClick={onClose}>إغلاق</button>
        </div>
        <div className="compare-body">
          <div className="compare-col">
            <div className="compare-col-head">اللقطة</div>
            <div className="compare-text">{leftParts || snapshotText || '(فارغ)'}</div>
          </div>
          <div className="compare-col">
            <div className="compare-col-head">الحالي</div>
            <div className="compare-text">{rightParts || currentContent || '(فارغ)'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}