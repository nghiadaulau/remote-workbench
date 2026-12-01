# Remote Workbench

The UI and UX reference for [Tauminus](https://github.com/KKloudTarus/tauminus): a clickable
prototype of the desktop and phone app, with mock hosts, projects, agents and terminals. Tauminus
implements against what this repository shows; the functional rules live in Tauminus's
[`docs/spec.md`](https://github.com/KKloudTarus/tauminus/blob/main/docs/spec.md) and ADRs.

Live: <https://remote-workbench.pages.dev>

## What is here

- `src/tau/`: the prototype. Pure logic sits in `*-logic.ts` and `agents.ts`, mock data in
  `data.ts` and `files-data.ts`, components in the `.tsx` files, design tokens in `tokens.css`.
- `src/test/`: Vitest tests for the logic and the main flows.
- `public/logos/`: vendor marks for agents, operating systems and forges; sources are listed in
  `src/tau/brand.ts`.
- `docs/ui-rules.md`: the rules every screen follows.

## Run it

Node 24 and npm:

```sh
npm install
npm run dev        # http://localhost:8080
npm test           # Vitest
npx tsc --noEmit   # types
npm run build      # .output/public (assets) and .output/server (Cloudflare Worker)
```

## Deploy

The build is a TanStack Start app with SSR, bundled by Nitro as a Cloudflare module Worker. To
publish it on Cloudflare Pages, put `.output/public` in a folder and `.output/server` in its
`_worker.js/` directory with an `index.js` that re-exports `index.mjs`, then run
`wrangler pages deploy` with the `nodejs_compat` flag.
