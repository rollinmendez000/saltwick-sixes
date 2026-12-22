export interface Vec3 { x: number; y: number; z: number }
export interface Spot { x: number; z: number }
export type BowlKind = 'quick' | 'cutter' | 'looper' | 'yorker' | 'bouncer';

export interface BowlPlan {
  kind: BowlKind;
  /** Where the ball pitches, in metres from the middle of the ground. */
  bounceX: number;
  bounceZ: number;
  speed: number;
  swing: number;
  turn: number;
}

export interface Shot {
  /** Seconds before the ideal moment. Negative is late. */
  early: number;
  /** Radians. 0 is straight back past the bowler, positive is to the right. */
  aim: number;
  inTheAir: boolean;
}

export type Timing = 'Perfect' | 'Early' | 'Late';

export interface Hit { shotName: string; quality: number; timing: Timing; velocity: Vec3 }

/** The numbers that make one team harder than another. */
export interface TeamSkill { pace: number; batting: number; power: number; aggression: number; fieldSpeed: number;
  /** How often they bowl yorkers and bouncers, from 0 to 1. */
  tricks: number }
