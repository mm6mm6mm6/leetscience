import { Link } from 'react-router';
import { PageHead } from '../components/ui';
import { useTitle } from '../hooks/useTitle';

export default function NotFound({ what = 'страница' }) {
  useTitle('Не найдено');
  return (
    <>
      <pre className="muted">{'error 404\n---------'}</pre>
      <PageHead title={`${what} не найдена`}>возможно, её удалили или у вас нет к ней доступа</PageHead>
      <Link to="/" className="btn">на главную</Link>
    </>
  );
}
