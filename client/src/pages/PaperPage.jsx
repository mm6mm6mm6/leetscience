import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { errorMessage, issuesApi, papersApi, reviewsApi } from '../api';
import { AsciiBar, Loading, Typed } from '../components/Motion';
import Article, { ReadingProgress, Toc } from '../components/Article';
import ReviewForm from '../components/ReviewForm';
import { ConfirmButton, CopyText, ErrorNote, SectionHead, Status, Timeline } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useFetch } from '../hooks/useFetch';
import { useTitle } from '../hooks/useTitle';
import { fmtDate, fmtShort, issueLabel, pad, plural, readingMinutes, VERDICT } from '../lib/format';
import NotFound from './NotFound';

const IN_REVIEW = ['submitted', 'under_review'];

// Решение редакции: принять или отклонить с комментарием
function DecisionPanel({ paper, onDone }) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const { notify } = useToast();
  const decide = async (decision) => {
    setBusy(true);
    try {
      onDone(await papersApi.decide(paper.id, { decision, comment }));
      notify({ accepted: 'Работа принята', rejected: 'Работа отклонена', revision: 'Работа возвращена автору на доработку' }[decision]);
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="box">
      <h2 className="box__title">решение редакции</h2>
      <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="комментарий для автора: что исправить или почему решение такое" />
      <div className="actions">
        <button type="button" className="btn btn--primary" disabled={busy || !paper.reviewsCount} onClick={() => decide('accepted')}>
          принять
        </button>
        <button type="button" className="btn" disabled={busy || !paper.reviewsCount} onClick={() => decide('revision')}>
          на доработку
        </button>
        <ConfirmButton onConfirm={() => decide('rejected')} disabled={busy} confirmText="точно отклонить?">отклонить</ConfirmButton>
      </div>
      {!paper.reviewsCount && <p className="muted small">принять или вернуть на доработку можно после первой рецензии этого раунда</p>}
    </div>
  );
}

