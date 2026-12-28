import { useEffect, useState } from 'react';
import { getProjectAnalysis } from '../api/writing';
import { toArabicDigits } from '../utils';

const CERTAINTY = { confident: 'واثق', likely: 'محتمل', uncertain: 'غير مؤكد' };
const percent = (x) => `${toArabicDigits(Math.round(x * 100))}٪`;
const number = (x) => toArabicDigits(String(x).replace('.', '٫'));

const Rows = ({ rows }) => rows.map(r => (
  <div key={r.name} className={`an-row${r.certainty === 'uncertain' ? ' unsure' : ''}`}>
    <span>{r.name}</span>
    <div className="an-bar" aria-hidden="true"><i style={{ width: `${Math.round(r.score * 100)}%` }} /></div>
    <em>{CERTAINTY[r.certainty]}</em>
  </div>
));

/* Everything here is worked out on this computer from the saved text. */
export default function ProjectAnalysis({ projectId, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    getProjectAnalysis(projectId)
      .then(r => { if (alive) setData(r); })
      .catch(err => { if (alive) setError(err?.message || 'تعذّر تحليل المشروع'); });
    return () => { alive = false; };
  }, [projectId]);

  const basis = data && (data.read
    ? `اعتمادًا على ${toArabicDigits(data.read)} مقطعًا${data.read < data.passages ? ` موزّعة على المشروع، من أصل ${toArabicDigits(data.passages)}` : ''}`
    : `${toArabicDigits(data.style.words)} كلمة`);

  return (
    <section className="an" aria-label="تحليل المشروع">
      <div className="an-head">
        <h2>تحليل المشروع</h2>
        <button type="button" className="ws-suggest" onClick={onClose}>العودة إلى المحرر</button>
      </div>
      {error && <p className="an-note" role="alert">{error}</p>}
      {!data && !error && <p className="an-note" role="status">نقرأ مشروعك… قد يستغرق ذلك نصف دقيقة.</p>}
      {data && (
        <>
          <p className="an-note">{basis}</p>
          <div className="an-grid">
            <div className="an-card">
              <h3>النوع</h3>
              {data.types ? <Rows rows={data.types} />
                : <p className="an-note">{!data.classifier ? 'المصنّف غير مثبَّت بعد.' : 'النص قصير، ويحتاج التصنيف إلى ثلاثة مقاطع على الأقل.'}</p>}
            </div>
            <div className="an-card">
              <h3>الأنواع الأدبية</h3>
              {data.genres?.length ? <Rows rows={data.genres} /> : <p className="an-note">{data.genres ? 'لا نوع أدبيًا واضحًا.' : '—'}</p>}
            </div>
            <div className="an-card">
              <h3>الأسلوب</h3>
              <dl className="an-style">
                <div><dt>كلمة في الجملة</dt><dd>{number(data.style.words_per_sentence)}</dd></div>
                <div><dt>تنوع المفردات</dt><dd>{number(data.style.variety)}</dd></div>
                <div><dt>حوار</dt><dd>{percent(data.style.dialogue)}</dd></div>
                <div><dt>أسئلة وتعجب</dt><dd>{percent(data.style.questions)}</dd></div>
              </dl>
            </div>
            <div className="an-card">
              <h3>كلمات تعود إليها</h3>
              {data.topics.length ? <div className="an-words">{data.topics.map(t => <span key={t}>{t}</span>)}</div> : <p className="an-note">لا كلمات متكررة بعد.</p>}
            </div>
            <div className="an-card wide">
              <h3>كتب من مكتبتك قريبة من كتابتك</h3>
              {data.close_books.books.length ? data.close_books.books.map(b => (
                <div key={b.title} className="an-row">
                  <span>{b.title}</span>
                  <div className="an-bar" aria-hidden="true"><i style={{ width: `${Math.round((b.paragraphs / data.close_books.compared) * 100)}%` }} /></div>
                  <em>الأقرب إلى {toArabicDigits(b.paragraphs)} من {toArabicDigits(data.close_books.compared)} فقرة</em>
                </div>
              )) : <p className="an-note">أضف كتبًا إلى مكتبتك لنقارنها بكتابتك.</p>}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
