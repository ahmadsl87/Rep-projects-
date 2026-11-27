import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ToastProvider } from '../components/Toast';
import { SettingsProvider } from '../lib/settings';
import { loadPlatform, type Platform } from '../platform';
import { SessionProvider, useSession } from '../session/SessionContext';
import { Shell } from './Shell';
import { StartScreen } from './StartScreen';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, refetchOnWindowFocus: false, retry: false } },
});

function Root() {
  const { session } = useSession();
  return session ? <Shell key={session.id} /> : <StartScreen />;
}

export function App() {
  const [platform, setPlatform] = useState<Platform | null>(null);
  useEffect(() => {
    void loadPlatform().then(setPlatform);
  }, []);
  if (!platform) return null;
  return (
    <SettingsProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <SessionProvider platform={platform}>
            <Root />
          </SessionProvider>
        </ToastProvider>
      </QueryClientProvider>
    </SettingsProvider>
  );
}
