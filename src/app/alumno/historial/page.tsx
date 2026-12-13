import { requireUser } from '@/lib/auth';
import { getActiveRoutine } from '@/lib/data';
import type { Measurement, SetLog, WorkoutSession } from '@/lib/types';
import HistoryTabs from '@/components/HistoryTabs';
import { namesFor } from '@/lib/data';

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
      <h1 className="h-hand">Mi historial</h1>
      <HistoryTabs routine={routine} logs={(logs ?? []) as SetLog[]} measurements={(meas ?? []) as Measurement[]} sessions={(sessions ?? []) as WorkoutSession[]} exerciseNames={exerciseNames} />
    </div>
  );
}
