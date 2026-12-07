const mongoose = require('mongoose');
const Poll = require('../models/Poll');
const Trip = require('../models/trip');
const { canEditTrip, canReadTrip, getTripRole } = require('../utils/tripAccess');
const { normalizePollReferenceUrl } = require('../utils/pollReferenceUrl');

const MAX_POLL_OPTIONS = 6;

/**
 * Validates and normalizes an optional poll expiration timestamp.
 * @param {unknown} value - Request value for the expiration date.
 * @returns {{expiresAt: Date|null}|{error:string}} A valid timestamp or validation error.
 */
const validatePollExpiration = (value) => {
  if (value === undefined || value === null || value === '') {
    return { expiresAt: null };
  }
  const expiresAt = new Date(value);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
    return { error: 'Choose a future poll expiration date and time.' };
  }
  return { expiresAt };
};

/**
 * Closes an expired active poll and persists the closing timestamp.
 * @param {object} poll - Mongoose poll document.
 * @returns {Promise<boolean>} Whether the poll was closed.
 */
const closeExpiredPoll = async (poll) => {
  if (
    poll.status === 'active' &&
    poll.expiresAt &&
    new Date(poll.expiresAt).getTime() <= Date.now()
  ) {
    poll.status = 'closed';
    poll.closedAt = new Date();
    await poll.save();
    return true;
  }
  return false;
};

/**
 * Trims and validates a poll question and answer options.
 * @param {object} body - Untrusted request body.
 * @returns {{question: string, options: string[], optionUrls: string[]} | {error: string}} A valid poll draft or validation error.
 */
const validatePollDraft = (body) => {
  const question =
    typeof body?.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > 160) {
    return { error: 'Add a poll question no longer than 160 characters.' };
  }

  if (
    !Array.isArray(body?.options) ||
    body.options.length < 2 ||
    body.options.length > MAX_POLL_OPTIONS
  ) {
    return { error: 'A poll must have between two and six options.' };
  }

  const options = body.options.map((option) =>
    typeof option === 'string' ? option.trim() : '',
  );
  if (options.some((option) => !option || option.length > 120)) {
    return {
      error: 'Every poll option must contain up to 120 characters of text.',
    };
  }

  if (
    new Set(options.map((option) => option.toLowerCase())).size !==
    options.length
  ) {
    return { error: 'Poll options must be unique.' };
  }

  if (body.optionUrls !== undefined && !Array.isArray(body.optionUrls)) {
    return { error: 'Reference links must be supplied as an array.' };
  }

  const suppliedUrls = body.optionUrls ?? [];
  if (suppliedUrls.length > 0 && suppliedUrls.length !== options.length) {
    return { error: 'Provide one reference-link field for each poll option.' };
  }

  const normalizedUrls = options.map((_, index) =>
    normalizePollReferenceUrl(suppliedUrls[index] ?? ''),
  );
  const invalidUrl = normalizedUrls.find((result) => result.error);
  if (invalidUrl) return { error: invalidUrl.error };

  const expiration = validatePollExpiration(body?.expiresAt);
  if (expiration.error) return { error: expiration.error };

  return {
    question,
    options,
    optionUrls: normalizedUrls.map((result) => result.url ?? ''),
    expiresAt: expiration.expiresAt,
  };
};

/**
 * Lists active polls after confirming the caller can read the trip.
 * @param {import('express').Request} req - Authenticated request with a trip ID.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} The active polls or an API error.
 */
const getTripPolls = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid trip ID' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip || !canReadTrip(trip, req.user.id)) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    const polls = await Poll.find({
      tripId: trip._id,
    }).sort({ createdAt: -1 });
    await Promise.all(polls.map((poll) => closeExpiredPoll(poll)));
    return res.status(200).json(polls);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

/**
 * Adds or changes one authenticated member's vote on an active poll.
 * @param {import('express').Request} req - Request containing trip, poll, and option IDs.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} The updated poll vote summary or an API error.
 */
