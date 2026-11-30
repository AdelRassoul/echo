import { useEffect } from 'react';

export default function CompareSnapshots({ snapshot, currentContent, onClose }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [onClose]);

  // Simple side-by-side view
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
            <div className="compare-text">{snapshot.content || '(فارغ)'}</div>
          </div>
          <div className="compare-col">
            <div className="compare-col-head">الحالي</div>
            <div className="compare-text">{currentContent || '(فارغ)'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}