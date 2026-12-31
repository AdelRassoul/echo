import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { findReferences } from '../api/library';
import References from './References';
import SavedResults from './SavedResults';
import Browse from './Browse';
import ModeSwitch from './ModeSwitch';
import { usePrivate } from '../api/mode';
import { downloadClassifier, getClassifier, getProjectAnalysis } from '../api/writing';
import {
  MAX_TEXT, MOST_AROUND, SERVICES, canAskAi, costOf, copiedFrom, getKeyLeft, getQuota, markUsed, ownUsedToday, readOwnKey, saveResults, suggestBooks, webSnippets, write
} from '../api/ai';
import { getSettings, updateSettings } from '../api/local';
import { follow, isCursor } from '../insert';
import { splitParagraphs, toArabicDigits } from '../utils';
import { plainLine } from '../markdown';

/* `on`: what the action works with. "passage" is the selection, or the line the cursor is in.
   `sends`: what leaves the device, said before the click. */
const NEAREST = 3;   // similar passages taken when Echo chooses
const ACTIONS = [
  { id: 'continue', label: 'أكمل', about: 'تتمة من حيث المؤشر', writes: true, on: 'place' },
  { id: 'rephrase', label: 'صياغة بديلة', about: 'ثلاث صيغ للنص المحدد', writes: true, on: 'selection' },
  { id: 'longer', label: 'أطِل', about: 'النص المحدد بتفصيل أكثر', writes: true, on: 'selection' },
  { id: 'inspire', label: 'إلهام', about: 'أسئلة وأفكار تخص الفقرة', writes: true, on: 'passage' },
  { id: 'summary', label: 'لخّص', about: 'يُرسل النص المحدد وحده دائمًا', writes: true, on: 'selection', alone: true },
  { id: 'custom', label: 'نفّذ طلبي', about: '', writes: true, on: 'passage', wish: true },
  { id: 'web', label: 'ابحث في الويب', about: 'مقاطع من ويكي مصدر وويكيبيديا تشبه هذه الفقرة. تُرسل الفقرة.', on: 'passage', sends: true },
  { id: 'books', label: 'اقترح كتبًا', about: 'كتب مؤكدة في الفهارس. يُرسل ملخص مشروعك، لا نصه.', on: 'project', sends: true }
];
/* How much goes with a writing request. */
const LEVELS = [
  { id: 'generic', label: 'عام', says: (t) => `يُرسل: ${t} وطلبك، لا غير.` },
  { id: 'normal', label: 'عادي', says: (t) => `يُرسل: ${t} وما حوله، ليوافق سياقه.` },
  { id: 'echo', label: 'صدى', says: (t) => `يُرسل: ${t} وما حوله، ومعه مقاطع شبيهة من كتبك ومشاريعك.` }
];
const BEFORE = 2500, AFTER = 1200;   // letters of what is around
/* Ways to get a book. The first four were found for this book; the others open a search for it. */
const GET = {
  free: (w) => `اقرأه أو نزّله مجانًا: ${w.where}`,
  borrow: (w) => `استعره: ${w.where}`,
  buy: (w) => `اشترِه: ${w.where}${w.price ? `، ${toArabicDigits(w.price)}` : ''}`,
  sample: (w) => `اقرأ جزءًا منه: ${w.where}`,
  find: () => 'ابحث عنه في المكتبات العامة',
  shops: (w) => (w.where === 'Google' ? 'ابحث عنه في المتاجر' : 'ابحث عنه في نيل وفرات')
};
const MIN_LETTERS = 70;   // the classifier guesses wrongly on less
/* A passage of someone else goes into the text as a quotation, with its source. */
export const quote = (s, action) => {
  const source = action === 'web' ? `${s.title}، ${s.site}، ${s.url}` : [s.title, s.author].filter(Boolean).join('، ');
  return `«${s.text.replace(/\n+/g, ' ')}» (${source})`;
};
export const short = (text, n = 60) => (text.length > n ? `${text.slice(0, n).replace(/\s+\S*$/, '')}…` : text);
const ending = (text, n = 40) => (text.length > n ? `…${text.slice(-n).replace(/^\S*\s+/, '')}` : text);

