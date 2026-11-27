import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ToastProvider } from '../components/Toast';
import { SettingsProvider } from '../lib/settings';
import { loadPlatform, type Platform } from '../platform';
import { AppDataProvider } from '../session/AppData';
import { SessionProvider, useSession } from '../session/SessionContext';
import { LearnStandalone } from './LearnStandalone';
import { Shell } from './Shell';
import { StartScreen } from './StartScreen';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, refetchOnWindowFocus: false, retry: false } },
});

function Root() {
  const { session } = useSession();
  const [learning, setLearning] = useState(false);
  if (session) return <Shell key={session.id} />;
  return learning ? <LearnStandalone onExit={() => setLearning(false)} /> : <StartScreen onLearn={() => setLearning(true)} />;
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
          <AppDataProvider platform={platform}>
            <SessionProvider platform={platform}>
              <Root />
            </SessionProvider>
          </AppDataProvider>
        </ToastProvider>
      </QueryClientProvider>
    </SettingsProvider>
  );
}
