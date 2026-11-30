import { toArabicDigits } from '../utils';

const SnippetCard = ({ snippet, selected, onSelect }) => {
  return (
    <div 
      onClick={onSelect}
      className="card" 
      style={{ 
        padding: '16px', 
        cursor: onSelect ? 'pointer' : 'default',
        border: selected ? '2px solid var(--primary-teal)' : '1px solid var(--border)',
        transition: 'all 0.2s'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '8px' }}>
        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
          {snippet.source}
          {snippet.source_type === 'project' && ' · مشروع سابق'}
          {snippet.source_type === 'library' && ' · من المكتبة'}
        </div>
        <span className="badge badge-teal" style={{ fontSize: '12px' }}>
          {toArabicDigits(Math.round(snippet.similarity * 100))}٪ تشابه
        </span>
      </div>
      
      <div style={{ 
        fontSize: '15px', 
        lineHeight: '1.8',
        padding: '8px',
        background: 'var(--bg-cream)',
        borderRadius: '6px',
        fontStyle: snippet.is_generated ? 'italic' : 'normal'
      }}>
        {snippet.text}
      </div>
      
      {onSelect && (
        <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input 
            type="radio" 
            checked={selected} 
            onChange={() => {}}
            style={{ cursor: 'pointer' }}
          />
          <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            {snippet.is_generated ? 'نص مولّد' : 'نص مقتبس'}
          </span>
        </div>
      )}
    </div>
  );
};

export default SnippetCard;