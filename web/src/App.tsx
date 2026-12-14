import { Link, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './auth/RequireAuth';
import { Layout } from './components/Layout';
import { BoardPage } from './pages/BoardPage';
import { LoginPage } from './pages/LoginPage';
import { PlayerPage } from './pages/PlayerPage';
import { PrefBoardPage } from './pages/PrefBoardPage';
import { PrefBoardsPage } from './pages/PrefBoardsPage';
import { ProjectionsPage } from './pages/ProjectionsPage';
import { SearchPage } from './pages/SearchPage';
import { UsersPage } from './pages/UsersPage';

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<LoginPage />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<SearchPage />} />
        <Route path="players/:playerId" element={<PlayerPage />} />
        <Route path="board/:position" element={<BoardPage />} />
        <Route path="pref-boards" element={<PrefBoardsPage />} />
        <Route path="pref-boards/:boardId" element={<PrefBoardPage />} />
        <Route path="projections" element={<ProjectionsPage />} />
        <Route path="users" element={<RequireAuth permission="manageUsers"><UsersPage /></RequireAuth>} />
        <Route path="*" element={<p>Page not found. <Link to="/">Go to search</Link></p>} />
      </Route>
    </Routes>
  );
}
