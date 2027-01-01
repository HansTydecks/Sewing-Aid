import { isStyle } from './lingerie/draft'
import type { KitOptions } from './kit/options'
import { KIT } from './kit/presets'
import type { SkirtOptions } from './skirt/options'
import type { TshirtOptions } from './tshirt'

/** A garment with its base pattern and the settings it starts with. Lingerie shares the place of the knit top, but has its own pattern and measurements. */
export type Entry = { en: string; de: string; lingerie?: boolean } & ({ base: 'tshirt'; preset: Partial<TshirtOptions> } | { base: 'skirt'; preset: Partial<SkirtOptions> } | { base: 'kit'; preset: Partial<KitOptions> })
export interface Group { en: string; de: string; items: Entry[] }
export interface Category { en: string; de: string; groups: Group[] }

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

/** English | German. A line with # is a category, the lines below it are its groups. */
const SOURCE = `
# Tops and upper-body clothing|Oberteile
  T-shirts and knit tops|T-Shirts und Shirts: T-shirt|T-Shirt; Long-sleeved shirt|Langarmshirt; Polo shirt|Poloshirt; Henley shirt|Henley-Shirt; Turtleneck|Rollkragenpullover; Tank top|Tanktop; Crop top|Bauchfreies Top; Tunic|Tunika
  Shirts and blouses|Hemden und Blusen: Blouse|Bluse; Button-up shirt|Hemd; Dress shirt|Businesshemd; Flannel shirt|Flanellhemd; Peasant blouse|Bauernbluse; Wrap top|Wickeltop
  Strappy and strapless|Mit Trägern und trägerlos: Camisole|Trägerhemd; Halter top|Neckholder-Top; Tube top|Schlauchtop; Bandeau|Bandeau; Off-the-shoulder top|Schulterfreies Top
  Jumpers and cardigans|Pullover und Strickjacken: Pullover|Pullover; Sweatshirt|Sweatshirt; Hoodie|Kapuzenpullover; Cardigan|Strickjacke; Bolero|Bolero; Shrug|Schulterjäckchen
  Waistcoats and corsets|Westen und Korsetts: Waistcoat|Anzugweste; Vest|Weste; Bodice|Mieder; Bustier|Bustier; Corset|Korsett
# Trousers and shorts|Hosen und Shorts
  Everyday trousers|Alltagshosen: Jeans|Jeans; Chinos|Chinos; Cargo trousers|Cargohose; Corduroy trousers|Cordhose; Capri trousers|Caprihose
  Smart and wide|Elegant und weit: Dress trousers|Anzughose; Pleated trousers|Bundfaltenhose; Palazzo trousers|Palazzohose; Flared trousers|Schlaghose; Sailor trousers|Matrosenhose; Harem trousers|Haremshose; Culottes|Culotte; Breeches|Kniebundhose
  Soft and stretchy|Weich und dehnbar: Jogging trousers|Jogginghose; Sweatpants|Sweathose; Leggings|Leggings
  Shorts|Shorts: Bermuda shorts|Bermudashorts; Cargo shorts|Cargoshorts; Denim shorts|Jeansshorts; Running shorts|Laufshorts; Cycling shorts|Radlerhose; Boxer shorts|Boxershorts; Board shorts|Boardshorts
  With a bib|Mit Latz: Dungarees|Latzhose; Overalls|Arbeitslatzhose
# Skirts|Röcke
  By length|Nach Länge: Miniskirt|Minirock; Midi skirt|Midirock; Maxi skirt|Maxirock
  Straight and shaped|Gerade und geformt: Pencil skirt|Bleistiftrock; A-line skirt|A-Linien-Rock; Denim skirt|Jeansrock; Godet skirt|Godetrock; Mermaid skirt|Meerjungfrauenrock
  Circles and points|Teller und Zipfel: Circle skirt|Tellerrock; Half-circle skirt|Halber Tellerrock; Handkerchief skirt|Zipfelrock; Asymmetrical skirt|Asymmetrischer Rock
  Pleats, tiers and volume|Falten, Stufen und Volumen: Pleated skirt|Faltenrock; Kilt|Kilt; Tiered skirt|Stufenrock; Ruffled skirt|Volantrock; Bubble skirt|Ballonrock; Petticoat|Petticoat
  Wrapped|Gewickelt: Wrap skirt|Wickelrock; Sarong|Sarong
# Dresses|Kleider
  By length|Nach Länge: Mini dress|Minikleid; Midi dress|Midikleid; Maxi dress|Maxikleid
  Everyday dresses|Alltagskleider: Summer dress|Sommerkleid; Sundress|Strandkleid; Shirt dress|Hemdblusenkleid; Smock dress|Hängerkleid; Pinafore dress|Trägerkleid; Apron dress|Schürzenkleid; Sweater dress|Strickkleid; Babydoll dress|Babydoll-Kleid; Tiered dress|Stufenkleid
  Shaped dresses|Figurbetonte Kleider: Sheath dress|Etuikleid; Shift dress|Shiftkleid; Wrap dress|Wickelkleid; Princess-line dress|Prinzesskleid; Peplum dress|Schößchenkleid; Empire-waist dress|Empirekleid; Halter dress|Neckholder-Kleid; Strapless dress|Trägerloses Kleid; Slip dress|Slipkleid
  For celebrations|Festkleider: Cocktail dress|Cocktailkleid; Evening gown|Abendkleid; Ball gown|Ballkleid; Wedding dress|Brautkleid; Mermaid dress|Meerjungfrauenkleid; Corset dress|Korsettkleid
# Jackets, coats and outerwear|Jacken und Mäntel
  Tailored|Sakkos und Fräcke: Blazer|Blazer; Suit jacket|Sakko; Smoking jacket|Hausjacke; Tailcoat|Frack; Morning coat|Cutaway
  Casual jackets|Freizeitjacken: Denim jacket|Jeansjacke; Bomber jacket|Bomberjacke; Varsity jacket|Collegejacke; Harrington jacket|Harrington-Jacke; Field jacket|Feldjacke; Safari jacket|Safarijacke; Chore jacket|Arbeitsjacke; Kimono jacket|Kimonojacke; Reversible jacket|Wendejacke
  Warm|Warm: Fleece jacket|Fleecejacke; Quilted jacket|Steppjacke; Puffer jacket|Pufferjacke; Fabric gilet|Stoffgilet
  Rain and wind|Regen und Wind: Windbreaker|Windjacke; Anorak|Anorak; Raincoat|Regenmantel
  Coats|Mäntel: Trench coat|Trenchcoat; Overcoat|Wintermantel; Pea coat|Cabanjacke; Duffle coat|Dufflecoat; Parka|Parka; Duster coat|Staubmantel
  Capes|Umhänge: Cape|Cape; Cloak|Umhang; Poncho|Poncho
# One-piece garments|Einteiler
  For every day|Für jeden Tag: Jumpsuit|Jumpsuit; Playsuit|Kurzer Jumpsuit; Romper|Spieler; Onesie|Onesie
  Close-fitting|Eng anliegend: Catsuit|Catsuit; Bodysuit|Body; Unitard|Ganzkörperanzug; Leotard|Gymnastikanzug; Dance costume|Tanzkostüm
  Work and outdoors|Arbeit und draußen: Boiler suit|Blaumann; Coveralls|Overall; Utility jumpsuit|Utility-Jumpsuit; Flight suit|Fliegeroverall; Salopettes|Skilatzhose
# Underwear and lingerie|Unterwäsche und Dessous
  Pants|Slips und Shorts: Briefs|Slip; Panties|Damenslip; Thong|Tanga; G-string|String; Boyshorts|Panty; Boxer briefs|Retroshorts; Boxers|Webboxershorts; Underpants|Unterhose
  Bras|BHs: Bra|BH; Bralette|Bralette; Sports bra|Sport-BH; Bandeau bra|Bandeau-BH
  Undershirts and slips|Hemden und Unterröcke: Undershirt|Unterhemd; Chemise|Hemdchen; Full slip|Unterkleid; Half slip|Unterrock
  Warm and shaping|Warm und formend: Thermal underwear|Thermounterwäsche; Long johns|Lange Unterhose; Shapewear|Formwäsche; Corselet|Korselett
  Stockings and garters|Strümpfe und Halter: Fabric stockings|Stoffstrümpfe; Garter belt|Strumpfgürtel; Garters|Strumpfbänder
# Nightwear and loungewear|Nacht- und Hauskleidung
  Pyjamas and nightshirts|Schlafanzüge und Nachthemden: Pyjama top|Schlafanzugoberteil; Pyjama trousers|Schlafanzughose; Pyjama shorts|Kurze Schlafanzughose; Nightgown|Damennachthemd; Nightshirt|Nachthemd
  Dressing gowns|Morgenmäntel: Dressing gown|Morgenmantel; Bathrobe|Bademantel; Housecoat|Hauskittel; Bed jacket|Bettjäckchen
  At home|Zu Hause: Lounge trousers|Lounge-Hose; Lounge shorts|Lounge-Shorts; Fabric slippers|Stoffhausschuhe; Sleep mask|Schlafmaske; Sleeping cap|Schlafmütze
# Sportswear and swimwear|Sport- und Badekleidung
  Training|Training: Tracksuit|Trainingsanzug; Track jacket|Trainingsjacke; Track trousers|Trainingshose; Gym shirt|Sportshirt; Compression shirt|Kompressionsshirt; Compression shorts|Kompressionsshorts; Athletic leggings|Sportleggings; Yoga top|Yogatop; Yoga trousers|Yogahose
  Team and competition|Mannschaft und Wettkampf: Football jersey|Fußballtrikot; Basketball jersey|Basketballtrikot; Cycling jersey|Radtrikot; Tennis dress|Tenniskleid; Tennis skirt|Tennisrock; Gymnastics leotard|Turnanzug; Wrestling singlet|Ringertrikot; Martial arts uniform|Kampfsportanzug
  Swimming and beach|Schwimmen und Strand: One-piece swimsuit|Badeanzug; Bikini|Bikini; Tankini|Tankini; Burkini|Burkini; Swimming trunks|Badehose; Swim shorts|Badeshorts; Swim skirt|Baderock; Rash guard|UV-Shirt; Beach cover-up|Strandüberwurf
# Workwear and uniforms|Arbeitskleidung und Uniformen
  Aprons|Schürzen: Apron|Schürze; Bib apron|Latzschürze; Waist apron|Vorbinder; Carpenter's apron|Zimmermannsschürze; Gardening apron|Gartenschürze
  Medical|Medizin: Lab coat|Laborkittel; Doctor's coat|Arztkittel; Scrub top|Kasack; Scrub trousers|OP-Hose
  Kitchen and bakery|Küche und Backstube: Chef's jacket|Kochjacke; Chef's trousers|Kochhose; Chef's hat|Kochmütze; Baker's cap|Bäckermütze
  Workshop|Werkstatt: Mechanic's coveralls|Mechanikeroverall; Work trousers|Arbeitshose; Work shirt|Arbeitshemd; Work vest|Arbeitsweste; Painter's smock|Malerkittel
  Uniforms|Uniformen: School uniform|Schuluniform; Sailor uniform|Matrosenuniform; Military-style uniform|Uniform im Militärstil; Housekeeping uniform|Hauswirtschaftsuniform
  Gowns and robes|Talare und Roben: Academic gown|Talar; Graduation cap|Doktorhut; Choir robe|Chorrobe; Judge's robe|Richterrobe; Clerical robe|Geistliches Gewand
# Historical and traditional garments|Historische und traditionelle Kleidung
  Antiquity|Antike: Chiton|Chiton; Peplos|Peplos; Toga|Toga; Roman tunic|Römische Tunika
  Middle Ages and Renaissance|Mittelalter und Renaissance: Medieval tunic|Mittelalterliche Tunika; Medieval gown|Mittelalterliches Kleid; Surcoat|Surkot; Tabard|Tabard; Gambeson|Gambeson; Houppelande|Houppelande; Doublet|Wams; Jerkin|Lederwams; Renaissance gown|Renaissancekleid
  Regency to Edwardian|Von Regency bis Edward VII.: Regency dress|Regency-Kleid; Victorian blouse|Viktorianische Bluse; Victorian dress|Viktorianisches Kleid; Edwardian walking skirt|Edwardianischer Rock; Frock coat|Gehrock; Poet shirt|Dichterhemd; Pirate-style shirt|Piratenhemd
  Historical undergarments|Historisches Darunter: Historical chemise|Historisches Unterkleid; Historical corset|Historisches Korsett; Stays|Schnürbrust; Crinoline|Krinoline; Bustle|Tournüre
  East and Southeast Asia|Ost- und Südostasien: Kimono|Kimono; Yukata|Yukata; Hanbok|Hanbok; Hanfu|Hanfu; Cheongsam|Cheongsam; Áo dài|Áo dài
  South Asia|Südasien: Kurta|Kurta; Kurti|Kurti; Sari blouse|Saribluse; Salwar|Salwar; Lehenga|Lehenga; Dhoti|Dhoti
  Middle East and Africa|Naher Osten und Afrika: Kaftan|Kaftan; Djellaba|Djellaba; Abaya|Abaya; Thobe|Thawb; Dashiki|Dashiki; Boubou|Boubou
  Alps|Alpenraum: Dirndl|Dirndl; Trachten vest|Trachtenweste
# Headwear|Kopfbedeckungen
  Caps|Mützen: Baseball cap|Baseballkappe; Flat cap|Schiebermütze; Newsboy cap|Ballonmütze; Beret|Baskenmütze; Fleece beanie|Fleecemütze; Balaclava|Sturmhaube
  Hats and bonnets|Hüte und Hauben: Bucket hat|Fischerhut; Sun hat|Sonnenhut; Bonnet|Haube; Fascinator|Fascinator; Fabric crown|Stoffkrone
  Scarves, hoods and veils|Tücher, Kapuzen und Schleier: Headscarf|Kopftuch; Bandana|Bandana; Kerchief|Nickituch; Fabric turban|Stoffturban; Hood|Kapuze; Hijab|Hidschab; Khimar|Khimar; Niqab|Niqab; Veil|Schleier
  Practical|Praktisch: Shower cap|Duschhaube; Surgical cap|OP-Haube; Sleeping bonnet|Schlafhaube
# Neckwear and shoulder garments|Für Hals und Schultern
  Scarves and wraps|Schals und Tücher: Scarf|Schal; Infinity scarf|Loop-Schal; Shawl|Schultertuch; Stole|Stola; Neck warmer|Halswärmer; Neck gaiter|Schlauchschal
  Ties|Krawatten und Fliegen: Necktie|Krawatte; Bow tie|Fliege; Cravat|Krawattentuch; Ascot|Ascot
  Collars|Kragen: Detachable collar|Abnehmbarer Kragen; Ruffled collar|Rüschenkragen; Sailor collar|Matrosenkragen
  For the shoulders|Für die Schultern: Mantle|Schultermantel; Capelet|Capelet; Shoulder wrap|Schulterwärmer
# Handwear and footwear|Für Hände und Füße
  Gloves|Handschuhe: Fabric gloves|Stoffhandschuhe; Fingerless gloves|Fingerlose Handschuhe; Opera gloves|Abendhandschuhe; Fabric gauntlets|Stulpenhandschuhe; Mittens|Fäustlinge; Fleece mittens|Fleecefäustlinge
  Warmers and bands|Stulpen und Bänder: Arm warmers|Armstulpen; Wristbands|Schweißbänder; Leg warmers|Beinstulpen; Fabric gaiters|Gamaschen
  Socks|Socken: Fabric socks|Stoffsocken; Fleece socks|Fleecesocken; Boot liners|Stiefelsocken
  Shoes|Schuhe: House slippers|Hausschuhe; Moccasin-style fabric slippers|Mokassin-Hausschuhe; Soft ballet shoes|Ballettschläppchen; Baby booties|Babyschühchen
# Baby and children's clothing|Baby- und Kinderkleidung
  Baby clothes|Babykleidung: Baby bodysuit|Babybody; Baby romper|Babystrampler; Baby sleepsuit|Babyschlafanzug; Baby trousers|Babyhose; Baby dress|Babykleid; Baby cardigan|Babyjäckchen; Christening gown|Taufkleid; Baby sleeping bag|Babyschlafsack
  Small things|Kleinteile: Baby bonnet|Babyhaube; Baby mittens|Babyfäustlinge; Bib|Lätzchen; Bandana bib|Dreieckstuch
  Nappies|Windeln: Cloth nappy|Stoffwindel; Nappy cover|Windelüberhose; Training pants|Trainingshöschen
  For children|Für Kinder: Children's overalls|Kinderoverall; Children's dungarees|Kinderlatzhose; Children's pinafore|Kinderträgerkleid; Children's smock|Kindermalkittel; Children's play cape|Kinderumhang
# Clothing accessories|Accessoires
  Around the body|Um den Körper: Fabric belt|Stoffgürtel; Obi|Obi; Sash|Schärpe; Cummerbund|Kummerbund; Suspenders|Hosenträger; Fabric harness|Stoffharness
  For the hair|Für die Haare: Scrunchie|Haargummi; Headband|Stirnband; Hair bow|Haarschleife; Hair ribbon|Haarband
  Small things|Kleinigkeiten: Pocket square|Einstecktuch; Handkerchief|Taschentuch; Fabric bracelet|Stoffarmband; Fabric brooch|Stoffbrosche; Fabric face mask|Stoffmaske
  To attach|Zum Anbringen: Detachable cuffs|Abnehmbare Manschetten; Removable pockets|Abnehmbare Taschen; Decorative shoulder pads|Zierschulterpolster; Fabric epaulettes|Stoffepauletten
# Costume and fantasy clothing|Kostüme und Fantasy
  Magic and fairy tales|Magie und Märchen: Wizard robe|Zauberrobe; Witch dress|Hexenkleid; Fairy dress|Feenkleid; Fantasy cloak|Fantasy-Umhang; Hooded robe|Kapuzenrobe; Ceremonial robe|Zeremoniengewand; Priestess gown|Priesterinnenkleid
  Knights and royal court|Ritter und Königshof: Knight's tabard|Ritter-Waffenrock; Padded armour|Gepolsterte Rüstung; Royal mantle|Königsmantel; Jester costume|Narrenkostüm
  Gothic and steampunk|Gothic und Steampunk: Gothic dress|Gothic-Kleid; Gothic corset|Gothic-Korsett; Vampire cape|Vampirumhang; Steampunk waistcoat|Steampunk-Weste
  Stage and heroes|Bühne und Helden: Superhero cape|Superheldenumhang; Cosplay uniform|Cosplay-Uniform; Sci-fi jumpsuit|Sci-Fi-Overall; Ballet tutu|Ballett-Tutu; Theatrical bodysuit|Theaterbody; Fabric mascot costume|Maskottchenkostüm; Carnival costume|Karnevalskostüm
`

