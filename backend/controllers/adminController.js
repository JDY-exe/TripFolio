const User = require("../models/User");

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
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        message: "User ID is required",
      });
    }

    const user = await User.findById(userId)
      .select("+isAdmin");

    if (!user) {
      return res.status(404).json({
        message: "User not found",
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

module.exports = {
  getAdminStatus,
  elevateUser,
};