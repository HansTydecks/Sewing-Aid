/** Values the sewing steps talk about, already written out with their unit. */
export interface StepContext {
  over: boolean
  sa: string; placketSa: string; hem: string; band: string; ribbed: boolean
  placketWidth: string; placketLength: string
  /** The front that lies on top, seen by the wearer. */
  top: 'left' | 'right'
  buttons: number; buttonSize: string; buttonhole: string; firstButton: string; buttonGap: string
  sleeveLong: boolean; roll: boolean; stand: boolean
  sleeveless: boolean; hemBody: boolean; hemSleeve: boolean; ribBody: boolean; ribSleeve: boolean
  bodyRib: string; sleeveRib: string; armBand: string
}
/** The same for skirts. */
export interface SkirtContext {
  over: boolean; knit: boolean; firm: boolean
  closing: 'elastic' | 'zip' | 'buttons'
  sa: string; centreSa: string; hem: string; band: string
  darts: boolean; split: boolean; tiers: number; gathered: boolean; ruffle: boolean
  slit: string; slitAt: 'side' | 'back' | null; round: boolean
  zip: string; elastic: string; elasticWidth: string; facing: string
  /** The front that lies on top, seen by the wearer. */
  top: 'left' | 'right'
  buttons: number; buttonSize: string; buttonhole: string; firstButton: string; buttonGap: string
}
export interface StepText { title: string; text: string[]; tip?: string }

