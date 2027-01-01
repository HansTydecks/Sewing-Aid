import { isStyle } from './lingerie/draft'
import type { KitOptions } from './kit/options'
import { KIT } from './kit/presets'
import type { SkirtOptions } from './skirt/options'
import type { TshirtOptions } from './tshirt'

/** Ready to sew when it has a base pattern and the settings it starts with. Lingerie shares the place of the knit top, but has its own pattern and measurements. */
export type Entry = { en: string; de: string; lingerie?: boolean } & ({ base?: undefined; preset?: undefined } | { base: 'tshirt'; preset: Partial<TshirtOptions> } | { base: 'skirt'; preset: Partial<SkirtOptions> } | { base: 'kit'; preset: Partial<KitOptions> })
export interface Category { en: string; de: string; items: Entry[] }

/** What a garment is made of. Personal settings such as allowances, buttons and fabric width are left alone. */
const STYLE = {
  cloth: 'jersey', stretch: 30, fit: 'regular', chestEase: null, waistShape: 0.4, lengthTo: 'hip', lengthAdj: 0, flare: 0, hemStyle: 'hem', hemRib: 60,
  sleeve: 'short', sleeveAdj: 0, cuffStyle: 'hem', cuffRib: 60, strap: 45, armholeAdj: 0,
  neckline: 'crew', neckDepthAdj: 0, neckWidthAdj: 0, bandWidth: 20, bandCloth: 'rib', collar: false, placket: false,
} satisfies Partial<TshirtOptions>

type Style = Partial<TshirtOptions>
const SWEAT: Style = { cloth: 'sweat', stretch: 20, waistShape: 0, sleeve: 'long', hemStyle: 'rib', cuffStyle: 'rib', bandWidth: 25 }
const TANK: Style = { sleeve: 'none', neckline: 'scoop', bandWidth: 15 }
const PRESETS: Record<string, Style> = {
  'T-shirt': {},
  'Long-sleeved shirt': { sleeve: 'long' },
  'Polo shirt': { collar: true, placket: true },
  'Henley shirt': { placket: true, sleeve: 'long' },
  'Tank top': TANK,
  'Crop top': { fit: 'close', lengthTo: 'crop' },
  Tunic: { lengthTo: 'thigh', lengthAdj: -30, flare: 180, sleeve: 'threeQuarter', neckline: 'scoop', bandCloth: 'self', bandWidth: 15 },
  Sweatshirt: { ...SWEAT, fit: 'loose' },
  Pullover: { ...SWEAT, neckline: 'v' },
  Turtleneck: { fit: 'close', sleeve: 'long', neckline: 'roll', bandWidth: 55, bandCloth: 'self', stretch: 45 },
  'Summer dress': { ...TANK, lengthTo: 'knee', flare: 400, waistShape: 1, strap: 50 },
  'Mini dress': { lengthTo: 'thigh', waistShape: 1, flare: 60, neckline: 'scoop' },
  'Midi dress': { lengthTo: 'calf', flare: 450, waistShape: 1, neckline: 'v' },
  'Maxi dress': { ...TANK, lengthTo: 'ankle', flare: 700, waistShape: 1 },
  'Sweater dress': { cloth: 'sweat', stretch: 25, lengthTo: 'thigh', lengthAdj: 60, flare: 40, sleeve: 'long', cuffStyle: 'rib', neckline: 'high', bandWidth: 50, waistShape: 0.4 },
  Undershirt: { ...TANK, fit: 'close', bandWidth: 12, strap: 35, lengthAdj: 30 },
  'Pyjama top': { fit: 'loose', waistShape: 0, sleeve: 'long', cuffStyle: 'rib', placket: true },
  Nightgown: { fit: 'loose', lengthTo: 'calf', flare: 350, sleeve: 'threeQuarter', neckline: 'scoop', bandCloth: 'self', waistShape: 0 },
  Nightshirt: { fit: 'loose', lengthTo: 'knee', lengthAdj: -60, flare: 120, sleeve: 'long', placket: true, waistShape: 0 },
  'Gym shirt': { stretch: 40 },
  'Yoga top': { ...TANK, fit: 'close', strap: 40, stretch: 50, bandCloth: 'self' },
  'Compression shirt': { fit: 'close', sleeve: 'long', waistShape: 1, stretch: 60, bandCloth: 'self', bandWidth: 15 },
  'Tennis dress': { ...TANK, neckline: 'v', lengthTo: 'thigh', lengthAdj: -40, flare: 240, waistShape: 1, stretch: 40 },
  'Football jersey': { fit: 'loose', waistShape: 0, neckline: 'v', stretch: 25 },
  'Basketball jersey': { fit: 'loose', waistShape: 0, sleeve: 'none', neckline: 'v', strap: 75, stretch: 25, lengthAdj: 30 },
  'Rash guard': { fit: 'close', sleeve: 'long', neckline: 'high', bandWidth: 30, bandCloth: 'self', stretch: 60, waistShape: 0.7 },
  'Beach cover-up': { fit: 'loose', lengthTo: 'thigh', flare: 200, sleeve: 'elbow', neckline: 'v', waistShape: 0, bandCloth: 'self' },
}

