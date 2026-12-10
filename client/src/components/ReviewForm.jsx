import { useState } from 'react';
import { errorMessage, fieldErrors } from '../api';
import { VERDICT } from '../lib/format';
import { Field } from './ui';

// Оценка – шкала из десяти клеток: наведение подсвечивает, клик фиксирует
export default function ReviewForm({ initial, onSubmit, onCancel, submitLabel = 'отправить' }) {
  const [form, setForm] = useState({ score: initial?.score ?? 0, verdict: initial?.verdict ?? '', comment: initial?.comment ?? '' });
  const [hover, setHover] = useState(0);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const shown = hover || form.score;

  const submit = async (e) => {
    e.preventDefault();
    const local = {};
    if (!form.score) local.score = 'поставьте оценку';
    if (!form.verdict) local.verdict = 'выберите вердикт';
    if (form.comment.trim().length < 10) local.comment = 'не короче 10 символов';
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await onSubmit({ ...form, comment: form.comment.trim() });
    } catch (err) {
      setErrors({ ...fieldErrors(err), form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <div className="field">
        <span className="field__label">оценка</span>
        <span className="scale" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Оценка от 1 до 10">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" role="radio" aria-checked={form.score === n} aria-label={String(n)}
              className={n <= shown ? 'is-on' : ''} onMouseEnter={() => setHover(n)} onClick={() => setForm({ ...form, score: n })}>
              {n <= shown ? '█' : '░'}
            </button>
          ))}
          <span className="scale__value">{shown || '–'}/10</span>
        </span>
        {errors.score && <span className="error">! {errors.score}</span>}
      </div>
      <div className="field">
        <span className="field__label">вердикт</span>
        <span>
          {Object.entries(VERDICT).map(([k, v]) => (
            <button key={k} type="button" className={`tag ${form.verdict === k ? 'is-on' : ''}`} onClick={() => setForm({ ...form, verdict: k })}>{v}</button>
          ))}
        </span>
        {errors.verdict && <span className="error">! {errors.verdict}</span>}
      </div>
      <Field label="комментарий" error={errors.comment} hint={`${form.comment.length}/5000`}>
        <textarea rows={5} value={form.comment} maxLength={5000} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
      </Field>
      {errors.form && <p className="error">! {errors.form}</p>}
      <p className="actions">
        <button className="btn btn--primary" disabled={busy}>{busy ? 'отправка…' : submitLabel}</button>
        {onCancel && <button type="button" className="btn btn--text" onClick={onCancel}>отмена</button>}
      </p>
    </form>
  );
}
