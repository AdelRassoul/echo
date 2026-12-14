import { useState, useEffect, useRef, useId } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { register, listLocalProfiles } from '../api';
import { readPending, writePending, getDeviceName } from '../api/session';
import { toArabicDigits } from '../utils';
import '../styles/login.css';

const ECHO_LINE = 'ما تكتبه اليوم يبقى صدًا للغد';
const ECHO_SIZES = [72, 58, 46];
const ECHO_OPACITY = [1, 0.35, 0.07];
const ECHO_BLUR = [0, 1.5, 3];

function Field({ label, type = 'text', value, onChange, autoComplete, trailing, note, noteKind, invalid, autoFocus }) {
  const id = useId();
  return (
    <div className="lg-fieldrow">
      <div className="lg-labrow">
        <label className="lg-label" htmlFor={id}>{label}</label>
        {trailing}
      </div>
      <input
        id={id}
        className="lg-input"
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={invalid || undefined}
        autoFocus={autoFocus}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="none"
      />
      {note && <div className={`lg-note${noteKind ? ' ' + noteKind : ''}`}>{note}</div>}
    </div>
  );
}

const strengthOf = (p) => {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 6) s++;
  if (p.length >= 10) s++;
  if (/[A-Z]/.test(p) || /[^\u0000-\u007F]/.test(p)) s++;
  if (/\d/.test(p) && /[a-zA-Z\u0600-\u06FF]/.test(p)) s++;
  return Math.min(s, 4);
};
const STRENGTH = ['—', 'ضعيفة', 'مقبولة', 'جيدة', 'قوية'];

const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const until = (ts) => {
  const d = new Date(ts);
  return `${toArabicDigits(d.getDate())} ${MONTHS[d.getMonth()]} ${toArabicDigits(d.getFullYear())}`;
};

