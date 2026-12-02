const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand
} = require("@aws-sdk/client-s3");

const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const app = express();
const PORT = process.env.PORT || 3000;
const PASSWORD = process.env.ADMIN_PASSWORD;

const BUCKET = process.env.R2_BUCKET;

if (!PASSWORD) {
  console.error("ADMIN_PASSWORD haijawekwa.");
  process.exit(1);
}

if (
  !BUCKET ||
  !process.env.R2_ENDPOINT ||
  !process.env.R2_ACCESS_KEY_ID ||
  !process.env.R2_SECRET_ACCESS_KEY
) {
  console.error("R2 Environment Variables hazijakamilika.");
  process.exit(1);
}

// CLOUDFLARE R2 CONNECTION
const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY
  }
});

// CORS
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (
    origin === "https://bady-widdy-movies-website.onrender.com"
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS"
  );

  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

app.use(express.json({ limit: "1mb" }));

// DATABASE FILES
const db = path.join(__dirname, "movies.json");
const paymentDb = path.join(__dirname, "payments.json");

const tempDir = path.join(__dirname, "uploads", "temp");

fs.mkdirSync(tempDir, { recursive: true });

if (!fs.existsSync(db)) {
  fs.writeFileSync(db, "[]");
}

if (!fs.existsSync(paymentDb)) {
  fs.writeFileSync(paymentDb, "[]");
}

// PUBLIC WEBSITE FILES
app.use(express.static(__dirname));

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

function cleanTemp(file) {
  if (file && file.path && fs.existsSync(file.path)) {
    fs.unlinkSync(file.path);
  }
}

function cleanTitle(title) {
  return String(title || "movie")
    .replace(/[^\w-]+/g, "-")
    .slice(0, 80);
}

// GENERATE TEMPORARY R2 LINK
async function signedVideo(key, downloadName) {
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ResponseContentDisposition: downloadName
      ? `attachment; filename="${downloadName}"`
      : "inline"
  });

  return getSignedUrl(s3, command, {
    expiresIn: 900
  });
}

// UPLOAD FILE TO R2
async function uploadToR2(file, folder) {
  const extension = path.extname(file.originalname) || "";

  const key =
    folder + "/" + crypto.randomUUID() + extension;

  const stat = fs.statSync(file.path);

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: fs.createReadStream(file.path),
      ContentLength: stat.size,
      ContentType: file.mimetype || "application/octet-stream",
      ContentDisposition: "inline"
    })
  );

  return key;
}

// DELETE FILE FROM R2
async function deleteFromR2(key) {
  if (!key) return;

  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key
    })
  );
}

// ADMIN LOGIN
app.post("/api/login", (req, res) => {
  if (req.body.password !== PASSWORD) {
    return res.status(401).json({
      message: "Password si sahihi"
    });
  }

  const token = crypto.randomBytes(32).toString("hex");

  tokens.add(token);

  res.json({
    success: true,
    token
  });
});

// ADMIN AUTHENTICATION
function admin(req, res, next) {
  const token = req.headers.authorization?.replace(
    "Bearer ",
    ""
  );

  if (!token || !tokens.has(token)) {
    return res.status(401).json({
      message: "Admin pekee"
    });
  }

  next();
}

// MOVIES LIST
app.get("/api/movies", async (req, res) => {
  try {
    const movies = readDB(db);

    const result = await Promise.all(
      movies.map(async movie => {
        let poster = "";

        if (movie.posterKey) {
          poster = await signedVideo(movie.posterKey);
        }

        return {
          id: movie.id,
          title: movie.title,
          genre: movie.genre,
          badge: movie.badge,
          poster,
          video: ""
        };
      })
    );

    res.json(result);

  } catch (error) {
    console.error("Movies error:", error);

    res.status(500).json({
      message: "Imeshindwa kupata movies."
    });
  }
});

