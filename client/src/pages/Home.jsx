import { Link } from 'react-router';
import { papersApi, statsApi } from '../api';
import { Loading } from '../components/Motion';
import PaperRow from '../components/PaperRow';
import { SectionHead } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useFetch } from '../hooks/useFetch';
import { useTitle } from '../hooks/useTitle';

export default function Home() {
  useTitle(null);
  const { user } = useAuth();
  const stats = useFetch(() => statsApi.summary(), []);
  const latest = useFetch(() => papersApi.list({ status: 'published', limit: 6 }), []);
  const s = stats.data;

  return (
    <>
      <section className="hero">
        <h1>Научный журнал с открытым рецензированием</h1>
        <p className="lead">Автор подаёт работу, рецензенты оценивают её вслепую, редакция публикует принятые работы в выпусках и присваивает DOI.</p>
        <p className="actions">
          <Link to="/papers" className="btn btn--primary">читать архив</Link>
          <Link to={user ? '/desk' : '/register'} className="btn">{user ? 'кабинет' : 'подать работу'}</Link>
        </p>
      </section>

      {s && (
        <dl className="figures">
          <div><dt>опубликовано работ</dt><dd>{s.publishedPapers}</dd></div>
          <div><dt>вышло выпусков</dt><dd>{s.publishedIssues}</dd></div>
          <div><dt>авторов</dt><dd>{s.authors}</dd></div>
          <div><dt>рецензий</dt><dd>{s.reviews}</dd></div>
        </dl>
      )}

      <section className="section">
        <SectionHead title="последние публикации" to="/papers" link="весь архив" />
        {!latest.data && <Loading />}
        {latest.data?.items.map((paper, i) => <PaperRow key={paper.id} paper={paper} index={i + 1} showStatus={false} />)}
      </section>
    </>
  );
}
