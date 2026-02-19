const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_FILE = path.join(__dirname, '../../db.json');

const newPassword = process.argv[2];

if (!newPassword) {
    console.error("Usage: node src/scripts/reset-auth.js <new_password>");
    process.exit(1);
}

try {
    if (!fs.existsSync(DB_FILE)) {
        console.error("Error: db.json not found. Please start the application at least once.");
        process.exit(1);
    }

    const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));

    // Ensure settings object exists
    if (!data.settings) {
        data.settings = { baseUrl: process.env.BASE_URL || "http://localhost:4000" };
    }

    // Hash and save
    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync(newPassword, salt);

    data.settings.password = hash;

    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));

    console.log("✅ Password updated successfully.");
    console.log("You can now login with: " + newPassword);

} catch (error) {
    console.error("Failed to reset password:", error.message);
}
