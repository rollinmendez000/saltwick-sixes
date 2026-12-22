import { useEffect, useRef } from 'react';
import { pickOption, useGame } from '@/state/store';

export function DialogBox() {
  const dialog = useGame((s) => s.dialog);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (dialog) box.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true }); }, [dialog]);
  if (!dialog) return null;
  return (
    <div className="card dialog" role="dialog" aria-labelledby="speaker" ref={box}>
      <h2 id="speaker">{dialog.speaker}</h2>
      <p>{dialog.text}</p>
      <div className="options">
        {dialog.options.map((o) => <button key={o.label} disabled={o.disabled} className={o.quiet ? 'quiet' : undefined} onClick={() => pickOption(o)}>{o.label}</button>)}
      </div>
    </div>
  );
}
