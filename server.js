
const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin === "https://bady-widdy-movies-website.onrender.com") {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});
const PORT = 3000;
const PASSWORD = process.env.ADMIN_PASSWORD;

if (!PASSWORD) {
  console.log("Weka ADMIN_PASSWORD kwanza.");
  process.exit(1);
}

const dir = path.join(__dirname, "uploads");
const db = path.join(__dirname, "movies.json");
const paymentDb = path.join(__dirname, "payments.json");

fs.mkdirSync(path.join(dir, "posters"), { recursive: true });

if (!fs.existsSync(db)) fs.writeFileSync(db, "[]");
if (!fs.existsSync(paymentDb)) fs.writeFileSync(paymentDb, "[]");

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));
app.use("/uploads", express.static(dir));

const PRICE = 500;
const MERCHANT_CODE = "45743846";
const MERCHANT_PHONE = "0703830585";

const tokens = new Set();

function readDB(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function saveDB(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// ADMIN LOGIN
app.post("/api/login", (req, res) => {
  if (req.body.password !== PASSWORD) {
    return res.status(401).json({ message: "Password si sahihi" });
  }

  const token = crypto.randomBytes(32).toString("hex");
  tokens.add(token);

  res.json({ success: true, token });
});

// ADMIN AUTHENTICATION
function admin(req, res, next) {
  const token = req.headers.authorization?.replace("Bearer ", "");

  if (!token || !tokens.has(token)) {
    return res.status(401).json({ message: "Admin pekee" });
  }

  next();
}

// MOVIES LIST
app.get("/api/movies", (req, res) => {
  res.json(readDB(db));
});

// UPLOAD SETTINGS
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, file.fieldname === "poster"
      ? path.join(dir, "posters")
      : dir);
  },
  filename: (req, file, cb) => {
    cb(
      null,
      crypto.randomUUID() + path.extname(file.originalname)
    );
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }
});

// UPLOAD MOVIE
app.post(
  "/api/movies",
  admin,
  upload.fields([
    { name: "movie", maxCount: 1 },
    { name: "poster", maxCount: 1 }
  ]),
  (req, res) => {
    if (!req.files?.movie) {
      return res.status(400).json({ message: "Chagua movie" });
    }

    const movies = readDB(db);

    const movie = {
      id: crypto.randomUUID(),
      title: req.body.title || "Movie mpya",
      genre: req.body.genre || "drama",
      badge: req.body.badge === "premium" ? "premium" : "free",
      video: "/uploads/" + req.files.movie[0].filename,
      poster: req.files.poster
        ? "/uploads/posters/" + req.files.poster[0].filename
        : ""
    };

    movies.push(movie);
    saveDB(db, movies);

    res.json({ success: true, movie });
  }
);

// EDIT MOVIE
app.put("/api/movies/:id", admin, (req, res) => {
  const movies = readDB(db);
  const index = movies.findIndex(m => m.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ message: "Movie haijapatikana" });
  }

  const { title, genre, badge } = req.body;

  if (title !== undefined) movies[index].title = title;
  if (genre !== undefined) movies[index].genre = genre;

  if (badge !== undefined) {
    movies[index].badge = badge === "premium" ? "premium" : "free";
  }

  saveDB(db, movies);

  res.json({
    success: true,
    message: "Movie imebadilishwa!",
    movie: movies[index]
  });
});

