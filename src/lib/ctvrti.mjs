// Čtvrti Prahy a městské části Brna pro stránky /mesto/praha/<ctvrt> a /mesto/brno/<cast>.
//
// Brno: NRPZS u brněnských ordinací část města neuvádí, městskou část určuji podle PSČ
// (brněnská PSČ odpovídají městským částem dost přesně) – stejně jako u Ostravy.
//
// Praha: NRPZS uvádí jen obvod („Praha 4“), lidé ale hledají podle čtvrtí („zubař Chodov“).
// Pražská PSČ jsou na to moc hrubá (140 00 = Nusle, Michle, Krč, Podolí…), proto čtvrť určuji
// podle polohy: nejbližší „středový bod“ čtvrti (protáhlé čtvrti jich mají víc), ale jen mezi
// čtvrtěmi, které do PSČ ordinace spadají. Je to přibližné – na hranicích čtvrtí se může lišit,
// stránky to uvádějí.

export const BRNO_PARTS_BY_ZIP = {
  '60200': 'Brno-střed', '60300': 'Brno-střed', '63900': 'Brno-střed',
  '61200': 'Královo Pole', '61300': 'Brno-sever', '61400': 'Brno-sever', '63800': 'Brno-sever',
  '61500': 'Židenice', '61600': 'Žabovřesky', '61700': 'Brno-jih', '61900': 'Brno-jih',
  '61800': 'Černovice', '62000': 'Tuřany', '62100': 'Řečkovice a Mokrá Hora', '62300': 'Kohoutovice',
  '62400': 'Komín', '62500': 'Bohunice a Starý Lískovec', '62700': 'Slatina', '62800': 'Líšeň',
  '63400': 'Nový Lískovec', '63500': 'Bystrc', '63600': 'Brno-Vinohrady', '63700': 'Jundrov',
  '64100': 'Žebětín', '64200': 'Bosonohy',
};

export const BRNO_LOCATIVE = {
  'Brno-střed': 'v městské části Brno-střed', 'Brno-sever': 'v městské části Brno-sever', 'Brno-jih': 'v městské části Brno-jih',
  'Královo Pole': 'v Králově Poli', 'Židenice': 'v Židenicích', 'Žabovřesky': 'v Žabovřeskách', 'Černovice': 'v Černovicích',
  'Tuřany': 'v Tuřanech', 'Řečkovice a Mokrá Hora': 'v Řečkovicích a Mokré Hoře', 'Kohoutovice': 'v Kohoutovicích', 'Komín': 'v Komíně',
  'Bohunice a Starý Lískovec': 'v Bohunicích a Starém Lískovci', 'Slatina': 've Slatině', 'Líšeň': 'v Líšni', 'Nový Lískovec': 'v Novém Lískovci',
  'Bystrc': 'v Bystrci', 'Brno-Vinohrady': 'v Brně-Vinohradech', 'Jundrov': 'v Jundrově', 'Žebětín': 'v Žebětíně', 'Bosonohy': 'v Bosonohách',
};

