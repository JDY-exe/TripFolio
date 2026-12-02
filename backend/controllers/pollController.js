const mongoose = require('mongoose');
const Poll = require('../models/Poll');
const Trip = require('../models/trip');
const { canEditTrip, canReadTrip, getTripRole } = require('../utils/tripAccess');

const MAX_POLL_OPTIONS = 6;

/**
 * Trims and validates a poll question and answer options.
 * @param {object} body - Untrusted request body.
 * @returns {{question: string, options: string[]} | {error: string}} A valid poll draft or validation error.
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

  return { question, options };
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
      status: 'active',
    }).sort({ createdAt: -1 });
    return res.status(200).json(polls);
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
    });
    await poll.save();
    return res.status(201).json(poll);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = { createTripPoll, getTripPolls, validatePollDraft };
