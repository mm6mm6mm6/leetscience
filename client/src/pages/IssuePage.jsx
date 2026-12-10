import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { errorMessage, issuesApi } from '../api';
import { Loading } from '../components/Motion';
import { ConfirmButton, CopyText, Empty, ErrorNote, PageHead, SectionHead } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useFetch } from '../hooks/useFetch';
import { useTitle } from '../hooks/useTitle';
import { fmtShort, pad } from '../lib/format';
import { IssueForm } from './Issues';
import NotFound from './NotFound';

export default function IssuePage() {
  const { id } = useParams();
  const { is } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const issueQ = useFetch(() => issuesApi.get(id), [id]);
  const [editing, setEditing] = useState(false);
  const issue = issueQ.data;
  useTitle(issue?.title);

  if (issueQ.status === 404 || issueQ.status === 400) return <NotFound what="выпуск" />;
  if (issueQ.error) return <ErrorNote onRetry={issueQ.reload}>{issueQ.error}</ErrorNote>;
  if (!issue) return <Loading />;

  const run = async (request, message, after) => {
    try {
      await request();
      notify(message);
      if (after) after();
      else issueQ.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const save = async (body) => {
    await issuesApi.update(issue.id, body);
    notify('Выпуск обновлён');
    setEditing(false);
    issueQ.reload();
  };

  return (
    <>
      <p className="muted">{issue.year} · том {issue.volume} · номер {issue.number}</p>
      <PageHead title={issue.title}>
        {issue.status === 'published' ? `* вышел ${fmtShort(issue.publishedAt)}` : '~ формируется'}
        {issue.description && <><br />{issue.description}</>}
      </PageHead>

      {is('admin') && (editing ? (
        <IssueForm initial={issue} onSubmit={save} onCancel={() => setEditing(false)} submitLabel="сохранить" />
      ) : (
        <p className="actions">
          <button type="button" className="btn" onClick={() => setEditing(true)}>изменить</button>
          {issue.status === 'open' && (
            <button type="button" className="btn btn--primary" disabled={!issue.papers.length}
              onClick={() => run(() => issuesApi.publish(issue.id), 'Выпуск вышел')}>выпустить</button>
          )}
          {!issue.papers.length && (
            <ConfirmButton onConfirm={() => run(() => issuesApi.remove(issue.id), 'Выпуск удалён', () => navigate('/issues'))}>удалить</ConfirmButton>
          )}
        </p>
      ))}

      <section className="section">
        <SectionHead title="содержание" />
        {issue.papers.length === 0 && <Empty>в выпуске пока нет работ</Empty>}
        {issue.papers.map((p, i) => (
          <article key={p.id} className="row">
            <span className="row__n muted">{pad(i + 1)}</span>
            <Link to={`/papers/${p.id}`} className="row__title">{p.title}</Link>
            <span className="row__side muted">{p.pagesCount} с.</span>
            <p className="row__meta muted">{p.authors.join(', ')} · <CopyText text={`https://doi.org/${p.doi}`}>{p.doi}</CopyText></p>
          </article>
        ))}
      </section>
    </>
  );
}
