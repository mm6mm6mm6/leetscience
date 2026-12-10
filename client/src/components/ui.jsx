import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { fmtShort, STATUS } from '../lib/format';
import { Typed } from './Motion';

export function Status({ status }) {
  const s = STATUS[status] ?? { label: status, mark: '?' };
  return <span className={`status status--${status}`}>{s.mark} {s.label}</span>;
}

// Заголовок раздела: «── название ─────────── ссылка»
export function SectionHead({ title, children, to, link }) {
  return (
    <header className="rule-head">
      <h2>{title}</h2>
      <span className="rule-head__line" aria-hidden="true" />
      {children}
      {to && <Link to={to}>{link} →</Link>}
    </header>
  );
}

export function PageHead({ title, children }) {
  return (
    <header className="page-head">
      <Typed text={title} />
      {children && <p className="muted">{children}</p>}
    </header>
  );
}

export function ErrorNote({ children, onRetry }) {
  return (
    <p className="error" role="alert">
      ! {children}{' '}
      {onRetry && <button type="button" className="btn btn--text" onClick={onRetry}>повторить</button>}
    </p>
  );
}

export function Empty({ children, action }) {
  return (
    <div className="empty">
      <p className="muted">-- {children}</p>
      {action}
    </div>
  );
}

export function Field({ label, error, hint, children }) {
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span className="field__label">{label}</span>
      {children}
      {error ? <span className="error">! {error}</span> : hint && <span className="muted small">{hint}</span>}
    </label>
  );
}

// Опасное действие подтверждается вторым нажатием, без системного диалога
export function ConfirmButton({ onConfirm, children, confirmText = 'точно?', className = 'btn btn--danger', disabled }) {
  const [armed, setArmed] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const click = () => {
    if (armed) {
      clearTimeout(timer.current);
      setArmed(false);
      onConfirm();
      return;
    }
    setArmed(true);
    timer.current = setTimeout(() => setArmed(false), 3000);
  };
  return (
    <button type="button" className={`${className} ${armed ? 'is-armed' : ''}`} onClick={click} disabled={disabled}>
      {armed ? confirmText : children}
    </button>
  );
}

export function Pagination({ page, pages, onPage }) {
  if (!pages || pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Страницы">
      <button type="button" className="btn btn--text" disabled={page <= 1} onClick={() => onPage(page - 1)}>← назад</button>
      <span className="muted">{page}/{pages}</span>
      <button type="button" className="btn btn--text" disabled={page >= pages} onClick={() => onPage(page + 1)}>дальше →</button>
    </nav>
  );
}

export function CopyText({ text, children }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" className="copy" onClick={copy} title="Скопировать">
      {copied ? 'скопировано ✓' : children ?? text}
    </button>
  );
}

// История работы сверху вниз: пройденные этапы с датами, текущий выделен, будущие серые.
// Во втором и следующих раундах этап рецензии подписан номером раунда
export function Timeline({ paper }) {
  const rejected = paper.status === 'rejected';
  const review = paper.status === 'revision' ? 'revision' : 'under_review';
  const steps = [
    ['draft', null],
    ['submitted', paper.submittedAt],
    [review, null],
    [rejected ? 'rejected' : 'accepted', paper.decidedAt],
    ...(rejected ? [] : [['published', paper.publishedAt]])
  ];
  const order = ['draft', 'submitted', review, 'accepted', 'published'];
  const current = rejected ? 3 : order.indexOf(paper.status);
  return (
    <ol className="timeline" aria-label="История работы">
      {steps.map(([key, date], i) => {
        const state = i < current ? 'done' : i === current ? 'now' : 'todo';
        const round = i === 2 && paper.round > 1 ? ` · ${paper.round}` : '';
        return (
          <li key={key} className={`timeline__step is-${state} ${key === 'rejected' ? 'is-rejected' : ''}`}>
            <span className="timeline__mark">{STATUS[key].mark}</span>
            <span>{STATUS[key].label}{round && <span className="muted" title={`раунд ${paper.round}`}>{round}</span>}</span>
            <span className="timeline__date">{state !== 'todo' && date ? fmtShort(date).slice(0, 5) : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}
