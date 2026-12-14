import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { Filters, PlayerProfile, PlayerProjections, ScoutingConfig, ScoutReport } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { can, canChangeReport } from '../auth/permissions';
import { GradeChip } from '../components/GradeChip';
import { PercentilePanel } from '../components/PercentilePanel';
import { ProjectionPanel } from '../components/ProjectionPanel';
import { ScoutReportForm } from '../components/ScoutReportForm';
import { SeasonTable } from '../components/SeasonTable';
import { WeeklyChart } from '../components/WeeklyChart';
import { signedWith, fmtDraft, fmtHeight, fmtMoney, fmtPct, positionName, statusName, teamName } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';

type Editing = { mode: 'new' } | { mode: 'edit'; report: ScoutReport } | null;

/** Remount per player so state from the previous profile never leaks into the next one. */
export function PlayerPage() {
  const { playerId = '' } = useParams();
  return <PlayerView key={playerId} playerId={playerId} />;
}

function PlayerView({ playerId }: { playerId: string }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [reports, setReports] = useState<ScoutReport[]>([]);
  const [config, setConfig] = useState<ScoutingConfig | null>(null);
  const [projections, setProjections] = useState<PlayerProjections | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [filters, setFilters] = useState<Filters | null>(null);

  usePageTitle(profile?.displayName ?? (error ? 'Player not found' : 'Player'));
  const loadReports = useCallback(() => api.scoutReports(playerId).then(setReports), [playerId]);

  useEffect(() => {
    api.player(playerId)
      .then(setProfile)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'Player not found.' : String(e.message)));
    loadReports().catch(() => setReports([]));
    api.scoutingConfig().then(setConfig).catch(() => setConfig(null));
    api.filters().then(setFilters).catch(() => setFilters(null));
    api.playerProjections(playerId).then(setProjections).catch(() => setProjections(null));
  }, [playerId, loadReports]);

  async function onDelete(r: ScoutReport) {
    if (!window.confirm(`Delete the ${r.reportDate} report by ${r.author}?`)) return;
    try {
      await api.deleteScoutReport(r.scoutReportId);
      setNotice('Report deleted.');
    } catch (e) {
      setNotice(e instanceof ApiError && e.status === 404
        ? 'That report was already deleted.'
        : e instanceof Error ? `Could not delete the report. ${e.message}` : 'Could not delete the report.');
    }
    await loadReports().catch(() => undefined);
  }

  if (error) return <p className="error" role="alert">{error} <Link to="/">Back to search</Link></p>;
  if (!profile) return <p className="muted" aria-busy="true">Loading player…</p>;

  const c = profile.currentContract;
  const avgGrade = reports.length ? Math.round(reports.reduce((a, r) => a + r.overallGrade, 0) / reports.length) : null;
  const role = positionName(profile.position);
  const club = teamName(profile.team);

  return (
    <article aria-labelledby="player-name">
      <header className="file-head">
        <div className="file-id">
          <div>
            <p className="file-no">Player file {profile.playerId}</p>
            <h1 id="player-name">{profile.displayName}</h1>
            <p className="file-sub">
              {role ?? 'Player'}{club && profile.team ? <>, <Link to={`/teams/${profile.team}`}>{club}</Link></> : ', no current team'}{profile.age != null ? `. Age ${profile.age}` : ''}
              {profile.status && profile.status !== 'ACT' ? ` (${statusName(profile.status)})` : ''}.
            </p>
            <p className="file-actions">
              <Link to={`/compare?ids=${profile.playerId}`}>Compare with other players</Link>
            </p>
          </div>
          {profile.headshotUrl && !photoFailed && (
            <img src={profile.headshotUrl} alt={`${profile.displayName} headshot`} className="headshot"
              width={140} height={140} loading="lazy" onError={() => setPhotoFailed(true)} />
          )}
        </div>
        <dl className="spec">
          <div><dt>Height</dt><dd>{fmtHeight(profile.heightIn)}</dd></div>
          <div><dt>Weight</dt><dd>{profile.weightLb != null ? `${profile.weightLb} lb` : '–'}</dd></div>
          <div><dt>College</dt><dd>{profile.college ?? '–'}</dd></div>
          <div><dt>Drafted</dt><dd>{fmtDraft(profile.draft)}</dd></div>
          <div><dt>Experience</dt><dd>{profile.yearsOfExperience != null ? `${profile.yearsOfExperience} yrs` : '–'}</dd></div>
          <div><dt>Scout grade</dt><dd><GradeChip grade={avgGrade} label="Average overall grade" />
            <span className="muted"> {reports.length} report{reports.length === 1 ? '' : 's'}</span></dd></div>
        </dl>
      </header>

      <div className="file-grid">
        <ProjectionPanel data={projections} position={profile.positionGroup} />
        <div>
          <section aria-labelledby="usage-title">
            <h2 id="usage-title" className="block-title">Last three regular seasons</h2>
            <SeasonTable group={profile.scoutingGroup} seasons={profile.seasons}
              inProgress={filters?.inProgressSeason && filters.throughWeek ? { season: filters.inProgressSeason, week: filters.throughWeek } : null} />
          </section>
          <p className="contract-line" aria-label="Current contract">
            {c ? (
              <>
                <strong>{fmtMoney(c.apyMusd)} a year</strong> on his current deal: {c.years ?? '?'} years,{' '}
                {fmtMoney(c.valueMusd)} total, {fmtMoney(c.guaranteedMusd)} guaranteed. {signedWith(c.yearSigned, c.team)},{' '}
                {fmtPct(c.apyCapPct, 1)} of the cap at signing.
              </>
            ) : (
              <span className="muted">No active contract in the OverTheCap data.</span>
            )}
          </p>
        </div>
      </div>

      <PercentilePanel playerId={profile.playerId} filters={filters} />

      {profile.weeklySeason && (
        <section className="block" aria-label="Weekly usage and efficiency">
          <WeeklyChart season={profile.weeklySeason} weeks={profile.weekly}
            throughWeek={filters?.inProgressSeason === profile.weeklySeason ? filters.throughWeek : null} />
        </section>
      )}

      <section aria-labelledby="scout-title" className="block">
        <div className="section-head">
          <h2 id="scout-title">Scout reports</h2>
          {!editing && config && can(user, 'writeScoutReports') && (
            <button className="btn-primary" onClick={() => { setNotice(null); setEditing({ mode: 'new' }); }}>New report</button>
          )}
        </div>
        {notice && <p className="notice" role="status">{notice}</p>}
        {editing && config && (
          <ScoutReportForm
            authorName={editing.mode === 'edit' ? editing.report.author : user?.displayName ?? ''}
            playerId={profile.playerId}
            playerName={profile.displayName}
            scoutingGroup={profile.scoutingGroup}
            config={config}
            existing={editing.mode === 'edit' ? editing.report : null}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setNotice(editing.mode === 'edit' ? 'Report updated.' : 'Report saved.');
              setEditing(null);
              await loadReports();
            }}
          />
        )}
        {reports.length === 0 && !editing && <p className="muted">No reports yet for this player.</p>}
        <ul className="reports">
          {reports.map((r) => (
            <li key={r.scoutReportId} className="report">
              <div className="report-head">
                <GradeChip grade={r.overallGrade} label="Overall grade" />
                <div>
                  <strong>{r.projection}</strong>
                  <span className="muted">, {r.author}, {r.reportDate}</span>
                </div>
                {canChangeReport(user, r) && (
                  <div className="report-actions">
                    <button className="btn-ghost" onClick={() => { setNotice(null); setEditing({ mode: 'edit', report: r }); }}>Edit</button>
                    <button className="btn-ghost danger" onClick={() => onDelete(r)}>Delete</button>
                  </div>
                )}
              </div>
              <ul className="trait-list" aria-label="Trait grades">
                {r.traits.map((t) => (
                  <li key={t.trait}><span>{t.trait}</span><GradeChip grade={t.grade} label={t.trait} /></li>
                ))}
              </ul>
              {r.summary && <p className="report-summary">{r.summary}</p>}
            </li>
          ))}
        </ul>
      </section>

      {profile.contractHistory.length > 1 && (
        <section aria-labelledby="contracts-title" className="block">
          <h2 id="contracts-title">Contract history</h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th scope="col">Signed</th><th scope="col">Team</th><th scope="col" className="num">Years</th>
                  <th scope="col" className="num">Value</th><th scope="col" className="num">APY</th>
                  <th scope="col" className="num">Guaranteed</th><th scope="col" className="num">Cap %</th></tr>
              </thead>
              <tbody>
                {profile.contractHistory.map((k, i) => (
                  <tr key={`${k.yearSigned}-${i}`}>
                    <td>{k.yearSigned}{k.isActive ? ' (active)' : ''}</td><td>{k.team}</td>
                    <td className="num">{k.years ?? '–'}</td><td className="num">{fmtMoney(k.valueMusd)}</td>
                    <td className="num">{fmtMoney(k.apyMusd)}</td><td className="num">{fmtMoney(k.guaranteedMusd)}</td>
                    <td className="num">{fmtPct(k.apyCapPct, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </article>
  );
}