// FREE MOVIE STREAM
app.get("/api/movies/:id/stream", async (req, res) => {
  try {
    const movies = readDB(db);

    const movie = movies.find(
      m => m.id === req.params.id
    );

    if (!movie) {
      return res.status(404).json({
        message: "Movie haipatikani."
      });
    }

    if (movie.badge !== "free") {
      return res.status(403).json({
        message: "Movie hii ni Premium."
      });
    }

    if (!movie.videoKey) {
      return res.status(404).json({
        message: "Video haipatikani R2."
      });
    }

    const video = await signedVideo(movie.videoKey);

    const download = await signedVideo(
      movie.videoKey,
      cleanTitle(movie.title) + ".mp4"
    );

    res.json({
      success: true,
      video,
      download
    });

  } catch (error) {
    console.error("Stream error:", error);

    res.status(500).json({
      message: "Imeshindwa kufungua video."
    });
  }
});

// UPLOAD SETTINGS
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, tempDir);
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
  limits: {
    fileSize: 500 * 1024 * 1024
  }
});

// UPLOAD MOVIE AND POSTER TO R2
app.post(
  "/api/movies",
  admin,
  upload.fields([
    { name: "movie", maxCount: 1 },
    { name: "poster", maxCount: 1 }
  ]),
  async (req, res) => {
    let videoKey = null;
    let posterKey = null;

    try {
      if (!req.files?.movie?.[0]) {
        return res.status(400).json({
          message: "Chagua movie."
        });
      }

      const movieFile = req.files.movie[0];
      const posterFile = req.files.poster?.[0];

      videoKey = await uploadToR2(
        movieFile,
        "movies"
      );

      if (posterFile) {
        posterKey = await uploadToR2(
          posterFile,
          "posters"
        );
      }

      const movies = readDB(db);

      const movie = {
        id: crypto.randomUUID(),
        title: req.body.title || "Movie mpya",
        genre: req.body.genre || "drama",
        badge:
          req.body.badge === "premium"
            ? "premium"
            : "free",
        videoKey,
        posterKey
      };

      movies.push(movie);

      saveDB(db, movies);

      res.json({
        success: true,
        message: "Movie imepakiwa R2!",
        movie: {
          id: movie.id,
          title: movie.title,
          genre: movie.genre,
          badge: movie.badge
        }
      });

    } catch (error) {
      console.error("Upload error:", error);

      try {
        await deleteFromR2(videoKey);
        await deleteFromR2(posterKey);
      } catch (cleanupError) {
        console.error("Cleanup error:", cleanupError);
      }

      res.status(500).json({
        message: "Upload imeshindwa. Jaribu tena."
      });

    } finally {
      for (const file of Object.values(req.files || {}).flat()) {
        cleanTemp(file);
      }
    }
  }
);

// EDIT MOVIE
app.put("/api/movies/:id", admin, (req, res) => {
  try {
    const movies = readDB(db);

    const index = movies.findIndex(
      m => m.id === req.params.id
    );

    if (index === -1) {
      return res.status(404).json({
        message: "Movie haijapatikana"
      });
    }

    const { title, genre, badge } = req.body;

    if (title !== undefined) {
      movies[index].title = title;
    }

    if (genre !== undefined) {
      movies[index].genre = genre;
    }

    if (badge !== undefined) {
      movies[index].badge =
        badge === "premium" ? "premium" : "free";
    }

    saveDB(db, movies);

    res.json({
      success: true,
      message: "Movie imebadilishwa!",
      movie: movies[index]
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Imeshindwa kubadilisha movie."
    });
  }
});

// DELETE MOVIE
app.delete("/api/movies/:id", admin, async (req, res) => {
  try {
    const movies = readDB(db);

    const movie = movies.find(
      m => m.id === req.params.id
    );

    if (!movie) {
      return res.status(404).json({
        message: "Movie haijapatikana"
      });
    }

    await deleteFromR2(movie.videoKey);
    await deleteFromR2(movie.posterKey);

    const remaining = movies.filter(
      m => m.id !== req.params.id
    );

    saveDB(db, remaining);

    res.json({
      success: true,
      message: "Movie imefutwa!"
    });

  } catch (error) {
    console.error("Delete error:", error);

    res.status(500).json({
      message: "Imeshindwa kufuta movie."
    });
  }
});

