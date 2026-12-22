# Saltwick Sixes

An original 3D seaside cricket adventure for the browser. Walk around the harbour town of Saltwick, run errands, buy better kit, then bowl and bat against five teams for the Tide Cup. Play the daily challenge, take turns with a friend on one phone, or play each other online.

**Play it:** https://rollinmendez000.github.io/saltwick-sixes/

Built with React, TypeScript, Three.js, Zustand and Vite, with an optional Cloudflare Worker for the online parts. All models, textures and sounds are generated in code, so there are no asset files to license.

## Run it

```bash
npm install
npm run dev         # local server, also reachable from your phone on the same WiFi
npm test            # rules and balance tests
npm run test:play   # plays the real game in Chromium (first time: npx playwright install chromium)
npm run build       # type-check and build to dist/
```

To work on the online parts, run `npm run server` in one terminal and `VITE_SERVER_URL=http://localhost:8787 npm run dev` in another.

Every push to `main` runs all the tests and, if they pass, deploys to GitHub Pages.

## Turn on the online features

Online matches, the daily leaderboard and cloud saves need the small server in `server/`. The game hides them until it exists.

1. Create a free Cloudflare account and open **Workers & Pages** once, which gives the account its `workers.dev` address.
2. Create an API token from the **Edit Cloudflare Workers** template.
3. In this repo, go to **Settings > Secrets and variables > Actions** and add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Run the **Test and deploy** workflow. It deploys the server, then builds the game with the server's address.

If the game moves to another address, add it to `ALLOWED_ORIGINS` in `server/wrangler.jsonc`.

## How it fits together

| Folder | Job | May import |
| --- | --- | --- |
| `src/rules` | Ball flight, batting, fielding, scoring, stats. Pure functions with a seeded random source | nothing else |
| `src/content` | Teams, townsfolk, errands, shop, trophies, daily challenge | rules, types |
| `src/state` | Zustand store, saving, cloud saves | rules, content, net |
| `src/net` | Message types shared with the server, and the online client | rules, state |
| `src/engine` | Renderer, loop, input, audio | everything but `ui` |
| `src/world` | The town, sky, weather, people and crowd | engine, rules |
| `src/modes` | Title, exploring, matches. One runs at a time | everything but `ui` |
| `src/ui` | React screens drawn over the canvas | everything |
| `server` | Rooms, leaderboards and saves, one Durable Object each | rules, content, `net/protocol` |

The engine writes to the store and React reads from it. Values that change every frame, such as the goal arrow and bowling meter, go straight to CSS variables so React does not re-render.

`src/modes/match/setup.ts` describes every kind of match: who bats, in which kit, against whom, and whether the balls are seeded. `MatchMode` plays whatever it is given.

### How online matches stay in step

The bowler's device sends what it bowled. The batter's device plays the ball and sends the shot, the calls for runs and the result. Both work out the same ball from the room's seed, and the batter's result is the one that counts. The server checks each message, keeps the score with the same `applyBall` as the game, and repeats the last messages to anyone who reconnects.

Results come from the players' own devices, so a determined cheat could send a false one. That is fine between friends. A public ranking with something at stake would need the server to simulate each ball, which the rules already allow.

### Privacy

Online names are generated from a word list, so nobody can type one. A cloud save is reachable only with its 16-character code. Leaderboards are deleted after a week and idle rooms after an hour.

## Adding to it

- **A team:** add an entry to `RIVALS` in `src/content/rivals.ts`. The cup, menu and dialogue pick it up. Run `npm test` to check that it is beatable.
- **An errand:** add an entry to `ERRANDS` in `src/content/errands.ts`. Each giver has one errand, so add a townsperson too.
- **A trophy or outfit:** add an entry in `src/content/trophies.ts` or `src/content/outfits.ts`.
- **Difficulty:** the levels are multipliers in `src/content/difficulty.ts`.
- **The daily challenge:** `src/content/daily.ts` works it out from the date, so it needs no server. Changing the formula changes every future day.
- **A minigame:** implement `Mode` in `src/modes/Mode.ts` and call `engine.setMode(...)`.

## Offline play

`vite-plugin-pwa` writes a service worker that stores the whole game after the first visit. A new version downloads in the background and takes over once the game has been fully closed, so an update never interrupts a match.

Open the game with `#debug` at the end of the address to get the running engine as `window.saltwick`.
