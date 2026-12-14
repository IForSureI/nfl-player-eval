import { gradeBand } from '../lib/format';

export function GradeChip({ grade, label }: { grade: number | null; label?: string }) {
  if (grade == null) return <span className="muted">–</span>;
  return (
    <span className={`grade grade-${gradeBand(grade)}`} role="img" aria-label={`${label ?? 'Grade'} ${grade} on the 20 to 80 scale`}>
      {grade}
    </span>
  );
}
