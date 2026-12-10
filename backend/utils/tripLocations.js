// Static ISO-3166-1 alpha-2 country/territory code to 7-continent lookup.
const CONTINENT_CODES = {
  Africa: [
    "AO", "BF", "BI", "BJ", "BW", "CD", "CF", "CG", "CI", "CM", "CV", "DJ",
    "DZ", "EG", "EH", "ER", "ET", "GA", "GH", "GM", "GN", "GQ", "GW", "KE",
    "KM", "LR", "LS", "LY", "MA", "MG", "ML", "MR", "MU", "MW", "MZ", "NA",
    "NE", "NG", "RE", "RW", "SC", "SD", "SH", "SL", "SN", "SO", "SS", "ST",
    "SZ", "TD", "TG", "TN", "TZ", "UG", "YT", "ZA", "ZM", "ZW",
  ],
  Antarctica: ["AQ", "BV", "GS", "HM", "TF"],
  Asia: [
    "AE", "AF", "AM", "AZ", "BD", "BH", "BN", "BT", "CC", "CN", "CX", "GE",
    "HK", "ID", "IL", "IN", "IO", "IQ", "IR", "JO", "JP", "KG", "KH", "KP",
    "KR", "KW", "KZ", "LA", "LB", "LK", "MM", "MN", "MO", "MV", "MY", "NP",
    "OM", "PH", "PK", "PS", "QA", "SA", "SG", "SY", "TH", "TJ", "TL", "TM",
    "TR", "TW", "UZ", "VN", "YE",
  ],
  Europe: [
    "AD", "AL", "AT", "AX", "BA", "BE", "BG", "BY", "CH", "CY", "CZ", "DE",
    "DK", "EE", "ES", "FI", "FO", "FR", "GB", "GG", "GI", "GR", "HR", "HU",
    "IE", "IM", "IS", "IT", "JE", "LI", "LT", "LU", "LV", "MC", "MD", "ME",
    "MK", "MT", "NL", "NO", "PL", "PT", "RO", "RS", "RU", "SE", "SI", "SJ",
    "SK", "SM", "UA", "VA", "XK",
  ],
  "North America": [
    "AG", "AI", "AW", "BB", "BL", "BM", "BQ", "BS", "BZ", "CA", "CR", "CU",
    "CW", "DM", "DO", "GD", "GL", "GP", "GT", "HN", "HT", "JM", "KN", "KY",
    "LC", "MF", "MQ", "MS", "MX", "NI", "PA", "PM", "PR", "SV", "SX", "TC",
    "TT", "US", "VC", "VG", "VI",
  ],
  Oceania: [
    "AS", "AU", "CK", "FJ", "FM", "GU", "KI", "MH", "MP", "NC", "NF", "NR",
    "NU", "NZ", "PF", "PG", "PN", "PW", "SB", "TK", "TO", "TV", "UM", "VU",
    "WF", "WS",
  ],
  "South America": [
    "AR", "BO", "BR", "CL", "CO", "EC", "FK", "GF", "GY", "PE", "PY", "SR",
    "UY", "VE",
  ],
};

const COUNTRY_CONTINENTS = Object.freeze(
  Object.entries(CONTINENT_CODES).reduce((acc, [continent, codes]) => {
    for (const code of codes) {
      acc[code] = continent;
    }
    return acc;
  }, {}),
);

const cleanText = (value) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed || null;
};

/**
 * Normalizes a location keyword for diacritic- and case-insensitive matching.
 *
 * @param {string} value - Raw location label or search query.
 * @returns {string} Lowercase, diacritic-folded string with collapsed whitespace.
 */
const normalizeLocationTerm = (value) => {
  const cleaned = cleanText(value);
  if (!cleaned) return "";
  return cleaned
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
};

/**
 * Resolves the 7-continent name for an ISO-3166-1 alpha-2 country code.
 *
 * @param {string | null | undefined} countryCode - Two-letter ISO country code.
 * @returns {string | null} Continent display name or null when unknown.
 */
const getContinentForCountryCode = (countryCode) => {
  const cleaned = cleanText(countryCode);
  if (!cleaned) return null;
  return COUNTRY_CONTINENTS[cleaned.toUpperCase()] ?? null;
};

/**
 * Constructs a canonical placeLocation object from structured fields.
 *
 * @param {object} parts - Structured city, region, country, and countryCode fields.
 * @returns {{city: string|null, region: string|null, country: string|null, countryCode: string|null, continent: string|null}|null}
 */
const buildPlaceLocation = ({
  city = null,
  region = null,
  country = null,
  countryCode = null,
} = {}) => {
  const normalizedCity = cleanText(city);
  const normalizedRegion = cleanText(region);
  const normalizedCountry = cleanText(country);
  const rawCode = cleanText(countryCode);
  const normalizedCode = rawCode ? rawCode.toUpperCase() : null;
  const continent = getContinentForCountryCode(normalizedCode);

  if (
    !normalizedCity &&
    !normalizedRegion &&
    !normalizedCountry &&
    !continent
  ) {
    return null;
  }

  return {
    city: normalizedCity,
    region: normalizedRegion,
    country: normalizedCountry,
    countryCode: normalizedCode,
    continent,
  };
};