/* What the cursor or selection means, in words. */
function describe(content, place) {
  if (!place) return null;
  const lineStart = content.lastIndexOf('\n', place.start - 1) + 1;
  const lineBreak = content.indexOf('\n', place.end);
  const line = content.slice(lineStart, lineBreak < 0 ? content.length : lineBreak).trim();
  const before = content.slice(0, place.end).trimEnd();
  const lastLine = before.slice(before.lastIndexOf('\n') + 1).trim();
  const index = Math.max(0, splitParagraphs(content.slice(0, place.start)).length - 1);
  const at = content.slice(0, place.start).split(/\n+/).length - 1;   // the helper's numbering
  if (!isCursor(place)) {
    const text = content.slice(place.start, place.end).trim();
    return text ? { selected: text, passage: text, before, index, line: at } : null;
  }
  return { selected: '', passage: line || lastLine, before, index, line: at, where: !before ? 'في بداية الملف' : line ? `بعد «${ending(lastLine)}»` : `في سطر فارغ بعد «${ending(lastLine)}»` };
}

/* The classifier is downloaded once, on a click. */
function GetClassifier({ onReady }) {
  const [now, setNow] = useState(null);
  const [error, setError] = useState('');
  const running = now?.state === 'downloading';

  useEffect(() => {
    let alive = true;
    const look = () => getClassifier().then(s => { if (!alive) return; setNow(s); if (s.state === 'ready') onReady(); }).catch(() => {});
    look();
    const timer = running ? setInterval(look, 1500) : null;
    return () => { alive = false; clearInterval(timer); };
  }, [running]);

  const start = () => { setError(''); downloadClassifier().then(setNow).catch(err => setError(err?.message || 'تعذّر بدء التنزيل')); };
  const mb = (n) => toArabicDigits(Math.round(n / 1e6));
  if (!now) return null;
  return (
    <div className="as-kind">
      <b>{running ? 'يُنزَّل المصنّف' : 'المصنّف غير مثبَّت'}</b>
      <small>{error || (running ? `${mb(now.downloaded_bytes)} من ${mb(now.total_bytes)} م.ب. تابع الكتابة.`
        : now.state === 'failed' ? 'توقف التنزيل. تحقق من الشبكة ثم تابعه.'
        : `يعرف نوع كل فقرة على جهازك، ولا يرسل نصك. يُنزَّل مرة واحدة (${mb(now.total_bytes)} م.ب).`)}</small>
      {!running && <button type="button" className="as-btn" onClick={start}>{now.state === 'failed' ? 'تابع التنزيل' : 'نزّل المصنّف'}</button>}
    </div>
  );
}

/* The classifier, in one line under the page. A press shows all it sees. */
export function KindLine({ labels, content, place, onOpen }) {
  const now = describe(content, place);
  if (labels.state === 'missing' || !now?.passage) return null;
  const mine = labels.rows[now.index];
  const missing = MIN_LETTERS - (now.passage.match(/\p{L}/gu) || []).length;
  const says = mine?.show ? `${mine.label} (${toArabicDigits(Math.round(mine.confidence * 100))}٪)`
    : mine ? `أقرب إلى ${mine.label}، غير مؤكد`
    : missing > 0 && !now.selected ? `اكتب ${toArabicDigits(missing)} حرفًا بعد ليُعرف` : labels.state === 'ready' ? 'لم يُعرف' : 'يقرأ…';
  return <button type="button" className="as-kindline" onClick={onOpen} title="ما يراه المصنّف في هذه الفقرة">نوع الفقرة: <b>{says}</b></button>;
}

