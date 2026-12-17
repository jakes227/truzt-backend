// Run this from the truzt-backend folder:
//   node src/scripts/createAdmin.js "Your Name" "you@example.com" "yourPassword123"
//
// This is intentionally NOT an HTTP endpoint - admin accounts should not be
// publicly self-registerable. Use this script (or run it again to add more
// admins) whenever you need to create an admin account.

require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Admin = require("../models/Admin");

async function main() {
  const [, , name, email, password, phone] = process.argv;

  if (!name || !email || !password) {
    console.log("Usage: node src/scripts/createAdmin.js \"Full Name\" \"email@example.com\" \"password\" [phone]");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);

  const existing = await Admin.findOne({ email: email.toLowerCase() });
  if (existing) {
    console.log(`❌ An admin with email ${email} already exists.`);
    process.exit(1);
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  const admin = await Admin.create({
    name,
    email: email.toLowerCase(),
    password: hashedPassword,
    phone: phone || undefined,
  });

  console.log(`✅ Admin created: ${admin.email} (id: ${admin._id})`);
  process.exit(0);
}

main().catch((error) => {
  console.error("Failed to create admin:", error.message);
  process.exit(1);
});
