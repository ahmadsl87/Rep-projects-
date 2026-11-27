/** The learner's progress database, available everywhere (with or without an open company). */
import type { AppDatabase } from '@ledgerlab/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Platform } from '../platform';

const Ctx = createContext<AppDatabase | null>(null);

export function AppDataProvider({ platform, children }: { platform: Platform; children: ReactNode }) {
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    platform
      .openAppDatabase()
      .then((d) => !cancelled && setDb(d))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [platform]);
  if (error) return <div className="banner">Learning progress could not be loaded: {error}. Lessons still work, but results will not be saved.</div>;
  return <Ctx.Provider value={db}>{children}</Ctx.Provider>;
}

/** The app database, or null while it is opening. */
export const useAppDb = () => useContext(Ctx);

export function useLearnStats() {
  const db = useAppDb();
  return useQuery({ queryKey: ['app', 'stats'], queryFn: () => db!.exerciseStats(), enabled: db !== null });
}

export function useLessonStatus() {
  const db = useAppDb();
  return useQuery({
    queryKey: ['app', 'lessons'],
    enabled: db !== null,
    queryFn: async () => {
      const rows = await db!.lessonStatus();
      return { viewed: new Set(rows.map((r) => r.lessonId)), completed: new Set(rows.filter((r) => r.completedAt).map((r) => r.lessonId)) };
    },
  });
}

export function useProfile() {
  const db = useAppDb();
  return useQuery({ queryKey: ['app', 'profile'], queryFn: () => db!.profile(), enabled: db !== null });
}

/** A write to the app database; refreshes progress views. */
export function useAppMutation<TArgs, TResult>(fn: (db: AppDatabase, args: TArgs) => Promise<TResult>) {
  const db = useAppDb();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: TArgs) => {
      if (!db) throw new Error('The progress database is not ready yet.');
      return fn(db, args);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['app'] }),
  });
}