export const en = {
  app: 'Sewing-Aid',
  language: 'Language',
  steps: { person: 'Person', design: 'Design', pattern: 'Pattern', sew: 'Sew and print' },
  next: { person: 'Next: choose and design', design: 'Next: see the pattern', pattern: 'Next: sew and print', sew: '' },
  cm: 'cm', mm: 'mm', close: 'Close', cancel: 'Cancel', reset: 'Reset',

  people: {
    title: 'People', switch: 'Choose person', add: 'New person', copy: 'Duplicate', remove: 'Delete',
    removeAsk: (n: string) => `Delete ${n} and all measurements?`, removeYes: 'Yes, delete', undo: 'Undo', removed: (n: string) => `${n} was deleted.`,
    export: 'Save people to a file', import: 'Load people from a file',
    imported: (n: number) => (n === 1 ? '1 person loaded.' : `${n} people loaded.`), importFailed: 'This file holds no people from Sewing-Aid.',
    newName: (n: number) => `Person ${n}`, copyOf: (n: string) => `${n} (copy)`, unnamed: 'No name',
    privacy: 'Measurements stay in this browser. Nothing is sent anywhere.',
    noStorage: 'This browser does not keep data for this page. Save people to a file before you leave.',
  },

  person: {
    title: 'Who is it for?', name: 'Name', figure: 'Base figure', female: 'Female', male: 'Male', tone: 'Skin tone',
    main: 'The four you need', mainHint: 'Measure over underwear, tape level and snug but not tight. Tap a field to see where the tape goes.',
    more: 'More measurements', moreHint: 'These are estimated from the four above. Replace any you can measure: the fit gets better with each one.',
    estimated: 'estimated', useEstimate: 'Use the estimate',
    range: (lo: string, hi: string) => `Enter a value between ${lo} and ${hi} cm.`,
    missedTitle: 'The 3D figure cannot match everything',
    missed: (k: string, want: string, got: string) => `${k}: you entered ${want} cm, the figure has ${got} cm. The pattern still uses your number.`,
  },
  measure: {
    height: 'Height', chest: 'Chest', waist: 'Waist', hip: 'Hips', underbust: 'Underbust', highBust: 'High bust', neck: 'Neck', shoulder: 'Shoulder width',
    backLength: 'Back length', armLength: 'Arm length', upperArm: 'Upper arm', wrist: 'Wrist', head: 'Head', hipDepth: 'Waist to hips',
  },
  how: {
    height: 'Without shoes, back against a wall, from the floor to the top of the head.',
    chest: 'Around the fullest part of the chest or bust, tape level across the back, arms hanging down.',
    waist: 'Around the narrowest part of the trunk. Bend sideways: the crease shows where it is.',
    hip: 'Around the fullest part of the bottom, feet together.',
    underbust: 'Keep the tape level and snug around the ribs directly below the bust.',
    highBust: 'Around the trunk directly under the arms, above the bust. It shows how much of the chest is bust.',
    neck: 'Around the base of the neck, where a close necklace would lie. One finger fits under the tape.',
    shoulder: 'Across the back from one shoulder bone to the other, over the base of the neck.',
    backLength: 'From the bone that sticks out at the base of the neck straight down to the waist.',
    armLength: 'From the shoulder bone over the slightly bent elbow to the wrist bone.',
    upperArm: 'Around the thickest part of the upper arm, arm relaxed.',
    wrist: 'Around the wrist, over the bone.',
    head: 'Around the forehead and the widest part at the back. The neckline has to go over it.',
    hipDepth: 'Down the side of the body, from the waist to the fullest part of the hips. Used for skirts. The 3D figure keeps its own hip height.',
  },

  shirt: {
    title: 'How should it look?', garment: 'Garment', all: 'All garments',
    fitGroup: 'Fit', fit: 'Fit', close: 'Close', regular: 'Regular', loose: 'Loose',
    ease: 'Extra width at the chest', easeHint: 'Compared with the body. Negative values stretch the fabric.',
    waistShape: 'Side seams', straight: 'Straight', light: 'Lightly shaped', shaped: 'Shaped',
    lengthTo: 'Length', crop: 'Waist', hip: 'Hips', thigh: 'Mid-thigh', knee: 'Knee', calf: 'Calf', ankle: 'Ankle', flare: 'Extra width at the hem', flareHint: 'More than at the hips, measured all round',
    length: 'Exact length', lengthHint: 'Measured from the neck point of the shoulder',
    sleeve: 'Sleeves', none: 'None', strap: 'Shoulder width', strapHint: 'Without the bands on both sides', armhole: 'Armhole deeper by', short: 'Short', elbow: 'Elbow', threeQuarter: '3/4', long: 'Long', sleeveLength: 'Sleeve length',
    neckGroup: 'Neckline and collar', neckline: 'Neckline', crew: 'Crew', scoop: 'Scoop', v: 'V-neck', high: 'Stand-up', roll: 'Roll neck', standNeeds: 'A stand-up or roll neck has no placket and no collar.',
    bandHeight: 'Collar height',
    collar: 'Collar', noCollar: 'No collar', polo: 'Polo collar', collarHeight: 'Collar height', collarPoint: 'Collar point',
    neckDepth: 'Neckline depth', neckWidth: 'Neckline width', wider: 'wider', narrower: 'narrower', bandWidth: 'Band width', bandCloth: 'Fabric for bands', rib: 'Ribbing', self: 'Main fabric',
    buttonGroup: 'Buttons', placket: 'Button placket', on: 'With buttons', off: 'Without', collarNeeds: 'A collar needs an opening, so the placket stays on.',
    vNeeds: 'A placket needs a round neckline.',
    edgeGroup: 'Hem and cuffs', hemStyle: 'Bottom edge', cuffStyle: 'Sleeve ends', turned: 'Turned hem', ribbed: 'Ribbing', hemRib: 'Ribbing at the hem', cuffRib: 'Cuff height',
    placketLength: 'Placket length', placketWidth: 'Placket width', overlap: 'On top (seen by the wearer)', left: 'Left front', right: 'Right front',
    buttonCount: 'Number of buttons', buttonSize: 'Button size', buttonGap: 'Space between buttons', auto: 'Automatic', manual: 'My own',
    fabricGroup: 'Fabric and colour', cloth: 'Fabric', jersey: 'Jersey', sweat: 'Sweatshirt fabric', stretch: 'Stretch across the fabric', stretchHint: 'Fold 10 cm and pull: if it reaches 13 cm, that is 30 %.',
    colour: 'Main fabric', trim: 'Bands, collar, placket', button: 'Buttons', sameColour: 'Same as main fabric',
    makeGroup: 'Allowances', hem: 'Hem depth', sa: 'Seam allowance',
    resetAll: (n: string) => `Reset ${n}`,
  },

  skirt: {
    shapeGroup: 'Shape and length', shape: 'Shape', straight: 'Straight', aline: 'A-line', half: 'Half circle', circle: 'Full circle', square: 'Handkerchief', tiers: 'Tiers',
    fit: 'Fit at the hips', hipEase: 'Extra width at the hips', hipEaseHint: 'Compared with the body',
    mini: 'Mini', knee: 'Knee', midi: 'Midi', ankle: 'Ankle', lengthHint: 'Measured from the bottom edge of the waistband', lengthHintBack: 'Measured at centre back, from the bottom edge of the waistband',
    flare: 'Hem wider than the hips by', taper: 'Negative values make the hem narrower',
    shorter: 'Front shorter by', tierCount: 'Number of tiers', fullness: 'Gathering', fullnessHint: 'How much longer each strip is than the edge it is sewn to',
    ruffle: 'Ruffle at the hem', ruffleHint: 'Height of the gathered strip. 0 means none.', slit: 'Slit', slitHint: '0 means none',
    waistGroup: 'Waist', closing: 'Closes with', elastic: 'Elastic', zip: 'Zip', buttons: 'Button front', bandHeight: 'Waistband height',
    onlyElastic: 'A tiered skirt has an elastic waist.', onlyPanel: 'A button front needs a straight or A-line skirt.',
    bandButton: 'One of them sits on the waistband.',
    cotton: 'Cotton', denim: 'Denim', viscose: 'Viscose', stretchHint: 'Fold 10 cm and pull: if it reaches 13 cm, that is 30 %. Woven fabric has 0 to 5 %.',
  },

  view: {
    label: '3D fitting', fabric: 'Fabric', fit: 'Fit map', body: 'Body only', front: 'Front', side: 'Side', back: 'Back', whole: 'Whole figure', closer: 'Closer',
    drag: 'Drag to turn', tight: 'tight', loose: 'loose', fits: 'on the skin',
    body_busy: 'Shaping the body', shirt_busy: 'Sewing and draping', updating: 'Updating',
    loadFailed: 'The 3D figure could not be loaded. The pattern still works. Reload the page to try again.',
    fitFailed: 'This garment could not be draped. The pattern still works. Change a setting to try again.',
    noWebgl: 'This browser cannot show 3D. The pattern and the instructions still work.',
    fact: (k: string, body: string, shirt: string, diff: string) => `${k} ${body}, garment ${shirt} cm (${diff})`,
    alt: (n: string, g: string) => `3D figure of ${n} wearing the ${g}`,
  },

  checks: {
    cupSpace: () => 'Check underbust, cup base and gap. Both cups must fit across the front of the band.',
    cupStretch: () => 'Choose fabric with at least 25% crosswise stretch for these cups.',
    riseShape: () => 'Check the top circumference, gusset and rise against the hip measurement.',
    hipStretch: () => 'The top must stretch over the hips. Increase stretch or reduce negative ease.',
    title: 'Worth knowing', ok: 'Everything fits together.',
    armholeLowered: (v: Record<string, string>) => `The armhole sits ${v.by} cm lower than usual so that the sleeve fits round the arm.`,
    sleeveMin: (v: Record<string, string>) => `The sleeve cannot be shorter than ${v.length} cm with this armhole.`,
    buttonsTooLong: (v: Record<string, string>) => `The buttons do not fit on this placket. Only ${v.fits_n} fit, or make the placket ${v.need} cm long.`,
    buttonsTooClose: (v: Record<string, string>) => `The buttons are too close together. They need at least ${v.min} cm.`,
    placketNarrow: (v: Record<string, string>) => `The placket is too narrow for this button. It needs at least ${v.min} cm.`,
    placketLong: (v: Record<string, string>) => `The placket is too long for this garment. ${v.max} cm is the most.`,
    headTight: (v: Record<string, string>) => `The head will not fit through: the neckline stretches to ${v.opening} cm, the head needs ${v.head} cm. Make the neckline wider or deeper, or add a placket.`,
    flareCapped: (v: Record<string, string>) => `Side seams alone can add ${v.most} cm at the hem at this length. More would need a longer piece or inset panels.`,
    hemNarrow: (v: Record<string, string>) => `The hem is narrow for walking at this length. Add about ${v.need} cm of hem width, or leave a slit open in the side seam.`,
    hipTight: (v: Record<string, string>) => `The skirt will not go over the hips: its top edge stretches to ${v.opens} cm, the hips need ${v.hip} cm. Choose stretchier fabric or a zip.`,
    tooWide: (v: Record<string, string>) => `One piece is wider than your fabric (${v.width} cm). Make the skirt at most ${v.max} cm long, or choose a narrower shape or wider fabric.`,
    skirtNarrow: (v: Record<string, string>) => `The hem is narrow for walking at this length. Add about ${v.need} cm of hem width or a slit of ${v.slit} cm.`,
    knitFirm: () => 'This fabric stretches, so an elastic waist would do and is easier to sew.',
    frontTooShort: (v: Record<string, string>) => `The buttons run past the hem. Only ${v.fits_n} fit with this spacing, including the one on the waistband.`,
    buttonsFar: (v: Record<string, string>) => `The buttons are ${v.gap} cm apart. The front may gape when you sit; one or two more would hold it closed.`,
    bandNarrow: (v: Record<string, string>) => `The waistband is low for this button. Make it at least ${v.min} cm high.`,
    needsStretch: (v: Record<string, string>) => `This fit needs fabric that stretches at least ${v.need_n} %. Choose stretchier fabric or a looser fit.`,
    lowStretch: () => 'This fabric hardly stretches. This pattern is meant for knits such as jersey.',
    fullBust: (v: Record<string, string>) => `The bust is ${v.diff} cm fuller than the high bust. A bust dart would fit better, but this pattern has none yet. A stretchy jersey helps.`,
  },

  pattern: {
    title: 'Your pattern', hint: 'Drawn to scale. One square is 5 cm. Tap a piece to see it larger.',
    allowance: 'Show seam allowance', all: 'All pieces', sizes: 'Finished garment',
    size: { band: 'Underband', cupBase: 'Cup base', cupSeam: 'Cup seam', topEdge: 'Top edge', rise: 'Total rise', legOpening: 'Leg opening', chest: 'Chest', waist: 'Waist', hip: 'Hips', length: 'Length', sleeve: 'Sleeve', upperArm: 'Sleeve width', cuff: 'Sleeve end', shoulder: 'Shoulder seam', hemWidth: 'Hem, all round' },
    bodyCol: 'Body', shirtCol: 'Garment', allowanceOnly: 'Solid line: cut here. Dashed line: sew here.', sewOnly: 'Lines are sewing lines. Add the seam allowance when you cut.',
  },
  piece: { innerCup: 'Inner cup', outerCup: 'Outer cup', gusset: 'Gusset', front: 'Front', back: 'Back', sleeve: 'Sleeve', neckband: 'Neckband', collar: 'Collar', placket: 'Placket strip', waistband: 'Hem ribbing', cuff: 'Cuff', armband: 'Armhole band', band: 'Waistband', ruffle: 'Ruffle', tier1: 'Tier 1', tier2: 'Tier 2', tier3: 'Tier 3', tier4: 'Tier 4' },
  cloth: { lining: 'cotton lining', main: 'main fabric', rib: 'ribbing', interfacing: 'interfacing', wadding: 'wadding', contrast: 'second fabric', inner: 'lining fabric' },
  cut: (n: number, cloth: string, fold: boolean, pair: boolean) => `Cut ${n}× ${cloth}${fold ? ' on the fold' : ''}${pair ? ', mirrored' : ''}`,
  sheet: {
    fold: 'Place on the fold', grain: 'Grainline', hem: 'Hem fold', foldLine: 'Fold line', pocket: 'Pocket', centreLine: 'Centre front', zipEnd: 'End of zip', bound: '6 mm at seams only', allowanceIn: (v: string) => `Seam allowance ${v} included`, allowanceOut: 'Without seam allowance',
    edges: { shoulder: 'Shoulder', armhole: 'Armhole', side: 'Side', neckline: 'Neckline', capFront: 'Front armhole', capBack: 'Back armhole', underFront: 'Underarm', underBack: 'Underarm', neck: 'Neckline', placketSide: 'Placket', rib: 'Ribbing', waist: 'Waist', centre: 'Centre seam', slit: 'Slit', low: 'Gathered strip', top: 'Gather' },
  },

  sew: {
    title: 'Sew and print', machine: 'Your machine', sewing: 'Sewing machine', overlocker: 'Overlocker too', paper: 'Paper', a4: 'A4', letter: 'US Letter',
    fabricWidth: 'Fabric width', print: 'Print', printHint: 'Print at 100 % ("actual size"). Measure the test square on the first page before you cut.',
    tiled: (p: string) => `Pattern on ${p}`, tiledHint: (n: number) => `${n} pages to tape together`, a0: 'Pattern on A0', a0Hint: (n: number) => (n === 1 ? '1 large sheet for the copy shop' : `${n} large sheets for the copy shop`),
    guide: 'Sewing instructions', guideHint: 'PDF with pictures', svg: 'Drawing file (SVG)', svgHint: 'For cutting plotters and drawing programs',
    making: 'Preparing the file', failed: 'The file could not be saved. Please try again.', declined: 'The file was not saved.',
    errorsFirst: 'Solve the points marked in red first. Otherwise the garment cannot be sewn or put on.',
    toile: 'Sew a test piece from cheap fabric first. The patterns are calculated from measurements and have not been test-sewn. This matters most for tailored jackets, corsets and shoes.',
    need: 'What you need', cutting: 'Cutting out', steps: 'Step by step',
    fabric: (len: string, w: string, sweat: boolean) => `${len} m ${sweat ? 'sweatshirt fabric (French terry or brushed fleece)' : 'jersey'}, ${w} cm wide`, fabricMore: (s: string) => `Knit fabric that stretches about ${s} % across. Wash it before cutting: the amount allows for 5 % shrinkage.`,
    ribbing: (w: string, h: string) => `Ribbing, ${w} cm across × ${h} cm`, interfacing: (n: string) => `Light stretch interfacing, ${n} cm`, buttons: (n: number, mm: string) => `${n} ${n === 1 ? 'button' : 'buttons'}, ${mm} mm`,
    thread: 'Polyester thread', needle: (sweat: boolean): string => (sweat ? 'Jersey needle 90/14' : 'Jersey needle 80/12'), twin: 'Twin needle for stretch fabric, 4 mm', tape: 'Cotton tape or a strip of jersey for the back of the neck, 1.5 cm wide', overThread: 'Four cones of overlock thread',
    list: { no: 'No.', piece: 'Piece', cut: 'Cut' },
    layout: 'Fold both selvedges to the middle, right side in, so that there is a fold on each side. Lay the pieces as shown. Arrows run along the selvedge.',
    layoutOne: 'Fold the fabric lengthwise, right side in. Front and back lie one below the other on the fold, as shown. Arrows run along the selvedge.',
    skirt: {
      fabric: (len: string, w: string, cloth: string) => `${len} m ${cloth}, ${w} cm wide`,
      cloth: { jersey: 'jersey', sweat: 'sweatshirt fabric (French terry or brushed fleece)', cotton: 'cotton (poplin, twill or linen blend)', denim: 'denim', viscose: 'viscose or another flowing woven fabric' },
      woven: 'Woven fabric. Wash it before cutting: the amount allows for 5 % shrinkage.',
      elastic: (w: string, l: string) => `Elastic, ${w} wide, ${l} long. Try it round your waist and shorten it until it feels right.`, zip: (l: string) => `Zip, ${l} long, in the colour of the fabric`,
      interfacing: (n: string) => `Iron-on interfacing for woven fabric, ${n} cm`,
      needle: { jersey: 'Jersey needle 80/12', sweat: 'Jersey needle 90/14', cotton: 'Universal needle 80/12', denim: 'Jeans needle 100/16', viscose: 'Fine needle 70/10' }, zipFoot: 'Zip foot for the machine',
      double: 'Fold both selvedges to the middle, right side in, so that there is a fold on each side. Lay the pieces as shown. Arrows run along the selvedge.',
      single: 'Fold the fabric lengthwise, right side in. Lay the pieces as shown. Arrows run along the selvedge.',
      open: 'Lay the fabric flat in one layer, right side up. Pieces cut on the fold are drawn whole here: turn the paper over at the fold line. Mirrored pieces are laid with the printed side down.',
      turned: 'Some pieces lie upside down to save fabric. With a print or pile that has a direction, lay them all the same way up and buy more fabric.',
      stitch: { sewing: 'Stitch: straight stitch, 2.5 mm long. Finish all raw edges with a zigzag first, otherwise woven fabric frays.', overlocker: 'Stitch: finish all raw edges with the overlocker, without cutting anything off. Then sew with a straight stitch, 2.5 mm long.' },
    },
    fold: 'fold', lengthUsed: (v: string) => `${v} cm`,
    step: 'Step', stitch: { sewing: 'Stitch: narrow zigzag, 0.5 mm wide and 2.5 mm long. It stretches with the fabric; a straight stitch would snap.', overlocker: 'Stitch: four-thread overlock, differential feed about 1.3. Let the knife trim the allowance to 7 mm.' },
    legend: { right: 'right side', wrong: 'wrong side', sew: 'sew' },
  },

  guide: {
    prepare: (): StepText => ({ title: 'Print, tape and check', text: ['Print all pages at 100 % and measure the test square: it must be exactly 10 cm.', 'Cut off the left and top margin of each page along the frame. Lay it on the next page so that the diamonds meet, and tape.', 'Cut out the paper pieces along the solid lines.'] }),
    cut: (c: StepContext): StepText => ({ title: 'Cut out the fabric', text: ['Lay the pieces on the fabric as in the cutting plan. The arrow on each piece runs parallel to the selvedge, otherwise the garment twists.', 'Weigh the pieces down or pin inside the allowance, and cut with a rotary cutter or long scissors.', 'Snip every notch 3 mm deep. Two notches mean back, one means front.', `Seam allowance: ${c.sa}.${c.hemBody || c.hemSleeve ? ` Hems: ${c.hem}.` : ''}`] }),
    interface: (c: StepContext): StepText => ({ title: 'Iron on the interfacing', text: ['Iron interfacing to the wrong side of both placket strips. It stops the buttonholes from stretching.', `Fold each strip lengthwise, wrong sides together, and press. It is now ${c.placketWidth} wide. Open it again.`], tip: 'Press down and lift the iron. Sliding it stretches jersey.' }),
    collarMake: (c: StepContext): StepText => ({ title: 'Make the collar', text: ['Iron interfacing to the wrong side of one collar piece.', 'Lay both collar pieces right sides together. Sew the outer edge and both points, and leave the neck edge open.', 'Trim the corners diagonally, turn the collar, push out the points and press.', 'Sew close to the edge, about 5 mm in.'], tip: c.over ? 'Use the sewing machine here. Overlocked points turn out bulky.' : undefined }),
    placketCut: (c: StepContext): StepText => ({ title: 'Clip the opening', text: [`Draw the placket box on the wrong side of the front: ${c.placketWidth} wide and ${c.placketLength} long, centred on the slot that you cut out with the piece.`, 'From the lower corners of the slot, cut diagonally into the corners of the box, right up to the line.', 'A small triangle remains at the bottom. You need it later.'], tip: 'Clip as far as the corner, but not beyond. A hole there cannot be hidden.' }),
    placketSew: (c: StepContext): StepText => ({ title: 'Sew on the strips', text: ['Lay one strip on each side of the opening, right sides together, with the long raw edge along the edge of the slot.', `Sew from the neckline down to the corner with ${c.placketSa} allowance. Stop exactly at the corner.`, 'Press the allowances towards the strips.'] }),
    placketTurn: (c: StepContext): StepText => ({ title: 'Close the placket', text: ['Fold each strip along its crease to the inside. Turn the inner long edge under so that it just covers the seam, and pin.', `Lay the strips over each other, ${c.top === 'left' ? 'left' : 'right'} front on top (seen by the wearer).`, 'Push the lower ends and the small triangle to the inside. Fold the front up and sew across the ends and the triangle in one go.', 'Sew along the edges of the strips from the right side.'] }),
    shoulders: (c: StepContext): StepText => ({ title: 'Close the shoulders', text: ['Lay front and back right sides together and pin the shoulders.', `Sew both shoulder seams with ${c.sa} allowance.`, 'Sew a narrow clear elastic or a strip of the selvedge into the seam so that the shoulders do not stretch.', 'Press the allowances towards the back.'] }),
    bandLoop: (c: StepContext): StepText => ({ title: 'Prepare the neckband', text: ['Fold the band in half crosswise, right sides together, and sew the short ends into a ring.', `Press the seam open. Fold the ring lengthwise, wrong sides together, so that it is ${c.band} wide plus allowance, and press.`, 'Mark the quarters with pins: seam, middle front and the two points between.'] }),
    standLoop: (c: StepContext): StepText => ({ title: 'Prepare the collar', text: ['Fold the strip in half crosswise, right sides together, and sew the short ends into a ring.', `Press the seam open. Fold the ring lengthwise, wrong sides together, and press.${c.roll ? ` It is twice as tall as you see it later: when worn, it is folded down to ${c.band}.` : ` The collar is now ${c.band} high plus allowance.`}`, 'Mark the quarters with pins: seam, middle front and the two points between.'] }),
    bandV: (c: StepContext): StepText => ({ title: 'Prepare the V-neckband', text: ['Fold the band right sides together and sew the pointed end along the V-shaped line. Snip into the corner of the V, right up to the seam.', `Press the seam open. Fold the band lengthwise, wrong sides together, so that it is ${c.band} wide plus allowance, and press.`, 'Sew a short straight line on the front neckline, 3 cm to each side of the point, just inside the seam line. Snip into the point up to this line.'] }),
    bandFlat: (c: StepContext): StepText => ({ title: 'Prepare the neckband', text: ['Fold the band lengthwise, right sides together. Sew across both short ends and trim the corners.', `Turn it and press. The band is now ${c.band} wide plus allowance, with clean ends.`, 'Mark the middle and the shoulder points with pins.'] }),
    bandSew: (c: StepContext): StepText => ({ title: c.stand ? 'Sew on the collar' : 'Sew on the neckband', text: ['Pin the band to the right side of the neckline, all raw edges together. Match seam to middle back and middle front to middle front, then the quarters.', 'The band is shorter than the neckline. Stretch the band, not the garment, until both lie flat.', `Sew all three layers with ${c.sa} allowance.`, `Press the allowance down into the garment and topstitch it ${c.over ? 'with a twin needle' : 'with a twin needle or narrow zigzag'}, 4 mm from the seam.`] }),
    bandSewV: (c: StepContext): StepText => ({ title: 'Sew on the V-neckband', text: ['Pin the point of the band to the point of the neckline, right sides together. Start here: the needle goes exactly into the corner.', 'Spread the snipped neckline so that it lies straight on the band. Sew from the point to the middle back, first one side, then the other.', `Stretch the band slightly round the back of the neck. Allowance: ${c.sa}.`, 'Press the allowance down and topstitch 4 mm from the seam.'] }),
    bandSewFlat: (c: StepContext): StepText => ({ title: 'Sew on the neckband', text: ['Pin the band to the right side of the neckline, raw edges together. The clean ends finish level with the edges of the placket.', `Stretch the band evenly and sew with ${c.sa} allowance.`, 'Press the allowance down into the garment and topstitch 4 mm from the seam.'] }),
    collarSew: (c: StepContext): StepText => ({ title: 'Sew on the collar', text: ['Pin the collar to the right side of the neckline. The points end exactly at centre front, and the notches meet the shoulder seams.', 'Fold the free half of each placket strip outwards over the end of the collar, right sides together.', `Lay the tape along the back of the neck on top. Sew through all layers with ${c.sa} allowance.`, 'Turn the strips to the inside. Fold the tape over the seam and sew its lower edge to the garment.'], tip: 'Snip the neckline allowance every 2 cm so that it can spread.' }),
    sleeves: (c: StepContext): StepText => ({ title: 'Set in the sleeves', text: ['Lay the garment flat, right side up. Lay the sleeve on the armhole, right sides together.', 'Match the middle of the sleeve to the shoulder seam, one notch to the front and two notches to the back.', `Pin from the middle outwards and sew with ${c.sa} allowance. The sleeve is a tiny bit longer: keep it underneath and the machine eases it in.`, 'Press the allowances towards the sleeve.'] }),
    sidesPlain: (c: StepContext): StepText => ({ title: 'Close the sides', text: ['Lay front and back right sides together. Match armhole and hem.', `Sew both side seams from the armhole down, with ${c.sa} allowance.`, 'Turn the garment and try it on. Now is the moment to take in the sides or shorten it.'] }),
    armbands: (c: StepContext): StepText => ({ title: 'Bind the armholes', text: ['Fold each armhole band in half crosswise, right sides together, and sew the short ends into a ring.', `Press the ring in half lengthwise, wrong sides together, so that it is ${c.armBand} wide plus allowance.`, 'Pin it to the right side of the armhole, raw edges together: seam to side seam, notch to shoulder seam.', `Stretch the band, not the armhole, and sew with ${c.sa} allowance. Press the allowance inwards and topstitch 4 mm from the seam.`], tip: 'If the armhole gapes when you try it on, make the band 1 to 2 cm shorter.' }),
    ribs: (c: StepContext): StepText => ({ title: c.ribBody && c.ribSleeve ? 'Sew on hem ribbing and cuffs' : c.ribBody ? 'Sew on the hem ribbing' : 'Sew on the cuffs', text: [`Sew the short ends of ${c.ribBody && c.ribSleeve ? 'the hem ribbing and of each cuff' : c.ribBody ? 'the hem ribbing' : 'each cuff'} right sides together into a ring and press the seam open.`, `Fold lengthwise, wrong sides together. ${[c.ribBody && `The hem ribbing is now ${c.bodyRib} high`, c.ribSleeve && `each cuff is ${c.sleeveRib} high`].filter(Boolean).join(', ')}, plus allowance.`, 'Mark quarters on the ring and on the opening. Pin right sides together, quarter to quarter: seam to centre back, or to the underarm seam on sleeves.', `Stretch the ring to the size of the opening and sew with ${c.sa} allowance. Press the allowance away from the ribbing.`] }),
    sides: (c: StepContext): StepText => ({ title: 'Close sides and sleeves', text: ['Fold the garment right sides together. Match the armhole seams under the arm first.', `Sew in one go from the sleeve hem round the corner to the bottom hem, with ${c.sa} allowance.`, 'Turn the garment and try it on. Now is the moment to take in the sides or shorten it.'] }),
    hems: (c: StepContext): StepText => ({ title: c.hemBody && c.hemSleeve ? 'Hem body and sleeves' : c.hemBody ? 'Hem the bottom' : 'Hem the sleeves', text: [`Turn up ${c.hem} ${[c.hemBody && 'at the bottom', c.hemSleeve && (c.sleeveLong ? 'at the wrists' : 'at the sleeves')].filter(Boolean).join(' and ')}, press and pin.`, 'Sew from the right side with a twin needle. The zigzag on the back lets the hem stretch.', 'Steam the hems lightly and let them cool flat.'], tip: 'If the hem waves, lower the presser foot pressure or put tissue paper underneath.' }),
    buttons: (c: StepContext): StepText => ({ title: 'Buttonholes and buttons', text: [
      `Mark ${c.buttons} vertical ${c.buttons === 1 ? 'buttonhole' : 'buttonholes'} on the upper strip, ${c.buttonhole} long. The first button sits ${c.firstButton} below the neckline${c.buttons > 1 ? `, then one every ${c.buttonGap}` : ''}.`,
      'Sew a test buttonhole on a scrap with interfacing first.', 'Cut the buttonholes open. A pin across the end stops you from cutting too far.', `Close the placket, mark through the holes and sew the ${c.buttonSize} ${c.buttons === 1 ? 'button' : 'buttons'} to the lower strip.`] }),
    skirtCut: (c: SkirtContext): StepText => ({ title: 'Cut out the fabric', text: ['Lay the pieces on the fabric as in the cutting plan. The arrow on each piece runs parallel to the selvedge.', 'Weigh the pieces down or pin inside the allowance, and cut with a rotary cutter or long scissors.', `Snip every notch 3 mm deep. Two notches mean back, one means front.${c.darts ? ' Mark the tips of the darts with chalk or a pin.' : ''}`, `Seam allowance: ${c.sa}.${c.closing === 'zip' ? ` Centre back: ${c.centreSa}.` : ''} Hem: ${c.hem}.`] }),
    skirtInterface: (c: SkirtContext): StepText => ({ title: 'Iron on the interfacing', text: ['Iron interfacing to the wrong side of the waistband.', ...(c.closing === 'buttons' ? [`Iron a strip of interfacing, ${c.facing} wide, to the wrong side of both fronts, right beside the fold line towards the raw edge. It carries the buttons.`] : []), 'Fold the waistband lengthwise, wrong sides together, and press. Open it again.'], tip: 'Press down and lift the iron. Let the pieces cool before you move them.' }),
    darts: (): StepText => ({ title: 'Sew the darts', text: ['Fold each dart right sides together so that its two lines lie on top of each other, and pin.', 'Sew from the waist to the tip. Let the last three stitches run along the fold and do not backstitch there: knot the threads by hand.', 'Press the darts towards the middle.'] }),
    centreSeams: (c: SkirtContext): StepText => ({ title: 'Sew the centre seams', text: ['Your fabric is not wide enough for these pieces in one part, so front and back have a seam down the middle.', `Lay the two halves right sides together and sew with ${c.sa} allowance. Press the seam open.`] }),
    zipSeam: (c: SkirtContext): StepText => ({ title: 'Close the centre back', text: ['Lay both back pieces right sides together.', `Sew the centre back from the notch down to the ${c.slitAt === 'back' ? 'top of the slit' : 'hem'}, with ${c.centreSa} allowance. Backstitch at the notch. Above it, the seam stays open for the zip.`, `Press the seam open. Above the notch${c.slitAt === 'back' ? ' and along the slit' : ''}, press the allowances to the wrong side along the seam line too.`] }),
    skirtSides: (c: SkirtContext): StepText => ({ title: 'Close the sides', text: ['Lay front and back right sides together. Match waist, notches and hem.', `Sew both side seams with ${c.sa} allowance.${c.slitAt === 'side' ? ` Stop ${c.slit} above the hem for the slits.` : ''}`, 'Press the seams open and try the skirt on. Now is the moment to take in the sides.'] }),
    frontEdge: (c: SkirtContext): StepText => ({ title: 'Fold the front edges', text: ['Turn the raw long edge of each front under by 1 cm and sew it down.', `Fold the front edge to the wrong side along the fold line and press. Two layers, ${c.facing} wide, now lie behind the buttons.`, 'Pin the folded part at the waist.'] }),
    tierRings: (c: SkirtContext): StepText => ({ title: 'Sew and gather the tiers', text: ['Sew the strips of each tier right sides together into a ring. Press the seams open.', `On the upper edge of every tier except the first, sew two rows of the longest stitch, 4 and 8 mm from the edge. Leave the thread ends long.`, `Mark quarters on both edges. Pull the lower threads until tier 2 is as long as the lower edge of tier 1${c.tiers > 2 ? ', and so on downwards' : ''}.`] }),
    tierJoin: (c: SkirtContext): StepText => ({ title: 'Join the tiers', text: ['Pin each tier to the one above, right sides together, quarter to quarter. Spread the gathers evenly.', `Sew with ${c.sa} allowance, the gathered side on top. Remove the gathering threads.`, 'Press the allowance upwards. Do not iron the gathers flat.'] }),
    bandElastic: (c: SkirtContext): StepText => ({ title: 'Sew on the waistband', text: ['Sew the short ends of the waistband right sides together into a ring. On one half leave the seam open between fold line and allowance: this is where the elastic goes in.', `Fold the ring lengthwise, wrong sides together, so that it is ${c.band} high plus allowance, and press. The opening lies inside.`, 'Pin it to the right side of the skirt, raw edges together: seam to centre back, notches to the side seams.', `Sew all layers with ${c.sa} allowance. Press the waistband up and the allowance down.`] }),
    elastic: (c: SkirtContext): StepText => ({ title: 'Draw in the elastic', text: [`Cut the elastic ${c.elastic} long. Try it round your waist: it should hold without pinching.`, 'Pin a safety pin to one end and push the elastic through the waistband. Take care that it does not twist.', 'Overlap the ends by 1.5 cm and sew them together with a zigzag, back and forth. Close the opening by hand.', 'Spread the fullness evenly. Sew through band and elastic at the side seams so that it cannot roll.'] }),
    bandZip: (c: SkirtContext): StepText => ({ title: 'Sew on the waistband', text: [`Press one long edge of the waistband ${c.sa} to the wrong side.`, 'Pin the other long edge to the skirt, right sides together: middle to centre front, notches to the side seams. Both ends finish level with the centre back.', `Sew with ${c.sa} allowance. Press band and allowance upwards.`] }),
    zip: (c: SkirtContext): StepText => ({ title: 'Sew in the zip', text: [`Lay the closed zip (${c.zip}) under the opening at centre back. The top stop sits just below the fold line of the waistband, the lower end at the notch.`, 'Pin so that both folded edges meet over the middle of the teeth.', 'Attach the zip foot. From the right side, sew 7 mm from the edge down one side, across the end and up the other.', 'Fold the waistband to the inside along the fold line. Tuck in the ends beside the zip, let the pressed edge cover the seam, and sew it down by hand or from the right side in the seam.'], tip: 'Open the zip halfway when you come near the slider, with the needle down.' }),
    bandButtons: (c: SkirtContext): StepText => ({ title: 'Sew on the waistband', text: [`Press one long edge of the waistband ${c.sa} to the wrong side.`, 'Pin the other long edge to the skirt, right sides together: middle to centre back, notches to the side seams. The allowance stands out beyond both front edges.', `Sew with ${c.sa} allowance.`, 'Fold the waistband right sides together at both ends and sew across level with the front edge. Trim the corners, turn the band and press.', 'Let the pressed edge cover the seam inside, and topstitch all round.'] }),
    ruffleSew: (c: SkirtContext): StepText => ({ title: 'Gather and sew on the ruffle', text: ['Sew the strips right sides together into a ring and press the seams open.', 'On the upper edge, sew two rows of the longest stitch, 4 and 8 mm from the edge. Mark quarters on ruffle and skirt.', 'Pull the lower threads until the ruffle is as long as the lower edge of the skirt. Pin right sides together, quarter to quarter, and spread the gathers.', `Sew with ${c.sa} allowance, the gathered side on top. Press the allowance upwards.`] }),
    slit: (c: SkirtContext): StepText => ({ title: c.slitAt === 'back' ? 'Finish the slit' : 'Finish the slits', text: ['Press the allowances beside the slit to the wrong side.', `Sew them down 1 cm from the edge, up one side, across above the slit and down the other. The slit is ${c.slit} long.`, 'Backstitch at the top of the slit. This is the point that takes the strain.'] }),
    skirtHem: (c: SkirtContext): StepText => ({ title: 'Hem the skirt', text: [
      ...(c.round ? ['Hang the skirt up for a day first. Parts of it are cut on the bias and drop. Then even out the hem, measured up from the floor.'] : []),
      ...(c.closing === 'buttons' ? ['Open out the folded front edges.'] : []),
      c.round && !c.knit ? `Turn up ${c.hem} in all: fold the raw edge in to half of it, then fold once more. Press and pin.` : `Turn up ${c.hem}, press and pin.`,
      c.knit ? 'Sew from the right side with a twin needle, or with a narrow zigzag. The hem has to stretch.' : 'Sew close to the inner edge, or sew the hem by hand with invisible stitches.',
      ...(c.closing === 'buttons' ? ['Fold the front edges back and sew them down at the hem.'] : []),
    ], tip: c.round ? 'A curved hem has a little too much fabric. Ease it in with a long stitch beside the edge, or use bias tape.' : undefined }),
    skirtButtons: (c: SkirtContext): StepText => ({ title: 'Buttonholes and buttons', text: [
      `The ${c.top} front lies on top, seen by the wearer. It gets the buttonholes: one across on the waistband${c.buttons > 1 ? `, ${c.buttons - 1} upright along the centre front` : ''}. They are ${c.buttonhole} long.`,
      ...(c.buttons > 1 ? [`The first one below the waistband sits ${c.firstButton} from the seam${c.buttons > 2 ? `, then one every ${c.buttonGap}` : ''}.`] : []),
      'Sew a test buttonhole on a scrap with interfacing first. Then cut the buttonholes open; a pin across the end stops you from cutting too far.', `Close the front, mark through the holes and sew the ${c.buttonSize} ${c.buttons === 1 ? 'button' : 'buttons'} to the other side.`] }),
    finish: (): StepText => ({ title: 'Done', text: ['Press the whole garment, trim the threads and put it on.', 'Note what you would change, for example "2 cm longer". Enter it here and the next pattern has it built in.'] }),
  },

  pdf: {
    made: (d: string) => `Made on ${d}`, page: (i: number, n: number) => `Page ${i} of ${n}`, sheet: (r: string) => `Sheet ${r}`,
    square: 'Test square: 10 × 10 cm', inch: '4 inches', assembly: 'How the pages go together', assemblyText: ['Print at 100 % or "actual size".', 'Measure the test square.', 'Cut off the left and top margin of each page along the frame.', 'Lay it on the margin of the next page so that the diamonds meet, and tape.'],
    blank: 'Empty pages are left out.', body: 'Body measurements (cm)', guideTitle: 'Sewing instructions',
  },

  catalogue: {
    title: 'What would you like to sew?', search: 'Search garments', jump: 'Categories', none: 'No garment with this name on the list.',
    intro: (n: number, c: number) => `${n} garments in ${c} categories. Tap one to start with its settings. You can change all of them afterwards.`, found: (n: number) => (n === 1 ? '1 garment found' : `${n} garments found`),
  },
}
export type Dict = typeof en
