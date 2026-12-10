const mongoose = require("mongoose");

const proposalPlaceLocationSchema = new mongoose.Schema(
  {
    city: { type: String, default: null },
    region: { type: String, default: null },
    country: { type: String, default: null },
    countryCode: { type: String, default: null },
    continent: { type: String, default: null },
  },
  { _id: false },
);

const proposalSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  address: { type: String, required: true, trim: true, maxlength: 1000 },
  placeId: { type: String, default: null },
  eventType: { type: String, enum: ["activity", "restaurant"], required: true },
  lat: Number,
  lng: Number,
  placeLocation: { type: proposalPlaceLocationSchema, default: null },
  locationSearchTerms: { type: [String], default: [] },
  notes: { type: String, default: "", maxlength: 5000 },
  referenceUrl: { type: String, default: "" },
});
const pollSchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Trip",
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    question: { type: String, required: true, trim: true, maxlength: 160 },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    deadlinePreset: {
      type: String,
      enum: ["24hr", "3days", "week", "tripStart", "custom"],
      default: "custom",
    },
    votingStartedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
    options: {
      type: [proposalSchema],
      validate: (value) => value.length >= 2 && value.length <= 6,
    },
    status: {
      type: String,
      enum: ["active", "closed", "cancelled"],
      default: "active",
    },
    closedAt: { type: Date, default: null },
    winningOptionId: { type: mongoose.Schema.Types.ObjectId, default: null },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      default: null,
    },
    votes: {
      type: [
        {
          userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
          },
          optionId: { type: mongoose.Schema.Types.ObjectId, required: true },
        },
      ],
      default: [],
    },
  },
  { timestamps: true, optimisticConcurrency: true },
);
pollSchema.index({ status: 1, expiresAt: 1 });
module.exports = mongoose.model("Poll", pollSchema);
