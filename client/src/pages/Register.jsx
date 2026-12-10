import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { errorMessage, fieldErrors } from '../api';
import { Spinner } from '../components/Motion';
import { Field, PageHead } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTitle } from '../hooks/useTitle';

const ROLES = [
  ['author', 'автор', 'пишу работы и подаю их в журнал'],
  ['reviewer', 'рецензент', 'оцениваю работы других авторов']
];

export default function Register() {
  useTitle('Регистрация');
  const { user, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', affiliation: '', role: 'author' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/desk" replace />;
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const local = {};
    if (!form.name.trim()) local.name = 'укажите имя';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) local.email = 'некорректный email';
    if (form.password.length < 6) local.password = 'не короче 6 символов';
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await register({ ...form, affiliation: form.affiliation.trim() || undefined });
      notify('Аккаунт создан');
      navigate('/desk', { replace: true });
    } catch (err) {
      setErrors({ ...fieldErrors(err), form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="narrow">
      <PageHead title="регистрация" />
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field">
          <span className="field__label">роль</span>
          {ROLES.map(([value, title, text]) => (
            <button key={value} type="button" role="radio" aria-checked={form.role === value}
              className={`choice ${form.role === value ? 'is-on' : ''}`} onClick={() => setForm({ ...form, role: value })}>
              ({form.role === value ? '*' : ' '}) {title} <span className="muted">– {text}</span>
            </button>
          ))}
        </div>
        <Field label="имя" error={errors.name}><input id="reg-name" value={form.name} onChange={set('name')} placeholder="Иванов И. И." /></Field>
        <Field label="email" error={errors.email}><input id="reg-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" /></Field>
        <Field label="пароль" error={errors.password} hint="не короче 6 символов">
          <input id="reg-password" type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        <Field label="организация" hint="необязательно"><input id="reg-affil" value={form.affiliation} onChange={set('affiliation')} /></Field>
        {errors.form && <p className="error">! {errors.form}</p>}
        <p className="actions">
          <button className="btn btn--primary" disabled={busy}>{busy && <Spinner />} создать аккаунт</button>
          <Link to="/login">уже есть аккаунт</Link>
        </p>
      </form>
    </section>
  );
}
