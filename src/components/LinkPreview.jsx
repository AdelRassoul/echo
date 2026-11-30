const LinkPreview = ({ node }) => {
  const url = node.url || '';
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '16px', gap: '12px', overflow: 'hidden' }}>
      <div className="card" style={{ padding: '12px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <span style={{ fontSize: '22px' }}>🔗</span>
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <div style={{ fontWeight: 'bold' }}>{node.name}</div>
          <div dir="ltr" style={{ fontSize: '13px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{url}</div>
        </div>
        <button className="btn-secondary" onClick={() => window.open(url, '_blank', 'noopener')}>فتح في تبويب جديد</button>
      </div>
      <iframe title={node.name} src={url} style={{ flex: 1, width: '100%', border: '1px solid var(--border)', borderRadius: '10px', background: 'white' }} />
      <p style={{ fontSize: '13px', color: 'var(--text-muted)', textAlign: 'center' }}>
        بعض المواقع تمنع العرض داخل التطبيق — استخدم زر «فتح في تبويب جديد»
      </p>
    </div>
  );
};

export default LinkPreview;