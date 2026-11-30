import { useState, useRef } from 'react';

export default function DropShelf({ onFiles }) {
  const [over, setOver] = useState(false);
  const inputRef = useRef(null);

  return (
    <>
      <button
        type="button"
        className={`shelf-slot${over ? ' over' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <span>اسحب كتابًا إلى الرف</span>
        <span aria-hidden="true">·</span>
        <span className="browse">تصفّح</span>
      </button>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.txt,.epub"
        style={{ display: 'none' }}
        onChange={(e) => { onFiles(Array.from(e.target.files)); e.target.value = ''; }}
      />

      <p className="shelf-note">أضف فقط ملفات لديك الحق في استخدامها</p>
    </>
  );
}