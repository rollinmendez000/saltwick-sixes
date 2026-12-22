import { useState } from 'react';
import { newNickname } from '@/content/nicknames';
import type { Engine } from '@/engine/Engine';
import { setGame, updateSave, useGame } from '@/state/store';

export const joinLink = (code: string) => `${location.origin}${location.pathname}#join-${code}`;

export function OnlineRoom({ engine }: { engine: Engine }) {
  const online = useGame((s) => s.online);
  const nickname = useGame((s) => s.save.nickname);
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const open = () => { setNote('Opening a room'); engine.openRoom(2).then(() => setNote(''), () => setNote('The match server isn’t answering. Try again in a minute.')); };
  const copy = () => navigator.clipboard.writeText(joinLink(online!.code)).then(() => setNote('Link copied. Send it to your friend.'), () => setNote('Copying is blocked here. Share the code instead.'));
  const leave = () => { engine.leaveRoom(); setNote(''); };

  if (online && online.status !== 'lost') {
    const friend = online.names[1 - online.seat];
    return (
      <section>
        <h2>Play a friend online</h2>
        <p className="code" aria-label={`Room code ${online.code.split('').join(' ')}`}>{online.code}</p>
        <p role="status">{friend ? (online.rematch[online.seat] ? `Waiting for ${friend} to agree to a rematch.` : `${friend} is here.`) : 'Your friend types this code, or opens your link. The match starts when they arrive. You can keep walking around town.'}</p>
        <div className="options"><button onClick={copy}>Copy the link</button><button className="quiet" onClick={leave}>Leave the room</button></div>
        {note && <p className="note" role="status">{note}</p>}
      </section>
    );
  }
  return (
    <section>
      <h2>Play a friend online</h2>
      <p>One bowls while the other bats, then you swap. You’ll appear as <b>{nickname}</b>.</p>
      <div className="options"><button onClick={open}>Open a room</button><button className="quiet" onClick={() => updateSave({ nickname: newNickname() })}>Change name</button></div>
      <form className="form join" onSubmit={(e) => { e.preventDefault(); if (code.length === 5) { setGame({ online: null }); engine.joinRoom(code); } }}>
        <label>Or enter a room code<input id="room-code" value={code} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5))} /></label>
        <button disabled={code.length !== 5}>Join</button>
      </form>
      {(note || online?.problem) && <p className="note" role="status">{online?.problem ?? note}</p>}
    </section>
  );
}
