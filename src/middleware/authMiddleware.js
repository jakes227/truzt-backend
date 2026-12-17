const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");

async function protectAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ success: false, message: "Not authorized - no token provided" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const admin = await Admin.findById(decoded.id);

    if (!admin) {
      return res.status(401).json({ success: false, message: "Not authorized - admin no longer exists" });
    }

    req.admin = { id: admin._id, name: admin.name, email: admin.email, role: admin.role };
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Not authorized - invalid or expired token" });
  }
}

module.exports = { protectAdmin };
