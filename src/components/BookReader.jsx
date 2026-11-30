import { useEffect } from 'react';

export default function BookReader({ book, previewUrl, onClose }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [onClose]);

  const meta = [book.author, book.era, book.size, book.type ? book.type.toUpperCase() : null]
    .filter(Boolean).join(' · ');

  const paragraphs = (book.content || '')
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(Boolean);

  const canShowPdf = book.type === 'pdf' && previewUrl;

  return (
    <div className="reader-scrim" role="dialog" aria-modal="true" aria-label={book.title} onClick={onClose}>
      <div className="reader" onClick={(e) => e.stopPropagation()}>
        <div className="reader-head">
          <div style={{ minWidth: 0 }}>
            <div className="reader-title">{book.title}</div>
            <div className="reader-meta">{meta || 'بدون تفاصيل'}</div>
          </div>
          <button type="button" className="reader-close" onClick={onClose}>إغلاق</button>
        </div>

        <div className="reader-body">
          {canShowPdf ? (
            <iframe title={book.title} className="reader-frame" src={previewUrl} />
          ) : paragraphs.length > 0 ? (
            paragraphs.map((p, i) => (
              <p key={i} className="reader-para">{p}</p>
            ))
          ) : (
            <p className="reader-notice">
              لا يتوفر نص «{book.title}» للعرض كما هو في هذه الجلسة.
              <br />
              {book.type === 'pdf' || book.type === 'epub'
                ? 'أعد إضافة الملف في هذه الجلسة لعرضه داخل القارئ.'
                : 'النص غير مُضمَّن في النسخة التجريبية.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}