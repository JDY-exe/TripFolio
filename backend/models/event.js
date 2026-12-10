const mongoose = require('mongoose');
const { EVENT_TYPE, RESERVATION_EVENT_TYPES } = require('../utils/eventTypes');

const placeLocationSchema = new mongoose.Schema({
  city: { type: String, default: null },
  region: { type: String, default: null },
  country: { type: String, default: null },
  countryCode: { type: String, default: null },
  continent: { type: String, default: null },
}, { _id: false });

const eventSchema = new mongoose.Schema({
  sourcePollId: { type: mongoose.Schema.Types.ObjectId, ref: 'Poll' },
  itineraryID: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Itinerary',
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  placeId: {
    type: String,
  },
  address: {
    type: String,
  },
  lat: {
    type: Number,
  },
  lng: {
    type: Number,
  },
  placeLocation: {
    type: placeLocationSchema,
    default: null,
  },
  locationSearchTerms: {
    type: [String],
    default: [],
  },
  startTime: {
    type: Date,
    required: true,
  },
  endTime: {
    type: Date,
    required: true,
  },
  notes: {
    type: String,
  },
  eventType: {
    type: String,
    enum: Object.values(EVENT_TYPE),
    required: true,
    default: EVENT_TYPE.ACTIVITY,
  },
  reservationMade: {
    type: Boolean,
    default: false,
  },
  reservation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Reservation",
    default: null
  },
  cost: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

eventSchema.index({ sourcePollId: 1 }, { unique: true, partialFilterExpression: { sourcePollId: { $type: 'objectId' } } });

eventSchema.index({ reservation: 1, itineraryID: 1 }, { name: 'reservation_itinerary_events' });
eventSchema.index({ reservation: 1, eventType: 1 }, {
  unique: true, name: 'reservation_event_action',
  partialFilterExpression: { reservation: { $type: 'objectId' }, eventType: { $in: Object.values(RESERVATION_EVENT_TYPES).flat() } },
});
eventSchema.index({ locationSearchTerms: 1 }, { name: 'event_location_search_terms' });
eventSchema.plugin(require("../utils/recordVersion"));
module.exports = mongoose.model('Event', eventSchema);