
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const protect = (req, res, next) => {
  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      success: false,
      message: "Authentication configuration error",
    });
  }

  const match = /^Bearer\s+([^\s]+)$/i.exec(req.headers.authorization || "");
  if (!match) {
    return res.status(401).json({
      success: false,
      message: "Not authorized. Token missing.",
    });
  }

  try {
    const decoded = jwt.verify(match[1], process.env.JWT_SECRET);
    if (
      typeof decoded !== "object" ||
      !decoded.userId ||
      !mongoose.isValidObjectId(decoded.userId)
    ) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Invalid or expired token.",
      });
    }

    req.userId = decoded.userId;
    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Not authorized. Invalid or expired token.",
    });
  }
};

module.exports = { protect };
