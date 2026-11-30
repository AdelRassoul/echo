import { useState } from 'react';

const ClassifierBadge = ({ label, confidence, certainty }) => {
  const [showTooltip, setShowTooltip] = useState(false);
  
  const getBadgeStyle = () => {
    if (label === 'حوار') return { background: 'rgba(0, 95, 115, 0.1)', color: 'var(--primary-teal)' };
    if (label === 'قصيدة') return { background: 'var(--accent-amber-light)', color: 'var(--accent-amber)' };
    if (label === 'سرد') return { background: 'rgba(42, 157, 143, 0.1)', color: 'var(--success)' };
    return { background: '#e9ecef', color: 'var(--text-muted)' };
  };
  
  const getCertaintyText = () => {
    if (certainty === 'confident') return 'واثق';
    if (certainty === 'likely') return 'على الأرجح';
    return 'غير مؤكد';
  };
  
  const badgeStyle = getBadgeStyle();
  const isUncertain = certainty === 'uncertain';
  
  return (
    <div 
      style={{ 
        position: 'relative', 
        display: 'inline-block',
        opacity: isUncertain ? 0.6 : 1
      }}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <span 
        className="badge" 
        style={{ 
          ...badgeStyle,
          fontSize: '12px',
          padding: '3px 10px',
          cursor: 'help'
        }}
      >
        {label}
      </span>
      
      {showTooltip && (
        <div style={{
          position: 'absolute',
          bottom: '100%',
          right: 0,
          marginBottom: '8px',
          background: 'var(--text-dark)',
          color: 'white',
          padding: '8px 12px',
          borderRadius: '6px',
          fontSize: '13px',
          whiteSpace: 'nowrap',
          zIndex: 1000
        }}>
          <div>{getCertaintyText()} · {Math.round(confidence * 100)}%</div>
        </div>
      )}
    </div>
  );
};

export default ClassifierBadge;