import { useEffect, useState } from 'react';
import { challengeFor, currentStreak, dayKey, describeChallenge } from '@/content/daily';
import { DIFFICULTIES, DIFFICULTY_IDS } from '@/content/difficulty';
import type { Engine } from '@/engine/Engine';
import { isOnline, readBoard } from '@/net/api';
import type { BoardRow } from '@/net/protocol';
import { updateSave, useGame } from '@/state/store';
import { OnlineRoom } from './OnlineRoom';

export function PlayTab({ engine, close }: { engine: Engine; close: () => void }) {
  const save = useGame((s) => s.save);
  const today = dayKey();
  const won = save.daily.lastWon === today;
  const streak = currentStreak(save.daily, today);
  const { names, overs } = save.duel;
  const rename = (i: 0 | 1, name: string) => updateSave({ duel: { overs, names: i ? [names[0], name] : [name, names[1]] } });
  const startDuel = () => {
    updateSave({ duel: { overs, names: [names[0].trim() || 'Player 1', names[1].trim() || 'Player 2'] } });
    close();
    engine.playMatch('duel');
  };
  return (
    <>
      <section>
        <h2>Daily challenge</h2>
        <p>{describeChallenge(challengeFor(today))} Everyone gets the same balls and a standard bat.{streak > 0 && ` Your streak: ${streak} ${streak === 1 ? 'day' : 'days'}.`}</p>
        <div className="options"><button className={won ? 'quiet' : undefined} onClick={() => { close(); engine.playMatch('daily'); }}>{won ? 'Won today. Play it again' : 'Play today’s challenge'}</button></div>
        {isOnline && <Board day={today} playerId={save.playerId} />}
      </section>
      <section>
        <h2>Two players, one phone</h2>
        <p>Take turns to bat against the same balls. Highest score wins.</p>
        <div className="form">
          {([0, 1] as const).map((i) => <label key={i}>{i ? 'Bats second' : 'Bats first'}<input id={`player-${i + 1}`} value={names[i]} maxLength={14} onChange={(e) => rename(i, e.target.value)} /></label>)}
        </div>
        <div className="choice" aria-label="Overs each">{[1, 2, 3].map((n) => <button key={n} aria-pressed={overs === n} onClick={() => updateSave({ duel: { names, overs: n } })}>{n} {n === 1 ? 'over' : 'overs'}</button>)}</div>
        <div className="options"><button onClick={startDuel}>Start the match</button></div>
      </section>
      {isOnline && <OnlineRoom engine={engine} />}
      <section>
        <h2>Difficulty</h2>
        <div className="choice">{DIFFICULTY_IDS.map((id) => <button key={id} aria-pressed={save.difficulty === id} onClick={() => updateSave({ difficulty: id })}>{DIFFICULTIES[id].name}</button>)}</div>
        <p>{DIFFICULTIES[save.difficulty].blurb}</p>
      </section>
    </>
  );
}

function Board({ day, playerId }: { day: string; playerId: string }) {
  const [rows, setRows] = useState<BoardRow[] | 'loading' | 'failed'>('loading');
  useEffect(() => {
    let current = true;
    readBoard(day, playerId).then((r) => current && setRows(r), () => current && setRows('failed'));
    return () => { current = false; };
  }, [day, playerId]);
  if (rows === 'loading') return <p className="note">Fetching today’s leaderboard</p>;
  if (rows === 'failed') return <p className="note">The leaderboard isn’t answering just now.</p>;
  if (!rows.length) return <p className="note">Nobody has posted a score today. Win it and be the first.</p>;
  return <ol className="board">{rows.slice(0, 10).map((r, i) => <li key={i} className={r.you ? 'you' : undefined}><span>{i + 1}. {r.name}{r.you && ' (you)'}</span><span>{r.ballsLeft} {r.ballsLeft === 1 ? 'ball' : 'balls'} left</span></li>)}</ol>;
}