// [název, 6. pád, obvod (pro drobečkovou navigaci), PSČ, středové body [lat, lng]…]
const P = [
  ['Staré Město', 'na Starém Městě', 'Praha 1', ['11000', '11800', '11101'], [50.0870, 14.4185], [50.0900, 14.4180]],
  ['Nové Město', 'na Novém Městě', 'Praha 2', ['11000', '12000', '12800'], [50.0895, 14.4330], [50.0815, 14.4250], [50.0745, 14.4200], [50.0700, 14.4230]],
  ['Malá Strana', 'na Malé Straně', 'Praha 1', ['11800', '11000', '15000'], [50.0870, 14.4040]],
  ['Hradčany', 'na Hradčanech', 'Praha 1', ['11800', '16000', '16900'], [50.0900, 14.3950]],
  ['Vinohrady', 'na Vinohradech', 'Praha 2', ['12000', '13000', '10100', '11000'], [50.0770, 14.4390], [50.0745, 14.4520], [50.0770, 14.4600]],
  ['Vyšehrad', 'na Vyšehradě', 'Praha 2', ['12800', '14000'], [50.0650, 14.4180]],
  ['Nusle', 'v Nuslích', 'Praha 4', ['14000', '12000', '12800'], [50.0640, 14.4320], [50.0600, 14.4460]],
  ['Žižkov', 'na Žižkově', 'Praha 3', ['13000', '11000'], [50.0855, 14.4500], [50.0830, 14.4650], [50.0870, 14.4780]],
  ['Vršovice', 've Vršovicích', 'Praha 10', ['10100', '10000', '12000', '14000'], [50.0700, 14.4570], [50.0660, 14.4700]],
  ['Strašnice', 've Strašnicích', 'Praha 10', ['10000', '13000', '10200'], [50.0740, 14.4880], [50.0690, 14.5050]],
  ['Malešice', 'v Malešicích', 'Praha 10', ['10800', '13000', '10000'], [50.0830, 14.5050]],
  ['Záběhlice', 'v Záběhlicích', 'Praha 10', ['10600', '14100', '10000', '10200'], [50.0510, 14.4800], [50.0570, 14.4980]],
  ['Michle', 'v Michli', 'Praha 4', ['14000', '14100', '10100'], [50.0530, 14.4540], [50.0590, 14.4600]],
  ['Krč', 'v Krči', 'Praha 4', ['14000', '14200', '14100'], [50.0390, 14.4460], [50.0310, 14.4390]],
  ['Podolí', 'v Podolí', 'Praha 4', ['14700', '14000'], [50.0500, 14.4170]],
  ['Braník', 'v Braníku', 'Praha 4', ['14700', '14000'], [50.0350, 14.4130]],
  ['Hodkovičky', 'v Hodkovičkách', 'Praha 4', ['14700'], [50.0220, 14.4170]],
  ['Lhotka', 'v Lhotce', 'Praha 4', ['14200'], [50.0190, 14.4360]],
  ['Kamýk', 'na Kamýku', 'Praha 12', ['14300', '14200'], [50.0110, 14.4290]],
  ['Modřany', 'v Modřanech', 'Praha 12', ['14300', '14200'], [50.0050, 14.4100], [49.9900, 14.4050]],
  ['Libuš', 'v Libuši', 'Praha 12', ['14200', '14800'], [50.0070, 14.4560]],
  ['Kunratice', 'v Kunraticích', 'Praha 4', ['14800', '14200'], [50.0130, 14.4800]],
  ['Chodov', 'na Chodově', 'Praha 11', ['14800', '14900', '14100'], [50.0310, 14.4900], [50.0390, 14.5010]],
  ['Háje', 'v Hájích', 'Praha 11', ['14900'], [50.0300, 14.5220]],
  ['Hostivař', 'v Hostivaři', 'Praha 15', ['10200', '10900', '10000'], [50.0520, 14.5300]],
  ['Petrovice', 'v Petrovicích', 'Praha 15', ['10900', '10200'], [50.0370, 14.5600]],
  ['Horní Měcholupy', 'v Horních Měcholupech', 'Praha 15', ['10900', '10200', '10700'], [50.0520, 14.5560]],
  ['Uhříněves', 'v Uhříněvsi', 'Praha 22', ['10400', '10300'], [50.0310, 14.6000]],
  ['Kolovraty', 'v Kolovratech', 'Praha 22', ['10300'], [49.9970, 14.6250]],
  ['Smíchov', 'na Smíchově', 'Praha 5', ['15000', '15200'], [50.0770, 14.4050], [50.0680, 14.4040], [50.0590, 14.4080]],
  ['Košíře', 'v Košířích', 'Praha 5', ['15000'], [50.0690, 14.3780]],
  ['Motol', 'v Motole', 'Praha 5', ['15000', '15006'], [50.0730, 14.3450]],
  ['Radlice', 'v Radlicích', 'Praha 5', ['15000', '15800'], [50.0570, 14.3900]],
  ['Jinonice', 'v Jinonicích', 'Praha 5', ['15000', '15800', '15500'], [50.0530, 14.3700]],
  ['Barrandov a Hlubočepy', 'na Barrandově a v Hlubočepích', 'Praha 5', ['15200', '15000', '15500'], [50.0340, 14.3940], [50.0430, 14.3990]],
  ['Slivenec', 've Slivenci', 'Praha 5', ['15400', '15200'], [50.0200, 14.3560]],
  ['Stodůlky', 've Stodůlkách', 'Praha 13', ['15500', '15800', '15300'], [50.0480, 14.3280], [50.0410, 14.3090], [50.0500, 14.3450]],
  ['Zličín', 'na Zličíně', 'Praha 17', ['15521', '15500', '16300'], [50.0550, 14.2920]],
  ['Řepy', 'v Řepích', 'Praha 17', ['16300', '15500'], [50.0680, 14.3050]],
  ['Radotín', 'v Radotíně', 'Praha 16', ['15300', '15200'], [49.9850, 14.3600]],
  ['Zbraslav', 'na Zbraslavi', 'Praha 16', ['15600', '15300'], [49.9750, 14.3920]],
  ['Dejvice', 'v Dejvicích', 'Praha 6', ['16000', '16200', '16400'], [50.1000, 14.3930], [50.1060, 14.3860]],
  ['Bubeneč', 'v Bubenči', 'Praha 6', ['16000', '17000'], [50.1020, 14.4060], [50.1090, 14.4060]],
  ['Střešovice', 've Střešovicích', 'Praha 6', ['16200', '16000', '16900'], [50.0920, 14.3780]],
  ['Břevnov', 'v Břevnově', 'Praha 6', ['16900', '16200', '16000'], [50.0830, 14.3600], [50.0880, 14.3700]],
  ['Veleslavín', 've Veleslavíně', 'Praha 6', ['16200', '16000'], [50.0960, 14.3490]],
  ['Vokovice', 've Vokovicích', 'Praha 6', ['16000', '16200'], [50.0980, 14.3640]],
  ['Liboc', 'v Liboci', 'Praha 6', ['16100', '16200'], [50.0880, 14.3330]],
  ['Ruzyně', 'v Ruzyni', 'Praha 6', ['16100', '16300'], [50.0830, 14.3070]],
  ['Nebušice', 'v Nebušicích', 'Praha 6', ['16400'], [50.1070, 14.3270]],
  ['Suchdol', 'v Suchdole', 'Praha 6', ['16500', '16400'], [50.1360, 14.3780]],
  ['Holešovice', 'v Holešovicích', 'Praha 7', ['17000', '17100'], [50.1030, 14.4400], [50.1010, 14.4270]],
  ['Karlín', 'v Karlíně', 'Praha 8', ['18600', '18000', '11000'], [50.0930, 14.4490]],
  ['Libeň', 'v Libni', 'Praha 8', ['18000', '19000', '18200'], [50.1040, 14.4700], [50.1110, 14.4770]],
  ['Kobylisy', 'v Kobylisích', 'Praha 8', ['18200', '18000'], [50.1240, 14.4550]],
  ['Bohnice', 'v Bohnicích', 'Praha 8', ['18100', '18200'], [50.1340, 14.4150]],
  ['Čimice', 'v Čimicích', 'Praha 8', ['18100'], [50.1410, 14.4300]],
  ['Ďáblice', 'v Ďáblicích', 'Praha 8', ['18200', '18400'], [50.1420, 14.4800]],
  ['Střížkov', 've Střížkově', 'Praha 9', ['19000', '18200'], [50.1260, 14.4880]],
  ['Prosek', 'na Proseku', 'Praha 9', ['19000'], [50.1190, 14.5000]],
  ['Vysočany', 've Vysočanech', 'Praha 9', ['19000', '19800'], [50.1070, 14.4980], [50.1110, 14.5150]],
  ['Hloubětín', 'v Hloubětíně', 'Praha 9', ['19800', '19000'], [50.1070, 14.5330]],
  ['Kyje', 'v Kyjích', 'Praha 14', ['19800'], [50.0970, 14.5490]],
  ['Černý Most', 'na Černém Mostě', 'Praha 14', ['19800', '19300'], [50.1060, 14.5790]],
  ['Letňany', 'v Letňanech', 'Praha 18', ['19900', '19000'], [50.1340, 14.5170]],
  ['Kbely', 've Kbelích', 'Praha 19', ['19700', '19600', '19900'], [50.1350, 14.5470]],
  ['Čakovice', 'v Čakovicích', 'Praha 18', ['19600', '19900'], [50.1510, 14.5200]],
  ['Satalice', 'v Satalicích', 'Praha 19', ['19015', '19700'], [50.1240, 14.5700]],
  ['Horní Počernice', 'v Horních Počernicích', 'Praha 20', ['19300', '19017'], [50.1120, 14.6100]],
  ['Běchovice', 'v Běchovicích', 'Praha 21', ['19011'], [50.0800, 14.6150]],
  ['Újezd nad Lesy', 'v Újezdě nad Lesy', 'Praha 21', ['19016', '19014'], [50.0790, 14.6630]],
  ['Klánovice', 'v Klánovicích', 'Praha 21', ['19014'], [50.0900, 14.6670]],
];

