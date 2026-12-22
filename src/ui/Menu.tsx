import { useState } from 'react';
import type { Engine } from '@/engine/Engine';
import { setGame, useGame } from '@/state/store';
import { PlayTab } from './menu/PlayTab';
import { ProgressTab } from './menu/ProgressTab';
import { SettingsTab } from './menu/SettingsTab';

const TABS = ['Play', 'Progress', 'Settings'] as const;

export function Menu({ engine }: { engine: Engine }) {
  const open = useGame((s) => s.menuOpen);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Play');
  if (!open) return null;
  const close = () => setGame({ menuOpen: false });
  return (
    <div className="card menu" role="dialog" aria-label="Menu" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <header>
        <nav>{TABS.map((t) => <button key={t} aria-pressed={tab === t} autoFocus={tab === t} onClick={() => setTab(t)}>{t}</button>)}</nav>
        <button className="close" onClick={close}>Close</button>
      </header>
      <div className="page" key={tab}>
        {tab === 'Play' ? <PlayTab engine={engine} close={close} /> : tab === 'Progress' ? <ProgressTab /> : <SettingsTab engine={engine} close={close} />}
      </div>
    </div>
  );
}
