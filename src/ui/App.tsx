import { useEffect, useRef, useState } from 'react';
import type { Engine } from '@/engine/Engine';
import { loadSave, setGame, useGame } from '@/state/store';
import { isOnline } from '@/net/api';
import { DialogBox } from './DialogBox';
import { FieldEditor } from './FieldEditor';
import { MatchScreen } from './MatchScreen';
import { Menu } from './Menu';
import { TitleScreen } from './TitleScreen';
import { TownScreen } from './TownScreen';

/** A friend's invitation: the address ends in #join-ABCDE. */
const invited = isOnline ? location.hash.match(/^#join-([A-Z]{5})$/)?.[1] : undefined;

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const screen = useGame((s) => s.screen);
  const callout = useGame((s) => s.callout);
  const fading = useGame((s) => s.fading);

  useEffect(() => {
    let live: Engine | null = null;
    let cancelled = false;
    void (async () => {
      // The 3D code loads after the title is on screen.
      const [{ Engine }] = await Promise.all([import('@/engine/Engine'), loadSave(), document.fonts.ready]);
      if (cancelled || !canvas.current) return;
      try {
        live = new Engine(canvas.current);
        live.start();
        setEngine(live);
        if (location.hash === '#debug' || 'saltwickDebug' in window) Object.assign(window, { saltwick: live });
      } catch (error) {
        console.error(error);
        setGame({ screen: 'unsupported' });
      }
    })();
    return () => { cancelled = true; live?.dispose(); };
  }, []);

  return (
    <>
      <canvas ref={canvas} className="view" aria-label="Game view" />
      {(screen === 'loading' || screen === 'title' || screen === 'unsupported') && <TitleScreen screen={screen} onPlay={() => engine?.begin()} onDaily={() => engine?.playMatch('daily')}
        onJoin={invited ? () => { engine?.begin(); engine?.joinRoom(invited); setGame({ menuOpen: true }); } : undefined} />}
      {screen === 'town' && engine && <TownScreen engine={engine} />}
      {screen === 'match' && engine && <MatchScreen engine={engine} />}
      <div className="callout" aria-live="polite">{callout && <div key={callout.id}>{callout.big}{callout.small && <small>{callout.small}</small>}</div>}</div>
      <DialogBox />
      {engine && <Menu engine={engine} />}
      {engine && <FieldEditor engine={engine} />}
      <div className="fade" data-on={fading} />
    </>
  );
}
