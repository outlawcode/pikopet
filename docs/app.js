(() => {
  const REPO = "outlawcode/pikopet";
  const FALLBACK_DMG = "https://github.com/outlawcode/pikopet/releases/latest/download/PikoPet-1.0.0.dmg";
  const FALLBACK_ZIP = "https://github.com/outlawcode/pikopet/releases/latest/download/PikoPet-1.0.0.zip";

  // 1. Live GitHub Releases Download Counter & Latest Asset Wiring
  async function loadReleaseStats() {
    const dlText = document.getElementById("download-count-text");
    const installCount = document.getElementById("install-dl-count");
    const dmgMeta = document.getElementById("dmg-meta");
    const navVer = document.getElementById("nav-version");

    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases`, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const releases = await res.json();
      if (!Array.isArray(releases) || releases.length === 0) throw new Error("No releases");

      let totalDownloads = 0;
      for (const rel of releases) {
        for (const asset of rel.assets || []) {
          totalDownloads += asset.download_count || 0;
        }
      }

      const latest = releases[0];
      const tag = latest.tag_name || "v1.0.0";
      if (navVer) navVer.textContent = tag;

      const dmgAsset = (latest.assets || []).find((a) => a.name.endsWith(".dmg"));
      const zipAsset = (latest.assets || []).find((a) => a.name.endsWith(".zip"));

      if (dmgAsset) {
        const mb = (dmgAsset.size / (1024 * 1024)).toFixed(1);
        if (dmgMeta) dmgMeta.textContent = `${dmgAsset.name} · ${mb} MB`;
        for (const id of ["hero-dmg-btn", "nav-download", "install-dmg-btn"]) {
          const el = document.getElementById(id);
          if (el) el.href = dmgAsset.browser_download_url;
        }
      }
      if (zipAsset) {
        const zipEl = document.getElementById("hero-zip-btn");
        if (zipEl) zipEl.href = zipAsset.browser_download_url;
      }

      const formatted = totalDownloads.toLocaleString("en-US");
      const label = totalDownloads === 1 ? "1 download" : `${formatted} downloads`;
      if (dlText) dlText.textContent = label;
      if (installCount) installCount.textContent = `${tag} · ${label}`;
    } catch {
      if (dlText) {
        dlText.innerHTML = `<img src="https://img.shields.io/github/downloads/${REPO}/total?style=flat-square&color=E88B38&label=Downloads" alt="Total downloads" style="height:18px;border-radius:3px;" />`;
      }
      if (installCount) installCount.textContent = "v1.0.0 · macOS 14+";
      for (const id of ["hero-dmg-btn", "nav-download", "install-dmg-btn"]) {
        const el = document.getElementById(id);
        if (el && !el.href) el.href = FALLBACK_DMG;
      }
      const zipEl = document.getElementById("hero-zip-btn");
      if (zipEl && !zipEl.href) zipEl.href = FALLBACK_ZIP;
    }
  }

  // 2. Interactive Animated Pixel Pet Hero Stage (Uses REAL 32x32 sprite sheets!)
  const FEATURED_PETS = [
    { id: "corgi", name: "Corgi" },
    { id: "mochi", name: "Mochi" },
    { id: "kero", name: "Kero" },
    { id: "pingu", name: "Pingu" },
    { id: "finn", name: "Finn" },
    { id: "draco", name: "Draco" },
    { id: "bipboop", name: "Bipboop" },
    { id: "raccoon", name: "Bandit" },
  ];

  const MODE_CONFIG = {
    idle:   { row: 0, fps: 4.5, status: "Idle" },
    alert:  { row: 4, fps: 9.0, status: "Task Done!" },
    music:  { row: 0, fps: 5.5, status: "Music" },
    coding: { row: 0, fps: 6.5, status: "Typing" },
    quirk:  { row: 9, fps: 5.5, status: "Silly Quirk" },
  };

  let activePetID = "corgi";
  let activeMode = "idle";
  let currentSheet = new Image();
  let frameIndex = 0;
  let lastFrameTime = 0;

  const canvas = document.getElementById("hero-pet-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const stageStatus = document.getElementById("stage-status");
  const demoBubble = document.getElementById("demo-bubble");
  const stageSpeaker = document.getElementById("stage-speaker");
  const stageHeadphones = document.getElementById("stage-headphones");
  const stageLaptop = document.getElementById("stage-laptop");

  function loadHeroPet(petID) {
    activePetID = petID;
    const img = new Image();
    img.src = `assets/sprites/${petID}.png`;
    img.onload = () => {
      currentSheet = img;
    };
    document.querySelectorAll(".pet-dot-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.pet === petID);
    });
  }

  function setHeroMode(mode) {
    activeMode = mode;
    frameIndex = 0;
    const cfg = MODE_CONFIG[mode] || MODE_CONFIG.idle;
    if (stageStatus) stageStatus.textContent = cfg.status;

    document.querySelectorAll(".chip-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.demo === mode);
    });

    if (demoBubble) demoBubble.classList.toggle("hidden", mode !== "alert");
    if (stageSpeaker) stageSpeaker.classList.toggle("hidden", mode !== "music");
    if (stageHeadphones) stageHeadphones.classList.toggle("hidden", mode !== "music");
    if (stageLaptop) stageLaptop.classList.toggle("hidden", mode !== "coding");
  }

  function renderPetLoop(ts) {
    if (ctx && currentSheet.complete && currentSheet.naturalWidth >= 192) {
      const cfg = MODE_CONFIG[activeMode] || MODE_CONFIG.idle;
      const interval = 1000 / cfg.fps;
      if (ts - lastFrameTime >= interval) {
        lastFrameTime = ts;
        frameIndex = (frameIndex + 1) % 6;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const sx = frameIndex * 32;
      const sy = cfg.row * 32;
      ctx.drawImage(currentSheet, sx, sy, 32, 32, 0, 0, 128, 128);
    }
    requestAnimationFrame(renderPetLoop);
  }

  function initHeroStage() {
    const switcher = document.getElementById("stage-pet-switcher");
    if (switcher) {
      switcher.innerHTML = FEATURED_PETS.map(
        (p) => `
          <button type="button" class="pet-dot-btn ${p.id === activePetID ? "active" : ""}" data-pet="${p.id}">
            <img src="assets/pets/${p.id}.png" alt="" class="px-art" />
            <span>${p.name}</span>
          </button>`
      ).join("");
      switcher.addEventListener("click", (e) => {
        const btn = e.target.closest(".pet-dot-btn");
        if (btn) loadHeroPet(btn.dataset.pet);
      });
    }

    document.querySelectorAll(".chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => setHeroMode(btn.dataset.demo));
    });

    const closeBtn = document.getElementById("demo-bubble-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => setHeroMode("idle"));
    }

    loadHeroPet("corgi");
    setHeroMode("alert");
    requestAnimationFrame(renderPetLoop);
  }

  // 3. Real Screenshots Tabs + Lightbox
  const SHOTS = {
    main: {
      src: "assets/shots/shot_main.png",
      alt: "PikoPet Spotlight Pet Selector window on macOS",
      caption: "Spotlight Carousel with 45 companions, 10 custom 8-bit action controls, and instant custom renaming.",
    },
    quirks: {
      src: "assets/shots/shot_quirks.png",
      alt: "PikoPet 180 silly idle quirks showcase",
      caption: "Every single pet rotates through 4 unique species-specific idle antics between tasks.",
    },
    dmg: {
      src: "assets/shots/shot_dmg.png",
      alt: "PikoPet cloud-themed macOS DMG installer",
      caption: "Clean, cloud-themed macOS disk image installer—drag PikoPet into Applications and you're done.",
    },
  };

  function initScreenshots() {
    const imgEl = document.getElementById("active-shot-img");
    const capEl = document.getElementById("active-shot-caption");
    const zoomBtn = document.getElementById("zoom-shot-btn");
    const lightbox = document.getElementById("lightbox");
    const lightboxImg = document.getElementById("lightbox-img");
    const lightboxClose = document.getElementById("lightbox-close");

    function openLightbox() {
      if (!lightbox || !lightboxImg || !imgEl) return;
      lightboxImg.src = imgEl.src;
      lightboxImg.alt = imgEl.alt;
      lightbox.classList.remove("hidden");
    }

    function closeLightbox() {
      if (lightbox) lightbox.classList.add("hidden");
    }

    document.querySelectorAll(".shot-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const key = tab.dataset.shot;
        const data = SHOTS[key];
        if (!data) return;
        document.querySelectorAll(".shot-tab").forEach((t) => {
          const active = t === tab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        if (imgEl) {
          imgEl.src = data.src;
          imgEl.alt = data.alt;
        }
        if (capEl) capEl.textContent = data.caption;
      });
    });

    if (imgEl) imgEl.addEventListener("click", openLightbox);
    if (zoomBtn) zoomBtn.addEventListener("click", openLightbox);
    if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
    if (lightbox) {
      lightbox.addEventListener("click", (e) => {
        if (e.target === lightbox) closeLightbox();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeLightbox();
    });
  }

  // 4. Interactive 45-Pet Roster
  let fullRoster = [];
  let selectedRosterID = "corgi";

  function updateRosterDetail(pet) {
    selectedRosterID = pet.id;
    const idleImg = document.getElementById("detail-idle");
    const quirkImg = document.getElementById("detail-quirk");
    const nameEl = document.getElementById("detail-name");
    const spEl = document.getElementById("detail-species");
    const tagEl = document.getElementById("detail-tagline");

    if (idleImg) { idleImg.src = `assets/pets/${pet.id}.png`; idleImg.alt = `${pet.name} idle`; }
    if (quirkImg) { quirkImg.src = `assets/pets/${pet.id}_quirk.png`; quirkImg.alt = `${pet.name} quirk`; }
    if (nameEl) nameEl.textContent = pet.name;
    if (spEl) spEl.textContent = pet.species;
    if (tagEl) tagEl.textContent = pet.tagline;

    document.querySelectorAll(".pet-tile").forEach((tile) => {
      tile.classList.toggle("active", tile.dataset.id === pet.id);
    });
  }

  function renderRoster(list) {
    const grid = document.getElementById("roster-grid");
    if (!grid) return;
    grid.innerHTML = list
      .map(
        (pet) => `
        <button type="button" class="pet-tile ${pet.id === selectedRosterID ? "active" : ""}" data-id="${pet.id}">
          <img src="assets/pets/${pet.id}.png" alt="${pet.name}" class="px-art" loading="lazy" />
          <strong>${pet.name}</strong>
          <span>${pet.species}</span>
        </button>`
      )
      .join("");

    grid.querySelectorAll(".pet-tile").forEach((tile) => {
      const pet = fullRoster.find((p) => p.id === tile.dataset.id);
      if (!pet) return;
      const img = tile.querySelector("img");
      tile.addEventListener("mouseenter", () => {
        if (img) img.src = `assets/pets/${pet.id}_quirk.png`;
      });
      tile.addEventListener("mouseleave", () => {
        if (img) img.src = `assets/pets/${pet.id}.png`;
      });
      tile.addEventListener("click", () => updateRosterDetail(pet));
    });
  }

  async function initRoster() {
    try {
      const res = await fetch("assets/roster.json");
      fullRoster = await res.json();
      renderRoster(fullRoster);
      const corgi = fullRoster.find((p) => p.id === "corgi") || fullRoster[0];
      if (corgi) updateRosterDetail(corgi);
    } catch {
      // Fallback handled silently
    }

    const search = document.getElementById("roster-search");
    if (search) {
      search.addEventListener("input", () => {
        const q = search.value.trim().toLowerCase();
        const filtered = q
          ? fullRoster.filter(
              (p) =>
                p.name.toLowerCase().includes(q) ||
                p.species.toLowerCase().includes(q) ||
                p.tagline.toLowerCase().includes(q)
            )
          : fullRoster;
        renderRoster(filtered);
      });
    }

    const randBtn = document.getElementById("roster-random");
    if (randBtn) {
      randBtn.addEventListener("click", () => {
        if (!fullRoster.length) return;
        const pool = fullRoster.filter((p) => p.id !== selectedRosterID);
        const pick = pool[Math.floor(Math.random() * pool.length)] || fullRoster[0];
        updateRosterDetail(pick);
        const tile = document.querySelector(`.pet-tile[data-id="${pick.id}"]`);
        if (tile) tile.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
  }

  // 5. Copy buttons for optional CLI hooks
  function initCopyButtons() {
    document.querySelectorAll(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = document.getElementById(btn.dataset.copy);
        if (!target) return;
        try {
          await navigator.clipboard.writeText(target.textContent || "");
          const orig = btn.textContent;
          btn.textContent = "Copied!";
          setTimeout(() => { btn.textContent = orig; }, 1400);
        } catch {}
      });
    });
  }

  loadReleaseStats();
  initHeroStage();
  initScreenshots();
  initRoster();
  initCopyButtons();
})();