/**
 * Extracts structured city, tier-1 locality, country, and continent from
 * Google Places API (New) addressComponents.
 *
 * @param {Array<{longText?: string, shortText?: string, types?: string[]}>} addressComponents
 * @returns {ReturnType<typeof buildPlaceLocation>}
 */
const extractLocationFromGoogleComponents = (addressComponents) => {
  if (!Array.isArray(addressComponents) || addressComponents.length === 0) {
    return null;
  }

  const findByType = (type) =>
    addressComponents.find(
      (component) =>
        Array.isArray(component?.types) && component.types.includes(type),
    );

  const cityComponent = findByType("locality") || findByType("postal_town");
  const regionComponent = findByType("administrative_area_level_1");
  const countryComponent = findByType("country");

  return buildPlaceLocation({
    city: cityComponent?.longText ?? null,
    region: regionComponent?.longText ?? null,
    country: countryComponent?.longText ?? null,
    countryCode: countryComponent?.shortText ?? null,
  });
};

/**
 * Extracts structured city, tier-1 locality, country, and continent from a
 * Nominatim addressdetails object.
 *
 * @param {Record<string, string> | null | undefined} address - Nominatim address object.
 * @returns {ReturnType<typeof buildPlaceLocation>}
 */
const extractLocationFromNominatimAddress = (address) => {
  if (!address || typeof address !== "object") return null;

  return buildPlaceLocation({
    city:
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      null,
    region: address.state || address.province || address.region || null,
    country: address.country || null,
    countryCode: address.country_code || null,
  });
};

/**
 * Builds the deduplicated indexed search terms array for one placeLocation
 * (city, tier-1 locality, country, continent).
 *
 * @param {ReturnType<typeof buildPlaceLocation>} placeLocation
 * @returns {string[]} Normalized search terms suitable for multikey indexing.
 */
const buildLocationSearchTerms = (placeLocation) => {
  if (!placeLocation || typeof placeLocation !== "object") return [];
  const terms = new Set();
  for (const field of ["city", "region", "country", "continent"]) {
    const normalized = normalizeLocationTerm(placeLocation[field]);
    if (normalized) terms.add(normalized);
  }
  return [...terms];
};

const getPlaceLocation = (item) => {
  if (!item || typeof item !== "object") return null;
  const candidate =
    item.placeLocation && typeof item.placeLocation === "object"
      ? item.placeLocation
      : item;
  const hasAny =
    cleanText(candidate.city) ||
    cleanText(candidate.region) ||
    cleanText(candidate.country) ||
    cleanText(candidate.continent);
  return hasAny ? candidate : null;
};

/**
 * Computes the single narrowest location keyword enclosing all located events:
 * city -> tier-1 locality (state/province/prefecture) -> country -> continent.
 * Returns an empty string when no events are located or events span continents.
 *
 * @param {Array<object>} eventsOrLocations - Events or placeLocation objects.
 * @returns {string} Single narrowest enclosing display keyword, or "".
 */
const getNarrowestLocationLabel = (eventsOrLocations) => {
  if (!Array.isArray(eventsOrLocations) || eventsOrLocations.length === 0) {
    return "";
  }

  const locations = eventsOrLocations.map(getPlaceLocation).filter(Boolean);
  if (locations.length === 0) return "";

  const first = locations[0];
  const sameKey = (keyFn) => {
    const target = keyFn(first);
    if (!target) return false;
    return locations.every((loc) => keyFn(loc) === target);
  };

  const countryKey = (loc) =>
    normalizeLocationTerm(loc.countryCode) || normalizeLocationTerm(loc.country);
  const regionKey = (loc) => {
    const region = normalizeLocationTerm(loc.region);
    if (!region) return "";
    return `${countryKey(loc)}::${region}`;
  };
  const cityKey = (loc) => {
    const city = normalizeLocationTerm(loc.city);
    if (!city) return "";
    return `${countryKey(loc)}::${normalizeLocationTerm(loc.region)}::${city}`;
  };
  const continentKey = (loc) => normalizeLocationTerm(loc.continent);

  if (sameKey(cityKey)) return cleanText(first.city) ?? "";
  if (sameKey(regionKey)) return cleanText(first.region) ?? "";
  if (sameKey(countryKey)) return cleanText(first.country) ?? "";
  if (sameKey(continentKey)) return cleanText(first.continent) ?? "";

  return "";
};

module.exports = {
  COUNTRY_CONTINENTS,
  normalizeLocationTerm,
  getContinentForCountryCode,
  buildPlaceLocation,
  extractLocationFromGoogleComponents,
  extractLocationFromNominatimAddress,
  buildLocationSearchTerms,
  getNarrowestLocationLabel,
};
