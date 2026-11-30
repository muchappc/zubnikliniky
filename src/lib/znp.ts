// Služba „Zubař na pojišťovnu“ (dříve zubarnapojistovnu.cz): žádost pojišťovně o zajištění zubaře za 199 Kč.
export const ZNP_PRICE_CZK = 199;
export const ZNP_PATH = '/zubar-na-pojistovnu';

export const ZNP_INSURERS = [
  { value: 'VZP', code: '111', label: 'VZP – Všeobecná zdravotní pojišťovna (111)', email: 'info@vzp.cz' },
  { value: 'VOZP', code: '201', label: 'VoZP – Vojenská zdravotní pojišťovna (201)', email: 'info@vozp.cz' },
  { value: 'ČPZP', code: '205', label: 'ČPZP – Česká průmyslová zdravotní pojišťovna (205)', email: 'info@cpzp.cz' },
  { value: 'OZP', code: '207', label: 'OZP – Oborová zdravotní pojišťovna (207)', email: 'info@ozp.cz' },
  { value: 'ZPŠ', code: '209', label: 'ZPŠ – Zaměstnanecká pojišťovna Škoda (209)', email: 'info@zpskoda.cz' },
  { value: 'ZPMV', code: '211', label: 'ZPMV – Zdravotní pojišťovna ministerstva vnitra (211)', email: 'info@zpmvcr.cz' },
  { value: 'RBP', code: '213', label: 'RBP – Revírní bratrská pokladna (213)', email: 'info@rbp-zp.cz' },
] as const;

// Tolerantní vyhledání (staré záznamy mají „VoZP“, kód pojišťovny atd.).
export function znpInsurer(v: unknown) {
  const s = String(v ?? '').trim().toUpperCase();
  return ZNP_INSURERS.find((i) => i.value.toUpperCase() === s || i.code === s) ?? null;
}

export const ZNP_GUARANTEE = 'Pokud vám zdravotní pojišťovna do 21 dnů od odeslání řádně vyplněné žádosti neposkytne kontakt na zubního lékaře, vrátím vám poplatek za službu. Garance se nevztahuje na situace, kdy žádost nelze zpracovat kvůli neúplným či nesprávným údajům.';
