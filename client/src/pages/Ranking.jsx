import { Link } from 'react-router';
import { papersApi } from '../api';
import { AsciiBar, Loading } from '../components/Motion';
import { Empty, ErrorNote, PageHead } from '../components/ui';
import { useFetch } from '../hooks/useFetch';
import { useTitle } from '../hooks/useTitle';
import { pad } from '../lib/format';

export default function Ranking() {
  useTitle('Рейтинг');
  const ranking = useFetch(() => papersApi.ranking(), []);
  return (
    <>
      <PageHead title="рейтинг">опубликованные работы по средней оценке рецензентов</PageHead>
      {ranking.error && <ErrorNote onRetry={ranking.reload}>{ranking.error}</ErrorNote>}
      {!ranking.data && <Loading />}
      {ranking.data?.length === 0 && <Empty>оценённых работ пока нет</Empty>}
      <div className="scroll">
      <table className="table">
        <thead><tr><th>#</th><th>работа</th><th>оценка</th><th>рец.</th></tr></thead>
        <tbody>
          {ranking.data?.map((p, i) => (
            <tr key={p.id}>
              <td className="muted">{pad(i + 1)}</td>
              <td><Link to={`/papers/${p.id}`}>{p.title}</Link><br /><span className="muted small">{p.authors.join(', ')}</span></td>
              <td className="nowrap"><AsciiBar value={p.averageScore} /> {p.averageScore}</td>
              <td>{p.reviewsCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}