/* What is left today: Echo's shared limit, or the writer's own key. */
function OwnQuota({ own }) {
  const [left, setLeft] = useState(undefined);   // undefined while asking
  useEffect(() => {   // `own` is a new object after each request
    let alive = true;
    getKeyLeft().then(l => { if (alive) setLeft(l); }).catch(() => { if (alive) setLeft(null); });
    return () => { alive = false; };
  }, [own]);
  const label = SERVICES.find(s => s.id === own.service)?.label;
  const used = `${toArabicDigits(ownUsedToday(own))} طلبًا اليوم من هذا المتصفح`;
  if (!left) {
    return (
      <div className="as-quota"><span>مفتاحك في {label}</span>
        <small>{used}. {own.service === 'gemini' ? 'لا تخبرنا Google بما بقي. اكتب حدّك اليومي في الإعدادات لنحسبه لك.'
          : own.service === 'claude' ? <>تحاسب Claude بالمال لا بعدد الطلبات. رصيدك في <a href="https://platform.claude.com/spending/billing" target="_blank" rel="noopener noreferrer">صفحة الفوترة</a>.</>
          : own.service === 'openrouter' ? (left === undefined ? 'نسأل عما بقي…' : 'لم تذكر الخدمة حدًّا لهذا المفتاح.') : 'يظهر ما بقي بعد أول طلب.'}</small>
      </div>
    );
  }
  const n = (x) => toArabicDigits(x);
  return (
    <div className="as-quota">
      <span>{left.per === 'usd' ? `بقي ${n(left.left)} من ${n(left.limit)} دولار على مفتاحك` : `بقي ${left.counted ? 'نحو ' : ''}${n(left.left)} من ${n(left.limit)} طلبًا ${left.per === 'day' ? 'اليوم ' : ''}على مفتاحك`}</span>
      <div className="an-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.round((left.left / Math.max(left.per === 'usd' ? .01 : 1, left.limit)) * 100))}%` }} /></div>
      <small>{left.counted ? `بحسب عدّ صدى: ${used}. استعمال المفتاح في مكان آخر لا يظهر هنا.` : `بحسب ${label}، لنموذج `}{!left.counted && <bdi>{own.model}</bdi>}{left.per === 'window' && '. تتجدد هذه الحصة تلقائيًا.'}</small>
    </div>
  );
}

function Quota({ quota, own }) {
  if (own) return <OwnQuota own={own} />;
  if (!quota) return null;
  if (!quota.ready) return <div className="as-quota"><span>المساعد الذكي غير مفعّل على الخادم</span><small>أضف مفتاحك من الإعدادات لتستعمله.</small></div>;
  return (
    <div className="as-quota">
      <span>بقي {toArabicDigits(quota.left)} من {toArabicDigits(quota.limit)} طلبًا اليوم</span>
      <div className="an-bar" aria-hidden="true"><i style={{ width: `${Math.round((quota.left / Math.max(1, quota.limit)) * 100)}%` }} /></div>
      {quota.left === 0 && <small>تتجدد غدًا، أو أضف مفتاحك من الإعدادات.</small>}
    </div>
  );
}

