require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const User = require("./models/User");
const Turf = require("./models/Turf");
const Booking = require("./models/Booking");
const Payment = require("./models/Payment");

const DEMO_USERS = [
  {
    name: "Admin",
    email: "admin@turfbook.test",
    password: "Admin@123",
    role: "admin",
  },
  {
    name: "Rahim Uddin",
    email: "owner@turfbook.test",
    password: "Owner@123",
    role: "owner",
  },
  {
    name: "Karim Sheikh",
    email: "owner2@turfbook.test",
    password: "Owner@123",
    role: "owner",
  },
  {
    name: "Tanvir Hasan",
    email: "player@turfbook.test",
    password: "Player@123",
    role: "player",
  },
  {
    name: "Sakib Rahman",
    email: "player2@turfbook.test",
    password: "Player@123",
    role: "player",
  },
  {
    name: "Arif Chowdhury",
    email: "player3@turfbook.test",
    password: "Player@123",
    role: "player",
  },
];

const img = (id) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=80`;

function turfData(owner, owner2) {
  return [
    {
      owner: owner._id,
      name: "Mirpur Green Arena",
      area: "Mirpur",
      address: "Road 5, Mirpur 10, Dhaka",
      sportType: "Football",
      surface: "Artificial Grass",
      capacity: 14,
      pricePerHour: 1500,
      rating: 4.8,
      totalReviews: 42,
      image: img("photo-1522778119026-d647f0596c20"),
      facilities: ["Floodlights", "Changing Room", "Parking", "Drinking Water"],
      description:
        "A well-maintained 7-a-side artificial grass turf in the heart of Mirpur with bright floodlights for night matches.",
    },
    {
      owner: owner._id,
      name: "Uttara Kick Zone",
      area: "Uttara",
      address: "Sector 11, Uttara, Dhaka",
      sportType: "Football",
      surface: "Artificial Grass",
      capacity: 12,
      pricePerHour: 1800,
      rating: 4.7,
      totalReviews: 35,
      image: img("photo-1579952363873-27f3bade9f55"),
      facilities: ["Floodlights", "Shower", "Parking"],
      description:
        "Premium 6-a-side turf near Uttara Sector 11 with new-generation artificial grass and a sitting gallery for friends.",
    },
    {
      owner: owner2._id,
      name: "Dhanmondi Lake Turf",
      area: "Dhanmondi",
      address: "Road 8/A, Dhanmondi, Dhaka",
      sportType: "Multi-sport",
      surface: "Artificial Grass",
      capacity: 16,
      pricePerHour: 2500,
      rating: 4.9,
      totalReviews: 61,
      image: img("photo-1459865264687-595d652de67e"),
      facilities: [
        "Floodlights",
        "Changing Room",
        "Cafeteria",
        "Parking",
        "First Aid",
      ],
      description:
        "Spacious multi-sport turf beside Dhanmondi Lake, perfect for football and box cricket with a cafeteria for post-match adda.",
    },
    {
      owner: owner._id,
      name: "Mohammadpur Sports Hub",
      area: "Mohammadpur",
      address: "Tajmahal Road, Mohammadpur, Dhaka",
      sportType: "Cricket",
      surface: "Artificial Grass",
      capacity: 16,
      pricePerHour: 1600,
      rating: 4.6,
      totalReviews: 28,
      image: img("photo-1531415074968-036ba1b575da"),
      facilities: ["Floodlights", "Practice Net", "Drinking Water"],
      description:
        "Box cricket specialists with a proper pitch strip, practice net and high side netting so the ball never gets lost.",
    },
    {
      owner: owner2._id,
      name: "Bashundhara Elite Turf",
      area: "Bashundhara",
      address: "Block C, Bashundhara R/A, Dhaka",
      sportType: "Football",
      surface: "Natural Grass",
      capacity: 22,
      pricePerHour: 3000,
      rating: 4.9,
      totalReviews: 54,
      image: img("photo-1517466787929-bc90951d0974"),
      facilities: [
        "Floodlights",
        "Changing Room",
        "Shower",
        "Parking",
        "Gallery",
      ],
      description:
        "Full-size natural grass ground in Bashundhara R/A for 11-a-side matches, corporate tournaments and weekend leagues.",
    },
    {
      owner: owner._id,
      name: "Badda United Arena",
      area: "Badda",
      address: "Merul Badda, Dhaka",
      sportType: "Football",
      surface: "Artificial Grass",
      capacity: 14,
      pricePerHour: 1200,
      rating: 4.5,
      totalReviews: 19,
      image: img("photo-1489944440615-453fc2b6a9a9"),
      facilities: ["Floodlights", "Parking"],
      description:
        "Budget-friendly 7-a-side turf in Badda with a friendly local crowd and easy booking for evening slots.",
    },
    {
      owner: owner2._id,
      name: "Banani Indoor Court",
      area: "Banani",
      address: "Road 11, Banani, Dhaka",
      sportType: "Badminton",
      surface: "Indoor Court",
      capacity: 8,
      pricePerHour: 1000,
      rating: 4.7,
      totalReviews: 23,
      image: img("photo-1622279457486-62dcc4a431d6"),
      facilities: ["Air Conditioning", "Changing Room", "Racket Rental"],
      description:
        "Air-conditioned indoor badminton court in Banani with professional flooring and racket rental available at the desk.",
    },
    {
      owner: owner._id,
      name: "Gulshan Weekend Ground",
      area: "Gulshan",
      address: "Gulshan Avenue, Dhaka",
      sportType: "Multi-sport",
      surface: "Natural Grass",
      capacity: 20,
      pricePerHour: 2800,
      rating: 4.8,
      totalReviews: 47,
      image: img("photo-1553778263-73a83bab9b0c"),
      facilities: ["Floodlights", "Gallery", "Cafeteria", "Parking"],
      description:
        "Green open ground in Gulshan for weekend football and cricket, popular with corporate teams and university clubs.",
    },
    {
      owner: owner2._id,
      name: "Jatrabari Playfield",
      area: "Jatrabari",
      address: "Demra Road, Jatrabari, Dhaka",
      sportType: "Cricket",
      surface: "Concrete",
      capacity: 14,
      pricePerHour: 900,
      rating: 4.4,
      totalReviews: 15,
      image: img("photo-1593341646782-e0b495cff86d"),
      facilities: ["Floodlights", "Drinking Water"],
      description:
        "Affordable concrete playfield in Jatrabari, great for tape-tennis cricket and evening practice sessions.",
    },
  ];
}

// "YYYY-MM-DD" for a date offset from today, e.g. dateOffset(2) = day after tomorrow
function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function seed() {
  await connectDB();
  console.log("Connected to MongoDB. Seeding demo data...");

  // 1) Users (upsert by email, reset demo password/role/unblock)
  // returnDocument: "after" = give us the document AFTER the update/insert.
  const users = {};
  for (const demo of DEMO_USERS) {
    const hashed = await bcrypt.hash(demo.password, 10);
    const user = await User.findOneAndUpdate(
      { email: demo.email },
      {
        name: demo.name,
        email: demo.email,
        password: hashed,
        role: demo.role,
        isBlocked: false,
        authProvider: "local",
      },
      { upsert: true, returnDocument: "after" },
    );
    users[demo.email] = user;
  }
  const owner = users["owner@turfbook.test"];
  const owner2 = users["owner2@turfbook.test"];
  const player = users["player@turfbook.test"];
  const player2 = users["player2@turfbook.test"];
  const player3 = users["player3@turfbook.test"];
  console.log(`Users ready: ${DEMO_USERS.length}`);

  // 2) Turfs (upsert by name)
  const turfs = [];
  for (const data of turfData(owner, owner2)) {
    const turf = await Turf.findOneAndUpdate({ name: data.name }, data, {
      upsert: true,
      returnDocument: "after",
    });
    turfs.push(turf);
  }
  console.log(`Turfs ready: ${turfs.length}`);

  // 3) Sample bookings + payments so every dashboard shows real-looking data.
  //    Only demo players' old bookings/payments are removed first.
  const demoPlayerIds = [player._id, player2._id, player3._id];
  await Payment.deleteMany({ player: { $in: demoPlayerIds } });
  await Booking.deleteMany({ player: { $in: demoPlayerIds } });

  const samples = [
    // player, turf index, date offset, start, end, status, paymentStatus
    {
      player,
      turf: turfs[0],
      date: dateOffset(-3),
      startHour: 18,
      endHour: 20,
      status: "Completed",
      paymentStatus: "Paid",
    },
    {
      player,
      turf: turfs[1],
      date: dateOffset(2),
      startHour: 19,
      endHour: 21,
      status: "Approved",
      paymentStatus: "Paid",
    },
    {
      player,
      turf: turfs[2],
      date: dateOffset(4),
      startHour: 17,
      endHour: 19,
      status: "Pending",
      paymentStatus: "Paid",
    },
    {
      player: player2,
      turf: turfs[0],
      date: dateOffset(1),
      startHour: 20,
      endHour: 22,
      status: "Pending",
      paymentStatus: "Paid",
    },
    {
      player: player2,
      turf: turfs[4],
      date: dateOffset(-1),
      startHour: 16,
      endHour: 18,
      status: "Completed",
      paymentStatus: "Paid",
    },
    {
      player: player3,
      turf: turfs[3],
      date: dateOffset(3),
      startHour: 18,
      endHour: 20,
      status: "Approved",
      paymentStatus: "Paid",
    },
    {
      player: player3,
      turf: turfs[5],
      date: dateOffset(-5),
      startHour: 19,
      endHour: 20,
      status: "Cancelled",
      paymentStatus: "Paid",
    },
    {
      player: player2,
      turf: turfs[6],
      date: dateOffset(5),
      startHour: 7,
      endHour: 9,
      status: "Pending",
      paymentStatus: "Unpaid",
    },
  ];

  let paymentCount = 0;
  for (const [index, s] of samples.entries()) {
    const totalPrice = (s.endHour - s.startHour) * s.turf.pricePerHour;
    const booking = await Booking.create({
      player: s.player._id,
      turf: s.turf._id,
      owner: s.turf.owner,
      date: s.date,
      startHour: s.startHour,
      endHour: s.endHour,
      totalPrice,
      status: s.status,
      paymentStatus: s.paymentStatus,
    });
    if (s.paymentStatus === "Paid") {
      await Payment.create({
        booking: booking._id,
        player: s.player._id,
        amount: totalPrice,
        currency: "bdt",
        method: "Stripe",
        transactionId: `seed_demo_payment_${index + 1}`,
        status: "Paid",
      });
      paymentCount += 1;
    }
  }
  console.log(
    `Bookings ready: ${samples.length}, payments ready: ${paymentCount}`,
  );

  console.log("\nDemo logins:");
  console.log("  Admin : admin@turfbook.test  / Admin@123");
  console.log("  Owner : owner@turfbook.test  / Owner@123");
  console.log("  Player: player@turfbook.test / Player@123");
  console.log("\nSeed complete.");
  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error("Seed failed:", error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
