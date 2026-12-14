import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { verifyEmail, resendVerification } from '../api';
import { readPending, clearPending } from '../api/session';
import { toArabicDigits } from '../utils';
import '../styles/login.css';

const ECHO_LINE = 'ما تكتبه اليوم يبقى صدًا للغد';
const ECHO_SIZES = [72, 58, 46];
const ECHO_OPACITY = [1, 0.35, 0.07];
const ECHO_BLUR = [0, 1.5, 3];
const CODE_TTL = 600;

const clock = (secs) => {
  const m = Math.floor(secs / 60), s = secs % 60;
  return `${toArabicDigits(String(m).padStart(2, '0'))}:${toArabicDigits(String(s).padStart(2, '0'))}`;
};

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

  const current = VISIONS.find(v => v.id === vision) || VISIONS[0];

  return (
    <div className="lg-room">
      <div className="bar">
        <div className="bar-start">
          <span className={`wire${isOnline ? '' : ' off'}`} role="status">
            <i aria-hidden="true" /><span>{isOnline ? 'متصل' : 'غير متصل'}</span>
          </span>
        </div>

        <div className="bar-end">
          <div className="vision" ref={visionRef}>
            <button
              type="button"
              className={`vision-open-btn${vision !== 'none' ? ' on' : ''}`}
              onClick={() => setLeafOpen(v => !v)}
              aria-expanded={leafOpen}
              aria-haspopup="dialog"
            >
              {vision === 'none' ? 'ملاءمة الألوان' : current.label}
            </button>

            {leafOpen && (
              <div className="leaf" role="dialog" aria-label="ملاءمة الألوان">
                <h4>ملاءمة الألوان</h4>
                <p>يُطبَّق فوق المظهر الفاتح أو الداكن، ويُحفظ على هذا المتصفح.</p>
                {VISIONS.map(v => (
                  <label key={v.id}>
                    <input type="radio" name="vision-verify" value={v.id} checked={vision === v.id} onChange={() => setVision(v.id)} />
                    <span>{v.label}<span className="lat">{v.hint}</span></span>
                    <span className="chips" aria-hidden="true">{v.swatch.map(c => <i key={c} style={{ background: c }} />)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="modes" role="group" aria-label="المظهر">
            <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>فاتح</button>
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>داكن</button>
          </div>
        </div>
      </div>

      <div className="lg-split">
        <section className="lg-formcol">
          <div className="lg-inner">
            <div className="lg-word">صدى</div>

            <div className="lg-form">
              <h1 className="lg-title">تحقق من بريدك</h1>
              <p className="lg-sub">
                أرسلنا رمزًا من {toArabicDigits(6)} أرقام إلى{' '}
                <span dir="ltr" style={{ unicodeBidi: 'embed' }}>{email}</span>.
                {' '}الرمز صالح لمدة {toArabicDigits(10)} دقائق.
              </p>

              {info && !error && <div className="lg-alert ok" role="status">{info}</div>}
              {error && <div className="lg-alert" role="alert">{error}</div>}

              <form onSubmit={submit} noValidate>
                <div className="lg-fieldrow">
                  <div className="lg-labrow">
                    <label className="lg-label" htmlFor="verify-code">رمز التحقق</label>
                    <span className={`lg-count${ttl === 0 ? ' bad' : ''}`}>
                      {ttl === 0 ? 'انتهت صلاحية الرمز' : `صالح لمدة ${clock(ttl)}`}
                    </span>
                  </div>
                  <input
                    id="verify-code"
                    className="lg-input lg-code"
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
                  <div className="lg-note">لم يصلك الرمز؟ تفقّد مجلد الرسائل غير المرغوبة.</div>
                </div>

                <button className="lg-go" type="submit" disabled={busy || ttl === 0 || code.length !== 6}>
                  {busy ? <><span className="loading-spinner" />جارٍ التحقق</> : 'تحقق'}
                </button>
                {(busy || resending) && slow && <p className="lg-note">قد يستغرق أول طلب حتى دقيقة بينما يستيقظ الخادم…</p>}
              </form>

              <div className="lg-or">أو</div>
              <button className="lg-quietlink" type="button" onClick={resend} disabled={cooldown > 0 || resending}>
                {resending ? 'جارٍ الإرسال…' : cooldown > 0 ? `إعادة الإرسال (${toArabicDigits(cooldown)} ث)` : 'إعادة إرسال الرمز'}
                <span className="lg-arrow" aria-hidden="true">←</span>
              </button>

              <p className="lg-alt">
                أدخلت البريد الخطأ؟ <button className="lg-link" onClick={() => navigate('/', { state: { mode: 'register' } })}>العودة للتسجيل</button>
              </p>
            </div>
          </div>
        </section>

        <aside className="lg-field" aria-hidden="true">
          {ECHO_SIZES.map((size, i) => (
            <span
              key={i}
              className="lg-line"
              style={{
                '--s': `${size}px`,
                '--o': ECHO_OPACITY[i],
                '--b': `${ECHO_BLUR[i]}px`,
                '--d': `${i * 120}ms`,
                '--i': i
              }}
            >
              {ECHO_LINE}
            </span>
          ))}
        </aside>
      </div>
    </div>
  );
}