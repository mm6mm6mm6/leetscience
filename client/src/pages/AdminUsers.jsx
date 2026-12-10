import { useState } from 'react';
import { errorMessage, usersApi } from '../api';
import { Loading, Spinner } from '../components/Motion';
import { ConfirmButton, ErrorNote, PageHead, Pagination } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { useFetch } from '../hooks/useFetch';
import { useTitle } from '../hooks/useTitle';
import { fmtShort, ROLE } from '../lib/format';

export default function AdminUsers() {
  useTitle('Пользователи');
  const { user: me } = useAuth();
  const { notify } = useToast();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounce(query.trim());
  const users = useFetch(() => usersApi.list({ search: search || undefined, role: role || undefined, page, limit: 20 }), [search, role, page]);

  const changeRole = async (u, next) => {
    try {
      const updated = await usersApi.update(u.id, { role: next });
      users.setData((d) => ({ ...d, items: d.items.map((x) => (x.id === u.id ? updated : x)) }));
      notify(`${u.name}: роль «${ROLE[next]}»`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const remove = async (u) => {
    try {
      await usersApi.remove(u.id);
      notify(`${u.name} удалён`);
      users.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <PageHead title="пользователи">роль меняется сразу; удалить можно только того, у кого нет работ и рецензий</PageHead>
      <label className="prompt">
        <span aria-hidden="true">&gt;</span>
        <input id="users-search" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="имя или email" aria-label="Поиск" />
        {users.loading && <Spinner />}
      </label>
      <p className="filters">
        {['', 'author', 'reviewer', 'admin'].map((r) => (
          <button key={r || 'all'} type="button" className={`tag ${role === r ? 'is-on' : ''}`} onClick={() => { setRole(r); setPage(1); }}>
            {r ? ROLE[r] : 'все'}
          </button>
        ))}
      </p>
      {users.error && <ErrorNote onRetry={users.reload}>{users.error}</ErrorNote>}
      {!users.data && <Loading />}
      {users.data && (
        <div className="scroll">
          <table className={`table ${users.loading ? 'is-stale' : ''}`}>
            <thead><tr><th>имя</th><th className="hide-sm">email</th><th>роль</th><th className="hide-sm">с</th><th /></tr></thead>
            <tbody>
              {users.data.items.map((u) => (
                <tr key={u.id}>
                  <td>
                    {u.name}{u.id === me.id && <span className="muted"> (вы)</span>}
                    <span className="only-sm muted small">{u.email}</span>
                  </td>
                  <td className="muted hide-sm">{u.email}</td>
                  <td>
                    <select className="select" value={u.role} disabled={u.id === me.id} onChange={(e) => changeRole(u, e.target.value)} aria-label="Роль">
                      {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td className="nowrap muted hide-sm">{fmtShort(u.createdAt)}</td>
                  <td>{u.id !== me.id && <ConfirmButton className="btn btn--text btn--danger" onConfirm={() => remove(u)}>удалить</ConfirmButton>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pages={users.data?.pages} onPage={setPage} />
    </>
  );
}
