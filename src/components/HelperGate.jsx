import { useSyncExternalStore } from 'react';
import { checkHelper, getHelperState, subscribeHelper, PERMISSION_HINT } from '../api/helper';
import '../styles/helper.css';

export const useHelper = () => useSyncExternalStore(subscribeHelper, getHelperState, getHelperState);

const LABEL = {
  unknown: 'الاتصال بالمساعد',
  checking: 'جارٍ الفحص…',
  ok: 'المساعد متصل',
  down: 'الاتصال بالمساعد',
  denied: 'الاتصال بالمساعد'
};

export function HelperConnectButton({ className = '' }) {
  const { status } = useHelper();
  return (
    <button
      type="button"
      className={`${className} helper-btn${status === 'ok' ? ' on' : ''}`}
      onClick={() => { checkHelper(); }}
      disabled={status === 'checking'}
      aria-live="polite"
    >
      {LABEL[status] || LABEL.unknown}
    </button>
  );
}

/* Renders children untouched while the helper is unknown/checking/ok.
   Only a confirmed failure replaces the screen body. */
export default function HelperGate({ children }) {
  const { status, error } = useHelper();
  if (status !== 'down' && status !== 'denied') return children;

  return (
    <div className="helper-gate" role="status">
      <div className="helper-card">
        <h2 className="helper-title">المساعد غير مشغّل</h2>
        <p className="helper-line">
          {error?.message || 'تعذّر الوصول إلى المساعد المحلي.'}
        </p>
        {status === 'denied' && <p className="helper-hint">{PERMISSION_HINT}</p>}
        <button type="button" className="helper-retry" onClick={() => { checkHelper(); }}>
          إعادة المحاولة
        </button>
      </div>
    </div>
  );
}