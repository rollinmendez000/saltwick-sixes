import { useRef, useState } from 'react';
import { FIELDS } from '@/content/rivals';
import type { Engine } from '@/engine/Engine';
import { BOUNDARY, clamp, INNER_CIRCLE, isDeep, isLegalField, MAX_DEEP, type Spot } from '@/rules';
import { game, setGame, useGame } from '@/state/store';

const LIMIT = BOUNDARY - 1.5;

/** A map of the ground, seen from above with the batter at the top. Drag a fielder to move them. */
export function FieldEditor({ engine }: { engine: Engine }) {
  const open = useGame((s) => s.fieldOpen);
  return open ? <Editor engine={engine} /> : null;
}

function Editor({ engine }: { engine: Engine }) {
  const [spots, setSpots] = useState<Spot[]>(() => [...(game().save.field ?? FIELDS[0]!.spots)]);
  const [held, setHeld] = useState<number | null>(null);
  const map = useRef<SVGSVGElement>(null);
  const deep = spots.filter(isDeep).length;
  const legal = isLegalField(spots);

  const move = (i: number, x: number, z: number) => {
    const r = Math.hypot(x, z);
    const k = r > LIMIT ? LIMIT / r : 1;
    const spot = { x: clamp(x * k, -LIMIT, LIMIT), z: z * k };
    if (Math.abs(spot.x) < 3 && Math.abs(spot.z) < 13) spot.x = spot.x < 0 ? -3 : 3; // stay off the pitch
    setSpots((all) => all.map((s, j) => (j === i ? spot : s)));
  };
  const drag = (e: React.PointerEvent) => {
    if (held === null || !map.current) return;
    const box = map.current.getBoundingClientRect();
    const scale = 92 / box.width;
    move(held, 46 - (e.clientX - box.left) * scale, 46 - (e.clientY - box.top) * scale); // the bowler looks up the map
  };
  const nudge = (i: number, e: React.KeyboardEvent) => {
    const step = { ArrowLeft: [2, 0], ArrowRight: [-2, 0], ArrowUp: [0, 2], ArrowDown: [0, -2] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(i, spots[i]!.x + step[0]!, spots[i]!.z + step[1]!);
  };
  return (
    <div className="card field" role="dialog" aria-label="Set your field">
      <h2>Set your field</h2>
      <svg ref={map} viewBox="-46 -46 92 92" onPointerMove={drag} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}>
        <circle r={BOUNDARY} fill="#63b257" stroke="#fff" strokeWidth="0.8" />
        <circle r={INNER_CIRCLE} fill="#74c365" stroke="#fff" strokeWidth="0.4" strokeDasharray="1.5 1.5" />
        <rect x="-1.6" y="-11" width="3.2" height="22" fill="#e6cf9b" />
        <text y="-14">Batter</text>
        <text y="18">You</text>
        {spots.map((s, i) => (
          <g key={i} transform={`translate(${-s.x} ${-s.z})`} tabIndex={0} role="button" aria-label={`Fielder ${i + 1}`} onKeyDown={(e) => nudge(i, e)}
            onPointerDown={(e) => { map.current?.setPointerCapture(e.pointerId); setHeld(i); }}>
            <circle r="7" fill="transparent" />
            <circle r={held === i ? 4 : 3} fill={isDeep(s) ? '#ffd84d' : '#ff6246'} stroke="#0a4a59" strokeWidth="0.7" />
          </g>
        ))}
      </svg>
      <p role="status">{legal ? `${deep} of ${MAX_DEEP} allowed outside the circle.` : `Bring ${deep - MAX_DEEP} back inside the circle. Only ${MAX_DEEP} can stand outside it.`}</p>
      <div className="choice">{FIELDS.map((f) => <button key={f.name} onClick={() => setSpots([...f.spots])}>{f.name}</button>)}</div>
      <div className="options">
        <button disabled={!legal} onClick={() => { engine.match.setField(spots); setGame({ fieldOpen: false }); }}>Use this field</button>
        <button className="quiet" onClick={() => setGame({ fieldOpen: false })}>Cancel</button>
      </div>
    </div>
  );
}
