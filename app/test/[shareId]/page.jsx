import { cookies } from 'next/headers';
import PasscodeGate from '@/components/PasscodeGate';
import TestWorkspace from '@/components/TestWorkspace';
import UnavailableScreen from '@/components/UnavailableScreen';
import { getStudyAvailability } from '@/lib/availability';
import { createRenderToken, hasValidPasscodeCookie, readSessionCookie } from '@/lib/signing';
import { createAdminClient, getCurrentAccess } from '@/lib/supabase/server';
import { getMissingConfig } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Usability study',
  robots: { index: false, follow: false },
};

const STUDY_COLUMNS =
  'id, share_id, title, status, expiry_type, expires_at, max_views, view_count, has_passcode, storage_prefix, entry_file';

async function loadTasks(admin, studyId) {
  const { data } = await admin
    .from('study_tasks')
    .select('id, title, instructions, feedback_question, position')
    .eq('study_id', studyId)
    .order('position');
  return (data || []).map(({ position, ...t }) => t);
}

/**
 * Public participant view.
 * Access gate: link exists → Active → not expired (date / view limit) → passcode.
 * `?preview=1` lets signed-in team members preview any study (incl. drafts) without
 * counting a view or recording responses.
 */
export default async function ParticipantTestPage({ params, searchParams }) {
  const { shareId } = params;
  if (getMissingConfig().length) return null; // root layout shows the setup screen
  const admin = createAdminClient();

  const { data: study } = await admin.from('studies').select(STUDY_COLUMNS).eq('share_id', shareId).maybeSingle();

  if (!study) return <UnavailableScreen reason="not_found" />;

  // ── Researcher preview ───────────────────────────────────
  if (searchParams?.preview === '1') {
    const { user, access } = await getCurrentAccess();
    if (user && access) {
      if (!study.storage_prefix || !study.entry_file) return <UnavailableScreen reason="no_file" />;
      const tasks = await loadTasks(admin, study.id);
      return (
        <TestWorkspace
          shareId={shareId}
          title={study.title}
          tasks={tasks}
          preview
          previewToken={createRenderToken(shareId, 'p')}
        />
      );
    }
    // Not a team member → continue as a normal participant.
  }

  // ── Participant gate ─────────────────────────────────────
  const cookieStore = cookies();
  const hasSession = Boolean(readSessionCookie(cookieStore, shareId));
  const { available, reason } = getStudyAvailability(study, { ignoreViewLimit: hasSession });
  if (!available) return <UnavailableScreen reason={reason} />;

  if (study.has_passcode && !hasValidPasscodeCookie(cookieStore, shareId)) {
    return <PasscodeGate shareId={shareId} title={study.title} />;
  }

  const tasks = await loadTasks(admin, study.id);
  return <TestWorkspace shareId={shareId} title={study.title} tasks={tasks} />;
}