/** The same for skirts. */
const SKIRT_STYLE = {
  cloth: 'cotton', stretch: 2, shape: 'aline', closing: 'elastic', fit: 'regular', hipEase: null, lengthTo: 'knee', lengthAdj: 0, flare: 0,
  shorter: 0, ruffle: 0, tiers: 3, fullness: 50, slit: 0, bandHeight: 35,
} satisfies Partial<SkirtOptions>
const KNIT: Partial<SkirtOptions> = { cloth: 'jersey', stretch: 50 }, FLOW: Partial<SkirtOptions> = { cloth: 'viscose', stretch: 3 }
const SKIRTS: Record<string, Partial<SkirtOptions>> = {
  Miniskirt: { shape: 'straight', closing: 'zip', lengthTo: 'mini' },
  'Midi skirt': { ...KNIT, lengthTo: 'midi', flare: 400 },
  'Maxi skirt': { ...KNIT, lengthTo: 'ankle', flare: 700 },
  'Pencil skirt': { shape: 'straight', closing: 'zip', fit: 'close', flare: -60, slit: 200 },
  'A-line skirt': { closing: 'zip', flare: 260 },
  'Circle skirt': { ...FLOW, shape: 'circle' },
  'Half-circle skirt': { ...FLOW, shape: 'half', lengthTo: 'midi' },
  'Tiered skirt': { ...FLOW, shape: 'tiers', lengthTo: 'midi' },
  'Ruffled skirt': { ...KNIT, flare: 100, ruffle: 180 },
  'Denim skirt': { cloth: 'denim', closing: 'buttons', flare: 200, bandHeight: 40, buttonSize: 20, buttonCount: 6, buttonGap: null },
  'Asymmetrical skirt': { ...KNIT, shape: 'half', lengthTo: 'midi', shorter: 250 },
  'Handkerchief skirt': { ...FLOW, shape: 'square' },
  Petticoat: { shape: 'tiers', tiers: 2, fullness: 80, bandHeight: 25 },
  'Half slip': { ...KNIT, shape: 'straight', lengthAdj: -60, bandHeight: 20 },
  'Tennis skirt': { ...KNIT, shape: 'half', lengthTo: 'mini', lengthAdj: -20, bandHeight: 40 },
  'Swim skirt': { ...KNIT, stretch: 70, lengthTo: 'mini', lengthAdj: -40, flare: 160, bandHeight: 30 },
}

