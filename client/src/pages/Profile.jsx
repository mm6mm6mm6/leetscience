import { useState } from 'react';
import { errorMessage, fieldErrors } from '../api';
import { ErrorNote, Field, PageHead } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTitle } from '../hooks/useTitle';
import { fmtShort, ROLE } from '../lib/format';

export default function Profile() {
  useTitle('Профиль');
  const { user, updateProfile } = useAuth();
  const { notify } = useToast();
  const [form, setForm] = useState({ name: user.name, affiliation: user.affiliation ?? '' });
  const [pass, setPass] = useState({ currentPassword: '', password: '' });
  const [errors, setErrors] = useState({});

  const save = async (body, message, reset) => {
    setErrors({});
    try {
      await updateProfile(body);
      notify(message);
      reset?.();
    } catch (err) {
      setErrors({ ...fieldErrors(err), form: errorMessage(err) });
    }
  };

  return (
    <>
      <PageHead title="профиль">{user.email}, {ROLE[user.role]}, с {fmtShort(user.createdAt)}</PageHead>
      <div className="cols">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); save(form, 'Профиль сохранён'); }}>
          <h2 className="muted">## данные</h2>
          <Field label="имя" error={errors.name}><input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="организация" error={errors.affiliation}><input id="p-affil" value={form.affiliation} onChange={(e) => setForm({ ...form, affiliation: e.target.value })} /></Field>
          <p><button className="btn btn--primary">сохранить</button></p>
        </form>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); save(pass, 'Пароль изменён', () => setPass({ currentPassword: '', password: '' })); }}>
          <h2 className="muted">## пароль</h2>
          <Field label="текущий" error={errors.currentPassword}>
            <input id="p-cur" type="password" autoComplete="current-password" value={pass.currentPassword} onChange={(e) => setPass({ ...pass, currentPassword: e.target.value })} />
          </Field>
          <Field label="новый" error={errors.password}>
            <input id="p-new" type="password" autoComplete="new-password" value={pass.password} onChange={(e) => setPass({ ...pass, password: e.target.value })} />
          </Field>
          <p><button className="btn">сменить пароль</button></p>
        </form>
      </div>
      {errors.form && <ErrorNote>{errors.form}</ErrorNote>}
    </>
  );
}