// DELETE MOVIE
app.delete("/api/movies/:id", admin, (req, res) => {
  const movies = readDB(db);
  const movie = movies.find(m => m.id === req.params.id);

  if (!movie) {
    return res.status(404).json({ message: "Movie haijapatikana" });
  }

  const remaining = movies.filter(m => m.id !== req.params.id);
  saveDB(db, remaining);

  function removeUpload(url) {
    if (!url || !url.startsWith("/uploads/")) return;

    const filename = url.slice("/uploads/".length);
    const filePath = path.resolve(dir, filename);

    if (!filePath.startsWith(dir + path.sep)) return;

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  removeUpload(movie.video);
  removeUpload(movie.poster);

  res.json({ success: true, message: "Movie imefutwa!" });
});

// CUSTOMER SUBMITS PAYMENT REQUEST
app.post("/api/payments", (req, res) => {
  const { movieId, customerPhone, transactionRef } = req.body;

  if (!movieId || !customerPhone || !transactionRef) {
    return res.status(400).json({
      message: "Jaza movie, namba ya simu na namba ya muamala."
    });
  }

  const phone = String(customerPhone).trim();
  const reference = String(transactionRef).trim();

  if (!/^[0-9+]{9,15}$/.test(phone)) {
    return res.status(400).json({ message: "Namba ya simu si sahihi." });
  }

  if (reference.length < 4 || reference.length > 100) {
    return res.status(400).json({ message: "Namba ya muamala si sahihi." });
  }

  const movies = readDB(db);
  const movie = movies.find(m => m.id === movieId);

  if (!movie || movie.badge !== "premium") {
    return res.status(404).json({ message: "Premium movie haijapatikana." });
  }

  const payments = readDB(paymentDb);

  const duplicate = payments.some(p =>
    p.transactionRef.toLowerCase() === reference.toLowerCase()
  );

  if (duplicate) {
    return res.status(409).json({
      message: "Namba hii ya muamala imeshatumika."
    });
  }

  const payment = {
    id: crypto.randomUUID(),
    movieId,
    movieTitle: movie.title,
    customerPhone: phone,
    transactionRef: reference,
    amount: PRICE,
    status: "pending",
    codeHash: null,
    redeemed: false,
    createdAt: new Date().toISOString()
  };

  payments.push(payment);
  saveDB(paymentDb, payments);

  res.json({
    success: true,
    message: "Ombi limepokelewa. Subiri Admin athibitishe malipo.",
    paymentId: payment.id,
    amount: PRICE,
    merchantCode: MERCHANT_CODE,
    merchantPhone: MERCHANT_PHONE
  });
});

// ADMIN VIEW PAYMENT REQUESTS
app.get("/api/payments", admin, (req, res) => {
  const payments = readDB(paymentDb);

  res.json(payments.map(p => ({
    id: p.id,
    movieId: p.movieId,
    movieTitle: p.movieTitle,
    customerPhone: p.customerPhone,
    transactionRef: p.transactionRef,
    amount: p.amount,
    status: p.status,
    redeemed: p.redeemed,
    createdAt: p.createdAt
  })));
});

// ADMIN APPROVES PAYMENT AFTER CHECKING MIXx RECORD
app.put("/api/payments/:id/approve", admin, (req, res) => {
  const payments = readDB(paymentDb);
  const payment = payments.find(p => p.id === req.params.id);

  if (!payment) {
    return res.status(404).json({ message: "Ombi halijapatikana." });
  }

  if (payment.status === "approved") {
    return res.status(400).json({ message: "Malipo haya yameshathibitishwa." });
  }

  const movies = readDB(db);
  const movie = movies.find(m => m.id === payment.movieId);

  if (!movie || movie.badge !== "premium") {
    return res.status(404).json({ message: "Movie haipatikani." });
  }

  const unlockCode = crypto.randomBytes(6).toString("hex").toUpperCase();

  payment.status = "approved";
  payment.codeHash = crypto
    .createHash("sha256")
    .update(unlockCode)
    .digest("hex");

  saveDB(paymentDb, payments);

  res.json({
    success: true,
    message: "Malipo yamethibitishwa.",
    customerPhone: payment.customerPhone,
    movieTitle: payment.movieTitle,
    unlockCode
  });
});

// CUSTOMER USES UNLOCK CODE ONCE
app.post("/api/unlock", (req, res) => {
  const { movieId, unlockCode } = req.body;

  if (!movieId || !unlockCode) {
    return res.status(400).json({ message: "Weka code ya kufungua movie." });
  }

  const codeHash = crypto
    .createHash("sha256")
    .update(String(unlockCode).trim().toUpperCase())
    .digest("hex");

  const payments = readDB(paymentDb);

  const payment = payments.find(p =>
    p.movieId === movieId &&
    p.status === "approved" &&
    !p.redeemed &&
    p.codeHash === codeHash
  );

  if (!payment) {
    return res.status(403).json({
      message: "Code si sahihi, imeshatumika au haijathibitishwa."
    });
  }

  const movies = readDB(db);
  const movie = movies.find(m => m.id === movieId);

  if (!movie) {
    return res.status(404).json({ message: "Movie haipatikani." });
  }

  payment.redeemed = true;
  payment.redeemedAt = new Date().toISOString();
  saveDB(paymentDb, payments);

  res.json({
    success: true,
    message: "Movie imefunguliwa.",
    video: movie.video
  });
});

// START SERVER
app.listen(PORT, "0.0.0.0", () => {
  console.log("BADY WIDDY MOVIES server imewashwa!");
  console.log("http://localhost:" + PORT);
});

