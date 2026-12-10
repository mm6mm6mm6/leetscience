import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage, fieldErrors, issuesApi } from '../api';
import { Loading } from '../components/Motion';
import { Empty, ErrorNote, Field, PageHead } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useFetch } from '../hooks/useFetch';
import { useTitle } from '../hooks/useTitle';
import { fmtShort } from '../lib/format';

export function IssueForm({ initial, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState({
    year: initial?.year ?? new Date().getFullYear(), volume: initial?.volume ?? 1, number: initial?.number ?? 1,
    title: initial?.title ?? '', description: initial?.description ?? ''
  });
  const [errors, setErrors] = useState({});
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    try {
      await onSubmit({ ...form, year: Number(form.year), volume: Number(form.volume), number: Number(form.number) });
    } catch (err) {
      setErrors({ ...fieldErrors(err), form: errorMessage(err) });
    }
  };
  return (
    <form className="box stack" onSubmit={submit} noValidate>
      <div className="inline-fields">
        <Field label="год" error={errors.year}><input type="number" value={form.year} onChange={set('year')} /></Field>
        <Field label="том" error={errors.volume}><input type="number" min={1} value={form.volume} onChange={set('volume')} /></Field>
        <Field label="номер" error={errors.number}><input type="number" min={1} value={form.number} onChange={set('number')} /></Field>
      </div>
      <Field label="название" error={errors.title}><input value={form.title} onChange={set('title')} /></Field>
      <Field label="описание" error={errors.description}><textarea rows={3} value={form.description} onChange={set('description')} /></Field>
      {errors.form && <ErrorNote>{errors.form}</ErrorNote>}
      <p className="actions">
        <button className="btn btn--primary">{submitLabel}</button>
        <button type="button" className="btn btn--text" onClick={onCancel}>отмена</button>
      </p>
    </form>
  );
}

export default function Issues() {
  useTitle('Выпуски');
  const { is } = useAuth();
  const { notify } = useToast();
  const issues = useFetch(() => issuesApi.list(), []);
  const [creating, setCreating] = useState(false);

  const create = async (body) => {
    await issuesApi.create(body);
    notify('Выпуск создан');
    setCreating(false);
    issues.reload();
  };

  return (
    <>
      <PageHead title="выпуски">номер выпуска входит в doi каждой опубликованной работы</PageHead>
      {is('admin') && (creating
        ? <IssueForm onSubmit={create} onCancel={() => setCreating(false)} submitLabel="создать" />
        : <p><button type="button" className="btn" onClick={() => setCreating(true)}>новый выпуск</button></p>)}
      {issues.error && <ErrorNote onRetry={issues.reload}>{issues.error}</ErrorNote>}
      {!issues.data && <Loading />}
      {issues.data?.length === 0 && <Empty>выпусков пока нет</Empty>}
      <div className="scroll">
      <table className="table">
        <thead><tr><th>выпуск</th><th>название</th><th>работ</th><th>статус</th></tr></thead>
        <tbody>
          {issues.data?.map((i) => (
            <tr key={i.id}>
              <td className="nowrap">{i.year} т.{i.volume} №{i.number}</td>
              <td><Link to={`/issues/${i.id}`}>{i.title}</Link></td>
              <td>{i.papersCount}</td>
              <td className="nowrap">{i.status === 'published' ? `* вышел ${fmtShort(i.publishedAt)}` : <span className="muted">~ формируется</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}
