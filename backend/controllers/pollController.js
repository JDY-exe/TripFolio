const mongoose = require("mongoose");
const Poll = require("../models/Poll");
const Trip = require("../models/trip");
const {
  canEditTrip,
  canReadTrip,
  getTripRole,
} = require("../utils/tripAccess");
const { validatePollDraft } = require("../utils/pollDraft");
const {
  lockPollTrip,
  resolvePoll,
  enrichProposals,
} = require("../utils/pollResolution");
const invalid = (message, status = 400) =>
  Object.assign(new Error(message), { status });

/** Lists member-only polls, including final results for events chosen by voting. */
const getTripPolls = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      throw invalid("Invalid trip ID");
    const trip = await Trip.findById(req.params.id);
    if (!trip || !canReadTrip(trip, req.user.id))
      throw invalid("Trip not found", 404);
    const polls = await Poll.find({ tripId: trip._id }).sort({ startTime: 1 });
    return res.json(polls);
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
};

/** Runs every poll mutation under the same trip/document locks and rechecks authorization. */
const mutatePoll = (action) => async (req, res) => {
  try {
    if (
      !mongoose.isValidObjectId(req.params.id) ||
      (req.params.pollId && !mongoose.isValidObjectId(req.params.pollId))
    )
      throw invalid("Invalid trip or poll ID");
    const result = await mongoose.connection.transaction(async (session) => {
      const existingTrip = await Trip.findById(req.params.id, null, {
        session,
      });
      if (!existingTrip || !getTripRole(existingTrip, req.user.id))
        throw invalid("Trip not found", 404);
      if (existingTrip.archived)
        throw invalid("Archived trips are read-only", 409);
      const trip = await lockPollTrip(existingTrip._id, session);
      if (!trip) throw invalid("Archived trips are read-only", 409);
      let poll;
      if (req.params.pollId) {
        poll = await Poll.findOne(
          { _id: req.params.pollId, tripId: trip._id },
          null,
          { session },
        );
        if (!poll) throw invalid("Poll not found", 404);
      }
      const isCreator = poll && String(poll.createdBy) === String(req.user.id);
      const canManage = isCreator || getTripRole(trip, req.user.id) === "owner";
      if (action === "create" && !canEditTrip(trip, req.user.id))
        throw invalid("Only editors can create polls", 403);
      if (
        action === "update" &&
        (!isCreator || !canEditTrip(trip, req.user.id))
      )
        throw invalid(
          "Only the poll creator with editing access can edit this poll",
          403,
        );
      if (["close", "cancel"].includes(action) && !canManage)
        throw invalid(
          "Only the poll creator or trip owner can manage this poll",
          403,
        );
      if (poll?.status === "active" && poll.expiresAt <= new Date()) {
        await resolvePoll(poll, trip, session);
        if (action !== "close")
          return {
            poll,
            error: "Voting has ended. The winning event has been added.",
            status: 409,
          };
      }
      if (action === "close" && poll.status === "closed") return { poll };
      if (action === "cancel" && poll.status === "cancelled") return { poll };
      if (poll && poll.status !== "active")
        throw invalid("This poll is read-only", 409);
      if (action === "create" || action === "update") {
        if (poll && (poll.votes.length || poll.votingStartedAt))
          throw invalid("Poll details cannot change after the first vote", 409);
        const draft = validatePollDraft(req.body, trip);
        if (draft.error) throw invalid(draft.error);
        draft.options = await enrichProposals(draft.options);
        if (action === "create")
          poll = new Poll({
            ...draft,
            tripId: trip._id,
            createdBy: req.user.id,
          });
        else poll.set(draft);
        await poll.save({ session });
      }
      if (action === "vote") {
        const optionId = req.body?.optionId;
        if (!poll.options.some((option) => String(option._id) === optionId))
          throw invalid("Select a valid poll option.");
        poll.votes = poll.votes.filter(
          (vote) => String(vote.userId) !== String(req.user.id),
        );
        poll.votingStartedAt ??= new Date();
        poll.votes.push({ userId: req.user.id, optionId });
        await poll.save({ session });
      }
      if (action === "removeVote") {
        if (poll.votes.length > 0)
          poll.votingStartedAt ??= poll.createdAt ?? new Date();
        poll.votes = poll.votes.filter(
          (vote) => String(vote.userId) !== String(req.user.id),
        );
        await poll.save({ session });
      }
      if (action === "close") await resolvePoll(poll, trip, session);
      if (action === "cancel") {
        poll.status = "cancelled";
        poll.closedAt = new Date();
        await poll.save({ session });
      }
      return { poll };
    });
    if (result.error)
      return res
        .status(result.status)
        .json({ message: result.error, poll: result.poll });
    return res.status(action === "create" ? 201 : 200).json(result.poll);
  } catch (error) {
    return res
      .status(error.status || (error.name === "ValidationError" ? 400 : 500))
      .json({ message: error.message });
  }
};
/** Loads proposal photos only for people allowed to read the containing trip. */
const getPollOptionPhoto = async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    if (
      ![req.params.id, req.params.pollId, req.params.optionId].every((id) =>
        mongoose.isValidObjectId(id),
      )
    )
      throw invalid("Invalid trip, poll, or option ID");
    const trip = await Trip.findById(req.params.id);
    if (!trip || !canReadTrip(trip, req.user.id))
      throw invalid("Poll not found", 404);
    const poll = await Poll.findOne({
      _id: req.params.pollId,
      tripId: trip._id,
    });
    const option = poll?.options.find(
      (option) => String(option._id) === req.params.optionId,
    );
    if (!option) throw invalid("Poll option not found", 404);
    const photo = await require("../utils/placePhoto").getPlacePhoto(
      option.placeId,
    );
    return res.json({ photo });
  } catch (error) {
    return res.status(error.status || 502).json({
      message: error.status ? error.message : "Could not load place photo",
    });
  }
};
module.exports = {
  getTripPolls,
  getPollOptionPhoto,
  removePollVote: mutatePoll("removeVote"),
  validatePollDraft,
  createTripPoll: mutatePoll("create"),
  updateTripPoll: mutatePoll("update"),
  submitPollVote: mutatePoll("vote"),
  closeTripPoll: mutatePoll("close"),
  cancelTripPoll: mutatePoll("cancel"),
};
