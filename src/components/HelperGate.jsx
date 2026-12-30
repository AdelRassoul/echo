import { useEffect, useState, useSyncExternalStore } from 'react';
import { checkHelper, getHelperState, getUpdate, updateHelper, helperSeenBefore, subscribeHelper, PERMISSION_HINT } from '../api/helper';
import { toArabicDigits } from '../utils';
import '../styles/helper.css';

export const useHelper = () => useSyncExternalStore(subscribeHelper, getHelperState, getHelperState);

const DOWNLOAD = '/EchoSetup.exe';   // put beside the site by scripts/installer.mjs
const START = 'echo-helper://start';   // the installer teaches Windows this address
const onWindows = /Windows/.test(navigator.userAgent);

const LABEL = { unknown: 'جارٍ الاتصال…', checking: 'جارٍ الاتصال…', ok: 'المساعد متصل', down: 'المساعد غير متصل', denied: 'المساعد غير متصل' };

export function HelperConnectButton({ className = '' }) {
  const { status } = useHelper();
  return (
    <button
      type="button"
      className={`${className} helper-btn${status === 'ok' ? ' on' : ''}`}
      onClick={() => { checkHelper(); }}
      disabled={status === 'checking' || status === 'unknown'}
      aria-live="polite"
    >
      {LABEL[status]}
    </button>
  );
}

/* One press: the helper downloads its new version, restarts, and the page reconnects. */
function UpdateButton() {
  const [now, setNow] = useState(null);
  const busy = now?.state === 'downloading' || now?.state === 'installing';
  useEffect(() => {
    if (!busy) return undefined;
    const timer = setInterval(() => getUpdate().then(setNow).catch(() => checkHelper({ quiet: true })), 1500);
    return () => clearInterval(timer);
  }, [busy]);
  const start = () => updateHelper().then(setNow).catch(() => setNow({ state: 'failed' }));
  if (now?.state === 'installing') return <b>يُثبَّت التحديث…</b>;
  if (busy) return <b>يُنزَّل التحديث{now.total ? ` ${toArabicDigits(Math.floor((now.done / now.total) * 100))}٪` : '…'}</b>;
  return <button type="button" onClick={start}>{now?.state === 'failed' ? 'لم يكتمل. حاول مجددًا' : 'حدّث الآن'}</button>;
}

/* Connects by itself, and keeps trying quietly while the helper is away: the screen
   comes back the moment it is installed or started. */
export default function HelperGate({ children, writing = false }) {
  const { status, outdated, health } = useHelper();

  useEffect(() => {
    if (status === 'unknown') checkHelper();
    if (status !== 'down') return undefined;
    const timer = setInterval(() => checkHelper({ quiet: true }), 3000);
    return () => clearInterval(timer);
  }, [status]);

  /* Someone in the middle of a sentence keeps their page: what they type waits, and is
     saved when the helper is back. */
  const away = status === 'down' && writing;
  if (away || (status !== 'down' && status !== 'denied')) {
    return (
      <>
        {away && (
          <div className="helper-old" role="alert">
            <span>المساعد متوقف. تابع الكتابة ولا تغلق الصفحة، وسيُحفظ نصك حين يعود.</span>
            {onWindows && <a href={START}>شغّل المساعد</a>}
          </div>
        )}
        {!away && outdated && onWindows && (
          <div className="helper-old" role="status">
            <span>يوجد إصدار أحدث من المساعد، وبعض الميزات تحتاج إليه.</span>
            {health?.can_update ? <UpdateButton /> : <a href={DOWNLOAD} download>نزّل التحديث</a>}
          </div>
        )}
        {children}
      </>
    );
  }

  const seen = helperSeenBefore();
  return (
    <div className="helper-gate" role="status">
      <div className="helper-card">
        {status === 'denied' ? (
          <>
            <h2 className="helper-title">المتصفح يمنع الاتصال</h2>
            <p className="helper-hint">{PERMISSION_HINT}</p>
            <button type="button" className="helper-retry" onClick={() => { checkHelper(); }}>إعادة المحاولة</button>
          </>
        ) : !onWindows && !seen ? (
          <>
            <h2 className="helper-title">صدى يحتاج إلى المساعد</h2>
            <p className="helper-line">المساعد برنامج صغير يحفظ كتابتك ومكتبتك على جهازك. وهو متاح الآن على ويندوز فقط.</p>
          </>
        ) : seen ? (
          <>
            <h2 className="helper-title">المساعد متوقف</h2>
            <p className="helper-line">عملك محفوظ على جهازك. شغّل المساعد وستعود هذه الصفحة وحدها.</p>
            <div className="helper-acts">
              {onWindows && <a className="helper-retry" href={START}>شغّل المساعد</a>}
              {onWindows && <a className="helper-link" href={DOWNLOAD} download>أعد تثبيته</a>}
            </div>
          </>
        ) : (
          <>
            <h2 className="helper-title">خطوة واحدة قبل أن تكتب</h2>
            <p className="helper-line">ثبّت مساعد صدى. يحفظ كتابتك ومكتبتك على جهازك، ويعمل مع ويندوز تلقائيًا بعد ذلك.</p>
            <ol className="helper-steps">
              <li>نزّل المساعد وشغّل الملف.</li>
              <li>إن ظهر تحذير أزرق من ويندوز فلأن البرنامج جديد: اضغط <bdi>More info</bdi> ثم <bdi>Run anyway</bdi>.</li>
              <li>ارجع إلى هنا. ستفتح الصفحة وحدها.</li>
            </ol>
            <div className="helper-acts">
              <a className="helper-retry" href={DOWNLOAD} download>نزّل المساعد</a>
              <a className="helper-link" href={START}>ثبّتّه من قبل؟ شغّله</a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
