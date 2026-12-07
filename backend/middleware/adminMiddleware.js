const User = require("../models/User");

const requireAdmin = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .select("+isAdmin");

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    if (!user.isAdmin) {
      return res.status(403).json({
        message: "Admin access required",
      });
    }

    next();
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};

module.exports = requireAdmin;