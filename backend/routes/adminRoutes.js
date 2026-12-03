const express = require("express");
const router = express.Router();

const {
  getAdminStatus,
  elevateUser,
  deleteUser
} = require("../controllers/adminController");

const authMiddleware = require("../middleware/authenticateToken");
const requireAdmin = require("../middleware/adminMiddleware");


router.get("/status", authMiddleware, getAdminStatus);
router.patch("/elevate", authMiddleware, requireAdmin, elevateUser);
router.delete("/users/:username", authMiddleware, requireAdmin, deleteUser);

module.exports = router;