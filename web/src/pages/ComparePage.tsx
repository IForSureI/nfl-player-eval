import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Filters, PlayerProfile, PlayerProjections, PlayerSummary, SeasonLine } from '../api/types';
import { cellNumber, columnsFor, HIGHER_IS_BETTER, leaderIndex, MAX_COMPARE, parseIds } from '../lib/compare';
import {
  fmtDraft, fmtHeight, fmtMetric, fmtMoney, fmtPct, positionName, seasonLabel, teamName,
} from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';

interface Entry {
  id: string;
  profile: PlayerProfile | null;
  projections: PlayerProjections | null;
  failed: boolean;
}

function Row({ label, title, cells, keys, numbers }: {
  label: string; title?: string; cells: string[]; keys: string[]; numbers?: (number | null)[];
}) {
  const lead = numbers ? leaderIndex(numbers) : null;
  return (
    <tr>
      <th scope="row" title={title}>{label}</th>
      {cells.map((c, i) => (
        <td key={keys[i]} className={i === lead ? 'num lead' : 'num'}>
          {c}{i === lead && <span className="sr-only"> (highest)</span>}
        </td>
      ))}
    </tr>
  );
}

export function ComparePage() {
  const [params, setParams] = useSearchParams();
  const ids = useMemo(() => parseIds(params.get('ids')), [params]);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [filters, setFilters] = useState<Filters | null>(null);
  const [text, setText] = useState('');
  const [matches, setMatches] = useState<PlayerSummary[]>([]);

  useEffect(() => { api.filters().then(setFilters).catch(() => setFilters(null)); }, []);

  // Fetch each chosen file once. A ref, not state, remembers what was already asked for.
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const id of ids) {
      if (requested.current.has(id)) continue;
      requested.current.add(id);
      Promise.all([api.player(id), api.playerProjections(id).catch(() => null)])
        .then(([profile, projections]) => setEntries((e) => ({ ...e, [id]: { id, profile, projections, failed: false } })))
        .catch(() => {
          requested.current.delete(id);
          setEntries((e) => ({ ...e, [id]: { id, profile: null, projections: null, failed: true } }));
        });
    }
  }, [ids]);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) return undefined;
    let live = true;
    const t = setTimeout(() => {
      api.searchPlayers({ q, pageSize: 8 })
        .then((r) => { if (live) setMatches(r.items); })
        .catch(() => { if (live) setMatches([]); });
    }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [text]);
  const options = text.trim().length < 2 ? [] : matches;

  const setIds = (next: string[]) => setParams(next.length ? { ids: next.join(','), ...(params.get('season') ? { season: params.get('season')! } : {}) } : {}, { replace: true });
  const add = (id: string) => { if (!ids.includes(id) && ids.length < MAX_COMPARE) setIds([...ids, id]); setText(''); setMatches([]); };
  const remove = (id: string) => setIds(ids.filter((x) => x !== id));

  const shown = ids.map((id) => entries[id] ?? { id, profile: null, projections: null, failed: false });
  const loaded = shown.filter((e) => e.profile);
  const seasons = [...new Set(loaded.flatMap((e) => e.profile!.seasons.map((s) => s.season)))].sort((a, b) => b - a);
  const askedSeason = Number(params.get('season'));
  const season = seasons.includes(askedSeason) ? askedSeason : seasons[0];
  const groups = [...new Set(loaded.map((e) => e.profile!.scoutingGroup))];
  const cols = columnsFor(groups);
  const metrics = [...new Map(loaded.flatMap((e) => e.projections?.projections ?? []).map((p) => [p.metric, p.label])).entries()];
  const projSeason = loaded.flatMap((e) => e.projections?.projections ?? [])[0]?.season;

  usePageTitle(loaded.length ? `Compare ${loaded.map((e) => e.profile!.displayName).join(', ')}` : 'Compare players');

  const keys = shown.map((e) => e.id);
  const lineFor = (e: Entry): SeasonLine | undefined => e.profile?.seasons.find((s) => s.season === season);

  return (
    <section aria-labelledby="compare-title">
      <div className="page-head">
        <h1 id="compare-title">Compare players</h1>
        <p>
          Up to {MAX_COMPARE} files side by side: bio, contract, one season of usage and efficiency, and the next-season
          projection. The highest value in each row is marked.
        </p>
      </div>

      <div className="compare-add">
        <label>
          <span className="sr-only">Add a player</span>
          <input type="search" value={text} onChange={(e) => setText(e.target.value)}
            placeholder={ids.length >= MAX_COMPARE ? `Compare holds ${MAX_COMPARE} players` : 'Add a player, like Nacua'}
            disabled={ids.length >= MAX_COMPARE} aria-describedby="compare-hint" />
        </label>
        <span id="compare-hint" className="muted">{ids.length} of {MAX_COMPARE} chosen</span>
        {options.length > 0 && (
          <ul className="compare-matches" aria-label="Matching players">
            {options.map((m) => (
              <li key={m.playerId}>
                <button type="button" className="btn-link" onClick={() => add(m.playerId)} disabled={ids.includes(m.playerId)}>
                  {m.displayName}
                </button>
                <span className="muted"> {positionName(m.position) ?? 'Player'}{m.team ? `, ${teamName(m.team)}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {shown.length === 0 && (
        <p className="muted empty">
          Add two or more players to compare them. Or try <Link to="/compare?ids=00-0039075,00-0038543,00-0036900">Nacua, Smith-Njigba and Chase</Link>.
        </p>
      )}

      {shown.length > 0 && (
        <>
          {seasons.length > 1 && (
            <form className="sentence" onSubmit={(e) => e.preventDefault()} aria-label="Season">
              <span>Season lines from</span>{' '}
              <label><span className="sr-only">Season</span>
                <select value={season} onChange={(e) => setParams({ ids: ids.join(','), season: e.target.value }, { replace: true })}>
                  {seasons.map((s) => <option key={s} value={s}>{seasonLabel(s, filters)}</option>)}
                </select>
              </label>
            </form>
          )}
          <div className="table-wrap">
            <table className="data compare">
              <caption className="sr-only">Players compared side by side</caption>
              <thead>
                <tr>
                  <td />
                  {shown.map((e) => (
                    <th key={e.id} scope="col">
                      {e.profile ? (
                        <div className="compare-head">
                          {e.profile.headshotUrl && (
                            <img src={e.profile.headshotUrl} alt="" width={56} height={56} loading="lazy"
                              onError={(ev) => { ev.currentTarget.hidden = true; }} />
                          )}
                          <Link to={`/players/${e.id}`}>{e.profile.displayName}</Link>
                          <span className="muted">{positionName(e.profile.position) ?? 'Player'}{e.profile.team ? `, ${teamName(e.profile.team)}` : ''}</span>
                        </div>
                      ) : e.failed ? <span className="error">Not found ({e.id})</span> : <span className="muted">Loading…</span>}
                      <button type="button" className="btn-ghost compare-remove" onClick={() => remove(e.id)}
                        aria-label={`Remove ${e.profile?.displayName ?? e.id}`}>Remove</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="group-row"><th scope="rowgroup" colSpan={shown.length + 1}>Profile</th></tr>
                <Row keys={keys} label="Age" cells={shown.map((e) => e.profile?.age != null ? String(e.profile.age) : '–')} />
                <Row keys={keys} label="Height" cells={shown.map((e) => fmtHeight(e.profile?.heightIn ?? null))} />
                <Row keys={keys} label="Weight" cells={shown.map((e) => e.profile?.weightLb != null ? `${e.profile.weightLb} lb` : '–')} />
                <Row keys={keys} label="College" cells={shown.map((e) => e.profile?.college ?? '–')} />
                <Row keys={keys} label="Drafted" cells={shown.map((e) => e.profile ? fmtDraft(e.profile.draft) : '–')} />
                <Row keys={keys} label="Experience" cells={shown.map((e) => e.profile?.yearsOfExperience != null ? `${e.profile.yearsOfExperience} yrs` : '–')} />

                <tr className="group-row"><th scope="rowgroup" colSpan={shown.length + 1}>Current contract</th></tr>
                <Row keys={keys} label="APY" title="Average per year" cells={shown.map((e) => fmtMoney(e.profile?.currentContract?.apyMusd))}
                  numbers={shown.map((e) => e.profile?.currentContract?.apyMusd ?? null)} />
                <Row keys={keys} label="Guaranteed" cells={shown.map((e) => fmtMoney(e.profile?.currentContract?.guaranteedMusd))}
                  numbers={shown.map((e) => e.profile?.currentContract?.guaranteedMusd ?? null)} />
                <Row keys={keys} label="Cap % at signing" cells={shown.map((e) => fmtPct(e.profile?.currentContract?.apyCapPct, 1))}
                  numbers={shown.map((e) => e.profile?.currentContract?.apyCapPct ?? null)} />

                {season != null && (
                  <>
                    <tr className="group-row"><th scope="rowgroup" colSpan={shown.length + 1}>{seasonLabel(season, filters)} regular season</th></tr>
                    {cols.map((c) => {
                      const cells = shown.map((e) => { const l = lineFor(e); return l ? c.value(l) : '–'; });
                      return (
                        <Row keys={keys} key={c.label} label={c.label} title={c.title} cells={cells}
                          numbers={HIGHER_IS_BETTER.has(c.label) ? cells.map(cellNumber) : undefined} />
                      );
                    })}
                  </>
                )}

                {metrics.length > 0 && (
                  <>
                    <tr className="group-row"><th scope="rowgroup" colSpan={shown.length + 1}>{projSeason} projection</th></tr>
                    {metrics.map(([metric, label]) => {
                      const ps = shown.map((e) => e.projections?.projections.find((p) => p.metric === metric));
                      return (
                        <Row keys={keys} key={metric} label={label}
                          cells={ps.map((p) => p ? `${fmtMetric(metric, p.projected)} (${fmtMetric(metric, p.bandLow)} to ${fmtMetric(metric, p.bandHigh)})` : '–')}
                          numbers={ps.map((p) => p?.projected ?? null)} />
                      );
                    })}
                  </>
                )}
              </tbody>
            </table>
          </div>
          {metrics.length > 0 && <p className="table-note">Projections show the 80% band in brackets.</p>}
        </>
      )}
    </section>
  );
}
