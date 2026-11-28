import { Outlet, useLocation } from 'react-router-dom';
import { useAppUpdateAvailable } from '../../hooks/useAppUpdateAvailable';
import { useBackupReminder } from '../../hooks/useBackupReminder';
import { useServiceWorkerMessages } from '../../hooks/useServiceWorkerMessages';
import { Assistant } from '../../components/assistant/Assistant';
import { AssistantProvider } from '../../providers/AssistantProvider';
import { LayoutConfigProvider } from '../../providers/LayoutConfigProvider';
import { AppHeader } from './AppHeader';
import { BottomTabBar } from './BottomTabBar';
import { PAGE_TRANSITION_DURATION } from '../../constants';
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
          <AssistantProvider>
            <div
              key={location.key}
              className="animate-page-enter"
              style={{ animationDuration: `${PAGE_TRANSITION_DURATION}ms` }}
            >
              <Outlet />
            </div>
            <Assistant />
          </AssistantProvider>
        </LayoutConfigProvider>
      </main>

      <BottomTabBar currentPath={location.pathname} hidden={hideTabBar} />
    </div>
  );
}