const two = (s: string) => { const [en, de] = s.split('|').map((x) => x.trim()); return { en, de } }
const entry = (x: string): Entry => {
  const n = two(x)
  if (isStyle(n.en)) return { ...n, lingerie: true, base: 'tshirt', preset: { garment: n.en } }
  if (PRESETS[n.en]) return { ...n, base: 'tshirt', preset: { ...STYLE, ...PRESETS[n.en], garment: n.en } }
  if (SKIRTS[n.en]) return { ...n, base: 'skirt', preset: { ...SKIRT_STYLE, ...SKIRTS[n.en], garment: n.en } }
  if (KIT[n.en]) return { ...n, base: 'kit', preset: { ...KIT[n.en], garment: n.en } }
  throw new Error(`No pattern for ${n.en}`)
}
export const CATALOGUE: Category[] = SOURCE.trim().split('# ').slice(1).map((c) => {
  const [head, ...groups] = c.trim().split('\n')
  return { ...two(head), groups: groups.map((g) => { const i = g.indexOf(':'); return { ...two(g.slice(0, i)), items: g.slice(i + 1).split(';').map(entry) } }) }
})
export const itemsOf = (c: Category): Entry[] => c.groups.flatMap((g) => g.items)
/** Every garment, in the order of the catalogue. */
export const GARMENTS: Entry[] = CATALOGUE.flatMap(itemsOf)

const READY = new Map(GARMENTS.map((i) => [i.en, i]))
/** The catalogue entry behind the current settings. */
export const isReady = (garment: string, base: Entry['base']) => READY.get(garment)?.base === base
export const entryOf = (garment: string): Entry => READY.get(garment) ?? READY.get('T-shirt')!

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-\s]/g, '')
/** Finds garments by either language, whatever the page is set to. */
export const search = (q: string): Category[] => {
  const k = fold(q), hit = (x: { en: string; de: string }) => fold(x.en).includes(k) || fold(x.de).includes(k)
  if (!k) return CATALOGUE
  return CATALOGUE.map((c) => hit(c) ? c : { ...c, groups: c.groups.map((g) => hit(g) ? g : { ...g, items: g.items.filter(hit) }).filter((g) => g.items.length) }).filter((c) => c.groups.length)
}
