const mongoose = require('mongoose');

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
    status: {
      type: String,
      enum: ['active', 'closed'],
      default: 'active',
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Poll', pollSchema);
