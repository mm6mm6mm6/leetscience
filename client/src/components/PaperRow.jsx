import { Link } from 'react-router';
import { fmtShort, pad } from '../lib/format';
import { Status } from './ui';

// Две строки: номер, название, статус; ниже – авторы, DOI и дата
export default function PaperRow({ paper, index, showStatus = true }) {
  return (
    <article className="row">
      <span className="row__n muted">{pad(index)}</span>
      <Link to={`/papers/${paper.id}`} className="row__title">{paper.title}</Link>
      <span className="row__side">{showStatus ? <Status status={paper.status} /> : <span className="muted">{fmtShort(paper.publishedAt)}</span>}</span>
      <p className="row__meta muted">
        {paper.authors.join(', ')}
        {paper.doi && <> · {paper.doi}</>}
        {showStatus && <> · {fmtShort(paper.publishedAt ?? paper.updatedAt)}</>}
      </p>
    </article>
  );
}
