import { useState, useEffect, useRef } from 'react';
import { classifyParagraphs, findEchoes } from '../api/writing';
import { splitParagraphs, toArabicDigits } from '../utils';
import ClassifierBadge from './ClassifierBadge';
import LinkPreview from './LinkPreview';
import useWordSuggestions from './WordSuggestions';
import useSelectionBar from './SelectionBar';
import { SpellingMarks, useSpelling, useSpellingSwitch } from './Spelling';
import { Line, plainLine, toggleLines, wrapSelection } from '../markdown';

export const NO_LABELS = { state: 'idle', rows: {} };

const TOOLS = [
  { label: 'عنوان', title: 'عنوان (# في أول السطر)', run: el => toggleLines(el, '## ') },
  { label: 'غامق', title: 'غامق (Ctrl+B)', run: el => wrapSelection(el, '**') },
  { label: 'مائل', title: 'مائل (Ctrl+I)', run: el => wrapSelection(el, '*') },
  { label: 'اقتباس', title: 'اقتباس (> في أول السطر)', run: el => toggleLines(el, '> ') },
  { label: 'قائمة', title: 'قائمة (* في أول السطر)', run: el => toggleLines(el, '* ') }
];

/* An invisible copy of the text behind it, to mark the place the assistant works on. */
function Marked({ text, mark, kind }) {
  const ref = useRef(null);
  useEffect(() => { if (kind === 'added') ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [mark?.start, mark?.end, kind]);
  if (!mark) return null;
  return (
    <div className={`ed-back ${kind}`} aria-hidden="true">
      {text.slice(0, mark.start)}
      {mark.start === mark.end ? <span className="ed-here" ref={ref} /> : <mark ref={ref}>{text.slice(mark.start, mark.end)}</mark>}
      {text.slice(mark.end)}{'\n'}
    </div>
  );
}

const SUGGEST_KEY = 'echo_word_suggestions';
const readSuggest = () => { try { return localStorage.getItem(SUGGEST_KEY) !== 'off'; } catch { return true; } };

export default function Editor({ projectId, node, content, onChange, onSelectionChange, onEchoClick, previewUrl, onOpenFiles, jump, labels, labelsKey, onLabels, place, preview, added, onBar, barRef }) {
  const [view, setView] = useState('write');
  const [echoes, setEchoes] = useState({});
  const textareaRef = useRef(null);
  const classifyTimer = useRef(null);
  const [suggest, setSuggest] = useState(readSuggest);
  const suggestions = useWordSuggestions(textareaRef, projectId, suggest);

  const bar = useSelectionBar(textareaRef, content, node?.id, onBar, barRef);

  const toggleSuggest = () => {
    const on = !suggest;
    setSuggest(on);
    try { localStorage.setItem(SUGGEST_KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
  };

  /* Another file never shows the previous one's marks. */
  useEffect(() => { setEchoes({}); }, [node?.id]);

  const isText = node && (node.type === 'txt' || node.type === 'md');
  const isMd = node?.type === 'md';   // in a plain text file a mark is only a character

  const [spellingOn] = useSpellingSwitch();
  const spelling = useSpelling(projectId, node?.id, content || '', !!isText && spellingOn && view === 'write');
  const fixAt = (mark) => mark && suggestions.openFix(mark, spelling.ignore);
  const markAt = (i) => spelling.marks.find(m => i >= m.start && i <= m.end);
  const fixNext = () => {
    const el = textareaRef.current;
    const mark = spelling.marks.find(m => m.end > el.selectionEnd) || spelling.marks[0];
    if (!mark) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(mark.end, mark.end);
    el.parentNode.querySelector(`.spell [data-at="${mark.start}"]`)?.scrollIntoView({ block: 'center' });
    fixAt(mark);
  };

  /* Opened from a search result: show that paragraph. */
  const hit = useRef(null);
  useEffect(() => { if (jump) setView('formatted'); }, [jump]);
  useEffect(() => { if (added) setView('write'); }, [added]);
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
        await classifyParagraphs(node.id, isMd ? paragraphs.map(plainLine) : paragraphs, () => alive, onLabels);
      } catch (err) { if (alive) onLabels({ state: err?.code === 'classifier_missing' ? 'missing' : 'idle', rows: {} }); }
      try { await findEchoes(node.id, paragraphs, () => alive, setEchoes); }
      catch { /* the search model is not installed yet */ }
    }, 2500);   // heavy work: only once the writer has really stopped
    return () => { alive = false; clearTimeout(classifyTimer.current); };
  }, [content, node?.id, isText, labelsKey]);

  const reportSelection = () => {
    const el = textareaRef.current;
    if (!el || !onSelectionChange) return;
    const { selectionStart, selectionEnd } = el;
    onSelectionChange({ start: selectionStart, end: selectionEnd });
    bar.follow();
  };

  const useTool = (tool) => { tool.run(textareaRef.current); reportSelection(); };
  const onKeyDown = (e) => {
    const tool = isMd && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && { b: TOOLS[1], i: TOOLS[2] }[e.key.toLowerCase()];
    if (tool) { e.preventDefault(); useTool(tool); return; }
    if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); suggestions.hide(); reportSelection(); bar.ask(); return; }
    if (e.key === 'Escape' && bar.isOpen) { e.preventDefault(); bar.close(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'Period') { e.preventDefault(); fixAt(markAt(e.target.selectionStart)); return; }
    suggestions.onKeyDown(e);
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
        {view === 'write' && isText && spelling.marks.length > 0 && (
          <button type="button" className="ws-suggest sp-next" onMouseDown={(e) => e.preventDefault()} onClick={fixNext} title="انتقل إلى الكلمة التالية (Ctrl+. عند الكلمة)">
            الإملاء: {toArabicDigits(spelling.marks.length)} للمراجعة
          </button>
        )}
        <div className="seg vm" role="group" aria-label="طريقة العرض">
          <button type="button" className={view === 'write' ? 'on' : ''} onClick={() => setView('write')}>كتابة</button>
          <button type="button" className={view === 'formatted' ? 'on' : ''} onClick={() => setView('formatted')}>{isMd ? 'عرض منسّق' : 'قراءة'}</button>
        </div>
      </div>

      <div className="page">
        {view === 'write' ? (<>
          {isMd && <div className="ed-tools" role="toolbar" aria-label="تنسيق">
            {TOOLS.map(t => (
              <button type="button" key={t.label} title={t.title} onMouseDown={(e) => e.preventDefault()} onClick={() => useTool(t)}>{t.label}</button>
            ))}
          </div>}
          <div className="ed-wrap">
          <Marked text={content} mark={preview || added || place} kind={preview ? 'preview' : added ? 'added' : 'place'} />
          <SpellingMarks text={content} marks={spelling.marks} />
          <textarea
            ref={textareaRef}
            className="editor-input"
            value={content}
            onChange={(e) => { spelling.typed(e.target.selectionEnd); onChange(e.target.value); suggestions.onTyped(e); }}
            onKeyDown={onKeyDown}
            onBlur={() => { suggestions.hide(); spelling.rest(); }}
            onMouseDown={suggestions.hide}
            onSelect={reportSelection}
            onKeyUp={reportSelection}
            onClick={(e) => { reportSelection(); spelling.rest(); const { selectionStart: a, selectionEnd: b } = e.target; if (a === b) fixAt(markAt(a)); }}
            placeholder="ابدأ الكتابة هنا..."
            spellCheck={!spellingOn}
            lang="ar"
            rows={1}
          />
          {suggestions.popup}
          {bar.popup}
          </div>
        </>) : (
          paragraphs.length === 0
            ? <p className="doc-empty">لا يوجد نص بعد</p>
            : paragraphs.map((para, i) => {
              const c = labels.rows[i]?.show ? labels.rows[i] : null;
              const isPoem = c?.label === 'شعر';
              const poemGoesOn = isPoem && labels.rows[i + 1]?.show && labels.rows[i + 1].label === 'شعر' && !echoes[i];
              /* One label for a run of the same kind: a poem is not marked verse by verse. */
              let next = i + 1;
              while (next < paragraphs.length && !paragraphs[next].trim()) next++;
              const showLabel = !!c && !(labels.rows[next]?.show && labels.rows[next].label === c.label);
              const hasChips = showLabel || !!echoes[i];
              return (
                <div className={`p${i === hitIndex ? ' found' : ''}${poemGoesOn ? ' verse' : ''}`} key={i} ref={i === hitIndex ? hit : null}>
                  <div className={isPoem ? 't ed-poem' : 't'}>
                    {isMd ? <Line line={para} /> : <p className="ed-para">{para}</p>}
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