import { isPhone } from '../phone/client';
import { setMode, usePrivate } from '../api/mode';

export default function ModeSwitch() {
  const mine = usePrivate();
  return (
    <section className="as-group" aria-label="طريقة العمل">
      <div className="seg" role="group" aria-label="طريقة العمل">
        <button type="button" className={mine ? '' : 'on'} aria-pressed={!mine} onClick={() => setMode('web')}>الذكاء عبر الويب</button>
        <button type="button" className={mine ? 'on' : ''} aria-pressed={mine} disabled={isPhone} onClick={() => setMode('private')}>خصوصية كاملة</button>
      </div>
      <p className="as-says">
        {isPhone ? 'الخصوصية الكاملة غير متاحة على الهاتف. كتابتك محفوظة فيه، وتُرسل مقاطع منها إلى نموذجي صدى للبحث والتصنيف، ولا تُحفظ هناك.'
          : mine ? 'لا يخرج شيء من كتابتك. اقتراح الكلمات والإملاء والبحث والمصنّف تعمل كلها على جهازك.'
          : 'يُرسل النص حين تضغط زرًا، لا قبل ذلك.'}
      </p>
    </section>
  );
}
