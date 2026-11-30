import { useEffect, useRef } from 'react';

export default function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'تأكيد',
  danger = true,
  onConfirm,
  onCancel
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const key = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', key);
      document.body.style.overflow = prev;
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="confirm-scrim" onClick={onCancel}>
      <div
        className="confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={body ? 'confirm-body' : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-title" id="confirm-title">{title}</div>
        {body && <div className="confirm-body" id="confirm-body">{body}</div>}
        <div className="confirm-actions">
          <button type="button" className="confirm-cancel" ref={cancelRef} onClick={onCancel}>
            إلغاء
          </button>
          <button type="button" className={`confirm-ok${danger ? '' : ' indigo'}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}