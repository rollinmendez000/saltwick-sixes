import { useState } from 'react';
import type { Engine } from '@/engine/Engine';
import { isOnline, readVault, writeVault } from '@/net/api';
import { CODE_LENGTH, getCloudCode, newCode, setCloudCode, showCode, tidyCode } from '@/state/cloud';
import { newSave, type GraphicsLevel } from '@/state/save';
import { game, loadSave, updateSave, useGame } from '@/state/store';
import { InstallApp } from '../InstallApp';

const LEVELS: [GraphicsLevel, string][] = [['auto', 'Automatic'], ['high', 'Full'], ['light', 'Light']];

export function SettingsTab({ engine, close }: { engine: Engine; close: () => void }) {
  const save = useGame((s) => s.save);
  const [confirming, setConfirming] = useState(false);
  const startOver = () => {
    if (!confirming) return setConfirming(true);
    const { muted, difficulty, daily, graphics, replays, duel, nickname, playerId, field } = save;
    updateSave({ ...newSave(), muted, difficulty, daily, graphics, replays, duel, nickname, playerId, field });
    engine.explore.resetWorld();
    close();
  };
  return (
    <>
      <section>
        <h2>Graphics</h2>
        <div className="choice">{LEVELS.map(([id, label]) => <button key={id} aria-pressed={save.graphics === id} onClick={() => updateSave({ graphics: id })}>{label}</button>)}</div>
        <p>{save.graphics === 'light' ? 'No shadows and a softer picture, for older phones.' : save.graphics === 'high' ? 'Everything on, whatever the speed.' : 'Full graphics, stepping down if your device slows.'}</p>
      </section>
      <section>
        <h2>Sound and replays</h2>
        <div className="options">
          <button className="quiet" onClick={() => engine.toggleSound()}>{save.muted ? 'Turn sound on' : 'Turn sound off'}</button>
          <button className="quiet" onClick={() => updateSave({ replays: !save.replays })}>{save.replays ? 'Turn replays off' : 'Turn replays on'}</button>
        </div>
      </section>
      {isOnline && <CloudSave engine={engine} />}
      <InstallApp />
      <section>
        <h2>Start over</h2>
        <p>This erases your cup, coins, kit and trophies.</p>
        <div className="options"><button className="quiet" onClick={startOver}>{confirming ? 'Tap again to erase progress' : 'Start over'}</button></div>
      </section>
    </>
  );
}

function CloudSave({ engine }: { engine: Engine }) {
  const [code, setCode] = useState(getCloudCode);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const use = async (next: string) => {
    setCloudCode(next);
    await loadSave();
    engine.explore.resetWorld();
    setCode(next);
  };
  const turnOn = async () => {
    const next = newCode();
    setNote('Saving');
    try { await writeVault(next, game().save); await use(next); setNote(''); } catch { setNote('The server isn’t answering. Try again in a minute.'); }
  };
  const link = async () => {
    setNote('Looking for your save');
    try {
      const found = await readVault(typed);
      if (!found) return setNote('No save has that code. Check each letter and number.');
      updateSave({ ...found });
      await use(typed);
      setNote('This device now has that progress.');
    } catch { setNote('The server isn’t answering. Try again in a minute.'); }
  };
  if (code) {
    return (
      <section>
        <h2>Cloud save</h2>
        <p>On. Type this code on another device to carry on there. Anyone with the code can change your progress, so keep it private.</p>
        <p className="code small">{showCode(code)}</p>
        <div className="options">
          <button onClick={() => navigator.clipboard.writeText(code).then(() => setNote('Copied.'), () => setNote('Copying is blocked here. Write it down instead.'))}>Copy the code</button>
          <button className="quiet" onClick={() => { setCloudCode(null); void loadSave(); setCode(null); setNote('Off. Your progress stays on this device.'); }}>Turn off</button>
        </div>
        {note && <p className="note" role="status">{note}</p>}
      </section>
    );
  }
  return (
    <section>
      <h2>Cloud save</h2>
      <p>Keep your progress safe and share it between devices. No account needed.</p>
      <div className="options"><button onClick={() => void turnOn()}>Turn on</button></div>
      <form className="form join" onSubmit={(e) => { e.preventDefault(); void link(); }}>
        <label>Already have a code?<input id="save-code" value={typed} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => setTyped(tidyCode(e.target.value).slice(0, CODE_LENGTH))} /></label>
        <button disabled={typed.length !== CODE_LENGTH}>Use it</button>
      </form>
      <p className="note">Using a code replaces the progress on this device.</p>
      {note && <p className="note" role="status">{note}</p>}
    </section>
  );
}
