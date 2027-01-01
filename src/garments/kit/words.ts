import type { KitOptions, Say } from './options'

type Names<K extends keyof KitOptions> = Record<KitOptions[K] & string, Say>
/** What the settings are called on screen. */
export const NAMES = {
  cut: { darts: ['Shaped with darts', 'Mit Abnähern'], straight: ['Shaped at the sides', 'Seiten tailliert'], square: ['Straight cut from rectangles', 'Gerade aus Rechtecken'] } satisfies Names<'cut'>,
  front: { plain: ['Closed', 'Geschlossen'], placket: ['Short placket', 'Kurze Knopfleiste'], buttons: ['Buttons', 'Knöpfe'], double: ['Double-breasted', 'Zweireihig'], zip: ['Zip', 'Reißverschluss'], wrap: ['Wrapped', 'Gewickelt'], open: ['Open', 'Offen'], lace: ['Laced', 'Geschnürt'] } satisfies Names<'front'>,
  back: { plain: ['Closed', 'Geschlossen'], zip: ['Zip', 'Reißverschluss'], lace: ['Laced', 'Geschnürt'], buttons: ['Buttons', 'Knöpfe'] } satisfies Names<'back'>,
  neck: { round: ['Round', 'Rund'], v: ['V-neck', 'V-Ausschnitt'], square: ['Square', 'Eckig'], boat: ['Boat neck', 'U-Boot'] } satisfies Names<'neck'>,
  collar: { none: ['No collar', 'Kein Kragen'], band: ['Band', 'Blende'], stand: ['Stand-up', 'Stehkragen'], shirt: ['Shirt collar', 'Hemdkragen'], flat: ['Flat, round', 'Bubikragen'], sailor: ['Sailor', 'Matrosenkragen'], lapel: ['Lapels', 'Revers'], shawl: ['Shawl', 'Schalkragen'], hood: ['Hood', 'Kapuze'], ruffle: ['Ruffle', 'Rüsche'] } satisfies Names<'collar'>,
  sleeve: { none: ['None', 'Keine'], set: ['Set in', 'Eingesetzt'], puff: ['Puff', 'Puffärmel'], bishop: ['Bishop', 'Bischofsärmel'], bell: ['Bell', 'Trompetenärmel'], square: ['Straight', 'Gerade'], bag: ['Kimono', 'Kimonoärmel'] } satisfies Names<'sleeve'>,
  cuff: { hem: ['Turned hem', 'Saum'], rib: ['Ribbing', 'Bündchen'], band: ['Cuff', 'Manschette'], elastic: ['Elastic', 'Gummizug'] } satisfies Names<'cuff'>,
  hem: { hem: ['Turned hem', 'Saum'], rib: ['Ribbing', 'Bündchen'], band: ['Band', 'Bund'], elastic: ['Elastic', 'Gummizug'] } satisfies Names<'hem'>,
  legEnd: { hem: ['Turned hem', 'Saum'], rib: ['Ribbing', 'Bündchen'], band: ['Band', 'Bund'], elastic: ['Elastic', 'Gummizug'], turnup: ['Turn-up', 'Aufschlag'] } satisfies Names<'legEnd'>,
  belt: { none: ['None', 'Keiner'], tie: ['Tie belt', 'Bindegürtel'], buckle: ['Buckle belt', 'Schnallengürtel'], obi: ['Obi', 'Obi'], sash: ['Sash', 'Schärpe'] } satisfies Names<'belt'>,
  skirt: { straight: ['Straight', 'Gerade'], aline: ['A-line', 'A-Linie'], gather: ['Gathered', 'Gekräuselt'], half: ['Half circle', 'Halber Teller'], circle: ['Full circle', 'Ganzer Teller'], tiers: ['Tiers', 'Stufen'], pleats: ['Pleats', 'Falten'], gores: ['Gores', 'Bahnen'], godets: ['Godets', 'Godets'], mermaid: ['Mermaid', 'Meerjungfrau'], bubble: ['Bubble', 'Ballon'], wrap: ['Wrap', 'Wickelrock'], kilt: ['Kilt', 'Kilt'] } satisfies Names<'skirt'>,
  waistEnd: { elastic: ['Elastic', 'Gummibund'], drawstring: ['Elastic and cord', 'Gummi und Kordel'], fly: ['Fly with zip', 'Hosenschlitz'], zip: ['Concealed zip', 'Nahtreißverschluss'], flap: ['Buttoned flap', 'Knopflatz'], tie: ['Cord', 'Bindeband'] } satisfies Names<'waistEnd'>,
  top: { none: ['None', 'Keine'], strapless: ['Strapless', 'Trägerlos'], straps: ['Thin straps', 'Schmale Träger'], tank: ['Wide straps', 'Breite Träger'], halter: ['Halter', 'Neckholder'], high: ['High neck', 'Hochgeschlossen'], offShoulder: ['Off the shoulder', 'Schulterfrei'], bustStraps: ['Shaped, with straps', 'Geformt, mit Trägern'] } satisfies Names<'top'>,
}