export const PRAHA_CTVRTI = P.map(([name, loc, obvod, zips, ...seeds]) => ({ name, loc, obvod, zips, seeds }));

const dist2 = (lat1, lng1, lat2, lng2) => {
  const dy = lat1 - lat2, dx = (lng1 - lng2) * Math.cos((lat1 * Math.PI) / 180);
  return dx * dx + dy * dy;
};
const byZip = new Map();
for (const q of PRAHA_CTVRTI) for (const z of q.zips) byZip.set(z, [...(byZip.get(z) ?? []), q]);

// Nejbližší čtvrť k poloze; kandidáti podle PSČ, když PSČ neznám, tak všechny čtvrti.
export function prahaCtvrt(lat, lng, zip) {
  if (lat == null || lng == null) return null;
  const cands = byZip.get(String(zip || '').replace(/\s/g, '')) ?? PRAHA_CTVRTI;
  let best = null, bestD = Infinity;
  for (const q of cands) for (const [a, b] of q.seeds) {
    const d = dist2(lat, lng, a, b);
    if (d < bestD) { bestD = d; best = q; }
  }
  // Pojistka proti chybné poloze: dál než ~3 km od nejbližšího bodu čtvrti → nepřiřazovat.
  return bestD < 0.027 ** 2 ? best : null;
}

// Sousední čtvrti pro odkazy (podle vzdálenosti prvních středových bodů).
export function nearestCtvrti(name, n = 8) {
  const q = PRAHA_CTVRTI.find((x) => x.name === name);
  if (!q) return [];
  const [a, b] = q.seeds[0];
  return PRAHA_CTVRTI.filter((x) => x !== q)
    .map((x) => ({ x, d: Math.min(...x.seeds.map(([c, d]) => dist2(a, b, c, d))) }))
    .sort((u, v) => u.d - v.d).slice(0, n).map((u) => u.x.name);
}
