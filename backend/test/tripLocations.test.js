const assert = require("node:assert/strict");
const test = require("node:test");
const {
  normalizeLocationTerm,
  getContinentForCountryCode,
  buildPlaceLocation,
  extractLocationFromGoogleComponents,
  extractLocationFromNominatimAddress,
  buildLocationSearchTerms,
  getNarrowestLocationLabel,
} = require("../utils/tripLocations");

test("normalizes search terms by folding diacritics, case, and whitespace", () => {
  assert.equal(normalizeLocationTerm("  Île-de-France  "), "ile-de-france");
  assert.equal(normalizeLocationTerm("Zürich"), "zurich");
  assert.equal(normalizeLocationTerm("New   York"), "new york");
  assert.equal(normalizeLocationTerm(""), "");
});

test("maps ISO-3166 alpha-2 country codes to the 7 continents", () => {
  assert.equal(getContinentForCountryCode("FR"), "Europe");
  assert.equal(getContinentForCountryCode("jp"), "Asia");
  assert.equal(getContinentForCountryCode("US"), "North America");
  assert.equal(getContinentForCountryCode("BR"), "South America");
  assert.equal(getContinentForCountryCode("AU"), "Oceania");
  assert.equal(getContinentForCountryCode("KE"), "Africa");
  assert.equal(getContinentForCountryCode("AQ"), "Antarctica");
  assert.equal(getContinentForCountryCode("ZZ"), null);
});

test("extracts Google Places addressComponents including UK postal_town fallback", () => {
  const paris = extractLocationFromGoogleComponents([
    { longText: "Paris", shortText: "Paris", types: ["locality", "political"] },
    {
      longText: "Île-de-France",
      shortText: "IDF",
      types: ["administrative_area_level_1", "political"],
    },
    { longText: "France", shortText: "FR", types: ["country", "political"] },
  ]);
  assert.deepEqual(paris, {
    city: "Paris",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    continent: "Europe",
  });
  assert.deepEqual(buildLocationSearchTerms(paris), [
    "paris",
    "ile-de-france",
    "france",
    "europe",
  ]);

  const london = extractLocationFromGoogleComponents([
    { longText: "London", shortText: "London", types: ["postal_town"] },
    {
      longText: "England",
      shortText: "England",
      types: ["administrative_area_level_1"],
    },
    { longText: "United Kingdom", shortText: "GB", types: ["country"] },
  ]);
  assert.equal(london.city, "London");
  assert.equal(london.region, "England");
  assert.equal(london.country, "United Kingdom");
  assert.equal(london.continent, "Europe");
});

test("extracts structured location fields from Nominatim addressdetails", () => {
  const kyoto = extractLocationFromNominatimAddress({
    city: "Kyoto",
    state: "Kyoto Prefecture",
    country: "Japan",
    country_code: "jp",
  });
  assert.deepEqual(kyoto, {
    city: "Kyoto",
    region: "Kyoto Prefecture",
    country: "Japan",
    countryCode: "JP",
    continent: "Asia",
  });
});

test("computes the single narrowest enclosing location keyword across events", () => {
  const paris = buildPlaceLocation({
    city: "Paris",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
  });
  const versailles = buildPlaceLocation({
    city: "Versailles",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
  });
  const lyon = buildPlaceLocation({
    city: "Lyon",
    region: "Auvergne-Rhône-Alpes",
    country: "France",
    countryCode: "FR",
  });
  const barcelona = buildPlaceLocation({
    city: "Barcelona",
    region: "Catalonia",
    country: "Spain",
    countryCode: "ES",
  });
  const rome = buildPlaceLocation({
    city: "Rome",
    region: "Lazio",
    country: "Italy",
    countryCode: "IT",
  });
  const parisTexas = buildPlaceLocation({
    city: "Paris",
    region: "Texas",
    country: "United States",
    countryCode: "US",
  });
  const tokyoShibuya = buildPlaceLocation({
    city: "Shibuya",
    region: "Tokyo",
    country: "Japan",
    countryCode: "JP",
  });
  const tokyoMinato = buildPlaceLocation({
    city: "Minato City",
    region: "Tokyo",
    country: "Japan",
    countryCode: "JP",
  });

  // Same city (ignores events without placeLocation)
  assert.equal(
    getNarrowestLocationLabel([
      { placeLocation: paris },
      { placeLocation: null },
      { placeLocation: paris },
    ]),
    "Paris",
  );

  // Same tier-1 region, different cities
  assert.equal(getNarrowestLocationLabel([paris, versailles]), "Île-de-France");
  assert.equal(getNarrowestLocationLabel([tokyoShibuya, tokyoMinato]), "Tokyo");

  // Same country, different regions
  assert.equal(getNarrowestLocationLabel([paris, lyon]), "France");

  // Same continent, different countries
  assert.equal(getNarrowestLocationLabel([paris, barcelona, rome]), "Europe");

  // Different continents (even with identical city name Paris, FR vs Paris, TX)
  assert.equal(getNarrowestLocationLabel([paris, parisTexas]), "");
  assert.equal(getNarrowestLocationLabel([paris, tokyoShibuya]), "");

  // Empty / unlocated
  assert.equal(getNarrowestLocationLabel([]), "");
  assert.equal(getNarrowestLocationLabel([{ placeLocation: null }]), "");
});
