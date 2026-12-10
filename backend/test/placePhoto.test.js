const test = require("node:test");
const assert = require("node:assert/strict");
const { getPlacePhoto } = require("../utils/placePhoto");

test("place photos return image and attribution without exposing API credentials", async (t) => {
  const originalKey = process.env.GOOGLE_API_KEY;
  process.env.GOOGLE_API_KEY = "photo-test-key";
  t.after(() => {
    if (originalKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalKey;
  });
  let calls = 0;
  t.mock.method(global, "fetch", async (url, options) => {
    calls++;
    if (calls === 1) {
      assert.equal(String(url), "https://places.googleapis.com/v1/places/cafe");
      assert.equal(options.headers["X-Goog-FieldMask"], "photos");
      return {
        ok: true,
        json: async () => ({
          photos: [
            {
              name: "places/cafe/photos/1",
              googleMapsUri: "https://maps.google.com/photo",
              authorAttributions: [
                {
                  displayName: "Photographer",
                  uri: "https://example.com/author",
                },
              ],
            },
          ],
        }),
      };
    }
    assert.equal(url.searchParams.get("key"), "photo-test-key");
    return {
      ok: true,
      json: async () => ({ photoUri: "https://example.com/image.jpg" }),
    };
  });
  assert.equal(await getPlacePhoto(null), null);
  const result = await getPlacePhoto("places/cafe");
  assert.equal(result.url, "https://example.com/image.jpg");
  assert.equal(result.authorAttributions[0].displayName, "Photographer");
  assert.ok(!JSON.stringify(result).includes("photo-test-key"));
  assert.equal(calls, 2);
});

test("place photo lookups surface upstream 429 quota errors instead of 502", async (t) => {
  const originalKey = process.env.GOOGLE_API_KEY;
  process.env.GOOGLE_API_KEY = "photo-test-key";
  t.after(() => {
    if (originalKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalKey;
  });
  t.mock.method(global, "fetch", async () => ({ ok: false, status: 429 }));
  await assert.rejects(
    () => getPlacePhoto("places/cafe"),
    (error) => error.status === 429 && /quota/i.test(error.message),
  );
});
