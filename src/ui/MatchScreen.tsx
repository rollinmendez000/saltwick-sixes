import type { Engine } from '@/engine/Engine';
import type { BowlKind } from '@/rules/types';
import { useGame } from '@/state/store';

const KINDS: [BowlKind, string][] = [['quick', 'Quick'], ['cutter', 'Cutter'], ['looper', 'Looper']];
const ballClass = (ball: string) => (ball === 'W' ? 'out' : ball === '6' ? 'six' : ball === '4' ? 'four' : undefined);

export function MatchScreen({ engine }: { engine: Engine }) {
  const hud = useGame((s) => s.match);
  if (!hud) return null;
  const { match } = engine;
  return (
    <>
      <header className="hud match">
        <div className="score"><strong>{hud.score}</strong><span>{hud.info}</span><button onClick={() => match.askToLeave()}>Leave</button></div>
        <div className="balls" aria-label="This over">{hud.log.map((b, i) => <span key={i} className={ballClass(b)}>{b}</span>)}</div>
      </header>
      <footer className="controls-bar">
        {hud.hint && <p>{hud.hint}</p>}
        {hud.run ? (
          <button className="big run" aria-pressed={hud.run === 'again'} onPointerDown={() => match.pressRun()}>
            <span>{hud.run === 'ready' ? 'Run' : hud.run === 'running' ? 'Run again' : 'Going again'}</span>
          </button>
        ) : hud.role === 'bat' ? (
          <div className="choice">
            <button aria-pressed={!hud.inTheAir} onClick={() => match.setInTheAir(false)}>Along the ground</button>
            <button aria-pressed={hud.inTheAir} onClick={() => match.setInTheAir(true)}>In the air</button>
          </div>
        ) : (
          <>
            {(hud.bowlStep === 'meter' || hud.bowlStep === 'locked') && <div className="meter"><b /></div>}
            {hud.bowlStep === 'aim' && <div className="choice">{KINDS.map(([kind, label]) => <button key={kind} aria-pressed={hud.bowlKind === kind} onClick={() => match.setBowlKind(kind)}>{label}</button>)}</div>}
            {(hud.bowlStep === 'aim' || hud.bowlStep === 'meter') && <button className="big" onPointerDown={() => match.pressBowl()}>{hud.bowlStep === 'aim' ? 'Bowl' : 'Now'}</button>}
          </>
        )}
      </footer>
    </>
  );
}