/** English | German, one category per line. */
const SOURCE = `
Tops and upper-body clothing|Oberteile: T-shirt|T-Shirt; Long-sleeved shirt|Langarmshirt; Polo shirt|Poloshirt; Tank top|Tanktop; Crop top|Bauchfreies Top; Tube top|Schlauchtop; Halter top|Neckholder-Top; Camisole|Trägerhemd; Blouse|Bluse; Button-up shirt|Hemd; Dress shirt|Businesshemd; Flannel shirt|Flanellhemd; Tunic|Tunika; Peasant blouse|Bauernbluse; Wrap top|Wickeltop; Off-the-shoulder top|Schulterfreies Top; Sweatshirt|Sweatshirt; Hoodie|Kapuzenpullover; Pullover|Pullover; Cardigan|Strickjacke; Turtleneck|Rollkragenpullover; Henley shirt|Henley-Shirt; Corset|Korsett; Bustier|Bustier; Bodice|Mieder; Waistcoat|Anzugweste; Vest|Weste; Bolero|Bolero; Shrug|Schulterjäckchen; Bandeau|Bandeau
Trousers and shorts|Hosen und Shorts: Jeans|Jeans; Chinos|Chinos; Cargo trousers|Cargohose; Dress trousers|Anzughose; Palazzo trousers|Palazzohose; Harem trousers|Haremshose; Jogging trousers|Jogginghose; Sweatpants|Sweathose; Leggings|Leggings; Flared trousers|Schlaghose; Pleated trousers|Bundfaltenhose; Corduroy trousers|Cordhose; Capri trousers|Caprihose; Culottes|Culotte; Bermuda shorts|Bermudashorts; Cargo shorts|Cargoshorts; Denim shorts|Jeansshorts; Cycling shorts|Radlerhose; Running shorts|Laufshorts; Boxer shorts|Boxershorts; Board shorts|Boardshorts; Sailor trousers|Matrosenhose; Dungarees|Latzhose; Overalls|Arbeitslatzhose; Breeches|Kniebundhose
Skirts|Röcke: Miniskirt|Minirock; Midi skirt|Midirock; Maxi skirt|Maxirock; Pencil skirt|Bleistiftrock; A-line skirt|A-Linien-Rock; Circle skirt|Tellerrock; Half-circle skirt|Halber Tellerrock; Pleated skirt|Faltenrock; Wrap skirt|Wickelrock; Tiered skirt|Stufenrock; Ruffled skirt|Volantrock; Denim skirt|Jeansrock; Bubble skirt|Ballonrock; Asymmetrical skirt|Asymmetrischer Rock; Godet skirt|Godetrock; Handkerchief skirt|Zipfelrock; Mermaid skirt|Meerjungfrauenrock; Kilt|Kilt; Petticoat|Petticoat; Sarong|Sarong
Dresses|Kleider: Summer dress|Sommerkleid; Sundress|Strandkleid; Shirt dress|Hemdblusenkleid; Wrap dress|Wickelkleid; Cocktail dress|Cocktailkleid; Evening gown|Abendkleid; Ball gown|Ballkleid; Wedding dress|Brautkleid; Slip dress|Slipkleid; Shift dress|Shiftkleid; Sheath dress|Etuikleid; Smock dress|Hängerkleid; Pinafore dress|Trägerkleid; Babydoll dress|Babydoll-Kleid; Maxi dress|Maxikleid; Mini dress|Minikleid; Midi dress|Midikleid; Empire-waist dress|Empirekleid; Halter dress|Neckholder-Kleid; Strapless dress|Trägerloses Kleid; Sweater dress|Strickkleid; Peplum dress|Schößchenkleid; Mermaid dress|Meerjungfrauenkleid; Apron dress|Schürzenkleid; Princess-line dress|Prinzesskleid; Tiered dress|Stufenkleid; Corset dress|Korsettkleid
Jackets, coats and outerwear|Jacken und Mäntel: Blazer|Blazer; Suit jacket|Sakko; Denim jacket|Jeansjacke; Bomber jacket|Bomberjacke; Varsity jacket|Collegejacke; Harrington jacket|Harrington-Jacke; Field jacket|Feldjacke; Safari jacket|Safarijacke; Quilted jacket|Steppjacke; Fleece jacket|Fleecejacke; Windbreaker|Windjacke; Raincoat|Regenmantel; Trench coat|Trenchcoat; Overcoat|Wintermantel; Pea coat|Cabanjacke; Duffle coat|Dufflecoat; Parka|Parka; Anorak|Anorak; Cape|Cape; Cloak|Umhang; Poncho|Poncho; Duster coat|Staubmantel; Kimono jacket|Kimonojacke; Tailcoat|Frack; Morning coat|Cutaway; Puffer jacket|Pufferjacke; Chore jacket|Arbeitsjacke; Smoking jacket|Hausjacke; Reversible jacket|Wendejacke; Fabric gilet|Stoffgilet
One-piece garments|Einteiler: Jumpsuit|Jumpsuit; Playsuit|Kurzer Jumpsuit; Romper|Spieler; Catsuit|Catsuit; Bodysuit|Body; Unitard|Ganzkörperanzug; Leotard|Gymnastikanzug; Boiler suit|Blaumann; Coveralls|Overall; Onesie|Onesie; Dance costume|Tanzkostüm; Flight suit|Fliegeroverall; Utility jumpsuit|Utility-Jumpsuit; Salopettes|Skilatzhose
Underwear and lingerie|Unterwäsche und Dessous: Briefs|Slip; Boxer briefs|Retroshorts; Boxers|Webboxershorts; Panties|Damenslip; Thong|Tanga; G-string|String; Boyshorts|Panty; Bra|BH; Bralette|Bralette; Sports bra|Sport-BH; Bandeau bra|Bandeau-BH; Undershirt|Unterhemd; Underpants|Unterhose; Full slip|Unterkleid; Half slip|Unterrock; Chemise|Hemdchen; Garter belt|Strumpfgürtel; Corselet|Korselett; Shapewear|Formwäsche; Thermal underwear|Thermounterwäsche; Long johns|Lange Unterhose; Fabric stockings|Stoffstrümpfe; Garters|Strumpfbänder
Nightwear and loungewear|Nacht- und Hauskleidung: Pyjama top|Schlafanzugoberteil; Pyjama trousers|Schlafanzughose; Pyjama shorts|Kurze Schlafanzughose; Nightgown|Damennachthemd; Nightshirt|Nachthemd; Dressing gown|Morgenmantel; Bathrobe|Bademantel; Housecoat|Hauskittel; Lounge trousers|Lounge-Hose; Lounge shorts|Lounge-Shorts; Sleep mask|Schlafmaske; Sleeping cap|Schlafmütze; Bed jacket|Bettjäckchen; Fabric slippers|Stoffhausschuhe
Sportswear and swimwear|Sport- und Badekleidung: Tracksuit|Trainingsanzug; Track jacket|Trainingsjacke; Track trousers|Trainingshose; Gym shirt|Sportshirt; Yoga trousers|Yogahose; Yoga top|Yogatop; Compression shirt|Kompressionsshirt; Compression shorts|Kompressionsshorts; Athletic leggings|Sportleggings; Tennis skirt|Tennisrock; Tennis dress|Tenniskleid; Football jersey|Fußballtrikot; Basketball jersey|Basketballtrikot; Cycling jersey|Radtrikot; Wrestling singlet|Ringertrikot; Gymnastics leotard|Turnanzug; Swimming trunks|Badehose; Swim shorts|Badeshorts; One-piece swimsuit|Badeanzug; Bikini|Bikini; Tankini|Tankini; Burkini|Burkini; Rash guard|UV-Shirt; Swim skirt|Baderock; Beach cover-up|Strandüberwurf; Martial arts uniform|Kampfsportanzug
Workwear and uniforms|Arbeitskleidung und Uniformen: Apron|Schürze; Bib apron|Latzschürze; Waist apron|Vorbinder; Lab coat|Laborkittel; Doctor's coat|Arztkittel; Scrub top|Kasack; Scrub trousers|OP-Hose; Chef's jacket|Kochjacke; Chef's trousers|Kochhose; Chef's hat|Kochmütze; Baker's cap|Bäckermütze; Mechanic's coveralls|Mechanikeroverall; Work trousers|Arbeitshose; Work shirt|Arbeitshemd; Work vest|Arbeitsweste; Painter's smock|Malerkittel; Carpenter's apron|Zimmermannsschürze; Gardening apron|Gartenschürze; School uniform|Schuluniform; Sailor uniform|Matrosenuniform; Military-style uniform|Uniform im Militärstil; Academic gown|Talar; Choir robe|Chorrobe; Judge's robe|Richterrobe; Clerical robe|Geistliches Gewand; Graduation cap|Doktorhut; Housekeeping uniform|Hauswirtschaftsuniform
Historical and traditional garments|Historische und traditionelle Kleidung: Chiton|Chiton; Peplos|Peplos; Toga|Toga; Roman tunic|Römische Tunika; Medieval tunic|Mittelalterliche Tunika; Medieval gown|Mittelalterliches Kleid; Surcoat|Surkot; Tabard|Tabard; Gambeson|Gambeson; Doublet|Wams; Jerkin|Lederwams; Houppelande|Houppelande; Renaissance gown|Renaissancekleid; Victorian blouse|Viktorianische Bluse; Victorian dress|Viktorianisches Kleid; Regency dress|Regency-Kleid; Edwardian walking skirt|Edwardianischer Rock; Historical corset|Historisches Korsett; Stays|Schnürbrust; Crinoline|Krinoline; Bustle|Tournüre; Historical chemise|Historisches Unterkleid; Frock coat|Gehrock; Poet shirt|Dichterhemd; Pirate-style shirt|Piratenhemd; Kimono|Kimono; Yukata|Yukata; Hanbok|Hanbok; Hanfu|Hanfu; Cheongsam|Cheongsam; Áo dài|Áo dài; Kurta|Kurta; Kurti|Kurti; Sari blouse|Saribluse; Salwar|Salwar; Lehenga|Lehenga; Dhoti|Dhoti; Kaftan|Kaftan; Djellaba|Djellaba; Abaya|Abaya; Thobe|Thawb; Dashiki|Dashiki; Boubou|Boubou; Dirndl|Dirndl; Trachten vest|Trachtenweste
Headwear|Kopfbedeckungen: Baseball cap|Baseballkappe; Flat cap|Schiebermütze; Newsboy cap|Ballonmütze; Bucket hat|Fischerhut; Sun hat|Sonnenhut; Bonnet|Haube; Beret|Baskenmütze; Fleece beanie|Fleecemütze; Fabric turban|Stoffturban; Headscarf|Kopftuch; Bandana|Bandana; Kerchief|Nickituch; Balaclava|Sturmhaube; Hood|Kapuze; Hijab|Hidschab; Khimar|Khimar; Niqab|Niqab; Veil|Schleier; Fascinator|Fascinator; Shower cap|Duschhaube; Surgical cap|OP-Haube; Sleeping bonnet|Schlafhaube; Fabric crown|Stoffkrone
Neckwear and shoulder garments|Für Hals und Schultern: Scarf|Schal; Infinity scarf|Loop-Schal; Shawl|Schultertuch; Stole|Stola; Neck warmer|Halswärmer; Neck gaiter|Schlauchschal; Necktie|Krawatte; Bow tie|Fliege; Cravat|Krawattentuch; Ascot|Ascot; Detachable collar|Abnehmbarer Kragen; Ruffled collar|Rüschenkragen; Sailor collar|Matrosenkragen; Mantle|Schultermantel; Capelet|Capelet; Shoulder wrap|Schulterwärmer
Handwear and footwear|Für Hände und Füße: Fabric gloves|Stoffhandschuhe; Fingerless gloves|Fingerlose Handschuhe; Mittens|Fäustlinge; Fleece mittens|Fleecefäustlinge; Opera gloves|Abendhandschuhe; Arm warmers|Armstulpen; Wristbands|Schweißbänder; Fabric gauntlets|Stulpenhandschuhe; Fabric socks|Stoffsocken; Fleece socks|Fleecesocken; Leg warmers|Beinstulpen; Boot liners|Stiefelsocken; Fabric gaiters|Gamaschen; House slippers|Hausschuhe; Moccasin-style fabric slippers|Mokassin-Hausschuhe; Soft ballet shoes|Ballettschläppchen; Baby booties|Babyschühchen
Baby and children's clothing|Baby- und Kinderkleidung: Baby bodysuit|Babybody; Baby romper|Babystrampler; Baby sleepsuit|Babyschlafanzug; Baby trousers|Babyhose; Baby dress|Babykleid; Baby cardigan|Babyjäckchen; Baby bonnet|Babyhaube; Baby mittens|Babyfäustlinge; Bib|Lätzchen; Bandana bib|Dreieckstuch; Cloth nappy|Stoffwindel; Nappy cover|Windelüberhose; Training pants|Trainingshöschen; Children's overalls|Kinderoverall; Children's dungarees|Kinderlatzhose; Children's pinafore|Kinderträgerkleid; Children's smock|Kindermalkittel; Children's play cape|Kinderumhang; Baby sleeping bag|Babyschlafsack; Christening gown|Taufkleid
Clothing accessories|Accessoires: Fabric belt|Stoffgürtel; Obi|Obi; Sash|Schärpe; Cummerbund|Kummerbund; Suspenders|Hosenträger; Fabric bracelet|Stoffarmband; Scrunchie|Haargummi; Headband|Stirnband; Hair bow|Haarschleife; Hair ribbon|Haarband; Pocket square|Einstecktuch; Handkerchief|Taschentuch; Fabric brooch|Stoffbrosche; Detachable cuffs|Abnehmbare Manschetten; Decorative shoulder pads|Zierschulterpolster; Removable pockets|Abnehmbare Taschen; Fabric harness|Stoffharness; Fabric epaulettes|Stoffepauletten; Fabric face mask|Stoffmaske
Costume and fantasy clothing|Kostüme und Fantasy: Wizard robe|Zauberrobe; Witch dress|Hexenkleid; Fantasy cloak|Fantasy-Umhang; Hooded robe|Kapuzenrobe; Knight's tabard|Ritter-Waffenrock; Padded armour|Gepolsterte Rüstung; Jester costume|Narrenkostüm; Royal mantle|Königsmantel; Ceremonial robe|Zeremoniengewand; Priestess gown|Priesterinnenkleid; Steampunk waistcoat|Steampunk-Weste; Gothic dress|Gothic-Kleid; Gothic corset|Gothic-Korsett; Vampire cape|Vampirumhang; Superhero cape|Superheldenumhang; Fairy dress|Feenkleid; Ballet tutu|Ballett-Tutu; Theatrical bodysuit|Theaterbody; Cosplay uniform|Cosplay-Uniform; Sci-fi jumpsuit|Sci-Fi-Overall; Fabric mascot costume|Maskottchenkostüm; Carnival costume|Karnevalskostüm`

