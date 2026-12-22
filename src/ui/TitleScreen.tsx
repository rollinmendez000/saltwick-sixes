import { useGame } from '@/state/store';

export function TitleScreen({ screen, onPlay, onDaily, onJoin }: { screen: 'loading' | 'title' | 'unsupported'; onPlay: () => void; onDaily: () => void; onJoin?: () => void }) {
  const returning = useGame((s) => s.save.metNell);
  const touch = matchMedia('(pointer: coarse)').matches;
  return (
    <main className="title">
      <div>
        <h1>Saltwick<br />Sixes</h1>
        <p>A seaside town, a borrowed bat and five teams standing between you and the Tide Cup.</p>
      </div>
      <div>
        {screen === 'unsupported'
          ? <p>This game needs 3D graphics (WebGL), which are turned off in this browser.</p>
          : <div className="start">
              {onJoin && screen === 'title' && <button className="second" onClick={onJoin}>Join your friend’s match</button>}
              <button className="big" disabled={screen === 'loading'} onClick={onPlay}>{screen === 'loading' ? 'Loading' : returning ? 'Continue' : 'Play'}</button>
              {screen === 'title' && <button className="second" onClick={onDaily}>Daily challenge</button>}
            </div>}
        <p className="controls">{touch
          ? 'Left thumb walks, right thumb looks around. In a match, swipe to play your shot.'
          : 'WASD or arrow keys to walk, drag to look, E to talk, M for the menu. In a match, hold an arrow key to aim, Space to swing and run, L to hit in the air.'}</p>
      </div>
    </main>
  );
}
