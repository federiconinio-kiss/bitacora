import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { sendPush } from '@/lib/push';

/**
 * La llama la tarea programada de la base (pg_cron) cuando termina el descanso
 * entre series de un alumno. Se verifica con el secreto guardado en app_config.
 */
export async function POST(request: Request) {
  const admin = supabaseAdmin();
  const { data: cfg } = await admin.from('app_config').select('value').eq('key', 'cron_secret').maybeSingle();
  if (!cfg?.value || request.headers.get('x-cron-secret') !== cfg.value) return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  const { student_id, label, url } = (await request.json().catch(() => ({}))) as { student_id?: string; label?: string; url?: string };
  if (!student_id) return NextResponse.json({ error: 'Falta student_id.' }, { status: 400 });
  const safeUrl = typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/alumno';
  const r = await sendPush(student_id, {
    title: '¡Descanso terminado! 💪',
    body: label ? `A la próxima serie: ${label}` : 'A la próxima serie.',
    url: safeUrl,
    tag: 'rest',
  });
  return NextResponse.json({ ok: true, ...r });
}
