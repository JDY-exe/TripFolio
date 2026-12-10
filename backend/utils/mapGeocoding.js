const MapLocation = require('../models/MapLocation');
const {
  extractLocationFromNominatimAddress,
  buildLocationSearchTerms,
} = require('./tripLocations');

let queue = Promise.resolve();
let lastRequestAt = 0;
const pending = new Map();

const extractCoords = (doc) =>
  doc && Number.isFinite(doc.lat) && Number.isFinite(doc.lng)
    ? { lat: doc.lat, lng: doc.lng }
    : null;

/** Resolves an address through Nominatim, caching coordinates and structured
 * location components in MongoDB. Concurrent requests for the same address
 * share one lookup. Public-service requests run serially at most once per
 * second, never as autocomplete.
 * @param {string} address - The saved event address.
 * @returns {Promise<{coords: {lat: number, lng: number} | null, placeLocation: object | null, locationSearchTerms: string[]} | null>}
 */
const geocodeAddressDetails = (address) => {
  const key = typeof address === 'string' ? address.trim().replace(/\s+/g, ' ') : '';
  if (!key) return Promise.resolve(null);
  if (pending.has(key)) return pending.get(key);

  const lookup = queue.catch(() => {}).then(async () => {
    const cached = await MapLocation.findOne({ address: key });
    if (cached) {
      const coords = extractCoords(cached);
      const placeLocation = cached.placeLocation || null;
      const locationSearchTerms = buildLocationSearchTerms(placeLocation);
      return coords || placeLocation
        ? { coords, placeLocation, locationSearchTerms }
        : null;
    }

    const delay = Math.max(0, 1100 - (Date.now() - lastRequestAt));
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    lastRequestAt = Date.now();
    const url = new URL(process.env.MAP_GEOCODING_URL || 'https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', key);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '1');
    const response = await fetch(url, {
      headers: {
        'User-Agent': process.env.MAP_GEOCODING_USER_AGENT || 'TripFolio/1.0 (itinerary map)',
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Location lookup returned ${response.status}`);
    const [match] = await response.json();
    const lat = Number(match?.lat);
    const lng = Number(match?.lon);
    const coords = match && Number.isFinite(lat) && Number.isFinite(lng)
      && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
    const placeLocation = extractLocationFromNominatimAddress(match?.address);
    const locationSearchTerms = buildLocationSearchTerms(placeLocation);
    const toPersist = {
      ...(coords || {}),
      ...(placeLocation ? { placeLocation } : {}),
    };
    await MapLocation.findOneAndUpdate(
      { address: key },
      { $set: toPersist, $setOnInsert: { address: key } },
      { upsert: true },
    );
    return coords || placeLocation
      ? { coords, placeLocation, locationSearchTerms }
      : null;
  });
  queue = lookup;
  pending.set(key, lookup);
  lookup.finally(() => pending.delete(key)).catch(() => {});
  return lookup;
};

/** Resolves an address through Nominatim, returning only coordinates.
 * @param {string} address - The saved event address.
 * @returns {Promise<{lat: number, lng: number} | null>} Matched coordinates.
 */
const geocodeAddress = async (address) => {
  const details = await geocodeAddressDetails(address);
  return details?.coords ?? null;
};

module.exports = { geocodeAddress, geocodeAddressDetails };
