import { kindName } from '../api/library';
import { toArabicDigits } from '../utils';

const percent = (x) => `${toArabicDigits(Math.round(x * 100))}٪`;

/* Why a passage is here: what kind it is, how near its meaning is, and how near its kind. */
export default function Match({ r }) {
  const parts = [
    kindName(r.kind),
    typeof r.similarity === 'number' && `المعنى ${percent(r.similarity)}`,
    typeof r.kind_match === 'number' && `النوع ${percent(r.kind_match)}`
  ].filter(Boolean);
  return parts.length ? <span className="br-match" title="الترتيب: أربعة أخماسه للمعنى والكلمات، وخُمسه لتوافق النوع بحسب المصنّف">{parts.join(' · ')}</span> : null;
}
