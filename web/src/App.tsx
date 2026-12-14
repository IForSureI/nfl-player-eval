import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { BoardPage } from './pages/BoardPage';
import { PlayerPage } from './pages/PlayerPage';
import { SearchPage } from './pages/SearchPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<SearchPage />} />
        <Route path="players/:playerId" element={<PlayerPage />} />
        <Route path="board/:position" element={<BoardPage />} />
        <Route path="*" element={<p>Page not found. <Link to="/">Go to search</Link></p>} />
      </Route>
    </Routes>
  );
}
