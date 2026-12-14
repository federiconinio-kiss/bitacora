import { requireUser } from '@/lib/auth';
import { getActiveRoutine } from '@/lib/data';
import type { Measurement, SetLog, WorkoutSession } from '@/lib/types';
import HistoryTabs from '@/components/HistoryTabs';
import { namesFor } from '@/lib/data';
import PdfButton from '@/components/PdfButton';

export default async function StudentHistory() {
  const { sb, me } = await requireUser('student');
  const routine = await getActiveRoutine(sb, me.id);
  const [{ data: logs }, { data: meas }, { data: sessions }] = await Promise.all([
    sb.from('set_logs').select('*').eq('student_id', me.id).order('performed_on').limit(5000),
    sb.from('measurements').select('*').eq('student_id', me.id).order('measured_on'),
    sb.from('workout_sessions').select('*').eq('student_id', me.id).order('performed_on', { ascending: false }).limit(1000),
  ]);
  const exerciseNames = await namesFor(sb, (logs ?? []) as SetLog[]);
  return (
    <div className="stack-lg">
      <div className="row between wrap">
        <h1 className="h-hand">Mi historial</h1>
        <PdfButton kind="history" label="Descargar historial (PDF)" data={{
          studentName: me.full_name || me.email, logs: (logs ?? []) as SetLog[], sessions: (sessions ?? []) as WorkoutSession[], exerciseNames,
          dayTitles: Object.fromEntries((routine?.days ?? []).flatMap((d) => d.exercises.map((e) => [e.id, d.title]))), measurements: (meas ?? []) as Measurement[],
        }} />
      </div>
      <HistoryTabs routine={routine} logs={(logs ?? []) as SetLog[]} measurements={(meas ?? []) as Measurement[]} sessions={(sessions ?? []) as WorkoutSession[]} exerciseNames={exerciseNames} />
    </div>
  );
}
