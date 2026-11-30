const LibraryCard = ({ book, onDelete }) => {
  const colors = ['#005F73', '#0A9396', '#EE9B03', '#BB3E03', '#2A9D8F'];
  const colorIndex = book.title.charCodeAt(0) % colors.length;
  const bgColor = colors[colorIndex];

  return (
    <div className="card" style={{ position: 'relative', padding: '16px' }}>
      {book.isNew && (
        <span className="badge badge-amber" style={{ position: 'absolute', top: '8px', left: '8px' }}>
          جديد
        </span>
      )}
      
      <div style={{ 
        width: '100%', 
        height: '120px', 
        background: bgColor, 
        borderRadius: '8px', 
        marginBottom: '12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'white',
        fontSize: '18px',
        fontWeight: 'bold'
      }}>
        {book.title}
      </div>

      <div style={{ marginBottom: '8px' }}>
        <div style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '4px' }}>
          {book.title}
        </div>
        <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
          {book.author} · {book.era}
        </div>
      </div>

      {book.size && (
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>
          {book.size}
        </div>
      )}

      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        className="btn-danger"
        style={{ width: '100%', fontSize: '14px', padding: '6px' }}
      >
        حذف
      </button>
    </div>
  );
};

export default LibraryCard;