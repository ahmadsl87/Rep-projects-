import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Platform, Session } from '../platform';

interface SessionValue {
  platform: Platform;
  session: Session | null;
  setSession: (s: Session | null) => void;
  close: () => Promise<void>;
}

const Ctx = createContext<SessionValue | null>(null);

export function SessionProvider({ platform, children }: { platform: Platform; children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(null);
  const qc = useQueryClient();

  const setSession = useCallback(
    (s: Session | null) => {
      qc.clear();
      setSessionState(s);
    },
    [qc],
  );

  const close = useCallback(async () => {
    if (session) await platform.closeCompany(session);
    setSession(null);
  }, [platform, session, setSession]);

  const value = useMemo(() => ({ platform, session, setSession, close }), [platform, session, setSession, close]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSession outside SessionProvider');
  return ctx;
}

/** The open session; only valid inside the main shell. */
export function useOpenSession(): Session {
  const { session } = useSession();
  if (!session) throw new Error('No company is open');
  return session;
}
