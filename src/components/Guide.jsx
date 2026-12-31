import { useEffect, useLayoutEffect, useState } from 'react';
import { getSettings, updateSettings } from '../api/local';
import { toArabicDigits } from '../utils';
import { isPhone } from '../phone/client';
import '../styles/guide.css';

const AGAIN = 'echo-guides-again';
export const showGuidesAgain = (username) => { updateSettings(username, { guides: {} }); window.dispatchEvent(new Event(AGAIN)); };

/* What each screen is for, shown the first time it opens. A step whose place is not on the screen is left out. */
const GUIDES = {
  projects: [
    { at: '.pl-new-project-btn', title: 'ابدأ بمشروع', text: 'مشروع لكل عمل: رواية أو ديوان أو مقالات. ملفاته كلها داخله، وتُحفظ على جهازك.' },
    { at: '.pl-nav-item:nth-child(2)', title: 'مكتبتك', text: 'أضف كتبك هنا. يقترح صدى كلمات منها وأنت تكتب، ويجد فيها ما يشبه نصك.' },
    { at: '.pl-logout-btn[title]', title: 'الإعدادات', text: 'خط الكتابة، والتدقيق الإملائي، ومفتاح الذكاء، والنسخ الاحتياطي المشفّر.' }
  ],
  library: [
    { at: '.pl-strip-content', title: 'أضف كتبك', text: isPhone ? 'اضغط «تصفّح» واختر ملف PDF أو Word أو EPUB. يُحفظ على هاتفك.' : 'اسحب ملفات PDF أو Word أو EPUB إلى هنا. تُقرأ على جهازك ولا تُرفع.' },
    { at: '.lb-search', title: 'ابحث بالفكرة', text: 'اكتب فكرة أو جملة ثم Enter، فتجد المقاطع القريبة منها في كتبك وكتاباتك، ولو بكلمات أخرى.' }
  ],
  workspace: [
    { at: '.side-start .side-link, .ws-phonebar button:nth-child(1)', title: 'أنشئ ملفًا', text: (isPhone ? 'افتح الملفات ثم اضغط' : 'اضغط') + ' «+ جديد»، واختر ملفًا نصيًا، وابدأ الكتابة. يُحفظ ما تكتبه وحده.' }
  ],
  editor: [
    { at: '.editor-input', title: 'حدّد نصًا ليساعدك المساعد', text: 'يظهر معه شريط: صياغة بديلة، أطِل، لخّص، أو اكتب طلبك. ومن دون تحديد: ' + (isPhone ? '«ساعدني» في الأسفل.' : 'Ctrl+Space.') },
    { at: '.ws-suggest', title: 'كلمات وأنت تكتب', text: '' + (isPhone ? 'اضغط الكلمة التي تريدها.' : 'تنقّل بالسهمين واختر بمفتاح Tab.') + ' والكلمة التي تحتها خط متموج: اضغطها لترى تصحيحها.' },
    { at: '.side-tabs button:nth-child(1), .ws-phonebar button:nth-child(3)', title: 'كم يرى المساعد؟', text: '«عام» يرى نصك وحده، و«عادي» ما حوله، و«صدى» يضيف مقاطع من كتبك ومشاريعك. وتحتها نتائجك محفوظة.' },
    { at: '.side-tabs button:nth-child(2), .ws-phonebar button:nth-child(4)', title: 'تصفّح', text: 'نوع فقرتك بحسب المصنّف، وما يشبه النص الذي تحدده، وكتب مقترحة لمشروعك.' },
    { at: '.side-tabs button:nth-child(3), .ws-phonebar button:nth-child(5)', title: 'اللقطات', text: 'نسخ من ملفك تعود إليها متى شئت. تُحفظ واحدة قبل كل إضافة من المساعد.' }
  ]
};

const find = (step) => [...document.querySelectorAll(step.at)].find(el => el.getClientRects().length) || null;

export default function Guide({ id, username }) {
  const [steps, setSteps] = useState(null);
  const [i, setI] = useState(0);
  const [box, setBox] = useState(null);

  /* It waits for the screen to settle, and never covers an open window. */
  useEffect(() => {
    let timer = null;
    const begin = () => {
      clearTimeout(timer);
      if (getSettings(username).guides?.[id]) return;
      const here = GUIDES[id].filter(find);
      if (document.querySelector('.lb-scrim, .confirm-scrim') || !here.length) { timer = setTimeout(begin, 800); return; }
      setI(0); setSteps(here);
    };
    timer = setTimeout(begin, 900);
    window.addEventListener(AGAIN, begin);
    return () => { clearTimeout(timer); window.removeEventListener(AGAIN, begin); setSteps(null); };
  }, [id, username]);

  const step = steps?.[i];
  const end = () => { updateSettings(username, { guides: { ...getSettings(username).guides, [id]: true } }); setSteps(null); };

  useLayoutEffect(() => {
    if (!step) return undefined;
    find(step)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const place = () => {
      const r = find(step)?.getBoundingClientRect();
      if (!r) return;
      const top = Math.max(8, r.top - 6), height = Math.min(r.height + 12, 150);
      setBox({ top, left: Math.max(8, r.left - 6), width: Math.min(r.width + 12, window.innerWidth - 16), height });
    };
    place();
    const timer = setInterval(place, 400);   // the page may still move
    window.addEventListener('resize', place);
    const key = (e) => { if (e.key === 'Escape') end(); };
    document.addEventListener('keydown', key);
    return () => { clearInterval(timer); window.removeEventListener('resize', place); document.removeEventListener('keydown', key); };
  }, [step]);

  if (!step || !box) return null;
  const w = Math.min(340, window.innerWidth - 24);
  const under = box.top + box.height + 200 < window.innerHeight;
  const card = {
    width: w,
    left: Math.max(12, Math.min(box.left + box.width - w, window.innerWidth - w - 12)),
    ...(under ? { top: box.top + box.height + 12 } : { bottom: window.innerHeight - box.top + 12 })
  };
  return (
    <>
      <div className="gd-ring" style={box} aria-hidden="true" />
      <div className="gd-card" style={card} role="dialog" aria-label={step.title}>
        <b>{step.title}</b>
        <p>{step.text}</p>
        <div>
          {steps.length > 1 && <small>{toArabicDigits(i + 1)} من {toArabicDigits(steps.length)}</small>}
          {i < steps.length - 1 && <button type="button" onClick={end}>تخطّ الشرح</button>}
          <button type="button" className="main" onClick={() => (i < steps.length - 1 ? setI(i + 1) : end())}>{i < steps.length - 1 ? 'التالي' : 'فهمت'}</button>
        </div>
      </div>
    </>
  );
}