export default function AssistantPanel({ projectId, nodeId, isText, content, place, labels, onClassifierReady, onApply, onPreview, onBeforeAnalysis, settingsKey, side, tab, bar, barRef, onAsked, onOpen, isMd }) {
  const { user } = useApp();
  const [shown, setShown] = useState(null);   // { action, items, empty }
  const [aim, setAim] = useState(null);       // what the shown suggestions were made for
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [quota, setQuota] = useState(null);
  const [own, setOwn] = useState(readOwnKey);
  const [copied, setCopied] = useState('');
  const [skip, setSkip] = useState(() => getSettings(user.id).skippedBooks || []);
  const [level, setLevel] = useState(() => getSettings(user.id).aiContext || (getSettings(user.id).aiReferences ? 'echo' : 'normal'));
  const [auto, setAuto] = useState(() => getSettings(user.id).aiPick !== 'mine');
  const [wish, setWish] = useState('');       // the writer's own request; goes with any writing action
  const [whole, setWhole] = useState(false);  // the file goes with the request; chosen again for each file
  const [note, setNote] = useState('');
  const [refs, setRefs] = useState([]);       // chosen by the writer for the next request
  const [picking, setPicking] = useState(null);   // a request waiting for that choice
  const [where, setWhere] = useState('assistant');   // the tab the last answer belongs to
  const seq = useRef(0);
  const closed = usePrivate();   // full privacy: nothing is asked of any server

  const chooseLevel = (id) => { setLevel(id); updateSettings(user.id, { aiContext: id }); };
  const choosePick = (byEcho) => { setAuto(byEcho); updateSettings(user.id, { aiPick: byEcho ? 'auto' : 'mine' }); };

  useEffect(() => { seq.current++; setShown(null); setAim(null); setBusy(null); setError(''); setNote(''); setWhole(false); setPicking(null); }, [nodeId]);

  useEffect(() => {
    setOwn(readOwnKey());
    if (canAskAi()) getQuota().then(setQuota).catch(() => {});
  }, [settingsKey]);

  /* The answer may land below the buttons that asked for it. */
  const results = useRef(null);
  const [answers, setAnswers] = useState(0);
  useEffect(() => { if (answers) results.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [answers]);

  const was = useRef(content);
  useEffect(() => {
    const before = was.current;
    was.current = content;
    setAim(a => follow(a, before, content));
  }, [content, nodeId]);

  const now = isText ? describe(content, place) : null;
  const mine = now && labels.rows[now.index];
  const kind = mine?.show ? mine.label : null;

  const why = (action) => {
    if (action.on === 'project') return '';
    if (!isText) return 'افتح ملفًا نصيًا';
    if (action.on === 'selection' && !now?.selected) return 'حدّد نصًا أولًا';
    if (!now) return 'ضع المؤشر في النص';
    if (action.wish && !wish.trim()) return 'اكتب طلبك أولًا';
    if (!action.wish && !(action.on === 'place' ? now.before : now.passage)) return 'اكتب شيئًا أولًا';
    return '';
  };

  /* The same file counts too, except the words being worked on. */
  const isHere = (text) => (r) => r.own && String(r.node_id) === String(nodeId) && (r.index === now?.line || text.includes(r.text.trim()) || (text.length > 40 && r.text.includes(text)));
  /* The text to work on and, unless the level is "generic", what stands around it. */
  const parts = (action) => {
    let { start, end } = place;
    const insert = !!action.wish && isCursor(place);   // new text, at the cursor
    if (isCursor(place)) {
      start = content.lastIndexOf('\n', end - 1) + 1;
      if (action.id !== 'continue' && !insert) { const stop = content.indexOf('\n', end); end = stop < 0 ? content.length : stop; }
      /* A line just begun, or an empty one, says too little alone. */
      if (content.slice(start, end).trim().length < (action.id === 'continue' || insert ? 40 : 1)) start = Math.max(0, Math.min(start, content.slice(0, end).trimEnd().length - 600));
      const cut = content.slice(start, end);
      if (start > 0 && !/\s/.test(content[start - 1])) start += cut.search(/\s/) + 1;
    }
    const text = content.slice(start, end).trim();
    if (action.wish && whole) {
      /* When it is longer than one request takes, the part nearest to the place goes. */
      const all = { before: content.slice(0, start).trim(), after: content.slice(end).trim() };
      const half = MOST_AROUND / 2;
      const b = Math.min(all.before.length, Math.max(half, MOST_AROUND - all.after.length));
      return { text, insert, before: all.before.slice(all.before.length - b), after: all.after.slice(0, MOST_AROUND - b) };
    }
    if (action.alone || level === 'generic') return { text, insert };
    return { insert, text, before: content.slice(Math.max(0, start - BEFORE), start).trim(), after: content.slice(end, end + AFTER).trim() };
  };
  /* Similar passages, never ones that are already in what is sent. */
  const alreadyIn = (sent) => {
    const all = [sent.before, sent.text, sent.after].join('\n');
    return r => isHere(sent.text)(r) || (r.own && String(r.node_id) === String(nodeId) && all.includes(r.text.trim()));
  };
  const about = (action, sent) => (action.wish ? `${sent.text.slice(-600)} ${wish}` : sent.text.slice(-1200));
  const refsFor = async (action, sent) => {
    if (action.alone || level !== 'echo') return [];
    return findReferences(user.id, about(action, sent), { limit: NEAREST, hide: alreadyIn(sent) });
  };
  const written = (texts, used) => texts.map(text => {
    const from = copiedFrom(text, used);
    const title = used.length ? `بمراجع: ${used.map(r => r.label).join('، ')}`.slice(0, 300) : undefined;
    return { id: text, text, title, source: title, copied: from?.label };
  });
  const fetchers = {
    web: async () => {
      const r = await webSnippets(now.passage, kind);
      return { ...r, items: r.snippets.map(s => ({ ...s, id: s.url, source: `${s.site} · ${s.title}` })), empty: `لم نجد مقاطع مناسبة. بحثنا عن: ${r.queries.join('، ')}` };
    },
    books: async () => {
      await onBeforeAnalysis();
      const analysis = await getProjectAnalysis(projectId);
      if (!analysis.topics.length && !analysis.types) throw new Error('المشروع قصير بعد. اكتب المزيد ثم عد إلى هنا.');
      const r = await suggestBooks(analysis, skip);
      return { ...r, items: r.books.map(b => ({ ...b, id: b.url })), empty: 'لم يؤكد أي فهرس وجود الكتب المقترحة هذه المرة، فلم نعرضها. حاول مجددًا.' };
    }
  };

  /* `chosen`: the passages the writer has just picked, when they pick themselves. */
  const run = async (action, chosen) => {
    setError(''); setCopied(''); setNote('');
    const at = action.writes ? 'assistant' : 'browse';
    setWhere(at); onAsked(at);
    const asks = action.writes || action.sends;
    if (asks && closed) return;
    const sent = action.writes ? parts(action) : null;
    if ((sent ? sent.text : action.sends && action.on !== 'project' ? now.passage : '').length > MAX_TEXT) { setError(`النص أطول من ${toArabicDigits(MAX_TEXT)} حرف. حدّد جزءًا أقصر.`); return; }
    if (sent && !own && quota?.ready && costOf(sent) > quota.left && quota.left > 0) { setError(`يحتاج هذا الطلب إلى ${toArabicDigits(costOf(sent))} من طلباتك، وبقي ${toArabicDigits(quota.left)}. أزل «أرسل الملف كله».`); return; }
    if (asks && !navigator.onLine) { setError('لا يوجد اتصال بالإنترنت. ما عدا هذا يعمل كالمعتاد.'); return; }
    if (asks && !canAskAi()) { setError('سجّل الدخول مرة واحدة على هذا الجهاز. بعدها يكفي الاتصال بالإنترنت.'); return; }
    if (sent && !action.alone && level === 'echo' && !auto && !chosen) { barRef.current?.close(); setPicking({ action, sent }); return; }
    barRef.current?.close();
    const me = ++seq.current;
    setBusy(action.id);
    /* The place is followed from now on, so writing while waiting does not move the answer elsewhere. */
    setShown(null); setAim(place);
    const atCursor = isCursor(place);
    try {
      const used = chosen || (sent ? await refsFor(action, sent) : []);
      if (me !== seq.current) return;
      if (sent && !action.alone && level === 'echo' && !chosen && !used.length) setNote('لم نجد مقاطع شبيهة في كتبك ومشاريعك، فأُرسل النص وما حوله فقط.');
      let r;
      if (sent) {
        r = await write(action.id, { ...sent, ask: wish.trim(), refs: used }, kind);
        r = { ...r, items: written(r.texts, used) };
      } else r = await fetchers[action.id]();
      let { items } = r;
      if (asks && isText && items.length) {
        items = await saveResults(nodeId, action.id, action.on === 'project' ? '' : action.wish ? `${wish.trim()}${now.passage ? ` — ${now.passage}` : ''}` : action.on === 'place' ? ending(now.before, 80) : now.passage, items);
      }
      if (sent) { setWish(''); setWhole(false); }   // never sent again unseen
      if (chosen) setRefs([]);   // a failed request keeps them for the next try
      if (me !== seq.current) return;
      if (r.left_today !== undefined) setQuota(q => (q ? { ...q, left: r.left_today } : q));
      if (own) setOwn({ ...own });
      setShown({ action, items, empty: r.empty, atCursor, kept: asks && isText });
      setAnswers(n => n + 1);
    } catch (err) { if (me === seq.current) setError(err?.message || 'تعذّر إتمام الطلب'); }
    finally { if (me === seq.current) setBusy(null); }
  };

  const apply = (text, how, where, item) => {
    onPreview(null);
    onApply(text, how, where);
    if (!item.savedId) return;
    markUsed(nodeId, item.savedId).catch(() => {});
  };
  const quoted = (item) => quote(item, shown.action.id);
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); setCopied(text); } catch { setError('تعذّر النسخ'); } };
  const dismiss = (book) => {
    const next = [...skip, book.title];
    setSkip(next);
    updateSettings(user.id, { skippedBooks: next.slice(-60) });
    setShown(s => ({ ...s, items: s.items.filter(i => i.id !== book.id) }));
  };

  /* Hovering or focusing a button marks in the page exactly what it will change. */
  const put = ({ label, how, where, text, item }) => (
    <button
      type="button" className="as-btn" disabled={!where} title={where ? undefined : how === 'insert' ? 'ضع المؤشر حيث تريد' : 'تغيّر ذلك الموضع في النص'}
      onMouseEnter={() => onPreview(where)} onMouseLeave={() => onPreview(null)} onFocus={() => onPreview(where)} onBlur={() => onPreview(null)}
      onClick={() => apply(text, how, where, item)}
    >{label}</button>
  );
  const insertHere = (text, item) => put({ label: !place ? 'أدرج في النص' : isCursor(place) ? 'أدرج عند المؤشر' : 'أدرج بعد المحدد', how: 'insert', where: isText ? place : null, text, item });

  const buttons = (item) => {
    switch (shown.action.id) {
      case 'web': return <>{insertHere(quoted(item), item)}<a className="as-btn" href={item.url} target="_blank" rel="noopener noreferrer">افتح الصفحة</a></>;
      case 'rephrase': case 'longer': case 'custom':
        return <>{!shown.atCursor && put({ label: 'استبدل المحدد', how: 'replace', where: aim, text: item.text, item })}{insertHere(item.text, item)}</>;
      case 'summary': return <>{insertHere(item.text, item)}<button type="button" className="as-btn" onClick={() => copy(item.text)}>{copied === item.text ? 'نُسخ' : 'انسخ'}</button></>;
      case 'continue': return put({ label: 'أكمل بهذا', how: 'continue', where: aim, text: item.text, item });
      case 'inspire': return <button type="button" className="as-btn" onClick={() => copy(item.text)}>{copied === item.text ? 'نُسخت' : 'انسخ'}</button>;
      default: return (
        <>
          {(item.get || []).map(w => <a key={w.url} className="as-btn" href={w.url} target="_blank" rel="noopener noreferrer">{GET[w.how]?.(w) || w.where}</a>)}
          <a className="as-btn" href={item.url} target="_blank" rel="noopener noreferrer">صفحته في {item.catalogue}</a>
          <button type="button" className="as-btn" onClick={() => dismiss(item)}>قرأته أو لا يهمني</button>
        </>
      );
    }
  };

  const verb = (id) => {
    const a = ACTIONS.find(x => x.id === id);
    const reason = why(a);
    return (
      <button type="button" key={id} className={`as-action${shown?.action.id === id ? ' on' : ''}`} disabled={!!reason || !!busy} title={reason || a.about} onClick={() => run(a)}>
        {busy === id ? 'جارٍ العمل…' : a.label}
      </button>
    );
  };
  const what = now?.selected ? 'النص المحدد' : 'الفقرة';
  const custom = ACTIONS.find(x => x.id === 'custom');
  const mode = LEVELS.find(l => l.id === level);
  const asking = !!wish.trim();
  const price = whole && place && isText ? costOf(parts(custom)) : 1;
  const wordCount = (content.match(/[\p{L}\p{N}]+/gu) || []).length;
  const send = (e) => { e.preventDefault(); if (!why(custom) && !busy) run(custom); };

  /* On the text: what can be done here. */
  const onText = closed ? (
    <p className="as-private">أنت في الخصوصية الكاملة، والمساعد يحتاج إلى الإنترنت. <button type="button" className="as-btn" onClick={() => onAsked('assistant')}>غيّر طريقة العمل</button></p>
  ) : (
    <>
      <div className="as-verbs">{(now?.selected ? ['rephrase', 'longer', 'summary', 'continue', 'inspire'] : ['continue', 'inspire']).map(verb)}</div>
      <form className="as-wish" onSubmit={send}>
        <textarea
          value={wish} rows={1} maxLength={500} aria-label="طلبك" placeholder={now?.selected ? 'أو اطلب: اجعلها أحزن، غيّر الزمن…' : 'أو اطلب: اكتب لي عن…، أضف حوارًا…'}
          onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }}
        />
        {verb('custom')}
      </form>
      {asking && (
        <label className="as-whole"><input type="checkbox" checked={whole} disabled={!content.trim()} onChange={(e) => setWhole(e.target.checked)} /><span>أرسل الملف كله مع هذا الطلب</span></label>
      )}
      {asking && whole && (
        <p className="as-says" role="status">
          {toArabicDigits(wordCount)} كلمة. {own ? 'يستهلك من حد مفتاحك أسرع بكثير.' : price > 1 ? `يُحسب ${toArabicDigits(price)} من طلباتك اليوم بدل واحد.` : 'الملف قصير، فيُحسب طلبًا واحدًا.'}
          {content.length > MOST_AROUND + MAX_TEXT && ' الملف أطول من طلب واحد، فيُرسل أقربه إلى مكانك.'}
        </p>
      )}
      <div className="as-barfoot">
        <span title={mode.says(what)}>الوضع: {mode.label}</span>
        {level === 'echo' && (
          <span className="as-pick" role="group" aria-label="من يختار المقاطع المشابهة">
            <button type="button" className={auto ? 'on' : ''} aria-pressed={auto} onClick={() => choosePick(true)}>أقرب {toArabicDigits(NEAREST)} مقاطع</button>
            <button type="button" className={auto ? '' : 'on'} aria-pressed={!auto} onClick={() => choosePick(false)}>أختارها قبل الإرسال</button>
          </span>
        )}
        {kind && <small title="عرفه المصنّف، ويوافقه المساعد حين يكتب">النوع: {kind}</small>}
        {asking && <small>يُرسل طلبك مع أي زر</small>}
      </div>
    </>
  );

  const answer = (
    <>
      {busy && <p className="as-wait" role="status"><span className="loading-spinner" />{ACTIONS.find(a => a.id === busy).label}: جارٍ العمل…</p>}
      {note && <p className="as-says" role="status">{note}</p>}
      {error && <div className="lb-error" role="alert">{error} {isText && place && <button type="button" className="as-btn" onClick={() => { setError(''); barRef.current?.open(); }}>حاول مجددًا</button>}</div>}
      {shown && (
        <section className="as-results" ref={results} aria-label={shown.action.label}>
          <div className="as-rhead">
            <b>{shown.action.label}</b>
            {(shown.action.writes || shown.kept) && <small>{shown.action.writes ? 'كتبها نموذج لغوي. راجعها. ' : ''}{shown.kept ? 'محفوظة هنا.' : ''}</small>}
            <button type="button" className="as-btn" onClick={() => { setShown(null); setAim(null); }}>إخفاء</button>
          </div>
          {shown.items.length === 0 && <p className="snap-empty">{shown.empty}</p>}
          {shown.items.map(item => (
            <article key={item.id} className="as-card">
              {item.used && <small>استعملته من قبل</small>}
              {item.source && <small>{item.source}</small>}
              {item.copied && <small className="as-copied">فيها عبارة منقولة بنصها من: {item.copied}</small>}
              {shown.action.id === 'books'
                ? <><b>{item.title}</b><small>{[item.author, item.year && toArabicDigits(item.year), `وجدناه في ${(item.catalogues || [item.catalogue]).join(' و')}`].filter(Boolean).join(' · ')}</small><p>{item.why}</p></>
                : <p>{item.text}</p>}
              <div className="as-buttons">{buttons(item)}</div>
            </article>
          ))}
        </section>
      )}
    </>
  );

  /* On the side: the mode, what is left, and the latest results. */
  const onSide = (
    <div className="as-panel">
      <ModeSwitch />
      {!closed && <>
      <section className="as-group" aria-label="الوضع">
        <h3>كم يرى المساعد؟</h3>
        <div className="seg" role="group" aria-label="كم يرى المساعد">
          {LEVELS.map(l => <button type="button" key={l.id} className={level === l.id ? 'on' : ''} aria-pressed={level === l.id} onClick={() => chooseLevel(l.id)}>{l.label}</button>)}
        </div>
        <p className="as-says">{mode.says(what)}</p>
      </section>
      <Quota quota={quota} own={own} />
      </>}
      {isText && labels.state === 'missing' && <GetClassifier onReady={onClassifierReady} />}
      {where === 'assistant' && answer}
      <section><SavedResults nodeId={nodeId} isText={isText} place={place} onApply={onApply} onPreview={onPreview} hidden={shown ? shown.items.map(i => i.savedId).filter(Boolean) : []} /></section>
    </div>
  );

  const paragraphs = splitParagraphs(content);
  const books = closed ? null : (
      <section className="as-group" aria-label="كتب مقترحة">
        <h3>كتب مقترحة</h3>
        <p className="as-says">يقترحها المساعد بحسب نوع مشروعك وكلماته، ثم نبحث عن كل كتاب في Google Books وOpen Library. ما لا نجده لا نعرضه. يُرسل ملخص مشروعك، لا نصه.</p>
        {verb('books')}
        {shown?.action.id === 'books' || busy === 'books' ? answer : null}
      </section>
  );
  const onBrowse = (
    <Browse
      userId={user.id} isText={isText} selected={now?.selected || ''} paragraphs={isMd ? paragraphs.map(plainLine) : paragraphs} index={now ? now.index : -1}
      missing={labels.state === 'missing'} hide={isHere(now?.passage || '\n')} onOpen={onOpen} books={books}
    >
      {isText && labels.state === 'missing' && <GetClassifier onReady={onClassifierReady} />}
      {!closed && <section className="as-group" aria-label="من الويب">
        <h3>من الويب</h3>
        <p className="as-says">مقاطع من ويكي مصدر وويكيبيديا تشبه هذه الفقرة. تُرسل الفقرة.</p>
        {verb('web')}
        {shown?.action.id !== 'books' && busy !== 'books' && where === 'browse' ? answer : null}
      </section>}
    </Browse>
  );

  return (
    <>
      {bar && createPortal(onText, bar)}
      {side && createPortal(tab === 'browse' ? onBrowse : onSide, side)}
      {picking && (
        <References
          userId={user.id} projectId={projectId} action={picking.action} refs={refs} setRefs={setRefs}
          text={about(picking.action, picking.sent)} hide={alreadyIn(picking.sent)}
          onClose={() => { setPicking(null); barRef.current?.open(); }} onSend={() => { setPicking(null); run(picking.action, refs); }}
        />
      )}
    </>
  );
}