export const POCKETS: Record<string, Say> = {
  chest: ['One chest pocket', 'Eine Brusttasche'], chest2: ['Two chest pockets', 'Zwei Brusttaschen'], flap: ['Flaps on them', 'Klappen darauf'], hip: ['Patch pockets', 'Aufgesetzte Taschen'], hipflap: ['Patch pockets with flaps', 'Taschen mit Klappe'],
  welt: ['Welt pockets', 'Paspeltaschen'], seam: ['In the side seam', 'In der Seitennaht'], kangaroo: ['Kangaroo pocket', 'Kängurutasche'],
  slant: ['Slanted front', 'Schräge Eingriffe'], scoop: ['Curved front', 'Runde Eingriffe'], side: ['In the side seam', 'In der Seitennaht'], back: ['Back pockets', 'Gesäßtaschen'], cargo: ['Cargo pockets', 'Cargotaschen'], patch: ['Patch pockets', 'Aufgesetzte Taschen'],
}
export const TRIMS: Record<string, Say> = {
  epaulettes: ['Epaulettes', 'Schulterklappen'], braid: ['Braid', 'Borte'], embroidery: ['Embroidery', 'Stickerei'], bow: ['Bow', 'Schleife'], necktie: ['Neck scarf', 'Halstuch'], curved: ['Curved hem', 'Runder Saum'], tails: ['Tails', 'Frackschöße'], cutaway: ['Slanted front', 'Abgeschrägte Vorderkante'], cord: ['Cord in the hood', 'Kordel in der Kapuze'], deepHood: ['Deep hood', 'Tiefe Kapuze'],
  toggles: ['Toggles', 'Knebel'], frogs: ['Frog fasteners', 'Posamentenverschlüsse'], peplum: ['Peplum', 'Schößchen'], dirndlApron: ['Apron', 'Schürze'],
  creases: ['Pressed creases', 'Bügelfalten'], stripe: ['Side stripes', 'Seitenstreifen'], knees: ['Knee patches', 'Knieverstärkung'], panels: ['Seam lines', 'Teilungsnähte'], skirt: ['Short skirt', 'Röckchen'], fur: ['Edge trim', 'Kantenbesatz'], armslits: ['Arm slits', 'Armschlitze'], hoops: ['Hoops', 'Reifen'],
}

