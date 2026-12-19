import { useState, useEffect, useRef } from 'react';
import { classifyParagraphs, findSelfEcho } from '../api';
import { splitParagraphs } from '../utils';
import ClassifierBadge from './ClassifierBadge';
import LinkPreview from './LinkPreview';

export default function Editor({ node, content, onChange, onSelectionChange, onEchoClick, previewUrl, onOpenFiles }) {
  const [view, setView] = useState('write');
  const [classifications, setClassifications] = useState([]);
  const [echoes, setEchoes] = useState({});
  const textareaRef = useRef(null);
  const classifyTimer = useRef(null);

  const isText = node && (node.type === 'txt' || node.type === 'md');

  const grow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };

  useEffect(() => { grow(); }, [content, view, node?.id]);
  useEffect(() => {
    window.addEventListener('resize', grow);
    if (document.fonts?.ready) document.fonts.ready.then(grow).catch(() => {});
    return () => window.removeEventListener('resize', grow);
  }, []);

  useEffect(() => {
    if (!isText) return;
    if (classifyTimer.current) clearTimeout(classifyTimer.current);
    classifyTimer.current = setTimeout(async () => {
      const paragraphs = splitParagraphs(content);
      try {
        const rows = await classifyParagraphs(node.id, paragraphs);
        setClassifications(rows);
        const found = {};
        for (let i = 0; i < paragraphs.length; i++) {
          const res = await findSelfEcho(node.id, paragraphs[i]);
          if (res.has_echo) found[i] = res.snippet;
        }
        setEchoes(found);
      } catch { /* classifier unavailable */ }
    }, 900);
    return () => clearTimeout(classifyTimer.current);
  }, [content, node?.id, isText]);

  const reportSelection = () => {
    const el = textareaRef.current;
    if (!el || !onSelectionChange) return;
    const { selectionStart, selectionEnd, value } = el;
    const selected = value.slice(selectionStart, selectionEnd);
    const paragraphIndex = Math.max(0, splitParagraphs(value.slice(0, selectionStart)).length - 1);
    onSelectionChange({
      text: selected || splitParagraphs(value)[paragraphIndex] || '',
      paragraphIndex,
      hasSelection: selectionEnd > selectionStart
    });
  };

  if (!node) {
    return (
      <div className="editor-idle">
        <span>لا يوجد ملف مفتوح على المكتب.</span>
        {onOpenFiles && (
          <button type="button" className="idle-btn" onClick={onOpenFiles}>افتح قائمة الملفات</button>
        )}
      </div>
    );
  }

  if (node.type === 'link') return <LinkPreview node={node} />;

  if (node.type === 'pdf' || node.type === 'png') {
    return (
      <div className="doc">
        <div className="page">
          <div className="asset-card">
            <div className="asset-name">{node.name}</div>
            {previewUrl ? (
              node.type === 'png'
                ? <img src={previewUrl} alt={node.name} className="asset-img" />
                : <iframe title={node.name} src={previewUrl} className="asset-frame" />
            ) : (
              <p className="asset-hint">
                اسحب الملف إلى مجلد في هذه الجلسة لعرضه هنا · {node.size || ''}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const paragraphs = splitParagraphs(content);

  return (
    <div className="doc">
      <div className="hrow">
        <h2>{node.name}</h2>
        <div className="seg vm" role="group" aria-label="طريقة العرض">
          <button type="button" className={view === 'write' ? 'on' : ''} onClick={() => setView('write')}>كتابة</button>
          <button type="button" className={view === 'formatted' ? 'on' : ''} onClick={() => setView('formatted')}>عرض منسّق</button>
        </div>
      </div>

      <div className="page">
        {view === 'write' ? (
          <textarea
            ref={textareaRef}
            className="editor-input"
            value={content}
            onChange={(e) => onChange(e.target.value)}
            onSelect={reportSelection}
            onKeyUp={reportSelection}
            onClick={reportSelection}
            placeholder="ابدأ الكتابة هنا..."
            spellCheck={false}
            rows={1}
          />
        ) : (
          paragraphs.length === 0
            ? <p className="doc-empty">لا يوجد نص بعد</p>
            : paragraphs.map((para, i) => {
              const c = classifications[i];
              const isPoem = c?.label === 'قصيدة';
              const hasChips = !!c?.label || !!echoes[i];
              return (
                <div className="p" key={i}>
                  <div className={isPoem ? 't ed-poem' : 't'}>
                    <p className="ed-para">{para}</p>
                  </div>
                  {hasChips && (
                    <div className="chip-slot">
                      {c?.label && <ClassifierBadge label={c.label} confidence={c.confidence} certainty={c.certainty} />}
                      {echoes[i] && (
                        <button type="button" className="ed-echo" onClick={() => onEchoClick(echoes[i])}>صدى</button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
        )}
      </div>
    </div>
  );
}