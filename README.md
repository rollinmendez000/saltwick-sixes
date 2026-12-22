# Saltwick Sixes

An original 3D seaside cricket adventure for the browser. Walk around the harbour town of Saltwick, run errands, buy better kit, then bowl and bat against five teams for the Tide Cup. There is a new daily challenge every day, three difficulty levels, and it installs to the home screen and works offline.

Built with React, TypeScript, Three.js, Zustand and Vite. All models, textures and sounds are generated in code, so there are no asset files to license.

## Run it

```bash
npm install
npm run dev      # local server, also reachable from your phone on the same WiFi
npm test         # rules and balance tests
npm run build    # type-check and build to dist/
```

`dist/` is a static site that runs from any path. Every push to `main` runs the tests and, if they pass, deploys to GitHub Pages (Settings > Pages > Source must be "GitHub Actions").

## How it fits together

| Folder | Job | May import |
| --- | --- | --- |
| `src/rules` | Ball flight, batting, fielding, scoring. Pure functions with a seeded random source | nothing else |
| `src/content` | Teams, townsfolk, errands, shop, dialogue | types only |
| `src/state` | Zustand store and saving | rules, content |
| `src/engine` | Renderer, loop, input, audio | everything but `ui` |
| `src/world` | The town, people and crowd | engine, rules |
| `src/modes` | Title, exploring, matches. One runs at a time | everything but `ui` |
| `src/ui` | React screens drawn over the canvas | state, content, engine |

The engine writes to the store and React reads from it. Values that change every frame, such as the goal arrow and bowling meter, go straight to CSS variables so React does not re-render.

## Adding to it

- **A team:** add an entry to `RIVALS` in `src/content/rivals.ts`. The cup, menu and dialogue pick it up. Run `npm test` to check that it is beatable.
- **Difficulty:** the levels are multipliers in `src/content/difficulty.ts`.
- **The daily challenge:** `src/content/daily.ts` works it out from the date, so it needs no server. Changing the formula changes every future day.
- **An errand:** add an entry to `ERRANDS` in `src/content/errands.ts`. Each giver has one errand, so add a townsperson too.
- **A minigame:** implement `Mode` in `src/modes/Mode.ts` and call `engine.setMode(...)`.
- **Accounts and cloud saves:** implement `SaveStorage` in `src/state/save.ts` and pass it to `loadSave()`.
- **Online matches:** `src/rules` has no browser or Three.js code. A server, such as a Cloudflare Durable Object, can own the seed, run `applyBall` and send results to both players.

## Offline play

`vite-plugin-pwa` writes a service worker that stores the whole game after the first visit. A new version downloads in the background and takes over once the game has been fully closed, so an update never interrupts a match.

Open the game with `#debug` at the end of the address to get the running engine as `window.saltwick`.
