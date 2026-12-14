import { useCallback, useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { Board, BoardEntry, BoardHistory, PlayerSummary } from '../api/types';
import { can } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { GradeChip } from '../components/GradeChip';
import { dropOnEntry, dropOnTier, step, type MoveTarget } from '../lib/boardMoves';
import { BOARD_TYPE_LABEL, fmtMoney } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';

function describe(h: BoardHistory) {
  if (h.action === 'add') return <>added <strong>{h.playerName}</strong> at #{h.toRank} ({h.toTier})</>;
  if (h.action === 'remove') return <>removed <strong>{h.playerName}</strong> from #{h.fromRank}</>;
  const tiers = h.fromTier !== h.toTier ? ` (${h.fromTier} to ${h.toTier})` : '';
  return <>moved <strong>{h.playerName}</strong> from #{h.fromRank} to #{h.toRank}{tiers}</>;
}

export function PrefBoardPage() {
  const { boardId = '' } = useParams();
  const id = Number(boardId);
  const { user } = useAuth();
  const editable = can(user, 'editBoards');
  const [board, setBoard] = useState<Board | null>(null);
  const [history, setHistory] = useState<BoardHistory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [tierName, setTierName] = useState('');
  const navigate = useNavigate();
  usePageTitle(board?.name ?? 'Board');

  const refreshHistory = useCallback(() => api.boardHistory(id).then(setHistory).catch(() => setHistory([])), [id]);
  useEffect(() => {
    api.board(id).then(setBoard).catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'Board not found.' : String(e.message)));
    refreshHistory();
  }, [id, refreshHistory]);

  async function apply(work: Promise<Board>, message: string): Promise<boolean> {
    try {
      setBoard(await work);
      setStatus(message);
      setFailure(null);
      await refreshHistory();
      return true;
    } catch (e) {
      // Shown on screen and announced, so a failed change never looks like it worked.
      const text = e instanceof ApiError ? Object.values(e.fieldErrors).flat().join(' ') || e.message : 'The change did not save. Try again.';
      setFailure(text);
      setStatus(text);
      return false;
    }
  }

  async function addTier(e: FormEvent) {
    e.preventDefault();
    const name = tierName.trim();
    if (name && await apply(api.addTier(id, name), `Added tier ${name}.`)) setTierName('');
  }

  async function deleteBoard() {
    if (!board || !window.confirm(`Delete "${board.name}" with all its players and history? This cannot be undone.`)) return;
    try {
      await api.deleteBoard(id);
      navigate('/pref-boards');
    } catch (e) {
      setFailure(e instanceof ApiError ? e.message : 'Could not delete the board.');
    }
  }

  const move = (entry: BoardEntry, target: MoveTarget | null) => {
    if (!target || !board) return;
    const tier = board.tiers.find((t) => t.tierId === target.tierId)?.name;
    void apply(api.moveBoardEntry(id, entry.entryId, target), `Moved ${entry.displayName} to ${tier} position ${target.tierRank}.`);
  };

  const onDrop = (ev: DragEvent, target: { entryId?: number; tierId?: number }) => {
    ev.preventDefault();
    setDropTarget(null);
    const dragged = Number(ev.dataTransfer.getData('text/plain')) || dragging;
    setDragging(null);
    if (!board || !dragged) return;
    const entry = board.entries.find((e) => e.entryId === dragged);
    if (!entry) return;
    move(entry, target.entryId !== undefined ? dropOnEntry(board, dragged, target.entryId) : dropOnTier(board, dragged, target.tierId!));
  };

  if (error) return <p className="error" role="alert">{error} <Link to="/pref-boards">All boards</Link></p>;
  if (!board) return <p className="muted" aria-busy="true">Loading board…</p>;

  const tiers = [...board.tiers].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <article aria-labelledby="board-name">
      <div className="page-head">
        <p className="crumb"><Link to="/pref-boards">All boards</Link>. {BOARD_TYPE_LABEL[board.boardType]} board, {board.season}.</p>
        <h1 id="board-name">{board.name}</h1>
        <p className="muted">
          {board.entries.length} players. Created by {board.createdBy}.
          {editable ? ' Drag a row onto another row or a tier to re-rank, or use the arrow buttons.' : ' View only for your role.'}
        </p>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{status}</p>
      {failure && <p className="notice error">{failure}</p>}

      <div className="pref-layout">
        <div>
          {editable && <AddPlayer board={board} onAdd={(p, tierId) => apply(api.addBoardEntry(id, { playerId: p.playerId, tierId }), `Added ${p.displayName}.`)} />}
          {tiers.map((tier) => {
            const entries = board.entries.filter((e) => e.tierId === tier.tierId);
            const key = `tier-${tier.tierId}`;
            return (
              <section key={tier.tierId} className={`tier${dropTarget === key ? ' drop-over' : ''}`} aria-labelledby={key}
                onDragOver={editable ? (e) => { e.preventDefault(); setDropTarget(key); } : undefined}
                onDragLeave={() => setDropTarget(null)}
                onDrop={editable ? (e) => onDrop(e, { tierId: tier.tierId }) : undefined}>
                <h2 id={key} className="tier-head">{tier.name} <span className="muted">{entries.length}</span></h2>
                {entries.length === 0 && <p className="muted tier-empty">{editable ? 'Drop players here.' : 'No players in this tier.'}</p>}
                <ol className="entries">
                  {entries.map((e) => {
                    const rowKey = `entry-${e.entryId}`;
                    return (
                      <li key={e.entryId} className={`entry${dragging === e.entryId ? ' is-dragging' : ''}${dropTarget === rowKey ? ' drop-before' : ''}`}
                        draggable={editable} data-testid={rowKey}
                        onDragStart={(ev) => { ev.dataTransfer.setData('text/plain', String(e.entryId)); ev.dataTransfer.effectAllowed = 'move'; setDragging(e.entryId); }}
                        onDragEnd={() => { setDragging(null); setDropTarget(null); }}
                        onDragOver={editable ? (ev) => { ev.preventDefault(); ev.stopPropagation(); setDropTarget(rowKey); } : undefined}
                        onDrop={editable ? (ev) => { ev.stopPropagation(); onDrop(ev, { entryId: e.entryId }); } : undefined}>
                        <span className="entry-rank">{e.rank}</span>
                        {editable && <span className="handle" aria-hidden="true">⠿</span>}
                        <span className="entry-player">
                          <Link to={`/players/${e.playerId}`}>{e.displayName}</Link>
                          <span className="muted"> {e.position ?? '–'}, {e.team ?? 'FA'}{e.age != null ? `, age ${e.age}` : ''}</span>
                          {e.note && <span className="entry-note">{e.note}</span>}
                        </span>
                        <span className="entry-grades" title={e.grades.reportCount ? `${e.grades.reportCount} reports, latest ${e.grades.latestReportDate}` : 'No scout reports'}>
                          <span className="mini-label">Avg</span>
                          <GradeChip grade={e.grades.averageOverall == null ? null : Math.round(e.grades.averageOverall)} label="Average scout grade" />
                          <span className="mini-label">Latest</span>
                          <GradeChip grade={e.grades.latestOverall} label="Latest scout grade" />
                          <span className="muted mini-count">{e.grades.reportCount} rpt</span>
                        </span>
                        <span className="entry-apy num">{e.currentApyMusd != null ? fmtMoney(e.currentApyMusd) : '–'}</span>
                        {editable && (
                          <span className="entry-actions">
                            <button className="btn-icon" aria-label={`Move ${e.displayName} up`} onClick={() => move(e, step(board, e.entryId, -1))}>↑</button>
                            <button className="btn-icon" aria-label={`Move ${e.displayName} down`} onClick={() => move(e, step(board, e.entryId, 1))}>↓</button>
                            <button className="btn-icon danger" aria-label={`Remove ${e.displayName}`}
                              onClick={() => apply(api.removeBoardEntry(id, e.entryId), `Removed ${e.displayName}.`)}>×</button>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </div>

        <aside className="panel history" aria-labelledby="history-title">
          {editable && (
            <div className="board-admin">
              <form className="add-tier" onSubmit={addTier} aria-label="Add a tier">
                <label>New tier<input value={tierName} maxLength={50} placeholder="Tier name" onChange={(e) => setTierName(e.target.value)} /></label>
                <button type="submit" className="btn-ghost" disabled={!tierName.trim()}>Add tier</button>
              </form>
              {(user?.role === 'Admin' || user?.userId === board.createdByUserId) && (
                <button type="button" className="btn-ghost danger" onClick={deleteBoard}>Delete board</button>
              )}
            </div>
          )}
          <h2 id="history-title">Change history</h2>
          {history.length === 0 && <p className="muted">No changes yet.</p>}
          <ol className="history-list">
            {history.map((h) => (
              <li key={h.historyId}>
                <span className={`history-action action-${h.action}`}>{h.action}</span>
                <span><strong>{h.changedBy}</strong> {describe(h)}</span>
                <time className="muted" dateTime={h.changedAtUtc}>{h.changedAtUtc.slice(0, 16).replace('T', ' ')} UTC</time>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </article>
  );
}

function AddPlayer({ board, onAdd }: { board: Board; onAdd: (p: PlayerSummary, tierId: number) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PlayerSummary[]>([]);
  const [tierId, setTierId] = useState(board.tiers[0]?.tierId ?? 0);
  const onBoard = new Set(board.entries.map((e) => e.playerId));

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      api.searchPlayers({ q, pageSize: 6 }).then((r) => setResults(r.items)).catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  const shown = q.trim().length < 2 ? [] : results;
  const submit = (e: FormEvent) => e.preventDefault();

  return (
    <form className="add-player" onSubmit={submit} role="search" aria-label="Add a player to the board">
      <label className="grow">Add player<input type="search" value={q} placeholder="Search by name" onChange={(e) => setQ(e.target.value)} /></label>
      <label>Tier
        <select value={tierId} onChange={(e) => setTierId(Number(e.target.value))}>
          {[...board.tiers].sort((a, b) => a.sortOrder - b.sortOrder).map((t) => <option key={t.tierId} value={t.tierId}>{t.name}</option>)}
        </select>
      </label>
      {shown.length > 0 && (
        <ul className="add-results">
          {shown.map((p) => (
            <li key={p.playerId}>
              <span>{p.displayName} <span className="muted">{p.position}, {p.team ?? 'FA'}</span></span>
              <button type="button" className="btn-ghost" disabled={onBoard.has(p.playerId)}
                onClick={() => { onAdd(p, tierId); setQ(''); }}>
                {onBoard.has(p.playerId) ? 'On board' : 'Add'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
