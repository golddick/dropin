'use client';

import { createContext, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import HomeTabs from './HomeTabs';

type AppTab = 'live' | 'inbox';
type AppTabContextValue = {
  tab: AppTab;
  setTab: Dispatch<SetStateAction<AppTab>>;
};

const AppTabContext = createContext<AppTabContextValue | null>(null);

export function useAppTab() {
  const context = useContext(AppTabContext);
  if (!context) throw new Error('useAppTab must be used within the app layout.');
  return context;
}

export default function AppShell({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<AppTab>('live');

  return (
    <AppTabContext.Provider value={{ tab, setTab }}>
      <header className="app-topbar app-shell-topbar">
        <div className="app-brand">
          <img src="/dropin-icon.svg" alt="" width={32} height={32} />
          <span>DropIn</span>
        </div> 
        <HomeTabs
          active={tab}
          onSelectLive={() => setTab('live')}
          onSelectInbox={() => setTab('inbox')}
        />
      </header>
      {children}
    </AppTabContext.Provider>
  );
}