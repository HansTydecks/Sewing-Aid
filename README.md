# Sewing-Aid

Made-to-measure sewing patterns with a 3D fitting. Enter a person's measurements, see them as a 3D figure wearing the garment, choose fit, length, sleeves, neckline, collar, closing and buttons, then print the pattern with illustrated sewing steps. English and German.

The app lists 398 garments. **47 are ready**: 27 from the knit top, 16 from the skirt and 4 [lingerie drafts](LINGERIE.md).

From the knit top and the lingerie drafts:

- **Tops:** T-shirt, long-sleeved shirt, polo, henley, tank top, crop top, tunic, sweatshirt, pullover, turtleneck
- **Dresses:** summer, mini, midi, maxi and sweater dress
- **Underwear and lingerie:** wireless full triangle bra, plunge bralette, high briefs and bikini briefs
- **Nightwear and layering:** undershirt, pyjama top, nightgown, nightshirt
- **Sport and beach:** gym shirt, yoga top, compression shirt, tennis dress, football jersey, basketball jersey, rash guard, beach cover-up

From the skirt (16), in knit or woven fabric:

- **Elastic waistband:** midi, maxi, circle, half-circle, tiered, ruffled, asymmetrical, handkerchief, tennis and swim skirt, petticoat, half slip
- **Zip, darts and firm waistband:** miniskirt, pencil skirt, A-line skirt
- **Button front:** denim skirt

Each one is a starting point; every option can still be changed. Trousers, woven tops and the rest are planned.

Everything runs in the browser. There is no server and no login, and measurements never leave the device.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address shown in the terminal. `npm run build` writes a static site to `dist/` that any web host can serve, and `npm test` runs the tests.

## Put it online

`.github/workflows/pages.yml` tests and builds the app and puts it on GitHub Pages after every push to the default branch. Switch it on once: repository **Settings > Pages > Source: GitHub Actions**. The address is then <https://hanstydecks.github.io/Sewing-Aid/>.

Anyone with the address can open the page. Each visitor's measurements stay in their own browser.

## Fitting a dress over a fuller bust

In **Person**, measure the full bust in the intended bra. Enter the high bust above the fullest part and the underbust around the ribcage. Use the side view to choose projection and raise or lower the bust point. Check shoulder width separately. The solver tries to preserve the measured circumferences when the profile changes. Review any missed measurements before judging fit.

In **Design**, choose a knit dress and compare **Bust fit** with the **Fit map** after the cloth settles. Extra width is the entire finished circumference minus the body circumference. The stretch reading uses the 90th percentile across front-panel vertices within 4 cm of bust height. The gap reading is the median distance from the surface there. These describe the simulated garment in a standing pose. They are estimates, not a size recommendation. Check the shoulders and waist before changing overall ease. If the dress is loose there and pulls only at the bust, try a full-bust adjustment on a test pattern. The knit block does not add a dart.

The figure uses adult MakeHuman meshes, landmarks and shape targets. Body composition changes the surface while retaining measurement targets. There is no internal tissue or skeletal physics. Hair is cosmetic and does not participate in cloth collision. Lingerie uses an on-body style illustration and a separate garment view.

## Before you cut good fabric

1. Print at **100 %** ("actual size") and measure the test square. It must be exactly 10 cm.
2. Sew one test garment from cheap fabric of the same stretch. The app works from measurements and a cloth simulation. Only a worn garment shows how it feels.

## How it works

| Part | Folder |
|---|---|
| Measurements, body shape solver | `src/body` |
| Pattern engine (mm, named edges, allowances, notches) | `src/pattern` |
| Garments: options, draft, checks, sewing steps, catalogue | `src/garments` |
| Cloth simulation of the actual pattern pieces | `src/drape` |
| Drawings shared by screen, PDF and SVG, page layout | `src/draw` |
| PDF and SVG files | `src/export` |
| Texts in English and German | `src/i18n` |
| Screens and three.js views | `src/ui` |

Each pattern edge has a name, such as `front.armhole`. The same definition drives the drawing, the seam allowance, the 3D sewing and the instructions, so they cannot drift apart. The German texts are typed against the English ones, so a missing translation fails the build.

The body is the MakeHuman base mesh (CC0). `npm run assets` rebuilds `public/body.bin` from the official download; see `public/ASSETS-LICENSE.md`.

### Adding a garment

A garment that fits an existing base needs only a set of options in `src/garments/catalogue.ts`: `PRESETS` for the knit top, `SKIRTS` for the skirt. `tests/presets.test.ts` then checks it on several bodies. Anything else needs its own base: a folder next to `tshirt/` and `skirt/` with options, draft, drape input and guide, registered in `src/garments/index.ts`.

## What is checked

- Sewn edges match in length, finished widths equal body plus ease, outlines never cross themselves, darts close to equal legs, and buttons fit, across many random bodies and option sets.
- The 3D figure is measured again after shaping. Anything it cannot reach is shown in the app.
- The draped cloth settles, its seams close, it stays outside the body, and a waistband stays at the waist.
- Printed pages keep true size, and no part of a piece falls on a missing page.

Compared with the FreeSewing "Teagan" T-shirt at the same chest width (two adult bodies), armhole depth, neck depth, length and shoulder angle agree within about 1.5 cm. Ours has a neckline about 5 cm narrower (a classic crew neck) and a flatter sleeve cap (more room to move).

## Not included yet

Trousers, woven tops, hoods and pockets, bust darts (the app says when one would help); pleated, wrap and mermaid skirts; skirt linings, belt loops and shorts under tennis or swim skirts; children's bodies, photo scans and DXF files.
