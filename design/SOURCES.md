# Design sources

Vendored copies of the jdanalytics design system. Treat this folder as the source of truth for brand values in code; the client's `src/styles/tokens.css` is generated from `tokens.json` (`npm run tokens` in `fantasy/client`).

| Source | Link | What came from it |
|---|---|---|
| Design-system artifact | https://claude.ai/artifact/LaLU5aHYpeajU9FpiessfV | `README.md` (brand book), `tokens.json`, `fonts/`, `logos/`, `components/` |
| Figma (logo master) | https://www.figma.com/design/IfSO1qYI75ASOX43ljuCQc/Untitled?node-id=5-2 | Node map in `figma/README.md`; logos match `logos/*.svg` |

Synced 2026-11-29 from artifact version `1795995631-c009`; re-synced 2026-11-30 from `1796010798-7be8` (adds Scout: `Scout.md`, `components/Scout/`, the `JDA.Scout` states in `components/bundle.js`); re-synced 2026-11-30 from `1796015593-0e02` (adds 8 Scout sport scenes to `JDA.Scout`, `scout-sports/README.md`). After a re-sync, run `npm run scout` in `fantasy/client` to regenerate `scoutStates.js`.

Brand asset pack (from the designer, 2026-11-30): `scout/` (15 states, light + dark SVGs) and `colors-and-type.txt`. Its logos match `logos/`.

## Re-syncing

- Tokens, brand book, component specs: re-download the `project/` files from the artifact and replace the matching files here, then run `npm run tokens` in `fantasy/client`.
- Logos: the artifact stores them as uploaded assets; `project/design-system.json` maps each file name to its asset id. Copy them into `logos/` under their real names, then refresh `fantasy/client/src/assets/brand/` and `fantasy/client/public/favicon.svg`.
- `components/bundle.js` is a React 18 global build used by the artifact's previews. The app does not load it; the React ports live in `fantasy/client/src/components/ui/`.

## Licences

Plus Jakarta Sans and Inter are under the SIL Open Font License 1.1.

OG card fonts (static TTFs for Pillow, in `fantasy/server/api/fonts/`, licence texts alongside as `OFL-*.txt`), fetched from Fontsource 5.2.8 via jsDelivr:

- `https://cdn.jsdelivr.net/fontsource/fonts/plus-jakarta-sans@5.2.8/latin-{500,700,800}-normal.ttf`
- `https://cdn.jsdelivr.net/fontsource/fonts/inter@5.2.8/latin-{400,500,600}-normal.ttf`
- Licence texts: `https://raw.githubusercontent.com/google/fonts/main/ofl/{plusjakartasans,inter}/OFL.txt`

iPhone home-screen icon (`fantasy/client/public/apple-touch-icon.png`, 180×180): rendered from `apple-touch-icon.svg` with the corner radius removed, since iOS rounds it:

```bash
sed 's/ rx="14"//; s/width="256" height="256"/width="180" height="180"/' fantasy/client/public/apple-touch-icon.svg > /tmp/touch.svg
sips -s format png /tmp/touch.svg --out fantasy/client/public/apple-touch-icon.png
```
