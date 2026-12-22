import { useState, type ReactNode } from 'react';
import { ERRANDS, ERRAND_IDS } from '@/content/errands';
import { RIVALS } from '@/content/rivals';
import { BATS, BOOTS, GLOVES } from '@/content/shop';
import { LOST_BALLS, TOWNSFOLK } from '@/content/town';
import type { Engine } from '@/engine/Engine';
import { newSave } from '@/state/save';
import { setGame, updateSave, useGame } from '@/state/store';

const Row = ({ name, children }: { name: string; children: ReactNode }) => <li><span>{name}</span><span>{children}</span></li>;

export function Menu({ engine }: { engine: Engine }) {
  const open = useGame((s) => s.menuOpen);
  const save = useGame((s) => s.save);
  const [confirming, setConfirming] = useState(false);
  if (!open) return null;
  const close = () => { setConfirming(false); setGame({ menuOpen: false }); };
  const startOver = () => {
    if (!confirming) return setConfirming(true);
    updateSave({ ...newSave(), muted: save.muted });
    engine.explore.resetWorld();
    close();
  };
  return (
    <div className="card menu" role="dialog" aria-label="Menu" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <h2>Tide Cup</h2>
      <ol>{RIVALS.map((r, i) => <Row key={r.id} name={r.name}>{i < save.beaten ? 'Beaten' : i === save.beaten && save.practised ? 'Up next' : 'Locked'}</Row>)}</ol>
      <h2>Errands</h2>
      <ul>
        {ERRAND_IDS.map((id) => <Row key={id} name={ERRANDS[id].title}>{save.errands.includes(id) ? 'Done' : `Ask ${TOWNSFOLK.find((t) => t.id === ERRANDS[id].giver)!.name.split(',')[0]}`}</Row>)}
        <Row name="Lost cricket balls">{save.balls.length} of {LOST_BALLS.length}</Row>
      </ul>
      <h2>Kit</h2>
      <ul>
        <Row name="Bat">{BATS[save.bat]!.name}</Row>
        <Row name="Gloves">{save.gloves ? GLOVES.name : 'Old gloves'}</Row>
        <Row name="Boots">{save.boots ? BOOTS.name : 'Worn boots'}</Row>
      </ul>
      <div className="options">
        <button autoFocus onClick={close}>Back to the game</button>
        <button className="quiet" onClick={() => engine.toggleSound()}>{save.muted ? 'Turn sound on' : 'Turn sound off'}</button>
        <button className="quiet" onClick={startOver}>{confirming ? 'Tap again to erase progress' : 'Start over'}</button>
      </div>
    </div>
  );
}