export const W = {
  kind: ['Shape', 'Form'], ease: ['Extra width at the chest', 'Mehrweite an der Brust'], easeHint: ['Compared with the body. Negative values stretch the fabric.', 'Verglichen mit dem Körper. Negative Werte dehnen den Stoff.'],
  waistFit: ['Follows the waist', 'Folgt der Taille'], length: ['Length', 'Länge'], lengthHint: ['From the waist (0 %) to the floor (100 %); negative ends above the waist', 'Von der Taille (0 %) bis zum Boden (100 %); negativ endet über der Taille'], neckLength: ['From the neck (0 %) to the floor (100 %)', 'Vom Hals (0 %) bis zum Boden (100 %)'], waistLength: ['From the waist (0 %) to the floor (100 %)', 'Von der Taille (0 %) bis zum Boden (100 %)'],
  flare: ['Extra width at the hem', 'Mehrweite am Saum'], slit: ['Side slits', 'Seitenschlitze'], cut: ['Cut', 'Schnittform'], yoke: ['Back yoke', 'Rückenpasse'], lining: ['Lining', 'Futter'], yes: ['With', 'Mit'], no: ['Without', 'Ohne'],
  neckGroup: ['Neckline and collar', 'Ausschnitt und Kragen'], neck: ['Neckline', 'Ausschnitt'], neckDrop: ['Neckline deeper by', 'Ausschnitt tiefer um'], neckWide: ['Neckline wider by', 'Ausschnitt weiter um'], collar: ['Collar', 'Kragen'], collarH: ['Collar height', 'Kragenhöhe'], strap: ['Shoulder width', 'Trägerbreite'],
  openGroup: ['Opening and buttons', 'Verschluss und Knöpfe'], front: ['Front', 'Vorne'], back: ['Back', 'Hinten'], placketLen: ['Opening length', 'Länge der Öffnung'],
  sleeveGroup: ['Sleeves', 'Ärmel'], sleeve: ['Sleeves', 'Ärmel'], sleeveLen: ['Sleeve length', 'Ärmellänge'], sleeveLenHint: ['100 % ends at the wrist', '100 % endet am Handgelenk'], sleeveWide: ['Extra width', 'Mehrweite'], cuff: ['Sleeve ends', 'Ärmelabschluss'], cuffH: ['Cuff height', 'Höhe des Abschlusses'],
  hem: ['Lower edge', 'Unterkante'], hemH: ['Height of the band', 'Höhe des Abschlusses'], belt: ['Belt', 'Gürtel'],
  skirtGroup: ['Skirt', 'Rock'], skirt: ['Skirt shape', 'Rockform'], skirtLen: ['Skirt length', 'Rocklänge'], full: ['Gathering', 'Kräuselweite'], skirtFlare: ['Hem wider by', 'Saum weiter um'], parts: ['Number of parts', 'Anzahl der Teile'], seamUp: ['Seam above the waist by', 'Naht über der Taille um'],
  legGroup: ['Legs', 'Beine'], legLen: ['Leg length', 'Beinlänge'], legLenHint: ['From the crotch (0 %) to the floor (100 %)', 'Vom Schritt (0 %) bis zum Boden (100 %)'], hipEase: ['Extra width at the hips', 'Mehrweite an der Hüfte'], kneeEase: ['Extra width at the knee', 'Mehrweite am Knie'], hemEase: ['Extra width at the leg end', 'Mehrweite am Beinende'], riseAdj: ['Waist higher or lower by', 'Bund höher oder tiefer um'], pleats: ['Front pleats', 'Bundfalten'], legEnd: ['Leg ends', 'Beinabschluss'], legEndH: ['Height of the leg end', 'Höhe des Abschlusses'],
  waistGroup: ['Waist', 'Bund'], waistEnd: ['Closes with', 'Verschluss'], bandH: ['Waistband height', 'Bundhöhe'],
  pockets: ['Pockets', 'Taschen'], trims: ['Details', 'Details'], extraGroup: ['Pockets and details', 'Taschen und Details'],
  top: ['Upper edge', 'Oberkante'], legHigh: ['Leg opening higher by', 'Beinausschnitt höher um'], backLow: ['Back lower by', 'Rücken tiefer um'], tight: ['Width', 'Weite'], lowMore: ['Longer by', 'Länger um'],
  reduce: ['Narrows the waist by', 'Verengt die Taille um'], laceGap: ['Gap under the lacing', 'Lücke unter der Schnürung'], up: ['Height above the waist', 'Höhe über der Taille'], down: ['Below the waist', 'Unter der Taille'], point: ['Point at the front', 'Spitze vorn'], boning: ['Panels per half', 'Teile pro Hälfte'],
  sweep: ['Share of a full circle', 'Anteil am ganzen Kreis'], apronWide: ['Reaches round the hips by', 'Reicht um die Hüfte zu'], clothWide: ['Width compared with the hips', 'Breite im Verhältnis zur Hüfte'],
  sizeGroup: ['Size', 'Größe'], child: ['Height of the child', 'Körpergröße des Kindes'], childHint: ['This garment is drafted from a children’s size chart, not from the chosen person.', 'Dieses Teil wird nach einer Kindergrößentabelle gezeichnet, nicht nach der gewählten Person.'],
  fabric: ['Fabric', 'Stoff'], stretch: ['Stretch across the fabric', 'Dehnbarkeit quer zum Stoff'], own: ['of the body', 'des Körpers'],
  trimColour: ['Collar, bands and details', 'Kragen, Blenden und Details'],
} satisfies Record<string, Say>
