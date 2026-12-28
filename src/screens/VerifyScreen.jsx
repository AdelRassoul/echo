import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { verifyEmail, resendVerification } from '../api/auth';
import { readPending, clearPending } from '../api/session';
import { toArabicDigits } from '../utils';
import '../styles/login.css';

const ECHO_LINE = 'ما تكتبه اليوم يبقى صدًا للغد';
const CODE_TTL = 600;

const clock = (secs) => {
  const m = Math.floor(secs / 60), s = secs % 60;
  return `${toArabicDigits(String(m).padStart(2, '0'))}:${toArabicDigits(String(s).padStart(2, '0'))}`;
};

const press = (fn) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };

export default function VerifyScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isOnline } = useApp();
  const { theme, vision, setTheme, setVision } = useTheme();

  const [pending] = useState(() => readPending());
  const email = location.state?.email || pending?.email || '';

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [slow, setSlow] = useState(false);
  const [ttl, setTtl] = useState(CODE_TTL);
  const [cooldown, setCooldown] = useState(location.state?.cooldown ?? 60);
  const [leafOpen, setLeafOpen] = useState(false);

  const visionRef = useRef(null);

  useEffect(() => {
    const el = document.documentElement;
    el.classList.add('echo-auth-route');
    return () => el.classList.remove('echo-auth-route');
  }, []);

  useEffect(() => {
    if (!email) navigate('/', { replace: true });
  }, [email, navigate]);

  useEffect(() => {
    if (ttl <= 0) return;
    const t = setInterval(() => setTtl(v => (v <= 1 ? 0 : v - 1)), 1000);
    return () => clearInterval(t);
  }, [ttl]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown(v => (v <= 1 ? 0 : v - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    if (!busy && !resending) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, [busy, resending]);

  useEffect(() => {
    if (!leafOpen) return;
    const down = (e) => { if (visionRef.current && !visionRef.current.contains(e.target)) setLeafOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setLeafOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [leafOpen]);

  const submit = async (e) => {
    e.preventDefault();
    if (ttl === 0) { setError('انتهت صلاحية الرمز. اطلب رمزًا جديدًا.'); return; }
    if (!/^\d{6}$/.test(code)) { setError('أدخل الرمز المكوّن من ٦ أرقام'); return; }
    setBusy(true); setError(''); setInfo('');
    try {
      await verifyEmail(email, code);
      clearPending();
      navigate('/', { state: { verified: true, username: pending?.username || '' } });
    } catch (err) {
      setError(err?.message || 'تعذّر التحقق');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true); setError(''); setInfo('');
    try {
      await resendVerification(email);
      setInfo('أُرسل رمز جديد إلى بريدك الإلكتروني.');
      setCooldown(60);
      setTtl(CODE_TTL);
      setCode('');
    } catch (err) {
      if (err?.kind === 'cooldown') setCooldown(err.seconds || 60);
      else setError(err?.message || 'تعذّر إرسال الرمز');
    } finally {
      setResending(false);
    }
  };

  const backToRegister = () => navigate('/', { state: { mode: 'register' } });
  const current = VISIONS.find(v => v.id === vision) || VISIONS[0];

  return (
    <div className="auth echo-themed" data-theme={theme} data-vision={vision}>
      <div className="bar">
        <span className="st"><i className="dot" />{isOnline ? 'متصل' : 'غير متصل'}</span>
        <div className="ctl">
          <span className="vwrap" ref={visionRef}>
            <button type="button" className={`st${vision !== 'none' ? ' on' : ''}`} onClick={() => setLeafOpen(v => !v)} aria-expanded={leafOpen} aria-haspopup="dialog">
              {vision === 'none' ? 'ملاءمة الألوان' : current.label}
            </button>
            {leafOpen && (
              <div className="leaf" role="dialog" aria-label="ملاءمة الألوان">
                <h4>ملاءمة الألوان</h4>
                <p>يُطبَّق فوق المظهر الفاتح أو الداكن، ويُحفظ على هذا المتصفح.</p>
                {VISIONS.map(v => (
                  <label key={v.id}>
                    <input type="radio" name="auth-vision-v" checked={vision === v.id} onChange={() => setVision(v.id)} />
                    <span>{v.label}<small>{v.hint}</small></span>
                    <span className="sw" aria-hidden="true">{v.swatch.map(c => <i key={c} style={{ background: c }} />)}</span>
                  </label>
                ))}
              </div>
            )}
          </span>
          <div className="seg">
            <button type="button" className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>داكن</button>
            <button type="button" className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>فاتح</button>
          </div>
        </div>
      </div>

      <div className="split">
        <div className="formside">
          <div className="form">
            <div className="mark">صدى</div>
            <h1>تحقق من بريدك</h1>
            <div className="sub">
              أرسلنا رمزًا من {toArabicDigits(6)} أرقام إلى{' '}
              <span dir="ltr" style={{ unicodeBidi: 'embed' }}>{email}</span>.
              {' '}الرمز صالح لمدة {toArabicDigits(10)} دقائق.
            </div>

            {info && !error && <div className="msg" role="status">{info}</div>}
            {error && <div className="msg err" role="alert">{error}</div>}

            <form onSubmit={submit} noValidate>
              <div className="f">
                <div className="row">
                  <label htmlFor="verify-code">رمز التحقق</label>
                  <span className={`timer${ttl === 0 ? ' bad' : ''}`}>
                    {ttl === 0 ? 'انتهت صلاحية الرمز' : `صالح لمدة ${clock(ttl)}`}
                  </span>
                </div>
                <div className="in code">
                  <input
                    id="verify-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    dir="ltr"
                    value={code}
                    autoFocus
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    aria-invalid={ttl === 0 || undefined}
                    autoComplete="one-time-code"
                    spellCheck={false}
                  />
                </div>
                <div className="hint">لم يصلك الرمز؟ تفقّد مجلد الرسائل غير المرغوبة.</div>
              </div>

              <button className="go" type="submit" disabled={busy || ttl === 0 || code.length !== 6}>
                {busy ? 'جارٍ التحقق…' : 'تحقق'}
              </button>
            </form>

            <div className="reg">
              أدخلت البريد الخطأ؟{' '}
              <u role="button" tabIndex={0} onClick={backToRegister} onKeyDown={press(backToRegister)}>العودة للتسجيل</u>
            </div>

            <div className="or"><i />أو<i /></div>
            <button type="button" className="off" onClick={resend} disabled={cooldown > 0 || resending}>
              {resending ? 'جارٍ الإرسال…' : cooldown > 0 ? `إعادة الإرسال (${toArabicDigits(cooldown)} ث)` : 'إعادة إرسال الرمز'}
            </button>

            {(busy || resending) && slow && <div className="slow">قد يستغرق أول طلب حتى دقيقة بينما يستيقظ الخادم…</div>}
          </div>
        </div>

        <div className="quote" aria-hidden="true">
          <p>{ECHO_LINE}</p>
          <p>{ECHO_LINE}</p>
          <p>{ECHO_LINE}</p>
        </div>
      </div>
    </div>
  );
}