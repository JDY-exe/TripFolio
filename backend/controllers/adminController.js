const User = require("../models/User");
const mongoose = require("mongoose");
const Trip = require("../models/trip");
const Itinerary = require("../models/itinerary");
const Photo = require("../models/Photo");
const Event = require("../models/event");
const Reservation = require("../models/Reservation");
const TripInvitation = require("../models/TripInvitation");
const Friendship = require("../models/Friendship");

// Check current user's admin status
const getAdminStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select("+isAdmin");

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({
      isAdmin: user.isAdmin,
    });

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};


// Elevate an existing user to admin
const elevateUser = async (req, res) => {
  try {
    const { username } = req.body;

    if (!username?.trim()) {
      return res.status(400).json({
        message: "Username is required"
      });
    }

    const user = await User.findOne({
      username: username.trim()
    }).select("+isAdmin");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    if (user.isAdmin) {
      return res.status(400).json({
        message: "User is already an admin",
      });
    }

    user.isAdmin = true;
    await user.save();

    return res.status(200).json({
      message: "User successfully elevated to admin",
    });

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};
const deleteUser = async (req, res) => {
  try {
    const username = decodeURIComponent(req.params.username || "").trim();

    if (!username) {
      return res.status(400).json({
        message: "Username is required"
      });
    }

    const user = await User.findOne({ username }).select("+isAdmin");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    if (String(user._id) === String(req.user.id)) {
      return res.status(400).json({
        message: "You cannot delete your own account"
      });
    }

    if (user.isAdmin) {
      const adminCount = await User.countDocuments({ isAdmin: true });

      if (adminCount <= 1) {
        return res.status(400).json({
          message: "Cannot delete the last admin account"
        });
      }
    }

    const userId = user._id;
    let tripIds = [];
    let itineraryIds = [];
    let photoFileIds = [];
    let tripProfilePictureIds = [];

    await mongoose.connection.transaction(async (session) => {
      const ownedTrips = await Trip.find({
        ownerId: userId
      })
        .select("_id profilePictureId")
        .session(session);

      tripIds = ownedTrips.map((trip) => trip._id);

      tripProfilePictureIds = ownedTrips
        .map((trip) => trip.profilePictureId)
        .filter(Boolean);


      const itineraries = await Itinerary.find({
        tripId: { $in: tripIds }
      })
        .select("_id")
        .session(session);

      itineraryIds = itineraries.map((itinerary) => itinerary._id);

      const photos = await Photo.find({
        trip: { $in: tripIds }
      })
        .select("fileId")
        .session(session);
      photoFileIds = photos
        .map((photo) => photo.fileId)
        .filter(Boolean);

      await Event.deleteMany(
        { itineraryID: { $in: itineraryIds } },
        { session }
      );

      await Itinerary.deleteMany(
        { tripId: { $in: tripIds } },
        { session }
      );
      await Reservation.deleteMany(
        { trip: { $in: tripIds } },
        { session }
      );
      await Photo.deleteMany(
        { trip: { $in: tripIds } },
        { session }
      );

      await TripInvitation.deleteMany(
        {
          $or: [
            { trip: { $in: tripIds } },
            { recipient: userId },
            { ownerId: userId }
          ]
        },
        { session }
      );

      await Trip.deleteMany(
        { ownerId: userId },
        { session }
      );
      await Trip.updateMany(
        { ownerId: { $ne: userId }, users: userId },
        {
          $pull: {
            users: userId,
            hiddenUsers: userId
          }
        },
        { session }
      );
      await User.updateMany(
        { _id: { $ne: userId } },
        {
          $pull: {
            friends: userId,
            upvotedTrips: { $in: tripIds },
            downvotedTrips: { $in: tripIds }
          }
        },
        { session }
      );

      await Friendship.deleteMany(
        {
          $or: [
            { requester: userId },
            { recipient: userId }
          ]
        },
        { session }
      );

      await User.deleteOne(
        { _id: userId },
        { session }
      );
    });
    const db = mongoose.connection.db;
    const deleteGridFsFiles = async (bucketName, fileIds) => {
      if (!fileIds.length) return [];
      const bucket = new mongoose.mongo.GridFSBucket(db, {
        bucketName
      });
      const failures = [];
      for (const fileId of fileIds) {
        try {
          const fileExists = await db
            .collection(`${bucketName}.files`)
            .findOne({ _id: fileId });

          if (fileExists) {
            await bucket.delete(fileId);
          }
        } catch (error) {
          console.error(
            `Failed to delete GridFS file ${fileId}:`,
            error
          );

          failures.push(String(fileId));
        }
      }

      return failures;
    };
    const coverFailures = await deleteGridFsFiles(
      "tripProfilePictures",
      tripProfilePictureIds
    );
    const photoBucketName = "tripPhotos";
    let photoFailures = [];
    if (photoFileIds.length && photoBucketName) {
      photoFailures = await deleteGridFsFiles(
        photoBucketName,
        photoFileIds
      );
    } else if (photoFileIds.length) {
      photoFailures = photoFileIds.map(String);
      console.warn(
        "Photo GridFS cleanup skipped: PHOTO_GRIDFS_BUCKET is not configured."
      );
    }
    return res.status(200).json({
      message: `${username} and their owned trips were deleted successfully`,
      deleted: {
        trips: tripIds.length,
        itineraries: itineraryIds.length,
        photos: photoFileIds.length
      },
      storageCleanupWarnings: {
        tripCovers: coverFailures,
        photos: photoFailures
      }
    });
  } catch (error) {
    console.error("Error deleting user:", error);
    return res.status(500).json({
      message: "Error deleting user",
      error: error.message
    });
  }
};

const makeTripPrivate = async (req, res) => {
  try {
    const { tripId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({
        message: "Invalid trip ID"
      });
    }

    const trip = await Trip.findById(tripId);

    if (!trip) {
      return res.status(404).json({
        message: "Trip not found"
      });
    }

    if (!trip.isPublic) {
      return res.status(400).json({
        message: "Trip is already private"
      });
    }

    trip.isPublic = false;
    await trip.save();

    return res.status(200).json({
      message: "Trip successfully made private",
      trip: {
        _id: trip._id,
        name: trip.name,
        isPublic: trip.isPublic
      }
    });

  } catch (error) {
    console.error("Error making trip private:", error);

    return res.status(500).json({
      message: "Error making trip private",
      error: error.message
    });
  }
};

const getUserPublicTrips = async (req, res) => {
  try {
    const username = decodeURIComponent(
      req.params.username || ""
    ).trim();

    if (!username) {
      return res.status(400).json({
        message: "Username is required"
      });
    }

    const user = await User.findOne({ username })
      .select("_id username");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    const trips = await Trip.find({
      ownerId: user._id,
      isPublic: true
    })
      .select("_id name location startDate endDate")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      username: user.username,
      trips: trips.map((trip) => ({
        tripId: String(trip._id),
        name: trip.name,
        location: trip.location,
        startDate: trip.startDate,
        endDate: trip.endDate
      }))
    });

  } catch (error) {
    console.error("Error retrieving user's public trips:", error);

    return res.status(500).json({
      message: "Error retrieving public trips",
      error: error.message
    });
  }
};

module.exports = {
  getAdminStatus,
  elevateUser,
  deleteUser,
  makeTripPrivate,
  getUserPublicTrips
};