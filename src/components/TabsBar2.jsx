const X = () => (
  <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export default function TabsBar({ tabs, activeId, onSelect, onClose }) {
  if (tabs.length === 0) {
    return <p className="of-empty">لا توجد ملفات مفتوحة</p>;
  }
  return (
    <nav className="open-files" aria-label="الملفات المفتوحة">
      {tabs.map(n => (
        <button
          key={n.id}
          type="button"
          className={`of-tab${activeId === n.id ? ' on' : ''}`}
          onClick={() => onSelect(n.id)}
        >
          <span style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.name}</span>
          <span
            className="of-x"
            role="button"
            tabIndex={0}
            aria-label={`إغلاق ${n.name}`}
            onClick={(e) => { e.stopPropagation(); onClose(n.id); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onClose(n.id); } }}
          >
            <X />
          </span>
        </button>
      ))}
    </nav>
  );
}