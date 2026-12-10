const {
  extractLocationFromGoogleComponents,
  buildLocationSearchTerms,
} = require('./tripLocations');

/** Reads a valid coordinate pair, including zero, from an event record.
 * @param {object} event - Stored event or resolved location.
 * @returns {{lat: number, lng: number} | null} Usable coordinates.
 */
const getEventCoordinates = (event) =>
  Number.isFinite(event.lat) && Number.isFinite(event.lng)
    && Math.abs(event.lat) <= 90 && Math.abs(event.lng) <= 180
    ? { lat: event.lat, lng: event.lng } : null;

/** Fetches coordinates and structured address components for a Google place.
 * Both fields belong to the Google Places API (New) Essentials SKU.
 * @param {string} placeId - Selected Google place identifier.
 * @returns {Promise<{coords: {lat: number, lng: number} | null, placeLocation: object | null, locationSearchTerms: string[]} | null>}
 */
const lookupPlaceDetails = async (placeId) => {
  if (!placeId) return null;
  if (!process.env.GOOGLE_API_KEY) throw new Error('Google Places is not configured');
  const id = placeId.replace(/^places\//, '');
  const response = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(id)}?languageCode=en`,
    {
      headers: {
        'X-Goog-Api-Key': process.env.GOOGLE_API_KEY,
        'X-Goog-FieldMask': 'location,addressComponents',
      },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) throw new Error(`Google place lookup returned ${response.status}`);
  const data = await response.json();
  const coords = getEventCoordinates({
    lat: data?.location?.latitude,
    lng: data?.location?.longitude,
  });
  const placeLocation = extractLocationFromGoogleComponents(data?.addressComponents);
  const locationSearchTerms = buildLocationSearchTerms(placeLocation);
  if (!coords && !placeLocation) return null;
  return { coords, placeLocation, locationSearchTerms };
};

/** Converts resolved place details into fields that can be persisted on an Event or Poll option.
 * @param {Awaited<ReturnType<typeof lookupPlaceDetails>>} details - Resolved place details.
 * @returns {object} Partial event/proposal update payload.
 */
const toEventLocationFields = (details) => {
  if (!details) return {};
  return {
    ...(details.coords || {}),
    ...(details.placeLocation
      ? {
          placeLocation: details.placeLocation,
          locationSearchTerms: details.locationSearchTerms ?? buildLocationSearchTerms(details.placeLocation),
        }
      : {}),
  };
};

/** Looks up selected-place coordinates and structured location without blocking saves on failure.
 * @param {string} placeId - Google place identifier, if selected.
 * @returns {Promise<object>} Event location fields, or {} when unavailable.
 */
const tryPlaceDetails = async (placeId) => {
  try {
    return toEventLocationFields(await lookupPlaceDetails(placeId));
  } catch {
    return {};
  }
};

/** Fetches only coordinates for a selected Google place, without address matching.
 * @param {string} placeId - Selected Google place identifier.
 * @returns {Promise<{lat: number, lng: number} | null>} The place's coordinates.
 */
const lookupPlaceCoordinates = async (placeId) => {
  const details = await lookupPlaceDetails(placeId);
  return details?.coords ?? null;
};

/** Looks up selected-place coordinates during saving without blocking event creation on failure.
 * @param {string} placeId - Google place identifier, if selected.
 * @returns {Promise<{lat: number, lng: number} | null>} Coordinates, or null for lazy retry.
 */
const tryPlaceCoordinates = async (placeId) => {
  try {
    return await lookupPlaceCoordinates(placeId);
  } catch {
    return null;
  }
};

module.exports = {
  getEventCoordinates,
  lookupPlaceDetails,
  toEventLocationFields,
  tryPlaceDetails,
  lookupPlaceCoordinates,
  tryPlaceCoordinates,
};
