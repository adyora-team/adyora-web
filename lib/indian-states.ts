export const INDIAN_STATES: readonly string[] = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

export const INDIAN_UNION_TERRITORIES: readonly string[] = [
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const;

export const ALL_INDIAN_STATES_AND_UTS: readonly string[] = [
  ...INDIAN_STATES,
  ...INDIAN_UNION_TERRITORIES,
];

const STATE_ALIAS_MAP: Record<string, string> = {
  // Abbreviations
  ap: 'Andhra Pradesh',
  ar: 'Arunachal Pradesh',
  as: 'Assam',
  br: 'Bihar',
  cg: 'Chhattisgarh',
  ct: 'Chhattisgarh',
  ga: 'Goa',
  gj: 'Gujarat',
  hr: 'Haryana',
  hp: 'Himachal Pradesh',
  jh: 'Jharkhand',
  ka: 'Karnataka',
  kl: 'Kerala',
  mp: 'Madhya Pradesh',
  mh: 'Maharashtra',
  mn: 'Manipur',
  ml: 'Meghalaya',
  mz: 'Mizoram',
  nl: 'Nagaland',
  od: 'Odisha',
  or: 'Odisha',
  pb: 'Punjab',
  rj: 'Rajasthan',
  sk: 'Sikkim',
  tn: 'Tamil Nadu',
  ts: 'Telangana',
  tg: 'Telangana',
  tr: 'Tripura',
  up: 'Uttar Pradesh',
  uk: 'Uttarakhand',
  ut: 'Uttarakhand',
  wb: 'West Bengal',
  an: 'Andaman and Nicobar Islands',
  ch: 'Chandigarh',
  dn: 'Dadra and Nagar Haveli and Daman and Diu',
  dd: 'Dadra and Nagar Haveli and Daman and Diu',
  dnhdd: 'Dadra and Nagar Haveli and Daman and Diu',
  dl: 'Delhi',
  jk: 'Jammu and Kashmir',
  la: 'Ladakh',
  ld: 'Lakshadweep',
  py: 'Puducherry',

  // Common legacy / alternate spellings
  orissa: 'Odisha',
  pondicherry: 'Puducherry',
  uttaranchal: 'Uttarakhand',
  'new delhi': 'Delhi',
  'nct of delhi': 'Delhi',
  'delhi ncr': 'Delhi',
  tamilnadu: 'Tamil Nadu',
  'jammu & kashmir': 'Jammu and Kashmir',
  'andaman & nicobar': 'Andaman and Nicobar Islands',
  'andaman & nicobar islands': 'Andaman and Nicobar Islands',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra & nagar haveli and daman & diu':
    'Dadra and Nagar Haveli and Daman and Diu',
  maharastra: 'Maharashtra',
  chattisgarh: 'Chhattisgarh',
  telengana: 'Telangana',
  westbengal: 'West Bengal',
  uttarpradesh: 'Uttar Pradesh',
  madhyapradesh: 'Madhya Pradesh',
  andhrapradesh: 'Andhra Pradesh',
  himachalpradesh: 'Himachal Pradesh',
  arunachalpradesh: 'Arunachal Pradesh',
};

const CANONICAL_LOWER_MAP: Record<string, string> = Object.fromEntries(
  ALL_INDIAN_STATES_AND_UTS.map((state) => [state.toLowerCase(), state])
);

/**
 * Normalizes a free-text or abbreviated Indian state/UT name to its official canonical name.
 * Returns empty string if no match is found.
 */
export function normalizeIndianState(rawState: string | null | undefined): string {
  if (!rawState) return '';
  const cleaned = rawState
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\./g, '');
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  if (CANONICAL_LOWER_MAP[lower]) {
    return CANONICAL_LOWER_MAP[lower];
  }
  if (STATE_ALIAS_MAP[lower]) {
    return STATE_ALIAS_MAP[lower];
  }
  return '';
}

export function isValidIndianState(state: string | null | undefined): boolean {
  return Boolean(normalizeIndianState(state));
}

/**
 * Extracts a 10-digit Indian mobile number from inputs like "+91 90376-71877", "09037671877", or "9037671877".
 * Returns empty string if not a valid 10-digit Indian mobile number (starting with 6-9).
 */
export function normalizeIndianPhone(rawPhone: string | null | undefined): string {
  if (!rawPhone) return '';
  let digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (/^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  return '';
}

export function isValidIndianPhone(phone: string | null | undefined): boolean {
  return Boolean(normalizeIndianPhone(phone));
}

export function normalizeIndianPincode(rawPin: string | null | undefined): string {
  if (!rawPin) return '';
  return rawPin.replace(/\D/g, '').slice(0, 6);
}

export function isValidIndianPincode(pin: string | null | undefined): boolean {
  const digits = (pin || '').replace(/\D/g, '');
  return /^[1-9]\d{5}$/.test(digits);
}

export function isValidEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function getEstimatedDeliveryByState(state: string): string {
  const canonical = normalizeIndianState(state);
  if (!canonical) return 'Kerala: 2–5 business days • Other States: 4–8 business days';
  if (canonical === 'Kerala') {
    return 'Estimated delivery to Kerala: 2–5 business days';
  }
  return `Estimated delivery to ${canonical}: 4–8 business days`;
}
