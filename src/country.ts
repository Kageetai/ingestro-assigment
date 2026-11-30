import countries from "i18n-iso-countries";
import en from "i18n-iso-countries/langs/en.json" with { type: "json" };

// Build the lookup once so CSV validation doesn't scan the library data for every row.
const alpha2Codes = countries.getAlpha2Codes();
const countryCodes = new Map<string, string>();
for (const [alpha2, alpha3] of Object.entries(alpha2Codes)) {
  countryCodes.set(alpha2.toLowerCase(), alpha2);
  countryCodes.set(alpha3.toLowerCase(), alpha2);
}
// Index English country names and aliases from the library.
countries.registerLocale(en);
const aliasCodes = new Map<string, string | null>();
for (const [code, names] of Object.entries(
  countries.getNames(en.locale, { select: "all" }),
)) {
  if (!Object.hasOwn(alpha2Codes, code)) continue;
  for (const name of names) {
    const key = name.toLowerCase();
    const previous = aliasCodes.get(key);
    // Keep ambiguous names unresolved so bulk edits can't pick the wrong country.
    aliasCodes.set(
      key,
      previous === undefined || previous === code ? code : null,
    );
  }
}

/**
 * Resolve a country code or English name to an uppercase two-letter code.
 * Codes take priority over names. Unknown or ambiguous inputs return undefined.
 */
export function normalizeCountry(value: string) {
  const key = value.trim().toLowerCase();
  return countryCodes.get(key) ?? aliasCodes.get(key) ?? undefined;
}

export function countryReplacement(value: string) {
  const normalized = normalizeCountry(value);
  return normalized === value ? undefined : normalized;
}
