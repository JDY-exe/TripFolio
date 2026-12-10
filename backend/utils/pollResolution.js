const mongoose = require("mongoose");
const Poll = require("../models/Poll");
const Trip = require("../models/trip");
const Event = require("../models/event");
const { ensureItinerary } = require("./ensureItinerary");
const { getPollWinner } = require("./pollDraft");
const { tryPlaceDetails } = require("./eventCoordinates");

/** Locks the trip for poll writes, serializing with membership and archive updates. */
const lockPollTrip = async (tripId, session) =>
  Trip.findOneAndUpdate(
    { _id: tripId, archived: { $ne: true } },
    { $inc: { version: 1 } },
    { new: true, session },
  );

/** Creates the winning event and closes its poll atomically within the caller's transaction. */
const resolvePoll = async (poll, trip, session) => {
  if (poll.status !== "active") return poll;
  const winner = getPollWinner(poll);
  const itinerary = await ensureItinerary(trip, session);
  const [event] = await Event.create(
    [
      {
        itineraryID: itinerary._id,
        sourcePollId: poll._id,
        title: winner.title,
        address: winner.address,
        placeId: winner.placeId,
        lat: winner.lat,
        lng: winner.lng,
        placeLocation: winner.placeLocation ?? null,
        locationSearchTerms: Array.isArray(winner.locationSearchTerms)
          ? winner.locationSearchTerms
          : [],
        startTime: poll.startTime,
        endTime: poll.endTime,
        eventType: winner.eventType,
        notes: [winner.notes, winner.referenceUrl].filter(Boolean).join("\n\n"),
        reservationMade: false,
        reservation: null,
        cost: 0,
      },
    ],
    { session },
  );
  poll.status = "closed";
  poll.closedAt = new Date();
  poll.winningOptionId = winner._id;
  poll.eventId = event._id;
  await poll.save({ session });
  return poll;
};

/** Resolves overdue polls without requiring an open browser; failures remain retryable. */
const sweepExpiredPolls = async () => {
  const due = await Poll.find({
    status: "active",
    expiresAt: { $lte: new Date() },
  }).select("_id tripId");
  for (const item of due) {
    try {
      await mongoose.connection.transaction(async (session) => {
        const trip = await lockPollTrip(item.tripId, session);
        if (!trip) return;
        const poll = await Poll.findById(item._id, null, { session });
        if (poll?.status === "active" && poll.expiresAt <= new Date())
          await resolvePoll(poll, trip, session);
      });
    } catch (error) {
      console.error(`Could not resolve poll ${item._id}:`, error.message);
    }
  }
};

/** Enriches proposals once on publishing, allowing resolution without external API calls. */
const enrichProposals = async (options) =>
  Promise.all(
    options.map(async (option) => ({
      ...option,
      ...(await tryPlaceDetails(option.placeId)),
    })),
  );

/** Starts a non-overlapping deadline worker and returns its shutdown callback. */
const startPollResolver = () => {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await sweepExpiredPolls();
    } catch (error) {
      console.error("Poll deadline sweep failed:", error.message);
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(run, 30_000);
  timer.unref();
  return () => clearInterval(timer);
};
module.exports = {
  lockPollTrip,
  resolvePoll,
  sweepExpiredPolls,
  startPollResolver,
  enrichProposals,
};
