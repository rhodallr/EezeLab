'use client';

import { createContext, useContext } from 'react';

const AccessContext = createContext(null);

/** Makes the signed-in researcher and their role available to client components. */
export function AccessProvider({ value, children }) {
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

/** @returns {{ user: { id: string, email: string }, access: { role: string, email: string, full_name: string|null } }} */
export function useAccess() {
  const ctx = useContext(AccessContext);
  if (!ctx) throw new Error('useAccess must be used inside <AccessProvider>.');
  return ctx;
}
