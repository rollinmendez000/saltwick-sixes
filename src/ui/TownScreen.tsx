import type { Engine } from '@/engine/Engine';
import { setGame, useGame } from '@/state/store';

export function TownScreen({ engine }: { engine: Engine }) {
  const goal = useGame((s) => s.goal);
  const coins = useGame((s) => s.save.coins);
  const nearby = useGame((s) => s.nearby);
  const stick = useGame((s) => s.stick);
  return (
    <>
      <header className="hud">
        <div className="goal">
          <svg viewBox="0 0 26 26" aria-hidden="true"><path d="M13 2 23 22 13 17 3 22Z" /></svg>
          <div>{goal.title}<small>{goal.detail}</small></div>
        </div>
        <div className="chip" aria-label={`${coins} coins`}><i />{coins}</div>
        <button className="chip" onClick={() => setGame({ menuOpen: true })}>Menu</button>
      </header>
      {stick && <div className="stick" style={{ left: stick.x, top: stick.y }}><b /></div>}
      {nearby && <button className="big act" onClick={() => engine.explore.talk()}>Talk</button>}
    </>
  );
}
