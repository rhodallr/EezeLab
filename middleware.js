import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Run on everything except static assets, prototype file serving and participant APIs.
    '/((?!_next/static|_next/image|favicon.ico|brand/|api/render|api/test|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
