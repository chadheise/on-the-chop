# On the Chop

Design end-grain cutting boards in the browser. Pick a pattern, set your woods and sizes, and get a
preview, cut list, step-by-step build plan and lumber cost.

- **Patterns:** striped, flipped, chevron, cube (stacked strips or hexagon logs), interlocking cube
- **Units:** inches or millimetres
- **Save and share:** design file, PNG image, or a link that contains the whole design
- **Extras:** corners, juice grooves, handles, edges and feet

There is no server or account. Designs are kept in your browser's local storage.

## Develop

```sh
npm install
npm run dev      # local server
npm test         # geometry, cost, units, sharing and instruction tests
npm run build    # type-check and build to dist/
```

| File | Job |
|---|---|
| `src/model.ts` | Design data, defaults, validation, files and share links |
| `src/geometry.ts` | Turns a design into pieces, cut list, volumes and cost |
| `src/instructions.ts` | Build steps |
| `src/figures.ts` | Exploded, clamping, crosscut and layout drawings for the steps |
| `src/render.ts` | Canvas preview and PNG |

All lengths are stored in millimetres; units only affect display. The tests check that every pattern
covers the board exactly once, so run them after changing any geometry.

## Deploy

Pushing to `main` tests, builds and publishes to GitHub Pages. In the repository settings, set
**Pages → Source** to **GitHub Actions**.
