import SnippetCard from './SnippetCard';

const EchoDialog = ({ snippet, onClose }) => (
  <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
    <div className="card" style={{ maxWidth: '560px', width: '92%', padding: '22px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
        <h3 style={{ margin: 0, fontSize: '19px' }}>صدى · نص مشابه سابق</h3>
        <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '22px', cursor: 'pointer' }}>×</button>
      </div>
      <SnippetCard snippet={snippet} />
      <button className="btn-secondary" onClick={onClose} style={{ width: '100%', marginTop: '14px', padding: '10px' }}>إغلاق</button>
    </div>
  </div>
);

export default EchoDialog;