const two = (s: string) => { const [en, de] = s.split('|').map((x) => x.trim()); return { en, de } }
export const CATALOGUE: Category[] = SOURCE.trim().split('\n').map((l) => {
  const i = l.indexOf(':')
  return { ...two(l.slice(0, i)), items: l.slice(i + 1).split(';').map((x): Entry => {
    const n = two(x)
    if (isStyle(n.en)) return { ...n, lingerie: true, base: 'tshirt', preset: { garment: n.en } }
    if (PRESETS[n.en]) return { ...n, base: 'tshirt', preset: { ...STYLE, ...PRESETS[n.en], garment: n.en } }
    // Keep unfinished construction kit presets out of the published catalogue.
    if (import.meta.env.VITE_PREVIEW_KIT === 'true' && KIT[n.en]) return { ...n, base: 'kit', preset: { ...KIT[n.en], garment: n.en } }
    return SKIRTS[n.en] ? { ...n, base: 'skirt', preset: { ...SKIRT_STYLE, ...SKIRTS[n.en], garment: n.en } } : n
  }) }
})

const READY = new Map(CATALOGUE.flatMap((c) => c.items).filter((i) => i.preset).map((i) => [i.en, i]))
/** The catalogue entry behind the current settings. */
export const isReady = (garment: string, base: Entry['base']) => READY.get(garment)?.base === base
export const entryOf = (garment: string): Entry => READY.get(garment) ?? READY.get('T-shirt')!

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-\s]/g, '')
/** Finds garments by either language, whatever the page is set to. */
export const search = (q: string): Category[] => {
  const k = fold(q)
  return CATALOGUE.map((c) => ({ ...c, items: !k || fold(c.en).includes(k) || fold(c.de).includes(k) ? c.items : c.items.filter((i) => fold(i.en).includes(k) || fold(i.de).includes(k)) })).filter((c) => c.items.length)
}
