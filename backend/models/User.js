const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,

    },

    email: {
      type: String,
      required: true,
      unique: true,
    },

    password: {
      type: String,
      required: true
    },

    isAdmin: {
      type: Boolean,
      default: false,
      select: false, //This hides it by default want to be lazy and not modify all the routes and test cases
    },

    onboardingStatus: {
      type: Number,
      default: 0,
      min: 0,
    },


    profile_picture: {
      type: String,
      required: false
    },

    friends: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    upvotedTrips: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip"
      }
    ],
    downvotedTrips: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Trip"
      }
    ]
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("User", userSchema);