import { useEffect, useRef } from 'react';
import '../styles/library.css';

/* The library's window: Escape or a click outside closes it. */
export default function Dialog({ title, note, wide = false, locked = false, onClose, children, footer }) {
  const box = useRef(null);
  const close = useRef(onClose);
  close.current = locked ? () => {} : onClose;

  useEffect(() => {
    const before = document.activeElement;
    const key = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', key);
    box.current?.focus();
    return () => { document.removeEventListener('keydown', key); before?.focus?.(); };
  }, []);

  return (
    <div className="lb-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) close.current(); }}>
      <div className={`lb-dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <div className="lb-dhead">
          <div>
            <h2>{title}</h2>
            {note && <p>{note}</p>}
          </div>
          <button type="button" className="lb-x" onClick={() => close.current()} aria-label="إغلاق">×</button>
        </div>
        <div className="lb-dbody">{children}</div>
        {footer && <div className="lb-dfoot">{footer}</div>}
      </div>
    </div>
  );
}
