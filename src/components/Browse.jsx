import { useEffect, useRef, useState } from 'react';
import { findReferences } from '../api/library';
import { readKind } from '../api/writing';
import { toArabicDigits } from '../utils';
import Match from './Match';
import { isPhone } from '../phone/client';

const CERTAINTY = { confident: 'واثق', likely: 'محتمل', uncertain: 'غير مؤكد' };
const REST = 900;   // the writer has stopped at this paragraph

const Bars = ({ rows }) => rows.map(r => (
  <div key={r.name} className={`an-row${r.certainty === 'uncertain' ? ' unsure' : ''}`}>
    <span>{r.name}</span>
    <div className="an-bar" aria-hidden="true"><i style={{ width: `${Math.round(r.score * 100)}%` }} /></div>
    <em>{toArabicDigits(Math.round(r.score * 100))}٪ {CERTAINTY[r.certainty]}</em>
  </div>
));

/* What the classifier reads in this paragraph, all of it: every likely type, and the genres. */
function Kind({ paragraphs, index, missing }) {
  const [seen, setSeen] = useState(null);
  const [error, setError] = useState('');
  const text = paragraphs[index]?.trim() || '';
  const latest = useRef(paragraphs);
  latest.current = paragraphs;

  useEffect(() => {
    let alive = true;
    setError('');
    if (!text || missing) { setSeen(null); return undefined; }
    const timer = setTimeout(() => readKind(latest.current, index)
      .then(r => { if (alive) setSeen(r); })
      .catch(err => { if (alive) { setSeen(null); setError(err?.message || 'تعذّر التصنيف'); } }), REST);
    return () => { alive = false; clearTimeout(timer); };
  }, [text, index, missing]);

  if (missing) return null;
  return (
    <section className="as-group" aria-label="نوع النص">
      <h3>نوع هذه الفقرة</h3>
      {!text ? <p className="as-says">ضع المؤشر في فقرة ليقرأها المصنّف.</p>
        : error ? <p className="as-says" role="alert">{error}</p>
        : !seen ? <p className="as-says" role="status">يقرأ المصنّف…</p>
        : !seen.types ? <p className="as-says">الفقرة قصيرة. اكتب {toArabicDigits(seen.missing)} حرفًا بعد ليعرف المصنّف نوعها.</p>
        : (
          <>
            <Bars rows={seen.types} />
            {seen.genres.length > 0 && <><h4>أجواؤها</h4><Bars rows={seen.genres} /></>}
            <p className="as-says">{isPhone ? 'يقرؤها مصنّف صدى على الخادم ولا تُحفظ هناك.' : 'يقرؤها المصنّف على جهازك.'} وحين يثق بالنوع، يكتب المساعد بما يوافقه.</p>
          </>
        )}
    </section>
  );
}

/* Passages like the words the writer selected, to look at and to go to. Without a selection
   nothing is searched. Nothing here is sent anywhere. */
function Echoes({ userId, selected: passage, hide, onOpen }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const latest = useRef(hide);
  latest.current = hide;

  useEffect(() => {
    let alive = true;
    setError('');
    if (!passage) { setList(null); return undefined; }
    const timer = setTimeout(() => findReferences(userId, passage, { limit: 5, hide: latest.current })
      .then(l => { if (alive) setList(l); })
      .catch(err => { if (alive) { setList(null); setError(err?.message || 'تعذّر البحث'); } }), REST);
    return () => { alive = false; clearTimeout(timer); };
  }, [userId, passage]);

  return (
    <section className="as-group" aria-label="صدى">
      <h3>صدى ما تحدّده في كتبك ومشاريعك</h3>
      {!passage ? <p className="as-says">حدّد جملة أو فقرة لترى ما يشبهها.</p>
        : error ? <p className="as-says" role="alert">{error}</p>
        : !list ? <p className="as-says" role="status">نبحث…</p>
        : !list.length ? <p className="as-says">لا شيء يشبهها بعد.</p>
        : list.map(r => (
          <button type="button" key={r.key} className="as-card br-echo" onClick={() => onOpen(r)}>
            <small>{r.own ? 'من كتابتك · ' : ''}{r.label}<Match r={r} /></small>
            <span>{r.text}</span>
            <b>{r.own ? 'اذهب إليها' : 'افتح الكتاب عندها'}</b>
          </button>
        ))}
    </section>
  );
}

/* The side's second tab: to look around while writing. It never adds anything to a request. */
export default function Browse({ userId, isText, selected, paragraphs, index, missing, hide, onOpen, books, children }) {
  return (
    <div className="as-panel">
      {isText && <Kind paragraphs={paragraphs} index={index} missing={missing} />}
      {books}
      {isText && <Echoes userId={userId} selected={selected} hide={hide} onOpen={onOpen} />}
      {children}
    </div>
  );
}