// Публикация принятой работы в открытом выпуске
function PublishPanel({ paper, onDone }) {
  const issues = useFetch(() => issuesApi.list({ status: 'open' }), []);
  const [issueId, setIssueId] = useState('');
  const { notify } = useToast();
  const publish = async () => {
    try {
      const updated = await papersApi.publish(paper.id, issueId);
      onDone(updated);
      notify(`Опубликовано, DOI ${updated.doi}`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };
  return (
    <div className="box">
      <h2 className="box__title">публикация</h2>
      {issues.data?.length === 0 ? (
        <p className="muted">нет открытых выпусков. <Link to="/issues">создать выпуск</Link></p>
      ) : (
        <div className="actions">
          <select className="select" value={issueId} onChange={(e) => setIssueId(e.target.value)} aria-label="Выпуск">
            <option value="">выпуск…</option>
            {issues.data?.map((i) => <option key={i.id} value={i.id}>{issueLabel(i)} · {i.title}</option>)}
          </select>
          <button type="button" className="btn btn--primary" disabled={!issueId} onClick={publish}>опубликовать и присвоить doi</button>
        </div>
      )}
    </div>
  );
}

function Review({ review, index, mine, open, onEdit, onDelete }) {
  return (
    <article className={`review ${mine ? 'is-mine' : ''}`}>
      <p className="review__head">
        <span>{pad(index + 1)} {review.reviewer.name}{mine && ' (вы)'} <span className="muted">· {fmtShort(review.createdAt)}</span></span>
        <span><AsciiBar value={review.score} /> {review.score}/10 · {VERDICT[review.verdict]}</span>
      </p>
      <p className="review__text">{review.comment}</p>
      {mine && open && (
        <div className="actions">
          <button type="button" className="btn btn--text" onClick={onEdit}>изменить</button>
          <ConfirmButton className="btn btn--text btn--danger" onConfirm={onDelete} confirmText="удалить рецензию?">удалить</ConfirmButton>
        </div>
      )}
    </article>
  );
}

// Переключатель версий рукописи: [1] [2] … последняя – текущий текст
function Versions({ paper, current, onPick }) {
  const list = useFetch(() => papersApi.versions(paper.id), [paper.id, paper.versionsCount]);
  if (!list.data || list.data.length < 2) return null;
  const latest = list.data.length;
  return (
    <p className="versions" aria-label="Версии рукописи">
      <span className="muted">версия</span>
      {list.data.map((v) => {
        const on = (current ?? latest) === v.number;
        return (
          <button key={v.number} type="button" className={`tag ${on ? 'is-on' : ''}`} aria-pressed={on}
            title={`подана ${fmtShort(v.submittedAt)}`} onClick={() => onPick(v.number === latest ? null : v.number)}>
            {v.number}
          </button>
        );
      })}
    </p>
  );
}

export default function PaperPage() {
  const { id } = useParams();
  const { user, is } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const paperQ = useFetch(() => papersApi.get(id), [id, user?.id]);
  const reviewsQ = useFetch(() => reviewsApi.forPaper(id).catch(() => null), [id, user?.id, paperQ.data?.status, paperQ.data?.reviewsCount]);
  const [editing, setEditing] = useState(null);
  const [versionNo, setVersionNo] = useState(null);
  const [version, setVersion] = useState(null);
  const bodyRef = useRef(null);
  const paper = paperQ.data;
  useTitle(paper?.title);

  // Старая версия загружается по требованию; null – текущий текст
  useEffect(() => {
    if (!versionNo) return;
    papersApi.version(id, versionNo).then(setVersion).catch((err) => notify(errorMessage(err), 'error'));
  }, [id, versionNo, notify]);

  if (paperQ.status === 404 || paperQ.status === 400) return <NotFound what="работа" />;
  if (paperQ.error) return <ErrorNote onRetry={paperQ.reload}>{paperQ.error}</ErrorNote>;
  if (!paper) return <Loading />;

  const version_ = versionNo && version?.number === versionNo ? version : null;
  const shown = version_ ?? paper;
  const owner = user && paper.owner.id === user.id;
  const reviews = reviewsQ.data ?? [];
  const isMine = (r) => Boolean(user) && r.reviewer.id === user.id;
  const open = IN_REVIEW.includes(paper.status);
  const myReview = reviews.find((r) => isMine(r) && r.round === paper.round);
  const canReview = is('reviewer') && open && !owner && !myReview;
  const editable = owner ? ['draft', 'revision'].includes(paper.status) : is('admin');

  const act = async (request, message) => {
    try {
      paperQ.setData(await request());
      setVersionNo(null);
      notify(message);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const remove = async () => {
    try {
      await papersApi.remove(paper.id);
      notify('Работа удалена');
      navigate('/desk');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const saveReview = async (form) => {
    if (editing) await reviewsApi.update(editing.id, form);
    else await reviewsApi.create(paper.id, form);
    notify(editing ? 'Рецензия обновлена' : 'Рецензия отправлена');
    setEditing(null);
    paperQ.reload();
    reviewsQ.reload();
  };

  const deleteReview = async (review) => {
    try {
      await reviewsApi.remove(review.id);
      notify('Рецензия удалена');
      paperQ.reload();
      reviewsQ.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  // Рецензии по раундам, свежий раунд сверху
  const rounds = [...new Set(reviews.map((r) => r.round))].sort((a, b) => b - a);
  const minutes = readingMinutes(shown.body ?? '');
  const date = paper.publishedAt ? ['опубликована', fmtDate(paper.publishedAt)] : paper.submittedAt ? ['подана', fmtDate(paper.submittedAt)] : ['создана', fmtDate(paper.createdAt)];

  const byline = [
    [plural(shown.authors.length, ['автор', 'авторы', 'авторы']), shown.authors.join(', ')],
    ['организация', paper.owner.affiliation || '–'],
    date,
    paper.doi
      ? ['doi', <CopyText key="d" text={`https://doi.org/${paper.doi}`}>{paper.doi}</CopyText>]
      : ['статус', <Status key="s" status={paper.status} />]
  ];

  const side = [
    paper.issue && ['выпуск', <Link key="i" to={`/issues/${paper.issue.id}`}>{issueLabel(paper.issue)}</Link>],
    ['оценка', paper.averageScore ? `${paper.averageScore}/10` : '–'],
    ['рецензий', paper.reviewsCount],
    paper.round > 1 && ['раунд', paper.round]
  ].filter(Boolean);

  const revisionNote = paper.status === 'revision' && paper.decisionComment;

  return (
    <article className="paper">
      <ReadingProgress targetRef={bodyRef} />
      <button type="button" className="btn btn--text" onClick={() => navigate(-1)}>← назад</button>

      <header className="paper__head">
        <p className="paper__kicker">
          <Status status={paper.status} />
          {shown.body && <span className="muted"> · {minutes} мин чтения</span>}
        </p>
        <Typed key={shown.title} text={shown.title} className="paper__title" />
        {shown.abstract && <p className="paper__lead">{shown.abstract}</p>}
        <dl className="byline">
          {byline.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        <div className="paper__bar">
          <Versions paper={paper} current={versionNo} onPick={setVersionNo} />
          {(owner || is('admin')) && (
            <div className="actions">
              {editable && <Link to={`/papers/${paper.id}/edit`} className="btn">{paper.body ? 'редактировать' : 'написать текст'}</Link>}
              {owner && ['draft', 'revision'].includes(paper.status) && (
                <button type="button" className="btn btn--primary" disabled={!paper.body?.trim()}
                  onClick={() => act(() => papersApi.submit(paper.id), paper.status === 'revision' ? `Версия ${paper.versionsCount + 1} подана` : 'Работа подана на рецензию')}>
                  {paper.status === 'revision' ? `подать версию ${paper.versionsCount + 1}` : 'подать на рецензию'}
                </button>
              )}
              {owner && paper.status === 'submitted' && (
                <button type="button" className="btn" onClick={() => act(() => papersApi.withdraw(paper.id), 'Подача отозвана')}>
                  отозвать
                </button>
              )}
              {(is('admin') || (owner && paper.status === 'draft')) && (
                <ConfirmButton onConfirm={remove} confirmText="удалить навсегда?">удалить</ConfirmButton>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="paper__grid">
        <aside className="paper__side">
          <Toc rootRef={bodyRef} deps={shown.body} />
          <Timeline paper={paper} />
          <dl>
            {side.map(([k, v]) => (
              <div key={k} className="kv">
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </aside>

        <div className="paper__main">
          {revisionNote && (
            <section className="note">
              <h2 className="muted">## что исправить</h2>
              <p>{paper.decisionComment}</p>
            </section>
          )}

          {version_ && (
            <p className="paper__old">
              вы читаете версию {version_.number} от {fmtShort(version_.submittedAt)}.{' '}
              <button type="button" className="btn btn--text" onClick={() => setVersionNo(null)}>к текущей</button>
            </p>
          )}

          <div ref={bodyRef}>
            {shown.body ? <Article source={shown.body} /> : (
              <p className="muted">
                текст работы пока не написан.{' '}
                {editable && <Link to={`/papers/${paper.id}/edit`}>открыть редактор</Link>}
              </p>
            )}
          </div>

          {shown.keywords.length > 0 && (
            <p className="keywords">
              {shown.keywords.map((k) => <Link key={k} to={`/papers?keyword=${encodeURIComponent(k)}`}>#{k}</Link>)}
            </p>
          )}

          {paper.decisionComment && !revisionNote && (
            <section className="note">
              <h2 className="muted">## комментарий редакции</h2>
              <p>{paper.decisionComment}</p>
            </section>
          )}

          {is('admin') && open && <DecisionPanel paper={paper} onDone={paperQ.setData} />}
          {is('admin') && paper.status === 'accepted' && <PublishPanel paper={paper} onDone={paperQ.setData} />}

          {(reviews.length > 0 || canReview || editing) && (
            <section className="reviews">
              <SectionHead title={`рецензии (${reviews.length})`} />
              {canReview && !editing && (
                <div className="box">
                  <h2 className="box__title">ваша рецензия · версия {paper.versionsCount}</h2>
                  <ReviewForm onSubmit={saveReview} />
                </div>
              )}
              {rounds.map((round) => (
                <div key={round} className={`round ${round < paper.round ? 'is-past' : ''}`}>
                  {rounds.length > 1 || paper.round > 1 ? (
                    <p className="round__head">
                      раунд {round} · к версии {round}
                      {paper.versionsCount > 1 && (
                        <button type="button" className="btn btn--text" onClick={() => { setVersionNo(round === paper.versionsCount ? null : round); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                          открыть
                        </button>
                      )}
                    </p>
                  ) : null}
                  {reviews.filter((r) => r.round === round).map((r, i) => (
                    editing?.id === r.id ? (
                      <ReviewForm key={r.id} initial={r} onSubmit={saveReview} onCancel={() => setEditing(null)} submitLabel="сохранить" />
                    ) : (
                      <Review key={r.id} review={r} index={i} mine={isMine(r)} open={open && r.round === paper.round}
                        onEdit={() => setEditing(r)} onDelete={() => deleteReview(r)} />
                    )
                  ))}
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </article>
  );
}
