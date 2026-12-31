import { useEffect, useState, useSyncExternalStore } from 'react';
import { checkHelper, getHelperState, getUpdate, updateHelper, helperSeenBefore, subscribeHelper, PERMISSION_HINT } from '../api/helper';
import { toArabicDigits } from '../utils';
import '../styles/helper.css';

export const useHelper = () => useSyncExternalStore(subscribeHelper, getHelperState, getHelperState);

const START = 'echo-helper://start';   // the installer teaches the system this address
const RELEASE = 'https://github.com/AdelRassoul/echo-helper/releases/latest/download/';
const agent = navigator.userAgent;
const SYSTEM = /Windows/.test(agent) ? 'windows' : /Android|iPhone|iPad/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) ? 'phone' : /Macintosh/.test(agent) ? 'mac' : /Linux/.test(agent) ? 'linux' : 'other';
/* Safari does not let a site speak to a program on the same computer. */
const inSafari = SYSTEM === 'mac' && /Safari/.test(agent) && !/Chrome|Chromium|Edg|Firefox/.test(agent);
const DOWNLOADS = {
  windows: '/EchoSetup.exe',   // put beside the site by scripts/installer.mjs
  mac: `${RELEASE}Echo.pkg`,
  linux: `${RELEASE}Echo.deb`
};
const DOWNLOAD = DOWNLOADS[SYSTEM];
const canInstall = !!DOWNLOAD;
const STEPS = {
  windows: [<>نزّل المساعد وشغّل الملف.</>, <>إن ظهر تحذير أزرق من ويندوز فلأن البرنامج جديد: اضغط <bdi>More info</bdi> ثم <bdi>Run anyway</bdi>.</>],
  mac: [<>نزّل المساعد وافتح الملف. يعمل على أجهزة ماك بمعالج Apple (M1 وما بعده).</>, <>سيمنعه ماك أول مرة لأن البرنامج جديد: افتح <bdi>System Settings</bdi> ثم <bdi>Privacy &amp; Security</bdi>، وانزل إلى أسفلها واضغط <bdi>Open Anyway</bdi>.</>],
  linux: [<>نزّل المساعد (لأوبنتو ودبيان ومنت) وافتح الملف، ثم اضغط <bdi>Install</bdi>.</>]
};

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
const TRIES = 60;   // a slow connection drops; the helper goes on from the byte it reached
function UpdateButton() {
  const [now, setNow] = useState(null);
  const [tries, setTries] = useState(0);
  const again = now?.state === 'failed' && tries > 0 && tries < TRIES;
  const busy = now?.state === 'downloading' || now?.state === 'installing' || again;
  /* The page may have been reloaded while it was working. */
  useEffect(() => { getUpdate().then(u => { if (u.state === 'downloading' || u.state === 'installing') { setTries(1); setNow(u); } }).catch(() => {}); }, []);
  useEffect(() => {
    if (!busy) return undefined;
    const look = () => getUpdate().then(setNow).catch(() => checkHelper({ quiet: true }));
    const resume = () => { setTries(n => n + 1); updateHelper().then(setNow).catch(() => checkHelper({ quiet: true })); };
    const timer = setInterval(again ? resume : look, again ? 4000 : 1500);
    return () => clearInterval(timer);
  }, [busy, again]);
  const start = () => { setTries(1); updateHelper().then(setNow).catch(() => { setTries(0); setNow({ state: 'failed' }); }); };
  const percent = now?.total ? ` ${toArabicDigits(Math.floor((now.done / now.total) * 100))}٪` : '';
  if (now?.state === 'installing') return <b>يُثبَّت التحديث…</b>;
  if (again) return <b>انقطع الاتصال{percent && ` عند${percent}`}. نكمل من حيث توقفنا…</b>;
  if (busy) return <b>يُنزَّل التحديث{percent || '…'} يُثبَّت وحده، فتابع الكتابة.</b>;
  return (
    <>
      <button type="button" onClick={start}>{now?.state === 'failed' ? 'لم يكتمل. حاول مجددًا' : 'حدّث الآن'}</button>
      {now?.state === 'failed' ? <a href={DOWNLOAD} download>أو نزّله بنفسك</a> : <small>يحدّث نفسه، دون ملف تفتحه.</small>}
    </>
  );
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
            {canInstall && <a href={START}>شغّل المساعد</a>}
          </div>
        )}
        {!away && outdated && canInstall && (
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
        ) : inSafari ? (
          <>
            <h2 className="helper-title">افتح صدى في متصفح آخر</h2>
            <p className="helper-line">يمنع سفاري المواقع من الاتصال بالمساعد على جهازك. افتح هذه الصفحة في كروم أو فايرفوكس أو إيدج.</p>
          </>
        ) : !canInstall ? (
          <>
            <h2 className="helper-title">صدى يحتاج إلى المساعد</h2>
            <p className="helper-line">المساعد برنامج صغير يحفظ كتابتك ومكتبتك على جهازك. وهو متاح على ويندوز وماك ولينكس، لا على الهاتف بعد.</p>
          </>
        ) : seen ? (
          <>
            <h2 className="helper-title">المساعد متوقف</h2>
            <p className="helper-line">عملك محفوظ على جهازك. شغّل المساعد وستعود هذه الصفحة وحدها.</p>
            <div className="helper-acts">
              {canInstall && <a className="helper-retry" href={START}>شغّل المساعد</a>}
              {canInstall && <a className="helper-link" href={DOWNLOAD} download>أعد تثبيته</a>}
            </div>
          </>
        ) : (
          <>
            <h2 className="helper-title">خطوة واحدة قبل أن تكتب</h2>
            <p className="helper-line">ثبّت مساعد صدى. يحفظ كتابتك ومكتبتك على جهازك، ويعمل وحده كلما شغّلت جهازك.</p>
            <ol className="helper-steps">
              {STEPS[SYSTEM].map((step, i) => <li key={i}>{step}</li>)}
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
