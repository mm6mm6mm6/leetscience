import { useState } from 'react';
import { Link } from 'react-router';
import { papersApi, reviewsApi, statsApi } from '../api';
import { Loading } from '../components/Motion';
import PaperRow from '../components/PaperRow';
import { Empty, ErrorNote, PageHead, SectionHead, Status } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useFetch } from '../hooks/useFetch';
import { useTitle } from '../hooks/useTitle';
import { ROLE, STATUS, VERDICT } from '../lib/format';

const AUTHOR_TABS = [
  ['all', 'все', null],
  ['draft', 'черновики', ['draft']],
  ['review', 'на рецензии', ['submitted', 'under_review']],
  ['revision', 'на доработке', ['revision']],
  ['decided', 'решения', ['accepted', 'rejected']],
  ['published', 'опубликованы', ['published']]
];

function PaperList({ papers, empty }) {
  if (!papers) return <Loading />;
  if (!papers.length) return <Empty>{empty}</Empty>;
  return papers.map((p, i) => <PaperRow key={p.id} paper={p} index={i + 1} />);
}

function AuthorDesk() {
  const [tab, setTab] = useState('all');
  const mine = useFetch(() => papersApi.list({ mine: true, limit: 100 }), []);
  const items = mine.data?.items;
  const pick = (st) => (st ? items?.filter((p) => st.includes(p.status)) : items);
  const shown = pick(AUTHOR_TABS.find(([k]) => k === tab)[2]);

  return (
    <section className="section">
      <SectionHead title="мои работы"><Link to="/papers/new" className="btn">новая работа</Link></SectionHead>
      <p className="filters" role="tablist">
        {AUTHOR_TABS.map(([key, label, st]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={`tag ${tab === key ? 'is-on' : ''}`} onClick={() => setTab(key)}>
            {label} {pick(st)?.length ?? 0}
          </button>
        ))}
      </p>
      {mine.error && <ErrorNote onRetry={mine.reload}>{mine.error}</ErrorNote>}
      <PaperList papers={shown} empty={tab === 'all' ? 'работ пока нет, начните с черновика' : 'здесь пусто'} />
    </section>
  );
}

function ReviewerDesk() {
  const queue = useFetch(async () => {
    const [a, b, mine] = await Promise.all([
      papersApi.list({ status: 'submitted', limit: 100 }),
      papersApi.list({ status: 'under_review', limit: 100 }),
      reviewsApi.list({ limit: 100 })
    ]);
    const done = new Set(mine.items.map((r) => r.paper?.id));
    return { todo: [...a.items, ...b.items].filter((p) => !done.has(p.id)), reviews: mine.items };
  }, []);

  return (
    <>
      <section className="section">
        <SectionHead title={`ждут рецензии${queue.data ? ` (${queue.data.todo.length})` : ''}`} />
        {queue.error && <ErrorNote onRetry={queue.reload}>{queue.error}</ErrorNote>}
        <PaperList papers={queue.data?.todo} empty="очередь пуста" />
      </section>
      <section className="section">
        <SectionHead title="мои рецензии" />
        {queue.data?.reviews.length === 0 && <Empty>рецензий пока нет</Empty>}
        {queue.data?.reviews.length > 0 && (
          <div className="scroll">
            <table className="table">
              <thead><tr><th>работа</th><th>оценка</th><th>вердикт</th><th>статус</th></tr></thead>
              <tbody>
                {queue.data.reviews.map((r) => (
                  <tr key={r.id}>
                    <td><Link to={`/papers/${r.paper.id}`}>{r.paper.title}</Link></td>
                    <td className="nowrap">{r.score}/10</td>
                    <td>{VERDICT[r.verdict]}</td>
                    <td className="nowrap"><Status status={r.paper.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function AdminDesk() {
  const stats = useFetch(() => statsApi.admin(), []);
  const work = useFetch(async () => {
    const [a, b, c] = await Promise.all([
      papersApi.list({ status: 'under_review', limit: 100, sort: 'old' }),
      papersApi.list({ status: 'submitted', limit: 100, sort: 'old' }),
      papersApi.list({ status: 'accepted', limit: 100, sort: 'old' })
    ]);
    return { decide: [...a.items, ...b.items], publish: c.items };
  }, []);
  const s = stats.data;

  return (
    <>
      {s && (
        <dl className="figures figures--status">
          {Object.keys(STATUS).map((k) => (
            <div key={k}><dt>{STATUS[k].mark} {STATUS[k].label}</dt><dd>{s.papers[k] ?? 0}</dd></div>
          ))}
        </dl>
      )}
      {s && (
        <p className="muted">
          пользователи: {Object.entries(s.users).map(([r, n]) => `${ROLE[r]} ${n}`).join(', ')}. <Link to="/admin/users">управление</Link>
        </p>
      )}
      <section className="section">
        <SectionHead title={`ждут решения${work.data ? ` (${work.data.decide.length})` : ''}`} />
        <PaperList papers={work.data?.decide} empty="решений не ждёт ничего" />
      </section>
      <section className="section">
        <SectionHead title={`ждут публикации${work.data ? ` (${work.data.publish.length})` : ''}`} to="/issues" link="выпуски" />
        <PaperList papers={work.data?.publish} empty="принятых неопубликованных работ нет" />
      </section>
    </>
  );
}

export default function Desk() {
  useTitle('Кабинет');
  const { user } = useAuth();
  return (
    <>
      <PageHead title={`кабинет: ${ROLE[user.role]}`}>{user.name}</PageHead>
      {user.role === 'author' && <AuthorDesk />}
      {user.role === 'reviewer' && <ReviewerDesk />}
      {user.role === 'admin' && <AdminDesk />}
    </>
  );
}
