import { useEffect, useSyncExternalStore } from 'react';
import { checkHelper, getHelperState, helperSeenBefore, subscribeHelper, PERMISSION_HINT } from '../api/helper';
import { getUpdateState, isUpdating, startUpdate, subscribeUpdate } from '../api/update';
import { toArabicDigits } from '../utils';
import { getProgress, isPhone, subscribeProgress } from '../phone/client';
import '../styles/helper.css';

export const useHelper = () => useSyncExternalStore(subscribeHelper, getHelperState, getHelperState);

const START = 'echo-helper://start';   // the installer teaches the system this address
const RELEASE = 'https://github.com/AdelRassoul/echo-helper/releases/latest/download/';
const agent = navigator.userAgent;
const SYSTEM = /Windows/.test(agent) ? 'windows' : isPhone ? 'phone' : /Macintosh/.test(agent) ? 'mac' : /Linux/.test(agent) ? 'linux' : 'other';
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

const useUpdate = () => useSyncExternalStore(subscribeUpdate, getUpdateState, getUpdateState);
const progress = (u) => {
  const percent = u.total ? ` ${toArabicDigits(Math.floor((u.done / u.total) * 100))}٪` : '';
  return u.state === 'installing' ? 'يُثبَّت التحديث… سيعود المساعد وحده.'
    : u.state === 'paused' ? `انقطع الاتصال${percent && ` عند${percent}`}. نكمل من حيث توقفنا…`
    : `يُنزَّل التحديث${percent || '…'} يُثبَّت وحده، فتابع الكتابة.`;
};

/* Connects by itself, and keeps trying quietly while the helper is away: the screen
   comes back the moment it is installed or started. */
export default function HelperGate({ children, writing = false }) {
  const { status, outdated, health, error } = useHelper();
  const update = useUpdate();
  const updating = isUpdating(update);

  useEffect(() => {
    if (status === 'unknown') checkHelper();
    if (status !== 'down') return undefined;
    const timer = setInterval(() => checkHelper({ quiet: true }), 3000);
    return () => clearInterval(timer);
  }, [status]);

  /* Someone in the middle of a sentence keeps their page: what they type waits, and is
     saved when the helper is back. */
  const step = useSyncExternalStore(subscribeProgress, getProgress, getProgress);
  if (isPhone && status !== 'ok' && !writing) {
    return (
      <div className="helper-gate" role="status">
        <div className="helper-card">
          <h2 className="helper-title">{status === 'down' ? 'لم يفتح صدى' : 'نجهّز صدى على هاتفك'}</h2>
          <p className="helper-line">{status === 'down' ? (error?.code === 'helper_other_tab' ? error.message : 'تحقق من الاتصال ثم أعد المحاولة. كتابتك محفوظة على هذا الهاتف.')
            : step >= 2 ? 'نفتح كتابتك…' : 'ينزّل المتصفح صدى مرة واحدة (٢٢ م.ب)، ثم يفتح بسرعة، ودون إنترنت أيضًا.'}</p>
          {status === 'down' && <button type="button" className="helper-retry" onClick={() => { checkHelper(); }}>أعد المحاولة</button>}
        </div>
      </div>
    );
  }
  const away = status === 'down' && writing;
  if (away || (status !== 'down' && status !== 'denied')) {
    return (
      <>
        {updating && <div className="helper-old" role="status"><b>{progress(update)}</b></div>}
        {away && !updating && (
          <div className="helper-old" role="alert">
            <span>المساعد متوقف. تابع الكتابة ولا تغلق الصفحة، وسيُحفظ نصك حين يعود.</span>
            {canInstall && <a href={START}>شغّل المساعد</a>}
          </div>
        )}
        {!away && !updating && outdated && canInstall && (
          <div className="helper-old" role="status">
            <span>يوجد إصدار أحدث من المساعد، وبعض الميزات تحتاج إليه.</span>
            {health?.can_update ? (
              <>
                <button type="button" onClick={startUpdate}>{update.state === 'failed' ? 'لم يكتمل. حاول مجددًا' : 'حدّث الآن'}</button>
                {update.state === 'failed' ? <a href={DOWNLOAD} download>أو نزّله بنفسك</a> : <small>يحدّث نفسه، دون ملف تفتحه.</small>}
              </>
            ) : <a href={DOWNLOAD} download>نزّل التحديث</a>}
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
        {updating ? (
          <>
            <h2 className="helper-title">يُحدَّث المساعد</h2>
            <p className="helper-line" role="status">{progress(update)} عملك محفوظ، ولا حاجة إلى تنزيل شيء.</p>
          </>
        ) : status === 'denied' ? (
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
            <p className="helper-line">المساعد برنامج صغير يحفظ كتابتك ومكتبتك على جهازك. وهو متاح على ويندوز وماك ولينكس.</p>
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
