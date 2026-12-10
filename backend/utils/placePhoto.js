/** Loads a short-lived Google place photo and its required source/author attribution. */
const getPlacePhoto = async (placeId) => {
  if (!placeId) return null;
  if (!process.env.GOOGLE_API_KEY)
    throw Object.assign(new Error("Place photos are unavailable"), {
      status: 503,
    });
  const detailsResponse = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId.replace(/^places\//, ""))}`,
    {
      headers: {
        "X-Goog-Api-Key": process.env.GOOGLE_API_KEY,
        "X-Goog-FieldMask": "photos",
      },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!detailsResponse.ok) {
    if (detailsResponse.status === 429) {
      throw Object.assign(new Error("Place photo quota exceeded"), {
        status: 429,
      });
    }
    throw new Error(`Place details returned ${detailsResponse.status}`);
  }
  const details = await detailsResponse.json();
  const photo = details.photos?.find(
    (candidate) => candidate.name && candidate.googleMapsUri,
  );
  if (!photo) return null;
  const mediaUrl = new URL(
    `https://places.googleapis.com/v1/${photo.name}/media`,
  );
  mediaUrl.searchParams.set("maxWidthPx", "360");
  mediaUrl.searchParams.set("skipHttpRedirect", "true");
  mediaUrl.searchParams.set("key", process.env.GOOGLE_API_KEY);
  const response = await fetch(mediaUrl, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    if (response.status === 429) {
      throw Object.assign(new Error("Place photo quota exceeded"), {
        status: 429,
      });
    }
    throw new Error(`Place photo returned ${response.status}`);
  }
  const media = await response.json();
  return media.photoUri
    ? {
        url: media.photoUri,
        sourceUrl: photo.googleMapsUri,
        authorAttributions: photo.authorAttributions || [],
      }
    : null;
};
module.exports = { getPlacePhoto };
