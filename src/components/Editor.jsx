import { useState, useEffect, useRef } from 'react';
import { classifyParagraphs, findEchoes } from '../api/writing';
import { splitParagraphs } from '../utils';
import ClassifierBadge from './ClassifierBadge';
import LinkPreview from './LinkPreview';
import useWordSuggestions from './WordSuggestions';

const SUGGEST_KEY = 'echo_word_suggestions';
const readSuggest = () => { try { return localStorage.getItem(SUGGEST_KEY) !== 'off'; } catch { return true; } };

export default function Editor({ projectId, node, content, onChange, onSelectionChange, onEchoClick, previewUrl, onOpenFiles, jump }) {
  const [view, setView] = useState('write');
  const [classifications, setClassifications] = useState({});
  const [echoes, setEchoes] = useState({});
  const textareaRef = useRef(null);
  const classifyTimer = useRef(null);
  const [suggest, setSuggest] = useState(readSuggest);
  const suggestions = useWordSuggestions(textareaRef, projectId, suggest);

  const toggleSuggest = () => {
    const on = !suggest;
    setSuggest(on);
    try { localStorage.setItem(SUGGEST_KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
  };

  /* Another file never shows the previous one's marks. */
  useEffect(() => { setClassifications({}); setEchoes({}); }, [node?.id]);

  const isText = node && (node.type === 'txt' || node.type === 'md');

  /* Opened from a search result: show that paragraph. */
  const hit = useRef(null);
  useEffect(() => { if (jump) setView('formatted'); }, [jump]);
  useEffect(() => { if (jump && view === 'formatted') hit.current?.scrollIntoView({ block: 'center' }); }, [jump, view, node?.id]);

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
    let alive = true;
    if (classifyTimer.current) clearTimeout(classifyTimer.current);
    classifyTimer.current = setTimeout(async () => {
      const paragraphs = splitParagraphs(content);
      try {
        await classifyParagraphs(node.id, paragraphs, () => alive, setClassifications);
      } catch { /* classifier unavailable */ }
      try { await findEchoes(node.id, paragraphs, () => alive, setEchoes); }
      catch { /* the search model is not installed yet */ }
    }, 900);
    return () => { alive = false; clearTimeout(classifyTimer.current); };
  }, [content, node?.id, isText]);

  const reportSelection = () => {
    const el = textareaRef.current;
    if (!el || !onSelectionChange) return;
    const { selectionStart, selectionEnd, value } = el;
    /* The selected text, or the whole line the cursor is in. */
    const chosen = selectionEnd > selectionStart;
    const lineEnd = value.indexOf('\n', selectionStart);
    const start = chosen ? selectionStart : value.lastIndexOf('\n', selectionStart - 1) + 1;
    const end = chosen ? selectionEnd : lineEnd < 0 ? value.length : lineEnd;
    onSelectionChange({ text: value.slice(start, end), start, end });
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
  const hitIndex = jump ? paragraphs.findIndex(p => p.startsWith(jump.paragraph)) : -1;

  return (
    <div className="doc">
      <div className="hrow">
        <h2>{node.name}</h2>
        {view === 'write' && (
          <button type="button" className="ws-suggest" aria-pressed={suggest} onClick={toggleSuggest} title="كلمات من مشروعك ومكتبتك أثناء الكتابة">
            اقتراح الكلمات: {suggest ? 'مفعّل' : 'متوقف'}
          </button>
        )}
        <div className="seg vm" role="group" aria-label="طريقة العرض">
          <button type="button" className={view === 'write' ? 'on' : ''} onClick={() => setView('write')}>كتابة</button>
          <button type="button" className={view === 'formatted' ? 'on' : ''} onClick={() => setView('formatted')}>عرض منسّق</button>
        </div>
      </div>

      <div className="page">
        {view === 'write' ? (<>
          <textarea
            ref={textareaRef}
            className="editor-input"
            value={content}
            onChange={(e) => { onChange(e.target.value); suggestions.onTyped(e); }}
            onKeyDown={suggestions.onKeyDown}
            onBlur={suggestions.hide}
            onMouseDown={suggestions.hide}
            onSelect={reportSelection}
            onKeyUp={reportSelection}
            onClick={reportSelection}
            placeholder="ابدأ الكتابة هنا..."
            spellCheck
            lang="ar"
            rows={1}
          />
          {suggestions.popup}
        </>) : (
          paragraphs.length === 0
            ? <p className="doc-empty">لا يوجد نص بعد</p>
            : paragraphs.map((para, i) => {
              const c = classifications[i];
              const isPoem = c?.label === 'شعر';
              /* One label for a run of the same kind: a poem is not marked verse by verse. */
              let next = i + 1;
              while (next < paragraphs.length && !paragraphs[next].trim()) next++;
              const showLabel = !!c && classifications[next]?.label !== c.label;
              const hasChips = showLabel || !!echoes[i];
              return (
                <div className={i === hitIndex ? 'p found' : 'p'} key={i} ref={i === hitIndex ? hit : null}>
                  <div className={isPoem ? 't ed-poem' : 't'}>
                    <p className="ed-para">{para}</p>
                  </div>
                  {hasChips && (
                    <div className="chip-slot">
                      {showLabel && <ClassifierBadge label={c.label} confidence={c.confidence} />}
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