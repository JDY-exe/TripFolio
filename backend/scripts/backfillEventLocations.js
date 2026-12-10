// One-time idempotent backfill & migration:
// 1. Populates structured placeLocation + locationSearchTerms on existing events and active poll options.
// 2. Creates the Event.locationSearchTerms multikey index.
// 3. Removes the legacy manual Trip.location field from existing trip documents.
const path = require("node:path");
require("dotenv").config({
  path: path.join(__dirname, "..", ".env"),
  quiet: true,
});
const mongoose = require("mongoose");
const Event = require("../models/event");
const Itinerary = require("../models/itinerary");
const Poll = require("../models/Poll");
const {
  lookupPlaceDetails,
  toEventLocationFields,
} = require("../utils/eventCoordinates");
const { geocodeAddressDetails } = require("../utils/mapGeocoding");
const {
  buildLocationSearchTerms,
  getNarrowestLocationLabel,
} = require("../utils/tripLocations");

const run = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not configured in backend/.env");
  }

  await mongoose.connect(process.env.MONGO_URI);
  try {
    await Event.collection.createIndex(
      { locationSearchTerms: 1 },
      { name: "event_location_search_terms" },
    );

    const placeCache = new Map();
    let googleCalls = 0;
    let googleFailures = 0;
    let nominatimCalls = 0;
    let eventsUpdated = 0;
    let eventsUnlocated = 0;
    let pollOptionsUpdated = 0;

    const resolvePlaceId = async (placeId) => {
      if (placeCache.has(placeId)) return placeCache.get(placeId);
      googleCalls += 1;
      try {
        const details = await lookupPlaceDetails(placeId);
        placeCache.set(placeId, details);
        return details;
      } catch (error) {
        googleFailures += 1;
        console.warn(`Google place lookup failed for ${placeId}: ${error.message}`);
        placeCache.set(placeId, null);
        return null;
      }
    };

    const events = await Event.find({}).lean();
    for (const event of events) {
      const hasExistingLocation = Boolean(
        event.placeLocation &&
          (event.placeLocation.city ||
            event.placeLocation.region ||
            event.placeLocation.country ||
            event.placeLocation.continent),
      );

      if (hasExistingLocation) {
        const terms = buildLocationSearchTerms(event.placeLocation);
        if (
          !Array.isArray(event.locationSearchTerms) ||
          event.locationSearchTerms.length !== terms.length ||
          terms.some((term, index) => event.locationSearchTerms[index] !== term)
        ) {
          await Event.updateOne(
            { _id: event._id },
            { $set: { locationSearchTerms: terms } },
          );
          eventsUpdated += 1;
        }
        continue;
      }

      if (typeof event.placeId === "string" && event.placeId.trim()) {
        const details = await resolvePlaceId(event.placeId.trim());
        const fields = toEventLocationFields(details);
        if (Object.keys(fields).length > 0) {
          await Event.updateOne({ _id: event._id }, { $set: fields });
          eventsUpdated += 1;
        } else {
          await Event.updateOne(
            { _id: event._id },
            { $set: { placeLocation: null, locationSearchTerms: [] } },
          );
          eventsUnlocated += 1;
        }
        continue;
      }

      if (typeof event.address === "string" && event.address.trim()) {
        nominatimCalls += 1;
        const details = await geocodeAddressDetails(event.address.trim()).catch(
          () => null,
        );
        const fields = toEventLocationFields(details);
        if (Object.keys(fields).length > 0) {
          await Event.updateOne({ _id: event._id }, { $set: fields });
          eventsUpdated += 1;
        } else {
          await Event.updateOne(
            { _id: event._id },
            { $set: { placeLocation: null, locationSearchTerms: [] } },
          );
          eventsUnlocated += 1;
        }
        continue;
      }

      if (!Array.isArray(event.locationSearchTerms)) {
        await Event.updateOne(
          { _id: event._id },
          { $set: { placeLocation: null, locationSearchTerms: [] } },
        );
      }
      eventsUnlocated += 1;
    }

    const activePolls = await Poll.find({ status: "active" });
    for (const poll of activePolls) {
      let modified = false;
      for (const option of poll.options) {
        if (option.placeLocation || !option.placeId) continue;
        const details = await resolvePlaceId(option.placeId.trim());
        const fields = toEventLocationFields(details);
        if (Object.keys(fields).length > 0) {
          option.set(fields);
          pollOptionsUpdated += 1;
          modified = true;
        }
      }
      if (modified) {
        await poll.save();
      }
    }

    const unsetResult = await mongoose.connection
      .collection("trips")
      .updateMany(
        { location: { $exists: true } },
        { $unset: { location: "" } },
      );

    // Log derived narrowest keyword preview for public trips.
    const publicTrips = await mongoose.connection
      .collection("trips")
      .find({ isPublic: true }, { projection: { _id: 1, name: 1 } })
      .toArray();
    const publicSummaries = [];
    for (const trip of publicTrips) {
      const itinerary = await Itinerary.findOne({ tripId: trip._id })
        .select("_id")
        .lean();
      const tripEvents = itinerary
        ? await Event.find({ itineraryID: itinerary._id })
            .select("placeLocation locationSearchTerms")
            .lean()
        : [];
      const searchTerms = [
        ...new Set(
          tripEvents.flatMap((event) => event.locationSearchTerms || []),
        ),
      ];
      publicSummaries.push({
        tripName: trip.name,
        derivedLocation: getNarrowestLocationLabel(tripEvents),
        searchTermCount: searchTerms.length,
        searchTerms,
      });
    }

    console.log(
      JSON.stringify(
        {
          totalEventsScanned: events.length,
          eventsUpdated,
          eventsUnlocated,
          googlePlacesCalls: googleCalls,
          googlePlacesFailures: googleFailures,
          nominatimCalls,
          activePollOptionsUpdated: pollOptionsUpdated,
          legacyTripLocationsRemoved: unsetResult.modifiedCount,
          publicTripsPreview: publicSummaries,
        },
        null,
        2,
      ),
    );
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
