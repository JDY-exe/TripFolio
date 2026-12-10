// One-time cleanup. Deletes only old polls whose options are strings or slot is absent.
const path = require("node:path");
require("dotenv").config({
  path: path.join(__dirname, "..", ".env"),
  quiet: true,
});
const mongoose = require("mongoose");

/** Removes obsolete polls without touching events or newly published proposal polls. */
const run = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const result = await mongoose.connection.collection("polls").deleteMany({
      $or: [
        { startTime: { $exists: false } },
        { "options.0": { $type: "string" } },
      ],
    });
    console.log(`Deleted ${result.deletedCount} legacy polls.`);
  } finally {
    await mongoose.disconnect();
  }
};
run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
