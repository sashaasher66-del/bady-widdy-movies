
let movies = [];
let filter = "all";

const PREMIUM_PRICE = 500;
const MERCHANT_CODE = "45743846";
const MERCHANT_PHONE = "0703830585";

const grid = document.querySelector("#movieGrid");
const empty = document.querySelector("#emptyState");

function escapeHTML(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

async function readResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "Hitilafu imetokea. Jaribu tena.");
  }
  return data;
}

function render() {
  const searchInput = document.querySelector("#searchInput");
  const q = searchInput ? searchInput.value.trim().toLowerCase() : "";

  const list = movies.filter(m =>
    (filter === "all" || m.badge === filter || m.genre === filter) &&
    String(m.title || "").toLowerCase().includes(q)
  );

  grid.innerHTML = list.map(m => `
    <article class="movie-card"
      data-id="${escapeHTML(m.id)}"
      data-title="${escapeHTML(m.title)}">
      <div class="poster">
        <img src="${escapeHTML(m.poster || "")}"
          alt="${escapeHTML(m.title)}" loading="lazy">
        <span class="tag ${m.badge === "premium" ? "premium" : "free"}">
          ${m.badge === "premium" ? "PREMIUM" : "FREE"}
        </span>
        <div class="play"><span>▶</span></div>
      </div>
      <div class="movie-info">
        <h3>${escapeHTML(m.title)}</h3>
        <p>${escapeHTML(m.type || "Movie")}</p>
      </div>
    </article>
  `).join("");

  empty.hidden = list.length !== 0;

  const sectionTitle = document.querySelector("#sectionTitle");
  if (sectionTitle) {
    sectionTitle.textContent =
      filter === "all" ? "Movies Zote" :
      filter === "free" ? "Movies za Bure" :
      filter === "premium" ? "Premium Movies" :
      filter === "action" ? "Action Movies" : "Drama Movies";
  }
}

async function loadUploadedMovies() {
  try {
    const response = await fetch("https://bady-widdy-movies.onrender.com/api/movies");
    if (!response.ok) throw new Error("Imeshindwa kupata movies");

    const uploaded = await response.json();

    movies = uploaded.map(m => ({
      ...m,
      type: "Movie",
      img: m.poster || ""
    }));

    render();
  } catch (error) {
    console.error("Movies hazijapakiwa:", error);
    movies = [];
    render();
    toast("Imeshindikana kupata movies. Jaribu tena.");
  }
}

