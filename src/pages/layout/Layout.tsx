import { Outlet, useLocation } from 'react-router-dom';
import { useAppUpdateAvailable } from '../../hooks/useAppUpdateAvailable';
import { useBackupReminder } from '../../hooks/useBackupReminder';
import { useServiceWorkerMessages } from '../../hooks/useServiceWorkerMessages';
import { Assistant } from '../../components/assistant/Assistant';
import { LayoutConfigProvider } from '../../providers/LayoutConfigProvider';
import { AppHeader } from './AppHeader';
import { BottomTabBar } from './BottomTabBar';
import { PageTransition } from './PageTransition';
import { useState } from 'react';

export function Layout() {
  const location = useLocation();
  const [title, setTitle] = useState<string>('EV Charge Tracker');
  const [hideTabBar, setHideTabBar] = useState(false);

  useAppUpdateAvailable();
  useBackupReminder();
  useServiceWorkerMessages();

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <AppHeader title={title} />

      <main className="flex-1 pt-14 pb-28">
        <LayoutConfigProvider value={{ title, setTitle, hideTabBar, setHideTabBar }}>
          <PageTransition>
            <Outlet />
          </PageTransition>
          <Assistant />
        </LayoutConfigProvider>
      </main>

      <BottomTabBar currentPath={location.pathname} hidden={hideTabBar} />
    </div>
  );
}
