import { useState } from 'react';

const DropZone = ({ onDrop, children }) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    onDrop(files);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        border: `2px dashed ${isDragging ? 'var(--primary-teal)' : 'var(--border)'}`,
        borderRadius: '12px',
        padding: '40px',
        textAlign: 'center',
        background: isDragging ? 'rgba(0, 95, 115, 0.05)' : 'var(--card-bg)',
        transition: 'all 0.2s'
      }}
    >
      <div style={{ fontSize: '48px', marginBottom: '12px' }}>📚</div>
      <p style={{ fontSize: '18px', color: 'var(--text-muted)', marginBottom: '12px' }}>
        اسحب كتبك هنا
      </p>
      {children}
    </div>
  );
};

export default DropZone;