function openPaymentInstructions(movie) {
  const overlay = document.createElement("div");

  overlay.style.cssText = `
    position:fixed;inset:0;background:rgba(0,0,0,.96);
    z-index:99999;display:flex;align-items:center;
    justify-content:center;padding:18px;overflow:auto;
  `;

  const box = document.createElement("div");
  box.style.cssText = `
    width:100%;max-width:450px;background:#171717;
    padding:22px;border-radius:14px;color:white;
    text-align:center;max-height:90vh;overflow:auto;
  `;

  box.innerHTML = `
    <h2>🔒 PREMIUM MOVIE</h2>

    <p>Movie: <b>${escapeHTML(movie.title)}</b></p>

    <p style="font-size:22px;color:#ffcc00">
      Bei: <b>TSh ${PREMIUM_PRICE}</b>
    </p>

    <div style="background:#252525;padding:15px;border-radius:10px">
      <p>Lipa kupitia <b>Mixx by Yas</b></p>
      <p>Lipa Namba: <b style="color:#ffcc00">${MERCHANT_CODE}</b></p>
      <p>Namba iliyosajiliwa: <b>${MERCHANT_PHONE}</b></p>
    </div>

    <p style="color:#ccc;line-height:1.5">
      Lipa TSh ${PREMIUM_PRICE}, kisha jaza taarifa za muamala hapa chini.
      Admin atahakiki malipo kabla ya kukutumia code.
    </p>

    <form id="paymentForm">
      <input id="customerPhone" type="tel"
        placeholder="Namba yako ya simu"
        required
        style="box-sizing:border-box;width:100%;padding:13px;margin:7px 0;border-radius:7px;border:1px solid #555;background:#252525;color:white">

      <input id="transactionRef" type="text"
        placeholder="Namba ya kumbukumbu ya muamala"
        required
        style="box-sizing:border-box;width:100%;padding:13px;margin:7px 0;border-radius:7px;border:1px solid #555;background:#252525;color:white">

      <button type="submit"
        style="width:100%;padding:14px;background:#e50914;color:white;border:0;border-radius:8px;font-size:16px;margin-top:10px">
        TUMA TAARIFA ZA MALIPO
      </button>
    </form>

    <div id="paymentMessage" style="margin-top:12px;color:#ffcc00"></div>

    <div id="unlockArea" hidden style="margin-top:20px;border-top:1px solid #444;padding-top:15px">
      <h3>🔑 FUNGUA MOVIE</h3>
      <p style="color:#ccc">
        Baada ya Admin kuthibitisha malipo na kukutumia code,
        iweke hapa.
      </p>

      <form id="unlockForm">
        <input id="unlockCode" type="text"
          placeholder="Ingiza Unlock Code"
          required
          style="box-sizing:border-box;width:100%;padding:13px;margin:7px 0;border-radius:7px;border:1px solid #555;background:#252525;color:white">

        <button type="submit"
          style="width:100%;padding:14px;background:#168b42;color:white;border:0;border-radius:8px;font-size:16px;margin-top:10px">
          FUNGUA MOVIE
        </button>
      </form>

      <div id="unlockMessage" style="margin-top:12px"></div>
    </div>
  `;

  const close = document.createElement("button");
  close.textContent = "Funga";
  close.style.cssText = `
    width:100%;padding:13px;background:#444;
    color:white;border:0;border-radius:8px;
    font-size:16px;margin-top:15px;
  `;
  close.onclick = () => overlay.remove();

  box.append(close);
  overlay.append(box);
  document.body.append(overlay);

  const paymentForm = box.querySelector("#paymentForm");
  const paymentMessage = box.querySelector("#paymentMessage");
  const unlockArea = box.querySelector("#unlockArea");
  const unlockForm = box.querySelector("#unlockForm");
  const unlockMessage = box.querySelector("#unlockMessage");

  paymentForm.addEventListener("submit", async e => {
    e.preventDefault();

    const phone = box.querySelector("#customerPhone").value.trim();
    const reference = box.querySelector("#transactionRef").value.trim();

    const submitButton = paymentForm.querySelector("button");
    submitButton.disabled = true;
    submitButton.textContent = "INATUMA...";

    try {
      const response = await fetch("https://bady-widdy-movies.onrender.com/api/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          movieId: movie.id,
          customerPhone: phone,
          transactionRef: reference
        })
      });

      const data = await readResponse(response);

      paymentMessage.textContent =
        "✅ " + (data.message ||
        "Ombi limepokelewa. Subiri Admin athibitishe malipo.");

      paymentMessage.style.color = "#39d66b";
      paymentForm.hidden = true;
      unlockArea.hidden = false;

    } catch (error) {
      paymentMessage.textContent = "❌ " + error.message;
      paymentMessage.style.color = "#ff7777";
      submitButton.disabled = false;
      submitButton.textContent = "JARIBU TENA";
    }
  });

  unlockForm.addEventListener("submit", async e => {
    e.preventDefault();

    const code = box.querySelector("#unlockCode").value.trim();
    const submitButton = unlockForm.querySelector("button");

    submitButton.disabled = true;
    submitButton.textContent = "INAHakiki...";

    try {
      const response = await fetch("https://bady-widdy-movies.onrender.com/api/unlock", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          movieId: movie.id,
          unlockCode: code
        })
      });

      const data = await readResponse(response);

      if (!data.success || !data.video) {
        throw new Error("Movie haijafunguliwa. Jaribu tena.");
      }

      overlay.remove();

      openPlayer({
        ...movie,
        video: data.video,
        badge: "premium"
      });

    } catch (error) {
      unlockMessage.textContent = "❌ " + error.message;
      unlockMessage.style.color = "#ff7777";
      submitButton.disabled = false;
      submitButton.textContent = "JARIBU TENA";
    }
  });

  overlay.addEventListener("click", e => {
    if (e.target === overlay) overlay.remove();
  });
}

