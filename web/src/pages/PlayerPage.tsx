import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { PlayerProfile, PlayerProjections, ScoutingConfig, ScoutReport } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { can, canChangeReport } from '../auth/permissions';
import { GradeChip } from '../components/GradeChip';
import { ProjectionPanel } from '../components/ProjectionPanel';
import { ScoutReportForm } from '../components/ScoutReportForm';
import { SeasonTable } from '../components/SeasonTable';
import { WeeklyChart } from '../components/WeeklyChart';
import { fmtDraft, fmtHeight, fmtMoney, fmtPct } from '../lib/format';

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

  const loadReports = useCallback(() => api.scoutReports(playerId).then(setReports), [playerId]);

  useEffect(() => {
    api.player(playerId)
      .then(setProfile)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'Player not found.' : String(e.message)));
    loadReports().catch(() => setReports([]));
    api.scoutingConfig().then(setConfig).catch(() => setConfig(null));
    api.playerProjections(playerId).then(setProjections).catch(() => setProjections(null));
  }, [playerId, loadReports]);

  async function onDelete(r: ScoutReport) {
    if (!window.confirm(`Delete the ${r.reportDate} report by ${r.author}?`)) return;
    await api.deleteScoutReport(r.scoutReportId);
    setNotice('Report deleted.');
    await loadReports();
  }

  if (error) return <p className="error" role="alert">{error} <Link to="/">Back to search</Link></p>;
  if (!profile) return <p className="muted" aria-busy="true">Loading player…</p>;

  const c = profile.currentContract;
  const avgGrade = reports.length ? Math.round(reports.reduce((a, r) => a + r.overallGrade, 0) / reports.length) : null;

  return (
    <article aria-labelledby="player-name">
      <header className="player-head">
        <div className="player-id">
          {profile.headshotUrl && <img src={profile.headshotUrl} alt="" width={88} height={88} className="headshot" />}
          <div>
            <p className="eyebrow">{profile.position ?? '–'} · {profile.team ?? 'Free agent'} · {profile.status ?? ''}</p>
            <h1 id="player-name">{profile.displayName}</h1>
            <dl className="facts">
              <div><dt>Age</dt><dd>{profile.age ?? '–'}</dd></div>
              <div><dt>Ht / Wt</dt><dd>{fmtHeight(profile.heightIn)} / {profile.weightLb ?? '–'}</dd></div>
              <div><dt>College</dt><dd>{profile.college ?? '–'}</dd></div>
              <div><dt>Draft</dt><dd>{fmtDraft(profile.draft)}</dd></div>
              <div><dt>Exp</dt><dd>{profile.yearsOfExperience != null ? `${profile.yearsOfExperience} yrs` : '–'}</dd></div>
            </dl>
          </div>
        </div>
        <aside className="contract-card" aria-label="Current contract">
          <p className="eyebrow">Current contract</p>
          {c ? (
            <>
              <p className="big">{fmtMoney(c.apyMusd)}<span className="muted"> APY</span></p>
              <p>{c.years ?? '?'} yrs, {fmtMoney(c.valueMusd)} total, {fmtMoney(c.guaranteedMusd)} gtd</p>
              <p className="muted">Signed {c.yearSigned} with {c.team} · {fmtPct(c.apyCapPct, 1)} of cap at signing</p>
            </>
          ) : (
            <p className="muted">No active contract in the OverTheCap data.</p>
          )}
          <p className="eyebrow scout-line">Scouting <GradeChip grade={avgGrade} label="Average overall grade" />
            <span className="muted"> {reports.length} report{reports.length === 1 ? '' : 's'}</span></p>
        </aside>
      </header>

      <section aria-labelledby="usage-title" className="panel">
        <h2 id="usage-title">Usage and efficiency</h2>
        <SeasonTable group={profile.scoutingGroup} seasons={profile.seasons} />
        {profile.weeklySeason && <WeeklyChart season={profile.weeklySeason} weeks={profile.weekly} />}
      </section>

      <section aria-labelledby="proj-title" className="panel">
        <h2 id="proj-title">Projection</h2>
        <ProjectionPanel data={projections} />
      </section>

      <section aria-labelledby="scout-title" className="panel">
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
                  <span className="muted"> · {r.author} · {r.reportDate}</span>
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
        <section aria-labelledby="contracts-title" className="panel">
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
