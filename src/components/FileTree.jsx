import { useState, useEffect, useRef } from 'react';
import { toArabicDigits } from '../utils';

const CaretDown = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="M2.5 4.5 L6 8 L9.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const FolderGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

const ICONS = {
  txt: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  ),
  md: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 18V6l4 6 4-6v12" />
      <path d="M14 18V6l4 6 4-6v12" />
    </svg>
  ),
  pdf: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <path d="M9 15v-4h2a2 2 0 0 1 0 4H9" />
      <line x1="15" y1="11" x2="15" y2="15" />
      <line x1="15" y1="11" x2="17" y2="11" />
    </svg>
  ),
  png: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  ),
  link: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  )
};

export default function FileTree({
  tree, selectedId, collapsed, onToggle, onOpenNode,
  onCreateRequest, onDeleteNode, onRenameNode, onDropFiles
}) {
  const [menuFor, setMenuFor] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editVal, setEditVal] = useState('');
  const [dragOver, setDragOver] = useState(null);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!menuFor) return;
    const down = (e) => { if (!e.target.closest('.wmenu') && !e.target.closest('.wdot')) setMenuFor(null); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [menuFor]);

  const childrenOf = (pid) => tree.filter(n => n.parentId === pid);

  const commitRename = (node) => {
    const name = editVal.trim();
    setEditingId(null);
    if (name && name !== node.name) onRenameNode(node, name);
  };

  const renderLevel = (parentId) => {
    const children = childrenOf(parentId);
    if (children.length === 0) return null;
    return (
      <ul className={parentId === null ? 'list' : 'kids'}>
        {children.map(n => {
          const isFolder = n.type === 'folder';
          const isOpen = !collapsed[n.id];
          const kids = isFolder ? childrenOf(n.id).length : 0;
          return (
            <li key={n.id}>
              <div
                className={`ti${selectedId === n.id ? ' on' : ''}${n.pending ? ' pending' : ''}`}
                style={{ background: dragOver === n.id ? 'var(--soft)' : undefined }}
                onDragOver={(e) => { if (isFolder) { e.preventDefault(); setDragOver(n.id); } }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => {
                  if (!isFolder) return;
                  e.preventDefault(); setDragOver(null);
                  onDropFiles(n.id, Array.from(e.dataTransfer.files));
                }}
              >
                {isFolder ? (
                  <button type="button" className={`wcaret${isOpen ? '' : ' closed'}`} onClick={() => onToggle(n.id)} aria-label={isOpen ? 'طي القسم' : 'فتح القسم'}>
                    <CaretDown />
                  </button>
                ) : (
                  <span className="wcaret" style={{ visibility: 'hidden' }} aria-hidden="true" />
                )}

                <span className="wicon">{isFolder ? <FolderGlyph /> : (ICONS[n.type] || ICONS.txt)}</span>

                {editingId === n.id ? (
                  <input
                    className="wrename"
                    value={editVal}
                    autoFocus
                    onChange={(e) => setEditVal(e.target.value)}
                    onBlur={() => commitRename(n)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(n);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className={`nm ${isFolder ? 'folder' : 'file'}`}
                    onClick={() => (isFolder ? onToggle(n.id) : onOpenNode(n))}
                  >
                    {n.name}
                  </button>
                )}

                {isFolder && kids > 0 && <span className="n">{toArabicDigits(kids)}</span>}
                {!isFolder && <span className="bd">{n.type}</span>}

                <button
                  type="button"
                  className="wdot"
                  aria-label={`خيارات ${n.name}`}
                  onClick={() => setMenuFor(menuFor === n.id ? null : n.id)}
                >
                  ⋯
                </button>

                {menuFor === n.id && (
                  <div className="wmenu" role="menu">
                    {isFolder && (
                      <button type="button" role="menuitem" onClick={() => { setMenuFor(null); onCreateRequest(n.id); }}>
                        إضافة داخل القسم…
                      </button>
                    )}
                    <button type="button" role="menuitem" onClick={() => { setMenuFor(null); setEditingId(n.id); setEditVal(n.name); }}>
                      إعادة تسمية
                    </button>
                    <button type="button" role="menuitem" className="danger" onClick={() => { setMenuFor(null); onDeleteNode(n); }}>
                      حذف
                    </button>
                  </div>
                )}
              </div>

              {isFolder && isOpen && renderLevel(n.id)}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div ref={rootRef}>
      {tree.length === 0
        ? <p className="tree-empty">المخطوطة فارغة بعد.<br />أضف أول قسم أو ملف من «+ جديد».</p>
        : renderLevel(null)}
    </div>
  );
}