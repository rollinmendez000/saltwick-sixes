export const BATS = [
  { name: 'Driftwood bat', power: 1, colour: '#c9a77c', cost: 0, blurb: '' },
  { name: 'Willow bat', power: 1.07, colour: '#efd9a6', cost: 60, blurb: 'Feel the weight of that. It will carry a good deal further.' },
  { name: 'Comet bat', power: 1.14, colour: '#ff8a5c', cost: 150, blurb: 'My best work. Mind the clock tower.' },
] as const;
export const GLOVES = { name: 'Grippy gloves', cost: 50, room: 1.22, blurb: 'Those give you a little more room on your timing.' } as const;
export const BOOTS = { name: 'Quick boots', cost: 35, blurb: 'You’ll be round town in no time.' } as const;
