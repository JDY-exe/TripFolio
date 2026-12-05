const mongoose = require('mongoose');
const { normalizePollReferenceUrl } = require('../utils/pollReferenceUrl');

const pollSchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    question: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    options: {
      type: [String],
      required: true,
      validate: {
        validator: (options) =>
          options.length >= 2 &&
          options.length <= 6 &&
          options.every(
            (option) =>
              option.trim().length > 0 && option.trim().length <= 120,
          ) &&
          new Set(options.map((option) => option.trim().toLowerCase())).size ===
            options.length,
        message: 'Polls require two to six unique, non-empty options.',
      },
    },
    optionUrls: {
      type: [String],
      default: [],
      validate: {
        validator: function validateOptionUrls(urls) {
          if (urls.length === 0) return true;
          return (
            urls.length === this.options.length &&
            urls.every((url) => !normalizePollReferenceUrl(url).error)
          );
        },
        message: 'Reference links must be valid HTTP or HTTPS URLs.',
      },
    },
    status: {
      type: String,
      enum: ['active', 'closed'],
      default: 'active',
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    votes: {
      type: [
        {
          userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          optionIndex: {
            type: Number,
            required: true,
            min: 0,
          },
        },
      ],
      default: [],
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Poll', pollSchema);
