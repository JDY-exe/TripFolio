const mongoose = require('mongoose');

const mapPlaceLocationSchema = new mongoose.Schema({
  city: { type: String, default: null },
  region: { type: String, default: null },
  country: { type: String, default: null },
  countryCode: { type: String, default: null },
  continent: { type: String, default: null },
}, { _id: false });

// Address results are shared across trips; coordinates and structured hierarchy are retained.
const mapLocationSchema = new mongoose.Schema({
  address: { type: String, required: true, unique: true },
  lat: Number,
  lng: Number,
  placeLocation: { type: mapPlaceLocationSchema, default: null },
}, { timestamps: true });

module.exports = mongoose.model('MapLocation', mapLocationSchema);
