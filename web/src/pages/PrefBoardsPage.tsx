import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { BoardSummary, BoardType } from '../api/types';
import { can } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { BOARD_TYPE_LABEL } from '../lib/format';

export function PrefBoardsPage() {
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
        <p className="muted">Preference lists in tiers. Scouts and Admins rank players. Every move is logged with who made it.</p>
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr><th scope="col">Board</th><th scope="col">Type</th><th scope="col" className="num">Season</th>
              <th scope="col" className="num">Players</th><th scope="col">Created by</th><th scope="col">Last change</th></tr>
          </thead>
          <tbody>
            {(boards ?? []).map((b) => (
              <tr key={b.boardId}>
                <td><Link to={`/pref-boards/${b.boardId}`}>{b.name}</Link></td>
                <td>{BOARD_TYPE_LABEL[b.boardType]}</td>
                <td className="num">{b.season}</td>
                <td className="num">{b.entryCount}</td>
                <td>{b.createdBy}</td>
                <td>{b.updatedAtUtc.slice(0, 16).replace('T', ' ')}</td>
              </tr>
            ))}
            {boards?.length === 0 && <tr><td colSpan={6} className="muted empty">No boards yet.</td></tr>}
          </tbody>
        </table>
      </div>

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
