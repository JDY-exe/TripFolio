const assert = require('node:assert/strict');
const test = require('node:test');
const MapLocation = require('../models/MapLocation');
const { geocodeAddress, geocodeAddressDetails } = require('../utils/mapGeocoding');

test('geocoding deduplicates lookups, persists coordinates and structured location, and caches misses', async (t) => {
  const originalFind = MapLocation.findOne;
  const originalUpdate = MapLocation.findOneAndUpdate;
  const originalFetch = global.fetch;
  t.after(() => { MapLocation.findOne = originalFind; MapLocation.findOneAndUpdate = originalUpdate; global.fetch = originalFetch; });
  const cache = new Map();
  MapLocation.findOne = async ({ address }) => cache.get(address);
  MapLocation.findOneAndUpdate = async ({ address }, update) => cache.set(address, update.$set);
  let calls = 0;
  global.fetch = async (url, options) => {
    calls++;
    assert.equal(url.searchParams.get('q'), 'Museum, Miami');
    assert.equal(url.searchParams.get('addressdetails'), '1');
    assert.equal(options.headers['Accept-Language'], 'en');
    assert.match(options.headers['User-Agent'], /TripFolio/);
    return {
      ok: true,
      json: async () => [{
        lat: '25.78',
        lon: '-80.18',
        display_name: 'Unused provider data',
        address: {
          city: 'Miami',
          state: 'Florida',
          country: 'United States',
          country_code: 'us',
        },
      }],
    };
  };
  const results = await Promise.all([geocodeAddress(' Museum, Miami '), geocodeAddress('Museum, Miami')]);
  assert.deepEqual(results, [{ lat: 25.78, lng: -80.18 }, { lat: 25.78, lng: -80.18 }]);
  assert.equal(calls, 1);
  assert.deepEqual(await geocodeAddress('Museum, Miami'), results[0]);
  assert.deepEqual(await geocodeAddressDetails('Museum, Miami'), {
    coords: { lat: 25.78, lng: -80.18 },
    placeLocation: {
      city: 'Miami',
      region: 'Florida',
      country: 'United States',
      countryCode: 'US',
      continent: 'North America',
    },
    locationSearchTerms: ['miami', 'florida', 'united states', 'north america'],
  });
  assert.equal(calls, 1);
  cache.set('Unknown', {});
  assert.equal(await geocodeAddress('Unknown'), null);
  assert.equal(await geocodeAddress(''), null);
  assert.equal(calls, 1);
});
