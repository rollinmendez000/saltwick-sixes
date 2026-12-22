/** Online names are built from these words, so nobody can post a real name or an insult. */
const FIRST = ['Breezy', 'Salty', 'Sunny', 'Swift', 'Brave', 'Jolly', 'Misty', 'Golden', 'Lucky', 'Quiet', 'Mighty', 'Merry', 'Nimble', 'Stormy', 'Cosy', 'Dapper'];
const SECOND = ['Gull', 'Crab', 'Otter', 'Puffin', 'Anchor', 'Pebble', 'Lantern', 'Skipper', 'Starfish', 'Heron', 'Harbour', 'Limpet', 'Mackerel', 'Pilot', 'Seal', 'Cockle'];

export function newNickname(random = Math.random) {
  const one = (list: string[]) => list[Math.floor(random() * list.length)]!;
  return `${one(FIRST)} ${one(SECOND)} ${10 + Math.floor(random() * 90)}`;
}
export function isNickname(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  const [a, b, n, ...rest] = name.split(' ');
  return !rest.length && FIRST.includes(a!) && SECOND.includes(b!) && /^[1-9]\d$/.test(n ?? '');
}
