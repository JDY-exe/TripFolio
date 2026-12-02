const express = require("express");
const router = express.Router();

const {
  getAdminStatus,
  elevateUser,
} = require("../controllers/adminController");

const authMiddleware = require("../middleware/authenticateToken");
const requireAdmin = require("../middleware/adminMiddleware");

// Check current user's admin status
router.get("/status", authMiddleware, getAdminStatus);

// Elevate another user (admins only)
router.patch("/elevate", authMiddleware, requireAdmin, elevateUser);

module.exports = router;