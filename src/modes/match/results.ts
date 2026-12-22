import { currentStreak, dailyCoins, recordWin } from '@/content/daily';
import { DIFFICULTIES } from '@/content/difficulty';
import { RIVALS } from '@/content/rivals';
import type { Engine } from '@/engine/Engine';
import { isOnline, postScore } from '@/net/api';
import { battingSeat } from '@/net/protocol';
import { ballsLeft, type MatchState } from '@/rules';
import { game, say, updateSave, type DialogOption } from '@/state/store';
import type { MatchSetup } from './setup';

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What everyone says when a match is over, and what it earns. */
export function showResult(engine: Engine, setup: MatchSetup, state: MatchState) {
  const back: DialogOption = { label: 'Back to town', onPick: () => engine.returnToTown() };
  const again = (label = 'Play again'): DialogOption => ({ label, onPick: () => engine.playMatch(setup.choice) });
  if (setup.choice === 'daily') return daily(engine, setup, state, back, again('Try again'));
  if (setup.choice === 'practice') return practice(engine, state, back, again('Try again'));
  if (setup.choice === 'online') return online(engine, setup, state);
  if (setup.choice === 'duel') return say(duelTitle(setup, state), duelText(setup, state), [again(), { ...back, quiet: true }]);
  cup(engine, setup, setup.choice, state, back, again());
}

function duelTitle({ sides }: MatchSetup, { status }: MatchState) {
  return status === 'tied' ? 'Honours even' : `${status === 'won' ? sides.player.name : sides.rivals.name} wins!`;
}
function duelText({ sides }: MatchSetup, state: MatchState) {
  const { rivals, player, status } = state;
  const scores = `${sides.rivals.name} made ${rivals.runs}, ${sides.player.name} made ${player.runs}`;
  return status === 'won' ? `${scores}, with ${plural(ballsLeft(state), 'ball')} to spare.` : `${scores}.`;
}
function online(engine: Engine, setup: MatchSetup, state: MatchState) {
  const room = setup.online!;
  const winner = state.status === 'tied' ? null : state.status === 'won' ? battingSeat(state, room.start!.first) : room.start!.first;
  say(winner === null ? 'Honours even' : winner === room.seat ? 'You win!' : `${setup.sides[state.status === 'won' ? 'player' : 'rivals'].name} wins`, duelText(setup, state), [
    { label: 'Rematch', onPick: () => { room.send({ type: 'again' }); engine.returnToTown(true); } },
    { label: 'Leave the room', quiet: true, onPick: () => engine.returnToTown() },
  ]);
}

function practice(engine: Engine, state: MatchState, back: DialogOption, again: DialogOption) {
  const nell = 'Nell, club captain';
  if (state.status !== 'won') return say(nell, `${state.player.runs} runs. Watch the ring and swing just as it closes. Another go?`, [again, { ...back, quiet: true }]);
  const first = !game().save.practised;
  if (first) { updateSave({ practised: true }); engine.pay(15); }
  say(nell, first ? 'That’ll do nicely! You’re in the team. Here are 15 coins for Ivy’s shop. Come and find me when you’re ready for a match.' : 'Clean as a whistle. You’re ready.', [back]);
}

function daily(engine: Engine, setup: MatchSetup, state: MatchState, back: DialogOption, again: DialogOption) {
  const challenge = setup.daily!;
  const { player } = state;
  const { save } = game();
  if (state.status !== 'won') return say('Daily challenge', `${player.runs} of ${challenge.target}. The same balls are coming next time, so you know what to expect.`, [again, { ...back, quiet: true }]);
  const spare = plural(ballsLeft(state), 'ball');
  const post: DialogOption = {
    label: `Post my score as ${save.nickname}`,
    onPick: () => {
      postScore(challenge.key, { playerId: save.playerId, name: save.nickname, runs: player.runs, balls: player.balls, wickets: player.wickets })
        .then((rows) => { const place = rows.findIndex((r) => r.you) + 1; say('Leaderboard', place ? `You’re number ${place} today.` : 'Your score is in.', [back]); })
        .catch(() => say('Leaderboard', 'The leaderboard isn’t answering just now. Your win still counts here.', [post, { ...back, quiet: true }]));
    },
  };
  const options = isOnline ? [post, { ...back, quiet: true }] : [back];
  if (save.daily.lastWon === challenge.key) return say('Daily challenge', `Won again, with ${spare} to spare. A new one arrives tomorrow.`, options);
  const record = recordWin({ ...save.daily, streak: currentStreak(save.daily, challenge.key) }, challenge.key);
  updateSave({ daily: record });
  engine.pay(dailyCoins(record.streak));
  say('Challenge complete!', `${player.runs} runs with ${spare} to spare earns you ${dailyCoins(record.streak)} coins. ${record.streak > 1 ? `That’s ${record.streak} days in a row!` : 'Win tomorrow’s too for a bigger prize.'}`, options);
}

function cup(engine: Engine, { rival, difficulty }: MatchSetup, index: number, state: MatchState, back: DialogOption, again: DialogOption) {
  const { status, rivals, player } = state;
  if (status !== 'won') {
    const advice = `Better kit from Ivy’s shop could help${difficulty === DIFFICULTIES.easy ? '' : ', or pick an easier level in the menu'}.`;
    return say(status === 'tied' ? 'Scores level' : 'Not this time', status === 'tied' ? 'So close! A tie means a replay.' : `The ${rival.name} win by ${plural(rivals.runs - player.runs, 'run')}. ${advice}`, [again, { ...back, quiet: true }]);
  }
  const first = index === game().save.beaten;
  const coins = Math.round((first ? rival.prize : 15) * difficulty.coins);
  if (first) updateSave({ beaten: index + 1 });
  engine.pay(coins);
  if (first && index === RIVALS.length - 1) {
    return say('Tide Cup champions!', `The Grand Hotel hands over the cup, slightly tearfully. Saltwick keeps its ground, and your name goes on the club house wall. ${coins} coins are yours, and Vera has something golden for you.`, [{ ...back, label: 'Celebrate in town' }]);
  }
  say('You won!', `You beat the ${rival.name} with ${plural(ballsLeft(state), 'ball')} to spare and earned ${coins} coins.`, [back]);
}
