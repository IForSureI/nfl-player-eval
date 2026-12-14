import { useState, type FormEvent } from 'react';
import { ApiError, api } from '../api/client';
import type { ScoutingConfig, ScoutReport, ScoutReportRequest } from '../api/types';
import { todayIso } from '../lib/format';

interface Props {
  playerId: string;
  playerName: string;
  scoutingGroup: string;
  config: ScoutingConfig;
  existing?: ScoutReport | null;
  onSaved: (report: ScoutReport) => void;
  onCancel?: () => void;
  save?: (body: ScoutReportRequest, id?: number) => Promise<ScoutReport>;
}

const SUMMARY_MAX = 4000;

const defaultSave = (body: ScoutReportRequest, id?: number) =>
  id ? api.updateScoutReport(id, body) : api.createScoutReport(body);

export function ScoutReportForm({ playerId, playerName, scoutingGroup, config, existing, onSaved, onCancel, save = defaultSave }: Props) {
  const traits = config.traitsByGroup[scoutingGroup] ?? [];
  const grades: number[] = [];
  for (let g = config.minGrade; g <= config.maxGrade; g += config.step) grades.push(g);

  const [author, setAuthor] = useState(existing?.author ?? '');
  const [reportDate, setReportDate] = useState(existing?.reportDate ?? todayIso());
  const [overall, setOverall] = useState<string>(existing ? String(existing.overallGrade) : '');
  const [projection, setProjection] = useState(existing?.projection ?? '');
  const [summary, setSummary] = useState(existing?.summary ?? '');
  const [traitGrades, setTraitGrades] = useState<Record<string, string>>(
    Object.fromEntries((existing?.traits ?? []).map((t) => [t.trait, String(t.grade)])),
  );
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);

  /** Clear a field's error as soon as the user edits it. */
  const clear = (name: string) => {
    if (errors[name]) setErrors(({ [name]: _removed, ...rest }) => rest);
  };

  function clientErrors(): Record<string, string[]> {
    const e: Record<string, string[]> = {};
    if (!author.trim()) e.author = ['Author is required.'];
    if (!reportDate) e.reportDate = ['Report date is required.'];
    if (!overall) e.overallGrade = ['Pick an overall grade.'];
    if (!projection) e.projection = ['Pick a projection.'];
    if (!Object.values(traitGrades).some(Boolean)) e.traits = ['Grade at least one trait.'];
    return e;
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    const local = clientErrors();
    setErrors(local);
    if (Object.keys(local).length) return;
    const body: ScoutReportRequest = {
      playerId,
      author: author.trim(),
      reportDate,
      overallGrade: Number(overall),
      projection,
      summary: summary.trim(),
      traits: Object.entries(traitGrades).filter(([, g]) => g).map(([trait, g]) => ({ trait, grade: Number(g) })),
    };
    setSaving(true);
    try {
      onSaved(await save(body, existing?.scoutReportId));
    } catch (err) {
      setErrors(err instanceof ApiError && Object.keys(err.fieldErrors).length
        ? err.fieldErrors
        : { form: [err instanceof Error ? err.message : 'Save failed.'] });
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (name: string) =>
    errors[name]?.length ? (
      <p className="field-error" id={`err-${name}`} role="alert">{errors[name].join(' ')}</p>
    ) : null;
  const describedBy = (name: string) => (errors[name]?.length ? `err-${name}` : undefined);

  return (
    <form className="scout-form" onSubmit={onSubmit} noValidate aria-label={`Scout report for ${playerName}`}>
      <div className="form-head">
        <h3>{existing ? 'Edit report' : 'New report'}</h3>
        <span className="muted">{scoutingGroup} traits · 20-80 scale, 50 = average starter</span>
      </div>
      {fieldError('form')}
      <div className="form-grid">
        <label>
          Author
          <input value={author} onChange={(e) => { setAuthor(e.target.value); clear('author'); }} maxLength={100}
            aria-invalid={!!errors.author} aria-describedby={describedBy('author')} autoComplete="name" />
          {fieldError('author')}
        </label>
        <label>
          Report date
          <input type="date" value={reportDate} max={todayIso()} onChange={(e) => { setReportDate(e.target.value); clear('reportDate'); }}
            aria-invalid={!!errors.reportDate} aria-describedby={describedBy('reportDate')} />
          {fieldError('reportDate')}
        </label>
        <label>
          Overall grade
          <select value={overall} onChange={(e) => { setOverall(e.target.value); clear('overallGrade'); }}
            aria-invalid={!!errors.overallGrade} aria-describedby={describedBy('overallGrade')}>
            <option value="">Select</option>
            {grades.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          {fieldError('overallGrade')}
        </label>
        <label>
          Projection
          <select value={projection} onChange={(e) => { setProjection(e.target.value); clear('projection'); }}
            aria-invalid={!!errors.projection} aria-describedby={describedBy('projection')}>
            <option value="">Select</option>
            {config.projections.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          {fieldError('projection')}
        </label>
      </div>

      <fieldset className="traits" aria-describedby={describedBy('traits')}>
        <legend>Trait grades</legend>
        {traits.map((t) => (
          <label key={t} className="trait">
            <span>{t}</span>
            <select value={traitGrades[t] ?? ''} onChange={(e) => { setTraitGrades({ ...traitGrades, [t]: e.target.value }); clear('traits'); }}>
              <option value="">Not graded</option>
              {grades.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
        ))}
      </fieldset>
      {fieldError('traits')}

      <label className="summary">
        Summary
        <textarea value={summary} onChange={(e) => { setSummary(e.target.value); clear('summary'); }} rows={4} maxLength={SUMMARY_MAX}
          aria-invalid={!!errors.summary} aria-describedby={describedBy('summary')} />
        <span className="muted counter">{summary.length}/{SUMMARY_MAX}</span>
        {fieldError('summary')}
      </label>

      <div className="form-actions">
        {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save report'}</button>
      </div>
    </form>
  );
}
