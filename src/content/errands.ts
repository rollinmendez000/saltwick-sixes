import type { Spot } from '@/rules/types';
import type { TownsfolkId } from './town';

interface ErrandBase { giver: TownsfolkId; title: string; ask: string; accept: string; again: string | null; /** Said once it is finished for good. */ settled?: string; done: string; reward: number; repeatReward: number }
/** Reach every point before time runs out, in any order or in the order given. */
export interface RunErrand extends ErrandBase { type: 'run'; seconds: number; inOrder: boolean; points: readonly Spot[] }
/** Chase something from perch to perch, then report back. */
export interface ChaseErrand extends ErrandBase { type: 'chase'; creature: 'gull' | 'dog'; perches: readonly Spot[]; returnTitle: string }
export type Errand = RunErrand | ChaseErrand;
export type ErrandId = 'bread' | 'dash' | 'gull' | 'post' | 'shells' | 'dog';

export const ERRANDS: Record<ErrandId, Errand> = {
  bread: {
    type: 'run', giver: 'mabel', title: 'Deliver the bread', seconds: 75, inOrder: false, reward: 35, repeatReward: 12,
    ask: 'Four loaves, four doorsteps, and they’re going cold! Can you deliver them all in 75 seconds?', accept: 'Take the loaves',
    again: 'Lovely work the other day. Another round? I can pay a little.', done: 'All delivered and still warm!',
    points: [{ x: -60, z: -64.4 }, { x: 46, z: -64.4 }, { x: -18, z: -94.4 }, { x: -36, z: 55.5 }],
  },
  dash: {
    type: 'run', giver: 'gus', title: 'Lighthouse dash', seconds: 60, inOrder: true, reward: 35, repeatReward: 10,
    ask: 'Bet you can’t run past the club house, round the ground and out to my lighthouse before the lamp turns on! You get 60 seconds.', accept: 'You’re on',
    again: 'You’re the fastest person I know! Go again?', done: 'No way! You beat the lamp!',
    points: [{ x: -20, z: 51.5 }, { x: -46, z: 14 }, { x: -47, z: -18 }, { x: -30, z: -51 }, { x: 30, z: -51 }, { x: 61, z: -10 }, { x: 50, z: 46 }, { x: 24, z: 70 }, { x: 24, z: 101.5 }],
  },
  gull: {
    type: 'chase', creature: 'gull', giver: 'tam', title: 'Chase the gull', returnTitle: 'Take the cap back to Tam', reward: 40, repeatReward: 0,
    ask: 'That gull took my lucky cap! It never flies far. Chase it down and it’ll drop the thing in the end.', accept: 'I’ll get it',
    again: null, settled: 'Cap’s still on my head, thanks to you. I’ve glued it.', done: 'My cap! Bit chewed, but it’s mine.',
    perches: [{ x: 26, z: 75 }, { x: 2, z: 56.5 }, { x: -34, z: 51.5 }, { x: -62, z: 34 }, { x: -45, z: 42 }],
  },
  post: {
    type: 'run', giver: 'reggie', title: 'Finish the post round', seconds: 95, inOrder: false, reward: 45, repeatReward: 14,
    ask: 'My bicycle’s got a flat, and there are six letters left! Could you run them round in 95 seconds?', accept: 'Take the letters',
    again: 'Tyre’s flat again. Would you believe it? Six more letters here.', done: 'First class! I’ll put in a word at the post office.',
    points: [{ x: 32, z: -64.4 }, { x: -59, z: -94.4 }, { x: 33, z: -94.4 }, { x: -49, z: -8 }, { x: -19.5, z: 56 }, { x: 47, z: 50 }],
  },
  shells: {
    type: 'run', giver: 'poppy', title: 'Gather shells', seconds: 80, inOrder: false, reward: 40, repeatReward: 12,
    ask: 'I want shells for the tea room tables, but the tide’s coming in! Six good ones, from the beach, in 80 seconds?', accept: 'Off to the beach',
    again: 'Those shells look a treat. A few more? The tide is on its way.', done: 'Oh, they’re perfect! Have a scone.',
    points: [{ x: -66, z: 60 }, { x: -44.5, z: 64.5 }, { x: -22, z: 64.5 }, { x: 2, z: 63 }, { x: 40, z: 62 }, { x: 62, z: 60 }],
  },
  dog: {
    type: 'chase', creature: 'dog', giver: 'dot', title: 'Catch Biscuit', returnTitle: 'Tell Dot that Biscuit is coming', reward: 45, repeatReward: 0,
    ask: 'Biscuit’s run off with my best paintbrush! He thinks it’s a game. Will you tire him out for me?', accept: 'Here, Biscuit!',
    again: null, settled: 'Biscuit’s fast asleep in the bow. You wore him right out.', done: 'There he is! And my brush, more or less.',
    perches: [{ x: 14, z: 51 }, { x: 44, z: 55 }, { x: 63.5, z: 20 }, { x: 52, z: -14 }, { x: 63.5, z: -40 }, { x: 30, z: -53 }],
  },
};
export const ERRAND_IDS = Object.keys(ERRANDS) as ErrandId[];
