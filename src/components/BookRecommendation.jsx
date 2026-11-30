import { useState } from 'react';
import { toArabicDigits } from '../utils';
import { useApp } from '../context/AppContext';
import { addLibraryBook } from '../api';

const BookRecommendation = ({ book, onAdded }) => {
  const { user } = useApp();
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState('');

  const add = async () => {
    setBusy(true);
    try {
      await addLibraryBook(user.id, { title: book.title, author: book.author, era: book.era, isCopyrighted: false });
      setAdded(true);
      if (onAdded) onAdded(book.title);
    } catch { setError('حدث خطأ في إضافة الكتاب'); }
    finally { setBusy(false); }
  };

  return (
    <div className="card" style={{ padding: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div>
          <div style={{ fontSize: '17px', fontWeight: 'bold' }}>{book.title}</div>
          <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>{book.author} · {book.era}</div>
        </div>
        <span className="badge badge-teal">{toArabicDigits(Math.round(book.similarity * 100))}٪ تشابه</span>
      </div>

      {error && <div style={{ color: 'var(--danger)', fontSize: '13px', marginBottom: '8px' }}>{error}</div>}

      {book.status === 'free' && !added && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', color: 'var(--success)' }}>{book.author} · ملكية عامة · مجاني</span>
          <button className="btn-primary" disabled={busy} onClick={add} style={{ padding: '6px 16px', fontSize: '14px' }}>أضف إلى المكتبة</button>
        </div>
      )}
      {(book.status === 'owned' || added) && <span className="badge badge-amber">في مكتبتك</span>}
      {book.status === 'copyrighted' && <span className="badge badge-muted">محمي بحقوق النشر</span>}
    </div>
  );
};

export default BookRecommendation;