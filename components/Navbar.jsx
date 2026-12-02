'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FlaskConical, LogOut, Plus, Users } from 'lucide-react';
import Logo from '@/components/Logo';
import { useAccess } from '@/components/AccessProvider';
import { ROLE_LABELS, canCreateStudies, initials } from '@/lib/format';

const NAV = [
  { href: '/dashboard', label: 'Studies', icon: FlaskConical, match: (p) => p === '/dashboard' || p.startsWith('/dashboard/edit') || p.startsWith('/dashboard/new') },
  { href: '/dashboard/users', label: 'Team', icon: Users, match: (p) => p.startsWith('/dashboard/users') },
];

export default function Navbar() {
  const pathname = usePathname();
  const { user, access } = useAccess();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const displayName = access.full_name || user.email;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
        <Logo href="/dashboard" />

        <nav className="hidden items-center gap-1 sm:flex" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon, match }) => {
            const active = match(pathname);
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold transition-colors ${
                  active ? 'bg-brand/10 text-brand' : 'text-ink-soft hover:bg-ink/5 hover:text-ink'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="h-4 w-4" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          {canCreateStudies(access.role) && (
            <Link href="/dashboard/new" className="btn-primary btn-sm hidden sm:inline-flex">
              <Plus className="h-4 w-4" aria-hidden />
              New study
            </Link>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex items-center gap-2 rounded-pill border border-line py-1 pl-1 pr-2.5 transition-colors hover:bg-canvas"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-pill bg-ink text-[11px] font-bold text-white">
                {initials(displayName)}
              </span>
              <ChevronDown className="h-4 w-4 text-muted" aria-hidden />
            </button>

            {menuOpen && (
              <div role="menu" className="card animate-rise absolute right-0 mt-2 w-64 overflow-hidden p-1.5">
                <div className="border-b border-line px-3 pb-3 pt-2">
                  <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
                  {access.full_name && <p className="truncate text-xs text-muted">{user.email}</p>}
                  <span className="badge mt-2 bg-brand/10 text-brand">{ROLE_LABELS[access.role]}</span>
                </div>
                <div className="py-1 sm:hidden">
                  {NAV.map(({ href, label, icon: Icon }) => (
                    <Link key={href} href={href} role="menuitem" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-ink-soft hover:bg-canvas">
                      <Icon className="h-4 w-4" aria-hidden /> {label}
                    </Link>
                  ))}
                  {canCreateStudies(access.role) && (
                    <Link href="/dashboard/new" role="menuitem" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-ink-soft hover:bg-canvas">
                      <Plus className="h-4 w-4" aria-hidden /> New study
                    </Link>
                  )}
                </div>
                <form action="/auth/signout" method="post" className="pt-1">
                  <button type="submit" role="menuitem" className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-ink-soft hover:bg-canvas hover:text-danger">
                    <LogOut className="h-4 w-4" aria-hidden />
                    Sign out
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
