import { Link } from 'react-router-dom';
import { usePageTitle } from '../lib/usePageTitle';

export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <section className="page-head">
      <h1>Page not found</h1>
      <p>There is no sheet at this address. <Link to="/">Go to player search</Link>.</p>
    </section>
  );
}
