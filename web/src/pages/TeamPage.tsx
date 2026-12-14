import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Filters, TeamPlayer, TeamRoster } from '../api/types';
import { contractClub, elsewhere, fmtMoney, fmtNum, fmtPct, positionName, seasonLabel, teamName } from '../lib/format';
import { GROUP_PLURAL } from '../lib/percentiles';
import { SEASON_COLUMNS } from '../lib/seasonColumns';
import { usePageTitle } from '../lib/usePageTitle';

/** Columns that every group shows in its own block, so the group's stat columns skip them. */
const SHARED = new Set(['Season', 'Team', 'G', 'Off snaps', 'Snap %', 'Def snaps']);
const DEFENSE = new Set(['DL', 'LB', 'DB']);

/** Remount per team and season so the previous sheet never shows while the next one loads. */
export function TeamPage() {
  const { team = '' } = useParams();
  const [params] = useSearchParams();
  const season = Number(params.get('season')) || undefined;
  return <TeamView key={`${team}-${season ?? ''}`} team={team} season={season} />;
}

function TeamView({ team, season }: { team: string; season: number | undefined }) {
  const [, setParams] = useSearchParams();
  const [roster, setRoster] = useState<TeamRoster | null | 'missing' | 'error'>(null);
  const [filters, setFilters] = useState<Filters | null>(null);
  const name = teamName(team) ?? team.toUpperCase();
  usePageTitle(name);

  useEffect(() => { api.filters().then(setFilters).catch(() => setFilters(null)); }, []);
  useEffect(() => {
    let live = true;
    api.team(team, season)
      .then((r) => { if (live) setRoster(r); })
      .catch((e) => { if (live) setRoster((e as { status?: number })?.status === 404 ? 'missing' : 'error'); });
    return () => { live = false; };
  }, [team, season]);

  if (roster === 'missing') return <p className="error" role="alert">No players for {team.toUpperCase()} in that season. <Link to="/teams">All teams</Link></p>;
  if (roster === 'error') return <p className="notice error" role="alert">Could not load this team. Reload to try again.</p>;
  if (!roster) return <p className="muted" role="status">Loading {name}…</p>;

  return (
    <article aria-labelledby="team-title">
      <div className="page-head">
        <p className="crumb"><Link to="/teams">All teams</Link>. {seasonLabel(roster.season, filters)} regular season.</p>
        <h1 id="team-title">{name}</h1>
        <p>
          {roster.playerCount} players logged a snap or a stat for {roster.team} in {roster.season}
          {roster.throughWeek ? ` through Week ${roster.throughWeek}` : ''}. {roster.playersWithContract} of them are under contract with the {name} in the OverTheCap data,
          worth {fmtMoney(roster.totalApyMusd)} a year together.
        </p>
      </div>
      {roster.seasons.length > 1 && (
        <form className="sentence" onSubmit={(e) => e.preventDefault()} aria-label="Season">
          <span>Season</span>{' '}
          <label><span className="sr-only">Season</span>
            <select value={roster.season} onChange={(e) => setParams({ season: e.target.value }, { replace: true })}>
              {roster.seasons.map((s) => <option key={s} value={s}>{seasonLabel(s, filters)}</option>)}
            </select>
          </label>
        </form>
      )}
      <nav className="group-jump" aria-label="Position groups">
        {roster.groups.map((g) => <a key={g.group} href={`#group-${g.group}`} onClick={(e) => { e.preventDefault(); document.getElementById(`group-${g.group}`)?.scrollIntoView(); }}>{g.group}</a>)}
      </nav>
      {roster.groups.map((g) => <GroupTable key={g.group} group={g.group} apy={g.apyMusd} players={g.players} teamNick={teamName(roster.team)} />)}
      <p className="table-note">
        APY is the average per year of each player's active contract in the OverTheCap data, whichever team signed it.
        Through is the last season of that contract. "Now" names the club holding it when he has since been released or traded.
      </p>
    </article>
  );
}

function GroupTable({ group, apy, players, teamNick }: { group: string; apy: number; players: TeamPlayer[]; teamNick: string | null }) {
  const defense = DEFENSE.has(group);
  const stats = (SEASON_COLUMNS[group] ?? SEASON_COLUMNS.SPEC).filter((c) => !SHARED.has(c.label));
  return (
    <section id={`group-${group}`} className="block team-group" aria-labelledby={`g-${group}`}>
      <div className="section-head">
        <h2 id={`g-${group}`}>{GROUP_PLURAL[group] ? GROUP_PLURAL[group][0].toUpperCase() + GROUP_PLURAL[group].slice(1) : group}</h2>
        <span className="muted">{players.length} players, {fmtMoney(apy)} APY with this club</span>
      </div>
      <div className="table-wrap">
        <table className="data">
          <caption className="sr-only">{group} season lines and contracts</caption>
          <thead>
            <tr>
              <th scope="col">Player</th><th scope="col">Pos</th><th scope="col" className="num">Age</th>
              <th scope="col" className="num">G</th>
              <th scope="col" className="num">{defense ? 'Def snaps' : 'Off snaps'}</th>
              {!defense && <th scope="col" className="num" title="Average offense snap share in games played">Snap %</th>}
              {stats.map((c) => <th key={c.label} scope="col" className="num" title={c.title}>{c.label}</th>)}
              <th scope="col" className="num">APY</th><th scope="col" className="num">Through</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.playerId}>
                <td><Link to={`/players/${p.playerId}`}>{p.displayName}</Link></td>
                <td title={positionName(p.position) ?? undefined}>{p.position ?? '–'}</td>
                <td className="num">{p.age ?? '–'}</td>
                <td className="num">{p.line.games}</td>
                <td className="num">{fmtNum(defense ? p.line.defenseSnaps : p.line.offenseSnaps)}</td>
                {!defense && <td className="num">{fmtPct(p.line.offenseSnapShare)}</td>}
                {stats.map((c) => <td key={c.label} className="num">{c.value(p.line)}</td>)}
                <td className="num">{fmtMoney(p.apyMusd)}</td>
                <td className="num">
                  {p.contractThrough ?? '–'}
                  {elsewhere(p.contractTeam, teamNick) && <span className="contract-elsewhere">now {contractClub(p.contractTeam)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