const submitPollVote = async (req, res) => {
  try {
    if (
      !mongoose.isValidObjectId(req.params.id) ||
      !mongoose.isValidObjectId(req.params.pollId)
    ) {
      return res.status(400).json({ message: 'Invalid trip or poll ID' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip || !canReadTrip(trip, req.user.id)) {
      return res.status(404).json({ message: 'Trip not found' });
    }
    if (trip.archived) {
      return res.status(409).json({ message: 'Archived trips are read-only' });
    }

    const poll = await Poll.findOne({
      _id: req.params.pollId,
      tripId: trip._id,
    });
    if (!poll) {
      return res.status(404).json({ message: 'Poll not found' });
    }
    if (poll.status !== 'active') {
      return res.status(409).json({ message: 'Closed polls are read-only' });
    }
    await closeExpiredPoll(poll);
    if (poll.status !== 'active') {
      return res.status(409).json({ message: 'Closed polls are read-only' });
    }

    const optionIndex = req.body?.optionIndex;
    if (
      !Number.isInteger(optionIndex) ||
      optionIndex < 0 ||
      optionIndex >= poll.options.length
    ) {
      return res.status(400).json({ message: 'Select a valid poll option.' });
    }

    poll.votes = (poll.votes ?? []).filter(
      (vote) => String(vote.userId) !== String(req.user.id),
    );
    poll.votes.push({
      userId: req.user.id,
      optionIndex,
    });
    await poll.save();

    const voteCounts = poll.options.map((_, index) =>
      poll.votes.filter((vote) => vote.optionIndex === index).length,
    );
    const userVote = poll.votes.find(
      (vote) => String(vote.userId) === String(req.user.id),
    )?.optionIndex;

    return res.status(200).json({
      poll,
      voteCounts,
      totalVotes: poll.votes.length,
      userVote,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

/**
 * Creates a poll for an editable, active trip.
 * @param {import('express').Request} req - Authenticated request containing the poll draft.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} The saved poll or an API error.
 */
const createTripPoll = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid trip ID' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip || !getTripRole(trip, req.user.id)) {
      return res.status(404).json({ message: 'Trip not found' });
    }
    if (trip.archived) {
      return res.status(409).json({ message: 'Archived trips are read-only' });
    }
    if (!canEditTrip(trip, req.user.id)) {
      return res.status(403).json({ message: 'Trip is read-only for this member' });
    }

    const draft = validatePollDraft(req.body);
    if (draft.error) {
      return res.status(400).json({ message: draft.error });
    }

    const poll = new Poll({
      tripId: trip._id,
      createdBy: req.user.id,
      question: draft.question,
      options: draft.options,
      optionUrls: draft.optionUrls,
      expiresAt: draft.expiresAt,
    });
    await poll.save();
    return res.status(201).json(poll);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

/**
 * Updates an active poll owned by an editable trip member.
 * @param {import('express').Request} req - Authenticated request with trip and poll IDs.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} The updated poll or an API error.
 */
const updateTripPoll = async (req, res) => {
  try {
    if (
      !mongoose.isValidObjectId(req.params.id) ||
      !mongoose.isValidObjectId(req.params.pollId)
    ) {
      return res.status(400).json({ message: 'Invalid trip or poll ID' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip || !getTripRole(trip, req.user.id)) {
      return res.status(404).json({ message: 'Trip not found' });
    }
    if (trip.archived) {
      return res.status(409).json({ message: 'Archived trips are read-only' });
    }
    if (!canEditTrip(trip, req.user.id)) {
      return res.status(403).json({ message: 'Trip is read-only for this member' });
    }

    const poll = await Poll.findOne({
      _id: req.params.pollId,
      tripId: trip._id,
    });
    if (!poll) {
      return res.status(404).json({ message: 'Poll not found' });
    }
    if (String(poll.createdBy) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Only the poll creator can edit this poll' });
    }
    if (poll.status !== 'active') {
      return res.status(409).json({ message: 'Closed polls are read-only' });
    }

    const draft = validatePollDraft(req.body);
    if (draft.error) {
      return res.status(400).json({ message: draft.error });
    }

    poll.question = draft.question;
    poll.options = draft.options;
    poll.optionUrls = draft.optionUrls;
    poll.expiresAt = draft.expiresAt;
    await poll.save();
    return res.status(200).json(poll);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

/**
 * Manually closes an active poll as its creator or as the trip owner.
 * @param {import('express').Request} req - Request containing trip and poll IDs.
 * @param {import('express').Response} res - Express response.
 * @returns {Promise<import('express').Response>} The closed poll or an API error.
 */
const closeTripPoll = async (req, res) => {
  try {
    if (
      !mongoose.isValidObjectId(req.params.id) ||
      !mongoose.isValidObjectId(req.params.pollId)
    ) {
      return res.status(400).json({ message: 'Invalid trip or poll ID' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip || !canReadTrip(trip, req.user.id)) {
      return res.status(404).json({ message: 'Trip not found' });
    }
    if (trip.archived) {
      return res.status(409).json({ message: 'Archived trips are read-only' });
    }

    const poll = await Poll.findOne({
      _id: req.params.pollId,
      tripId: trip._id,
    });
    if (!poll) {
      return res.status(404).json({ message: 'Poll not found' });
    }

    const isOwner = String(trip.ownerId) === String(req.user.id);
    const isCreator = String(poll.createdBy) === String(req.user.id);
    if (!isOwner && !isCreator) {
      return res.status(403).json({ message: 'Only the poll creator or trip owner can close this poll' });
    }
    if (poll.status === 'closed') {
      return res.status(200).json(poll);
    }

    poll.status = 'closed';
    poll.closedAt = new Date();
    await poll.save();
    return res.status(200).json(poll);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  closeTripPoll,
  closeExpiredPoll,
  createTripPoll,
  getTripPolls,
  submitPollVote,
  updateTripPoll,
  validatePollDraft,
};