// CUSTOMER SUBMITS PAYMENT REQUEST
app.post("/api/payments", (req, res) => {
  try {
    const {
      movieId,
      customerPhone,
      transactionRef
    } = req.body;

    if (!movieId || !customerPhone || !transactionRef) {
      return res.status(400).json({
        message: "Jaza movie, namba ya simu na namba ya muamala."
      });
    }

    const phone = String(customerPhone).trim();
    const reference = String(transactionRef).trim();

    if (!/^[0-9+]{9,15}$/.test(phone)) {
      return res.status(400).json({
        message: "Namba ya simu si sahihi."
      });
    }

    if (reference.length < 4 || reference.length > 100) {
      return res.status(400).json({
        message: "Namba ya muamala si sahihi."
      });
    }

    const movies = readDB(db);

    const movie = movies.find(
      m => m.id === movieId
    );

    if (!movie || movie.badge !== "premium") {
      return res.status(404).json({
        message: "Premium movie haijapatikana."
      });
    }

    const payments = readDB(paymentDb);

    const duplicate = payments.some(p =>
      p.transactionRef.toLowerCase() ===
      reference.toLowerCase()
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

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Imeshindwa kutuma ombi."
    });
  }
});

// ADMIN VIEW PAYMENT REQUESTS
app.get("/api/payments", admin, (req, res) => {
  try {
    const payments = readDB(paymentDb);

    res.json(
      payments.map(p => ({
        id: p.id,
        movieId: p.movieId,
        movieTitle: p.movieTitle,
        customerPhone: p.customerPhone,
        transactionRef: p.transactionRef,
        amount: p.amount,
        status: p.status,
        redeemed: p.redeemed,
        createdAt: p.createdAt
      }))
    );

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Imeshindwa kupata malipo."
    });
  }
});

// ADMIN APPROVES PAYMENT
app.put(
  "/api/payments/:id/approve",
  admin,
  (req, res) => {
    try {
      const payments = readDB(paymentDb);

      const payment = payments.find(
        p => p.id === req.params.id
      );

      if (!payment) {
        return res.status(404).json({
          message: "Ombi halijapatikana."
        });
      }

      if (payment.status === "approved") {
        return res.status(400).json({
          message: "Malipo haya yameshathibitishwa."
        });
      }

      const movies = readDB(db);

      const movie = movies.find(
        m => m.id === payment.movieId
      );

      if (!movie || movie.badge !== "premium") {
        return res.status(404).json({
          message: "Movie haipatikani."
        });
      }

      const unlockCode = crypto
        .randomBytes(6)
        .toString("hex")
        .toUpperCase();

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

    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: "Imeshindwa kuthibitisha malipo."
      });
    }
  }
);

// CUSTOMER USES UNLOCK CODE ONCE
app.post("/api/unlock", async (req, res) => {
  try {
    const { movieId, unlockCode } = req.body;

    if (!movieId || !unlockCode) {
      return res.status(400).json({
        message: "Weka code ya kufungua movie."
      });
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

    const movie = movies.find(
      m => m.id === movieId
    );

    if (!movie || !movie.videoKey) {
      return res.status(404).json({
        message: "Movie haipatikani."
      });
    }

    // CREATE TEMPORARY LINK BEFORE REDEEMING CODE
    const video = await signedVideo(movie.videoKey);

    payment.redeemed = true;
    payment.redeemedAt = new Date().toISOString();

    saveDB(paymentDb, payments);

    res.json({
      success: true,
      message: "Movie imefunguliwa.",
      video
    });

  } catch (error) {
    console.error("Unlock error:", error);

    res.status(500).json({
      message: "Imeshindwa kufungua movie."
    });
  }
});

// START SERVER
app.listen(PORT, "0.0.0.0", () => {
  console.log("BADY WIDDY MOVIES server imewashwa!");
  console.log("Cloudflare R2 imeunganishwa.");
  console.log("Port:", PORT);
});
