export const STATUS = {
  draft: { label: 'черновик', mark: '·' },
  submitted: { label: 'подана', mark: '>' },
  under_review: { label: 'на рецензии', mark: '~' },
  revision: { label: 'на доработке', mark: '<' },
  accepted: { label: 'принята', mark: '+' },
  rejected: { label: 'отклонена', mark: 'x' },
  published: { label: 'опубликована', mark: '*' }
};

export const ROLE = { author: 'автор', reviewer: 'рецензент', admin: 'редакция' };

export const VERDICT = {
  accept: 'принять',
  minor: 'мелкие правки',
  major: 'существенные правки',
  reject: 'отклонить'
};

const long = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const short = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

export const fmtDate = (d) => (d ? long.format(new Date(d)) : '–');
export const fmtShort = (d) => (d ? short.format(new Date(d)) : '–');
export const fmtTime = (d) => (d ? time.format(new Date(d)) : '');

export function plural(n, [one, few, many]) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

export const pad = (n, len = 2) => String(n).padStart(len, '0');
export const issueLabel = (i) => (i ? `${i.year} т.${i.volume} №${i.number}` : '–');

// Слов в тексте и минут чтения при 180 словах в минуту (формулы и код читаются медленнее прозы)
export const countWords = (text) => (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;
export const readingMinutes = (text) => Math.max(1, Math.round(countWords(text) / 180));

export const splitList = (text) =>
  text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
