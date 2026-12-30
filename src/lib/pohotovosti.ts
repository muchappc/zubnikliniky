// Zubní pohotovosti (LPS zubní) podle krajů – ručně přepsáno ze seznamů zdravotních pojišťoven.
// Od 1. 1. 2026 je organizují pojišťovny; seznamy se mění, proto u každého kraje datum ověření a zdroje.
// Při aktualizaci: projít https://pohotovosti.vzp.cz/seznam-pohotovosti/?queryTyp=3 (detail každého pracoviště)
// a seznam OZP pro kraj, změnit `checked`.

export interface Pohotovost {
  name: string; // název pracoviště, jak ho uvádí pojišťovna
  city: string;
  okres: string;
  address: string;
  phones: string[];
  weekdays?: string; // Po–Pá, pokud je otevřeno
  weekend: string; // So, Ne, svátky
  note?: string;
  source: string; // URL detailu u pojišťovny
}

export interface KrajPohotovosti {
  kraj: string; // přesný název jako v KRAJE
  checked: string; // ISO datum ověření
  sources: { title: string; url: string }[];
  items: Pohotovost[];
  // Okresy bez stálého pracoviště v seznamu pojišťoven → kam nejblíž
  missing?: { okres: string; nearest: string }[];
}

export const POHOTOVOSTI: KrajPohotovosti[] = [
  {
    kraj: 'Moravskoslezský kraj',
    checked: '2026-12-30',
    sources: [
      { title: 'VZP – vyhledávání pohotovostí (stomatologické)', url: 'https://pohotovosti.vzp.cz/seznam-pohotovosti/?queryTyp=3' },
      { title: 'OZP – Zubní LPS Moravskoslezský kraj (PDF)', url: 'https://benefity.ozp.cz/web/files-c/1607/Zubni_LPS_Moravskoslezsky_kraj.pdf' },
    ],
    items: [
      {
        name: 'AJNA dental clinic',
        city: 'Ostrava',
        okres: 'Ostrava-město',
        address: 'Závodní 2885/86g, 703 00 Ostrava-Vítkovice',
        phones: ['771 153 858'],
        weekdays: '18:00–23:00',
        weekend: '7:00–22:00',
        note: 'Jediná zubní pohotovost v kraji, která slouží i ve všední dny večer.',
        source: 'https://pohotovosti.vzp.cz/seznam-pohotovosti/91111681_1',
      },
      {
        name: 'Moravskoslezská nemocnice Havířov',
        city: 'Havířov',
        okres: 'Karviná',
        address: 'Dělnická 1132/24, 736 01 Havířov',
        phones: ['596 491 623'],
        weekend: '8:00–13:00',
        source: 'https://pohotovosti.vzp.cz/seznam-pohotovosti/87044803_1',
      },
      {
        name: 'Moravskoslezská nemocnice Karviná-Ráj',
        city: 'Karviná',
        okres: 'Karviná',
        address: 'Vydmuchov 399/5, 734 12 Karviná-Ráj',
        phones: ['596 383 484'],
        weekend: '8:00–13:00',
        source: 'https://pohotovosti.vzp.cz/seznam-pohotovosti/87014719_1',
      },
      {
        name: 'Moravskoslezská nemocnice Třinec',
        city: 'Třinec',
        okres: 'Frýdek-Místek',
        address: 'Kaštanová 268, 739 61 Třinec',
        phones: ['558 309 909'],
        weekend: '8:00–13:00',
        source: 'https://pohotovosti.vzp.cz/seznam-pohotovosti/86102310_1',
      },
      {
        name: 'Zubní chirurgie s.r.o.',
        city: 'Opava',
        okres: 'Opava',
        address: 'Olomoucká 470/86, 746 01 Opava',
        phones: ['553 766 380'],
        weekend: '8:00–12:00',
        note: 'Seznam OZP uvádí telefon 553 766 384 a dobu do 13:00 – před cestou raději zavolejte.',
        source: 'https://pohotovosti.vzp.cz/seznam-pohotovosti/90620010_1',
      },
      {
        name: 'Zubní pohotovost Bruntál (Moravskoslezská nemocnice Krnov)',
        city: 'Bruntál',
        okres: 'Bruntál',
        address: 'Okružní 1781/20, 792 01 Bruntál',
        phones: ['730 570 651', '730 570 652'],
        weekend: '8:00–12:00',
        note: 'Pracoviště je v Bruntálu, ne v Krnově.',
        source: 'https://pohotovosti.vzp.cz/seznam-pohotovosti/85695008_1',
      },
    ],
    missing: [
      { okres: 'Frýdek-Místek (mimo Třinec)', nearest: 'Ostrava nebo Třinec' },
      { okres: 'Nový Jičín', nearest: 'Ostrava' },
    ],
  },
];

export const POHOTOVOSTI_BY_KRAJ: Record<string, KrajPohotovosti> = Object.fromEntries(POHOTOVOSTI.map((p) => [p.kraj, p]));

// Zmínka akutních potíží v textu poptávky (stejný výraz používá i klient ve formuláři).
export const PAIN_RE = /(bol[ií]|bolest|akutn|ur[gč]ent|pohotovost|ot[eé]k|oteklá|zl[aá]man|ulomen|ulomil|vypadl|vyražen|úraz|uraz|zán[eě]t|krvác)/i;
