const { normalizePollReferenceUrl } = require("./pollReferenceUrl");

/** Validates an event poll, normalizing proposals and timestamps before persistence. */
const validatePollDraft = (body, trip, now = Date.now()) => {
  const question =
    typeof body?.question === "string" ? body.question.trim() : "";
  if (!question || question.length > 160)
    return { error: "Add a poll question no longer than 160 characters." };
  if (
    !Array.isArray(body.options) ||
    body.options.length < 2 ||
    body.options.length > 6
  )
    return { error: "A poll must have between two and six options." };
  const options = [];
  for (const input of body.options) {
    if (!input || typeof input !== "object")
      return { error: "Every option needs event details." };
    const title = typeof input.title === "string" ? input.title.trim() : "";
    const address =
      typeof input.address === "string" ? input.address.trim() : "";
    if (!title || title.length > 120)
      return { error: "Every option needs a title of up to 120 characters." };
    if (!address || address.length > 1000)
      return {
        error: "Every option needs an address of up to 1000 characters.",
      };
    if (!["activity", "restaurant"].includes(input.eventType))
      return { error: "Choose Activity or Restaurant for every option." };
    if (
      input.notes != null &&
      (typeof input.notes !== "string" || input.notes.length > 5000)
    )
      return { error: "Keep notes to 5000 characters or fewer." };
    if (
      input.placeId != null &&
      (typeof input.placeId !== "string" || input.placeId.length > 500)
    )
      return { error: "Choose a valid place." };
    const reference = normalizePollReferenceUrl(input.referenceUrl ?? "");
    if (reference.error) return reference;
    options.push({
      title,
      address,
      placeId: input.placeId || null,
      eventType: input.eventType,
      notes: input.notes?.trim() ?? "",
      referenceUrl: reference.url ?? "",
    });
  }
  if (
    new Set(options.map((option) => option.title.toLowerCase())).size !==
    options.length
  )
    return { error: "Poll option titles must be unique." };
  const startTime = new Date(body.startTime);
  const endTime = new Date(body.endTime);
  const deadlinePreset = body.deadlinePreset ?? "custom";
  const durations = {
    "24hr": 86400000,
    "3days": 3 * 86400000,
    week: 7 * 86400000,
  };
  if (
    !["24hr", "3days", "week", "tripStart", "custom"].includes(deadlinePreset)
  )
    return { error: "Choose a valid voting deadline." };
  const expiresAt = new Date(
    durations[deadlinePreset]
      ? now + durations[deadlinePreset]
      : deadlinePreset === "tripStart"
        ? trip?.startDate
        : body.expiresAt,
  );
  if (
    ![startTime, endTime, expiresAt].every((value) =>
      Number.isFinite(value.getTime()),
    ) ||
    endTime <= startTime
  )
    return { error: "Choose a start time and a later end time." };
  if (expiresAt.getTime() <= now || expiresAt >= startTime)
    return {
      error: "Voting must end in the future and before the event starts.",
    };
  if (trip) {
    const first = new Date(trip.startDate).toISOString().slice(0, 10);
    const last = new Date(trip.endDate).toISOString().slice(0, 10);
    if (
      startTime.toISOString().slice(0, 10) < first ||
      endTime.toISOString().slice(0, 10) > last
    )
      return { error: "Choose a time slot within the trip dates." };
  }
  return { question, options, startTime, endTime, expiresAt, deadlinePreset };
};

/** Returns the first highest-voted proposal, including the first proposal for zero votes. */
const getPollWinner = (poll) => {
  const counts = poll.options.map(
    (option) =>
      poll.votes.filter((vote) => String(vote.optionId) === String(option._id))
        .length,
  );
  return poll.options[counts.indexOf(Math.max(...counts))];
};
module.exports = { validatePollDraft, getPollWinner };
