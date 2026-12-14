import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { BoardSummary, BoardType } from '../api/types';
import { can } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { BOARD_TYPE_LABEL } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';

export function PrefBoardsPage() {
  usePageTitle('Draft and FA boards');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<BoardType>('free_agent');
  const [season, setSeason] = useState(2027);
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  useEffect(() => { api.boards().then(setBoards).catch(() => setBoards([])); }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      const b = await api.createBoard({ name, boardType: type, season });
      navigate(`/pref-boards/${b.boardId}`);
    } catch (err) {
      setErrors(err instanceof ApiError ? err.fieldErrors : {});
    }
  }

  return (
    <section aria-labelledby="pref-title">
      <div className="page-head">
        <h1 id="pref-title">Draft and free-agent boards</h1>
        <p>Preference lists in tiers. Scouts and Admins rank players. Every move is logged with who made it.</p>
      </div>
      <ul className="boards-list">
        {(boards ?? []).map((b) => (
          <li key={b.boardId}>
            <Link to={`/pref-boards/${b.boardId}`}>
              <span className="b-name">{b.name}</span>
              <span className="b-meta">
                {BOARD_TYPE_LABEL[b.boardType]} board for {b.season}, made by {b.createdBy}, last changed {b.updatedAtUtc.slice(0, 10)}
              </span>
              <span className="b-count">{b.entryCount} players</span>
            </Link>
          </li>
        ))}
        {boards?.length === 0 && <li className="muted empty">No boards yet.</li>}
      </ul>

      {can(user, 'editBoards') && (
        <form className="panel user-form" onSubmit={create} aria-labelledby="new-board-title">
          <h2 id="new-board-title">New board</h2>
          <div className="form-grid">
            <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
              {errors.name && <p className="field-error" role="alert">{errors.name.join(' ')}</p>}</label>
            <label>Type
              <select value={type} onChange={(e) => setType(e.target.value as BoardType)}>
                <option value="free_agent">Free agent</option>
                <option value="draft">Draft</option>
              </select>
            </label>
            <label>Season<input type="number" min={2000} max={2100} value={season} onChange={(e) => setSeason(Number(e.target.value))} />
              {errors.season && <p className="field-error" role="alert">{errors.season.join(' ')}</p>}</label>
          </div>
          <div className="form-actions"><button type="submit" className="btn-primary" disabled={!name.trim()}>Create board</button></div>
        </form>
      )}
    </section>
  );
}