async function openPlayer(movie) {
  let videoUrl = movie.video || "";
  let downloadUrl = "";

  try {
    // FREE MOVIE: PATA LINK YA MUDA KUTOKA R2
    if (movie.badge === "free") {
      const response = await fetch(
        "https://bady-widdy-movies.onrender.com/api/movies/" +
        encodeURIComponent(movie.id) +
        "/stream"
      );

      const data = await readResponse(response);

      if (!data.success || !data.video) {
        throw new Error("Imeshindwa kupata video.");
      }

      videoUrl = data.video;
      downloadUrl = data.download || data.video;
    }

    if (!videoUrl) {
      throw new Error("Video hii bado haijapakiwa.");
    }

    const overlay = document.createElement("div");

    overlay.style.cssText = `
      position:fixed;inset:0;background:rgba(0,0,0,.95);
      z-index:99999;display:flex;align-items:center;
      justify-content:center;padding:15px;overflow:auto;
    `;

    const box = document.createElement("div");

    box.style.cssText = `
      width:100%;max-width:850px;background:#151515;
      padding:15px;border-radius:12px;color:white;
    `;

    const heading = document.createElement("h2");
    heading.textContent = movie.title;

    const video = document.createElement("video");
    video.src = videoUrl;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;

    video.style.cssText =
      "width:100%;max-height:65vh;background:black;border-radius:8px";

    const close = document.createElement("button");

    close.textContent = "✕ Funga";

    close.style.cssText = `
      margin-top:12px;padding:12px 20px;
      border:0;border-radius:6px;background:#e50914;
      color:white;font-size:16px;
    `;

    close.onclick = () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
      overlay.remove();
    };

    if (movie.badge === "free") {
      const download = document.createElement("a");

      download.href = downloadUrl;
      download.textContent = "⬇ PAKUA MOVIE";

      download.style.cssText = `
        display:block;text-align:center;margin-top:12px;
        padding:14px;background:#e50914;color:white;
        text-decoration:none;border-radius:8px;font-weight:bold;
      `;

      box.append(heading, video, download, close);

    } else {
      box.append(heading, video, close);
    }

    overlay.onclick = e => {
      if (e.target === overlay) close.click();
    };

    overlay.append(box);
    document.body.append(overlay);

  } catch (error) {
    toast("❌ " + error.message);
  }
}

function toast(msg) {
  const t = document.querySelector("#toast");
  if (!t) {
    alert(msg);
    return;
  }
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2300);
}

document.querySelectorAll(".filter").forEach(b =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".filter").forEach(x =>
      x.classList.remove("active")
    );
    b.classList.add("active");
    filter = b.dataset.filter;
    render();
  })
);

document.querySelector("#searchBtn").addEventListener("click", () => {
  document.querySelector("#searchWrap").classList.toggle("show");
  document.querySelector("#searchInput").focus();
});

document.querySelector("#searchInput").addEventListener("input", render);

document.querySelector("#clearSearch").addEventListener("click", () => {
  document.querySelector("#searchInput").value = "";
  render();
});

const drawer = document.querySelector("#drawer");
const scrim = document.querySelector("#scrim");

function closeDrawer() {
  drawer.classList.remove("open");
  scrim.classList.remove("show");
}

document.querySelector("#menuBtn").addEventListener("click", () => {
  drawer.classList.add("open");
  scrim.classList.add("show");
});

document.querySelector("#closeDrawer").addEventListener("click", closeDrawer);
scrim.addEventListener("click", closeDrawer);

document.querySelectorAll(".drawer a").forEach(a =>
  a.addEventListener("click", closeDrawer)
);

grid.addEventListener("click", e => {
  const card = e.target.closest(".movie-card");
  if (!card) return;

  const movie = movies.find(m =>
    String(m.id) === card.dataset.id
  ) || movies.find(m => m.title === card.dataset.title);

  if (!movie) return;

  if (movie.badge === "premium") {
    openPaymentInstructions(movie);
  } else {
    openPlayer(movie);
  }
});

document.querySelector("#profileBtn").addEventListener("click", () =>
  toast("Sehemu ya akaunti itaongezwa hatua inayofuata.")
);

document.querySelector("#browseBtn").addEventListener("click", () =>
  document.querySelector("#movies").scrollIntoView({ behavior: "smooth" })
);

document.querySelector("#viewAll").addEventListener("click", () => {
  filter = "all";
  document.querySelectorAll(".filter").forEach(x =>
    x.classList.toggle("active", x.dataset.filter === "all")
  );
  render();
});

document.querySelector("#year").textContent = new Date().getFullYear();

document.querySelectorAll(".nav-item").forEach(a =>
  a.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(x =>
      x.classList.remove("selected")
    );
    a.classList.add("selected");
  })
);

render();
loadUploadedMovies();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("./sw.js").catch(() => {})
  );
}