export default function LoginScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, loginOffline, isOnline } = useApp();
  const { theme, vision, setTheme, setVision } = useTheme();

  const pendingProfile = readPending();

  const [mode, setMode] = useState(location.state?.mode === 'register' ? 'register' : 'login');
  const [username, setUsername] = useState(location.state?.username || pendingProfile?.username || '');
  const [displayName, setDisplayName] = useState(pendingProfile?.displayName || '');
  const [email, setEmail] = useState(pendingProfile?.email || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [deviceName, setDeviceNameState] = useState(getDeviceName());
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(location.state?.verified ? 'تم التحقق من بريدك. سجّل الدخول الآن.' : '');
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [leafOpen, setLeafOpen] = useState(false);

  const visionRef = useRef(null);

  useEffect(() => {
    let alive = true;
    listLocalProfiles().then(p => { if (alive) setProfiles(p); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!busy) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, [busy]);

  useEffect(() => {
    if (!leafOpen) return;
    const down = (e) => { if (visionRef.current && !visionRef.current.contains(e.target)) setLeafOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setLeafOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [leafOpen]);

  const go = (next) => { setMode(next); setError(''); };

  const doLogin = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) { setError('يرجى إدخال اسم المستخدم وكلمة المرور'); return; }

    setBusy(true); setError(''); setInfo('');
    try {
      await login({
        username: username.trim(),
        password,
        deviceName: deviceName.trim()
      });
    } catch (err) {
      if (err?.kind === 'verification') {
        const gateEmail = err.email || readPending()?.email || '';
        if (gateEmail) navigate('/verify', { state: { email: gateEmail, cooldown: 60 } });
        else setError(err.message || 'يجب التحقق من البريد الإلكتروني قبل الدخول');
        return;
      }
      setError(err?.message || 'تعذّر تسجيل الدخول');
    } finally {
      setBusy(false);
    }
  };

  const doRegister = async (e) => {
    e.preventDefault();
    if (!username.trim() || !displayName.trim() || !email.trim() || !password) { setError('يرجى ملء جميع الحقول'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('البريد الإلكتروني غير صالح'); return; }
    if (password.length < 6) { setError('كلمة المرور يجب أن تكون ٦ أحرف على الأقل'); return; }
    if (password !== confirm) { setError('كلمتا المرور غير متطابقتين'); return; }

    setBusy(true); setError(''); setInfo('');
    try {
      const r = await register({
        username: username.trim(),
        displayName: displayName.trim(),
        email: email.trim(),
        password
      });

      const normalized = r?.email || email.trim();
      writePending({
        username: username.trim(),
        displayName: displayName.trim(),
        email: normalized
      });

      navigate('/verify', { state: { email: normalized, cooldown: 60 } });
    } catch (err) {
      setError(err?.message || 'تعذّر إنشاء الحساب');
    } finally {
      setBusy(false);
    }
  };

  const doOffline = async (p) => {
    if (!p.isLeaseValid) { setError('انتهى الوصول دون اتصال، اتصل بالإنترنت وسجّل الدخول'); return; }
    setBusy(true); setError('');
    try { await loginOffline(p); }
    catch (err) { setError(err?.message || 'تعذّر الدخول دون اتصال'); }
    finally { setBusy(false); }
  };

  const score = strengthOf(password);
  const current = VISIONS.find(v => v.id === vision) || VISIONS[0];

  const head = mode === 'login'
    ? { t: 'تسجيل الدخول', s: 'تابع الكتابة من حيث توقفت.' }
    : mode === 'register'
      ? { t: 'حساب جديد', s: 'مسوداتك على جهازك، والنسخة الاحتياطية مشفّرة.' }
      : { t: 'حسابات هذا الجهاز', s: 'ادخل بلا كلمة مرور ما دام إذن الوصول ساريًا.' };

  const revealToggle = (
    <button type="button" className="lg-reveal" onClick={() => setReveal(v => !v)}>
      {reveal ? 'إخفاء' : 'إظهار'}
    </button>
  );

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
                    <input type="radio" name="vision-login" value={v.id} checked={vision === v.id} onChange={() => setVision(v.id)} />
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
              <h1 className="lg-title">{head.t}</h1>
              <p className="lg-sub">{head.s}</p>

              {info && !error && <div className="lg-alert ok" role="status">{info}</div>}
              {error && <div className="lg-alert" role="alert">{error}</div>}

              {mode === 'login' && (
                <>
                  <form onSubmit={doLogin} noValidate>
                    <Field label="اسم المستخدم" value={username} onChange={setUsername} autoComplete="username" autoFocus />
                    <Field
                      label="كلمة المرور"
                      type={reveal ? 'text' : 'password'}
                      value={password}
                      onChange={setPassword}
                      autoComplete="current-password"
                      trailing={revealToggle}
                    />
                    <Field
                      label="اسم هذا الجهاز"
                      value={deviceName}
                      onChange={setDeviceNameState}
                      autoComplete="off"
                      note="يمكنك تغييره لاحقًا من إدارة الأجهزة"
                    />
                    <button className="lg-go" type="submit" disabled={busy}>
                      {busy ? <><span className="loading-spinner" />جارٍ الدخول</> : 'دخول'}
                    </button>
                    {busy && slow && <p className="lg-note">قد يستغرق أول طلب حتى دقيقة بينما يستيقظ الخادم…</p>}
                  </form>

                  <p className="lg-alt">ليس لديك حساب؟ <button className="lg-link" onClick={() => go('register')}>إنشاء حساب</button></p>

                  {profiles.length > 0 && (
                    <>
                      <div className="lg-or">أو</div>
                      <button className="lg-quietlink" onClick={() => go('offline')}>
                        متابعة دون اتصال
                        <span className="lg-arrow" aria-hidden="true">←</span>
                      </button>
                    </>
                  )}
                </>
              )}

              {mode === 'register' && (
                <>
                  <form onSubmit={doRegister} noValidate>
                    <Field label="اسم المستخدم" value={username} onChange={setUsername} autoComplete="username" autoFocus />
                    <Field label="الاسم المعروض" value={displayName} onChange={setDisplayName} autoComplete="name" />
                    <Field label="البريد الإلكتروني" type="email" value={email} onChange={setEmail} autoComplete="email" />
                    <Field
                      label="كلمة المرور"
                      type={reveal ? 'text' : 'password'}
                      value={password}
                      onChange={setPassword}
                      autoComplete="new-password"
                      trailing={revealToggle}
                      note={password ? `قوة كلمة المرور: ${STRENGTH[score]}` : null}
                    />
                    {password && (
                      <div className="lg-meter" data-level={score} aria-hidden="true"><i style={{ width: `${score * 25}%` }} /></div>
                    )}
                    <Field
                      label="تأكيد كلمة المرور"
                      type={reveal ? 'text' : 'password'}
                      value={confirm}
                      onChange={setConfirm}
                      autoComplete="new-password"
                      invalid={!!confirm && confirm !== password}
                      note={confirm ? (confirm === password ? 'متطابقتان' : 'غير متطابقتين') : null}
                      noteKind={confirm ? (confirm === password ? 'ok' : 'bad') : undefined}
                    />
                    <button className="lg-go" type="submit" disabled={busy}>
                      {busy ? <><span className="loading-spinner" />جارٍ الإنشاء</> : 'إنشاء الحساب'}
                    </button>
                    {busy && slow && <p className="lg-note">قد يستغرق أول طلب حتى دقيقة بينما يستيقظ الخادم…</p>}
                  </form>

                  <p className="lg-alt">لديك حساب؟ <button className="lg-link" onClick={() => go('login')}>تسجيل الدخول</button></p>
                </>
              )}

              {mode === 'offline' && (
                <>
                  {profiles.length === 0 ? (
                    <p className="lg-empty">لا توجد حسابات محفوظة على هذا الجهاز</p>
                  ) : (
                    <div className="lg-accts">
                      {profiles.map(p => (
                        <button key={p.id} className="lg-acct" onClick={() => doOffline(p)} disabled={!p.isLeaseValid || busy}>
                          <span style={{ minWidth: 0 }}>
                            <span className="lg-acct-name">{p.displayName}</span>
                            <span className={`lg-acct-meta ${p.isLeaseValid ? 'ok' : 'bad'}`}>
                              {p.isLeaseValid
                                ? `صالح حتى ${until(p.leaseExpiresAt)}`
                                : 'انتهى الوصول دون اتصال، اتصل بالإنترنت وسجّل الدخول'}
                            </span>
                          </span>
                          <span className="lg-acct-go">دخول</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="lg-or">أو</div>
                  <button className="lg-quietlink" onClick={() => go('login')}>
                    العودة لتسجيل الدخول
                    <span className="lg-arrow" aria-hidden="true">←</span>
                  </button>
                </>
              )}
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