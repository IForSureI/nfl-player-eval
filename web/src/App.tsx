import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { RequireAuth } from './auth/RequireAuth';
import { Layout } from './components/Layout';
import { NotFoundPage } from './pages/NotFoundPage';
import { SearchPage } from './pages/SearchPage';

// Search is the landing page, so it ships in the first bundle. Every other page loads when opened.
const PlayerPage = lazy(() => import('./pages/PlayerPage').then((m) => ({ default: m.PlayerPage })));
const BoardPage = lazy(() => import('./pages/BoardPage').then((m) => ({ default: m.BoardPage })));
const TeamsPage = lazy(() => import('./pages/TeamsPage').then((m) => ({ default: m.TeamsPage })));
const TeamPage = lazy(() => import('./pages/TeamPage').then((m) => ({ default: m.TeamPage })));
const ComparePage = lazy(() => import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })));
const PrefBoardsPage = lazy(() => import('./pages/PrefBoardsPage').then((m) => ({ default: m.PrefBoardsPage })));
const PrefBoardPage = lazy(() => import('./pages/PrefBoardPage').then((m) => ({ default: m.PrefBoardPage })));
const ProjectionsPage = lazy(() => import('./pages/ProjectionsPage').then((m) => ({ default: m.ProjectionsPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));

const loading = <p className="muted" role="status">Loading…</p>;

export default function App() {
  return (
    <Suspense fallback={loading}>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route element={<RequireAuth><Layout /></RequireAuth>}>
          <Route index element={<SearchPage />} />
          <Route path="players/:playerId" element={<PlayerPage />} />
          <Route path="board/:position" element={<BoardPage />} />
          <Route path="compare" element={<ComparePage />} />
          <Route path="teams" element={<TeamsPage />} />
          <Route path="teams/:team" element={<TeamPage />} />
          <Route path="pref-boards" element={<PrefBoardsPage />} />
          <Route path="pref-boards/:boardId" element={<PrefBoardPage />} />
          <Route path="projections" element={<ProjectionsPage />} />
          <Route path="users" element={<RequireAuth permission="manageUsers"><UsersPage /></RequireAuth>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
