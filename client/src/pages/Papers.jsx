import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { papersApi } from '../api';
import { Loading, Spinner } from '../components/Motion';
import PaperRow from '../components/PaperRow';
import { Empty, ErrorNote, PageHead, Pagination } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useDebounce } from '../hooks/useDebounce';
import { useFetch } from '../hooks/useFetch';
import { useTitle } from '../hooks/useTitle';
import { STATUS } from '../lib/format';

const SORTS = { new: 'новые', old: 'старые', title: 'а-я' };
const STATUS_FILTERS = {
  guest: [],
  author: Object.keys(STATUS),
  reviewer: ['submitted', 'under_review', 'published'],
  admin: Object.keys(STATUS)
};

export default function Papers() {
  useTitle('Архив');
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('search') ?? '');
  const search = useDebounce(query.trim());
  const keyword = params.get('keyword') ?? '';
  const status = params.get('status') ?? '';
  const sort = params.get('sort') ?? 'new';
  const page = Number(params.get('page')) || 1;

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('search') ?? '') !== search) update({ search });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const list = useFetch(() => papersApi.list({
    search: search || undefined, keyword: keyword || undefined, status: status || undefined, sort, page, limit: 15
  }), [search, keyword, status, sort, page, user?.id]);
  const data = list.data;
  const statuses = STATUS_FILTERS[user?.role ?? 'guest'];

  return (
    <>
      <PageHead title="архив">поиск по названию, авторам, doi и ключевым словам</PageHead>

      <label className="prompt">
        <span aria-hidden="true">&gt;</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="поиск" aria-label="Поиск" autoFocus />
        {list.loading && <Spinner />}
      </label>

      <div className="filters">
        {statuses.length > 0 && (
          <span>
            <button type="button" className={`tag ${!status ? 'is-on' : ''}`} onClick={() => update({ status: '' })}>все</button>
            {statuses.map((s) => (
              <button key={s} type="button" className={`tag ${status === s ? 'is-on' : ''}`} onClick={() => update({ status: s })}>{STATUS[s].label}</button>
            ))}
          </span>
        )}
        <span>
          {Object.entries(SORTS).map(([k, v]) => (
            <button key={k} type="button" className={`tag ${sort === k ? 'is-on' : ''}`} onClick={() => update({ sort: k })}>{v}</button>
          ))}
        </span>
      </div>

      {keyword && (
        <p>#{keyword} <button type="button" className="btn btn--text" onClick={() => update({ keyword: '' })}>убрать</button></p>
      )}
      {data && <p className="muted small">найдено: {data.total}</p>}
      {list.error && <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote>}
      {!data && list.loading && <Loading />}
      {data?.items.length === 0 && (
        <Empty action={user?.role === 'author' && <Link className="btn" to="/papers/new">новая работа</Link>}>ничего не найдено</Empty>
      )}

      <div className={list.loading ? 'is-stale' : ''}>
        {data?.items.map((paper, i) => <PaperRow key={paper.id} paper={paper} index={(page - 1) * 15 + i + 1} />)}
      </div>
      <Pagination page={page} pages={data?.pages} onPage={(p) => update({ page: String(p) })} />
    </>
  );
}
