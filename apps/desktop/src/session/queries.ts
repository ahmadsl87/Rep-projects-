/**
 * Data hooks. Every read goes through React Query keyed by the session, and
 * every write invalidates the whole company, so ledgers, trial balances and
 * statements re-render as soon as an entry is posted.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useOpenSession, useSession } from './SessionContext';

export function useCompanyKey(...parts: string[]) {
  const s = useOpenSession();
  return ['company', s.id, ...parts];
}

export function useCompanyInfo() {
  const s = useOpenSession();
  return useQuery({ queryKey: ['company', s.id, 'info'], queryFn: () => s.file.company() });
}

/** Company info when a company is open; undefined otherwise (e.g. in Learn without a company). */
export function useOptionalCompanyInfo() {
  const { session } = useSession();
  return useQuery({ queryKey: ['company', session?.id ?? 'none', 'info'], queryFn: () => session!.file.company(), enabled: session !== null });
}

export function useLedgerData() {
  const s = useOpenSession();
  return useQuery({ queryKey: ['company', s.id, 'ledger'], queryFn: () => s.file.ledgerData() });
}

export function useDrafts() {
  const s = useOpenSession();
  return useQuery({ queryKey: ['company', s.id, 'drafts'], queryFn: () => s.file.drafts() });
}

export function useAuditLog() {
  const s = useOpenSession();
  return useQuery({ queryKey: ['company', s.id, 'audit'], queryFn: () => s.file.auditLog() });
}

/** A write to the company file; refreshes every view on success. */
export function useCompanyMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const s = useOpenSession();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: ['company', s.id] }),
  });
}
