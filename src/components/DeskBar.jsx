import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { toArabicDigits } from '../utils';
import SettingsDialog from './SettingsDialog';
import { HelperConnectButton } from './HelperGate';

const leaseLeft = (ts) => {
  const diff = ts - Date.now();
  if (diff <= 0) return 'منتهي';
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (h >= 24) return `${toArabicDigits(Math.floor(h / 24))} يوم`;
  if (h > 0) return `${toArabicDigits(h)} ساعة`;
  return `${toArabicDigits(m)} دقيقة`;
};

const Caret = () => (
  <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="M2.5 4.5 L6 8 L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const BackGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

export default function DeskBar({ saveStatus, onAssistant, onSettingsChanged, startExtra, endExtra }) {
  const { user, leaseInfo, isOnline } = useApp();
  const { theme, vision, setTheme, setVision } = useTheme();
  const navigate = useNavigate();

  const [leafOpen, setLeafOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const visionRef = useRef(null);
  const menuRef = useRef(null);

  /* Publish the colour-vision preference on the document so the workspace
     palettes (and every other screen) resolve it. Presentation only. */
  useEffect(() => {
    document.documentElement.setAttribute('data-vision', vision || 'none');
  }, [vision]);

  useEffect(() => {
    if (!leafOpen && !menuOpen) return;
    const down = (e) => {
      if (leafOpen && visionRef.current && !visionRef.current.contains(e.target)) setLeafOpen(false);
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const key = (e) => { if (e.key === 'Escape') { setLeafOpen(false); setMenuOpen(false); } };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [leafOpen, menuOpen]);

  const current = VISIONS.find(v => v.id === vision) || VISIONS[0];

  const save = saveStatus === 'saving'
    ? { cls: 'saving', txt: 'جارٍ الحفظ…' }
    : saveStatus === 'saved'
      ? { cls: 'saved', txt: 'تم الحفظ تلقائيًا' }
      : { cls: '', txt: 'محفوظ' };

  return (
    <>
      <div className="bar">
        <div className="ctl">
          {startExtra}
          <span className={`st${isOnline ? '' : ' off'}`} role="status">
            <i className="dot" aria-hidden="true" /><span>{isOnline ? 'متصل' : 'غير متصل'}</span>
          </span>
          {saveStatus && (
            <span className={`st save-state ${save.cls}`} role="status">
              <i className="dot" aria-hidden="true" />{save.txt}
            </span>
          )}
        </div>

        <div className="ctl">
          {endExtra}

          <HelperConnectButton className="st st-btn" />

          {onAssistant && (
            <button type="button" className="st st-btn" onClick={onAssistant}>المساعد</button>
          )}

          <div className="vwrap" ref={visionRef}>
            <button
              type="button"
              className={`st st-btn${vision !== 'none' ? ' on' : ''}`}
              onClick={() => setLeafOpen(v => !v)}
              aria-expanded={leafOpen}
              aria-haspopup="dialog"
            >
              {vision === 'none' ? 'ملاءمة الألوان' : current.label}
            </button>

            {leafOpen && (
              <div className="pop" role="dialog" aria-label="ملاءمة الألوان">
                <h4>ملاءمة الألوان</h4>
                <p>يُطبَّق فوق المظهر الفاتح أو الداكن، ويُحفظ على هذا المتصفح.</p>
                {VISIONS.map(v => (
                  <label key={v.id}>
                    <input type="radio" name="vision-bar" value={v.id} checked={vision === v.id} onChange={() => setVision(v.id)} />
                    <span>{v.label}<span className="lat">{v.hint}</span></span>
                    <span className="chips" aria-hidden="true">{v.swatch.map(c => <i key={c} style={{ background: c }} />)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="seg" role="group" aria-label="المظهر">
            <button type="button" className={theme === 'light' ? 'on' : ''} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>فاتح</button>
            <button type="button" className={theme === 'dark' ? 'on' : ''} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>داكن</button>
          </div>

          <div className="vwrap" ref={menuRef}>
            <button
              type="button"
              className="usr"
              onClick={() => setMenuOpen(v => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              <span className="av" aria-hidden="true">{(user?.displayName || 'ح').trim().charAt(0)}</span>
              <span className="usr-name">{user?.displayName || 'حساب'}</span>
              <span className="tool-caret"><Caret /></span>
            </button>

            {menuOpen && (
              <div className="pop pop-menu" role="menu" aria-label="الحساب">
                <div className="menu-head">
                  <b>{user?.displayName}</b>
                  {user?.username}
                  {leaseInfo?.expiresAt && (
                    <span className="menu-lease">
                      الوصول دون اتصال: متبقي {leaseLeft(leaseInfo.expiresAt)}
                    </span>
                  )}
                </div>
                <button type="button" className="menu-item" role="menuitem" onClick={() => { setMenuOpen(false); setShowSettings(true); }}>
                  الإعدادات
                </button>
                <button type="button" className="menu-item" role="menuitem" onClick={() => { setMenuOpen(false); navigate('/projects'); }}>
                  <BackGlyph />
                  العودة إلى المشاريع
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showSettings && (
        <SettingsDialog onClose={() => { setShowSettings(false); onSettingsChanged?.(); }} />
      )}
    </>
  );
}