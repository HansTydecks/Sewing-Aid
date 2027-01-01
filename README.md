# Sewing-Aid

Made-to-measure sewing patterns with a 3D fitting. Enter a person's measurements, see them as a 3D figure wearing the garment, choose fit, length, sleeves, neckline, collar, closing and buttons, then print the pattern with illustrated sewing steps. English and German.

All **398 garments** on the list have a pattern, sewing steps and a 3D view. They are sorted into 17 categories with named groups. Each one is a starting point; its settings can still be changed.

| Drafted from | Garments | Examples |
|---|---|---|
| Construction kit | 351 | shirts, jackets, coats, trousers, skirts, dresses, one-pieces, swimwear, corsets, capes, aprons, hats, gloves, shoes, bags, children's sizes |
| Knit top | 27 | T-shirt, polo, sweatshirt, knit dresses, sports shirts |
| Skirt | 16 | circle, tiered, pencil, A-line and denim skirt |
| [Lingerie drafts](LINGERIE.md) | 4 | bralettes and briefs |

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

The figure uses adult MakeHuman meshes, landmarks and shape targets. Body composition changes the surface while retaining measurement targets. There is no internal tissue. Hair is cosmetic and does not participate in cloth collision. Lingerie uses an on-body style illustration and a separate garment view.

**Cup size (EU estimate)** sets full bust from the displayed underbust using 13 cm for A and another 2 cm per letter. It saves the current underbust. Compare this with a tape measurement, as brand sizing varies. The letters describe a body estimate. Set the actual bra pattern dimensions separately. Fullness, width, spacing, projection and bust height change the body used for the drape.

**Fabric drape** changes bending resistance for simulated panels. Fluid is the softer preview, Original uses the garment defaults, and Crisp resists bending. Pattern dimensions and stretch settings stay the same.

## See the cloth move

The menu under the figure has **Stand, Walk, Turn, Twist and lean** and **Raise arms**, with pause and slow motion. **Bust and waist** brings the view close. The **Fit map** also works during movement and shows where the fabric pulls.

- The figure has real joints. Shoulders, elbows, spine, hips and knees bend it with the MakeHuman joint weights.
- The cloth is calculated anew for every picture, in the background. It touches the moving skin, rubs against it, lies on itself and is slowed by air. Weight, stretch (across, along and on the bias) and stiffness come from the chosen fabric.
- It starts from the finished drape and returns to it in the measuring pose. Patterns, measurements and the standing fit map are not affected.
- A device that cannot keep up shows slow motion instead of jumps.

Limits: it is an approximation, not a laboratory measurement. The moving mesh is coarser than the standing one, so very fine creases are missing. The bust moves with the upper body, as in a well-fitting bra. Hair follows the head and does not touch the clothes. Children's clothes and the lingerie drafts do not move.

Movement and drape preview choices reset when you reload.

## Before you cut good fabric

1. Print at **100 %** ("actual size") and measure the test square. It must be exactly 10 cm.
2. Sew one test garment from cheap fabric with the same stretch. **These patterns have not been test-sewn.** They are calculated from measurements and checked by the tests below, which cannot show how a garment feels. This matters most for tailored jackets, corsets and shoes.

## How it works

| Part | Folder |
|---|---|
| Measurements, body shape solver | `src/body` |
| Pattern engine (mm, named edges, allowances, notches) | `src/pattern` |
| Garments: options, draft, checks, sewing steps, catalogue | `src/garments` |
| Cloth simulation of the actual pattern pieces, standing (`cloth.ts`) and moving (`live.ts`) | `src/drape` |
| Drawings shared by screen, PDF and SVG, page layout | `src/draw` |
| PDF and SVG files | `src/export` |
| Texts in English and German | `src/i18n` |
| Screens and three.js views | `src/ui` |

Each pattern edge has a name, such as `front.armhole`. The same definition drives the drawing, the seam allowance, the 3D sewing and the instructions, so they cannot drift apart. The German texts are typed against the English ones, so a missing translation fails the build.

The body is the MakeHuman base mesh (CC0). `npm run assets` rebuilds `public/body.bin` from the official download; `node tools/build-rig.mjs` rebuilds the joints and the calm face, `node tools/build-appearance.mjs` skin, eyes and hair. See `public/ASSETS-LICENSE.md`.

### Adding a garment

Most garments are a set of options for the construction kit:

1. Add its English and German name to a group in `src/garments/catalogue.ts`.
2. Add its options under the English name in `src/garments/kit/presets.ts`. Everything you leave out comes from `KIT_DEFAULTS` in `src/garments/kit/options.ts`.
3. Run `npm test`. `tests/kit.test.ts` drafts it for five bodies and expects the number of garments, so raise that too.

| File in `src/garments/kit` | Makes |
|---|---|
| `upper`, `collars` | bodices, sleeves, fronts, collars and hoods |
| `legs`, `waist`, `skirts` | trousers, waistbands and closings, skirts |
| `close`, `corset`, `cape` | stretch garments, corsets, capes and aprons |
| `items` | hats, gloves, shoes, bags, ties and other small things |
| `trims` | pockets, belts, linings and ornaments |

Garments for the two older bases go into `PRESETS` (knit top) or `SKIRTS` (skirt) in `catalogue.ts`.

## What is checked

- Sewn edges match in length, finished widths equal body plus ease, outlines never cross themselves, darts close to equal legs, and buttons fit, across many random bodies and option sets.
- The 3D figure is measured again after shaping. Anything it cannot reach is shown in the app.
- The draped cloth settles, its seams close, it stays outside the body, and a waistband stays at the waist.
- Every garment is drafted for five bodies. Its outlines are closed and do not cross, its instructions are complete in both languages, and every piece of the main fabric is on the cutting plan.
- The draped kit shirt, jacket, trousers, dress and jumpsuit are tested as examples. The other kit garments were only looked at.
- Printed pages keep true size, and no part of a piece falls on a missing page.

Compared with the FreeSewing "Teagan" T-shirt at the same chest width (two adult bodies), armhole depth, neck depth, length and shoulder angle agree within about 1.5 cm. Ours has a neckline about 5 cm narrower (a classic crew neck) and a flatter sleeve cap (more room to move).

## Simplified or not included

- Tailored jackets have a one-piece sleeve and no canvas or shoulder pads.
- Historical and traditional garments follow the basic cut, not a museum pattern.
- Hats, gloves, shoes and bags are shown as fixed shapes in 3D. Pleats are drawn as lines.
- Children's sizes come from a height table, not from a measured child, and the garment is shown without a figure.
- Shoes are soft slippers and booties with a fabric sole, for indoors.
- Not included: photo scans and DXF files.
