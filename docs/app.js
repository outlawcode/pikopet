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

      renderLiveChangelog(releases);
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

  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderLiveChangelog(releases) {
    const container = document.getElementById("changelog-list");
    if (!container || !Array.isArray(releases) || releases.length <= 1) return;

    const entries = releases.slice(0, 5).map((rel) => {
      const ver = escapeHTML(rel.tag_name || "v1.0.0");
      const dateStr = rel.published_at
        ? new Date(rel.published_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : "";
      const rawLines = (rel.body || "")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.startsWith("- ") || l.startsWith("* "))
        .slice(0, 5);

      const bullets = rawLines.length
        ? rawLines
            .map((line) => {
              const cleaned = escapeHTML(line.replace(/^[-*]\s+/, "")).replace(
                /\*\*(.+?)\*\*/g,
                "<strong>$1</strong>"
              );
              return `<li>${cleaned}</li>`;
            })
            .join("")
        : `<li>${escapeHTML(rel.name || "Release update")}</li>`;

      return `
        <article class="changelog-entry">
          <div class="changelog-meta">
            <span class="changelog-ver">${ver}</span>
            <span class="changelog-date">${escapeHTML(dateStr)}</span>
          </div>
          <ul class="changelog-bullets">${bullets}</ul>
        </article>`;
    });

    container.innerHTML = entries.join("");
  }

  // 2. Interactive Animated Pixel Pet Hero Stage (5 compact iconic pets in 1 clean row!)
  const FEATURED_PETS = [
    { id: "corgi", name: "Corgi" },
    { id: "mochi", name: "Mochi" },
    { id: "kero", name: "Kero" },
    { id: "pingu", name: "Pingu" },
    { id: "finn", name: "Finn" },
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

  // 3. Real Screenshots Tabs + Stageshow Animated Walkthrough Toggle + Lightbox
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
  };

  function initScreenshots() {
    const stageshowPanel = document.getElementById("stageshow-panel");
    const staticPanel = document.getElementById("static-shot-panel");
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
        document.querySelectorAll(".shot-tab").forEach((t) => {
          const active = t === tab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });

        if (key === "walkthrough") {
          if (stageshowPanel) stageshowPanel.classList.remove("hidden");
          if (staticPanel) staticPanel.classList.add("hidden");
          return;
        }

        const data = SHOTS[key];
        if (!data) return;
        if (stageshowPanel) stageshowPanel.classList.add("hidden");
        if (staticPanel) staticPanel.classList.remove("hidden");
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

  // 3.5 STAGESHOW 5-Beat Choreographed Cursor Walkthrough (Measured Targets, Zero Hardcoded Coords!)
  function initStageshowDemo() {
    const viewport = document.getElementById("ss-viewport");
    if (!viewport) return;

    const sheets = { corgi: new Image(), finn: new Image() };
    sheets.corgi.src = "assets/sprites/corgi.png";
    sheets.finn.src = "assets/sprites/finn.png";

    const mainCanvas = document.getElementById("ss-main-canvas");
    const mirrorCanvas = document.getElementById("ss-mirror-canvas");
    const satCanvas = document.getElementById("ss-sat-canvas");
    const mainCtx = mainCanvas ? mainCanvas.getContext("2d") : null;
    const mirrorCtx = mirrorCanvas ? mirrorCanvas.getContext("2d") : null;
    const satCtx = satCanvas ? satCanvas.getContext("2d") : null;

    const cursorEl = document.getElementById("ss-cursor");
    const ringEl = document.getElementById("ss-click-ring");
    const toggleBtn = document.getElementById("ss-toggle-play");
    const replayBtn = document.getElementById("ss-replay");

    const state = {
      pet: "corgi",
      page: "pets",
      row: 0,
      tryingBeanie: false,
      wearingBeanie: false,
      stars: 54,
      beat: 0,
      playing: true,
      runToken: 0,
    };

    // Real 6-frame sprite loop for Spotlight, Mirror & Desktop Satellite!
    let ssFrame = 0;
    let ssLastTs = 0;
    function renderStageshowSprites(ts) {
      const fps = state.row === 9 ? 5.2 : state.row === 6 ? 8.2 : 4.5;
      if (ts - ssLastTs >= 1000 / fps) {
        ssLastTs = ts;
        ssFrame = (ssFrame + 1) % 6;
      }
      const img = sheets[state.pet];
      if (img && img.complete && img.naturalWidth >= 192) {
        const sx = ssFrame * 32;
        const sy = state.row * 32;
        if (mainCtx) {
          mainCtx.imageSmoothingEnabled = false;
          mainCtx.clearRect(0, 0, 116, 116);
          mainCtx.drawImage(img, sx, sy, 32, 32, 0, 0, 116, 116);
        }
        if (mirrorCtx) {
          const mirrorRow = state.tryingBeanie || state.wearingBeanie ? 6 : 0;
          mirrorCtx.imageSmoothingEnabled = false;
          mirrorCtx.clearRect(0, 0, 92, 92);
          mirrorCtx.drawImage(img, sx, mirrorRow * 32, 32, 32, 0, 0, 92, 92);
        }
        if (satCtx) {
          const satRow = state.wearingBeanie ? 6 : state.row;
          satCtx.imageSmoothingEnabled = false;
          satCtx.clearRect(0, 0, 96, 96);
          satCtx.drawImage(img, sx, satRow * 32, 32, 32, 0, 0, 96, 96);
        }
      }
      requestAnimationFrame(renderStageshowSprites);
    }

    function syncUI() {
      const isFinn = state.pet === "finn";
      const petName = isFinn ? "Finn" : "Corgi";
      const species = isFinn ? "Friendly Shark" : "Pembroke Corgi";

      // Sidebar nav highlight & page crossfade (chrome stays steady!)
      document.getElementById("ss-nav-pets")?.classList.toggle("active", state.page === "pets");
      document.getElementById("ss-nav-care")?.classList.toggle("active", state.page === "care");
      document.getElementById("ss-page-pets")?.classList.toggle("active", state.page === "pets");
      document.getElementById("ss-page-care")?.classList.toggle("active", state.page === "care");

      // Sidebar summary footer
      const sbImg = document.getElementById("ss-sb-pet-img");
      if (sbImg) sbImg.src = `assets/pets/${state.pet}.png`;
      const sbName = document.getElementById("ss-sb-pet-name");
      if (sbName) sbName.textContent = petName;
      const sbStars = document.getElementById("ss-sb-stars");
      if (sbStars) sbStars.textContent = String(state.stars);

      // Spotlight pet details & neighbors
      const lN = document.getElementById("ss-left-neighbor");
      const rN = document.getElementById("ss-right-neighbor");
      if (lN) lN.src = isFinn ? "assets/pets/corgi.png" : "assets/pets/shiba.png";
      if (rN) rN.src = isFinn ? "assets/pets/kero.png" : "assets/pets/finn.png";

      const pName = document.getElementById("ss-pet-name");
      const pSp = document.getElementById("ss-pet-species");
      const pIdx = document.getElementById("ss-pet-idx");
      const pDesc = document.getElementById("ss-pet-desc");
      if (pName) pName.textContent = petName;
      if (pSp) pSp.textContent = species;
      if (pIdx) pIdx.textContent = isFinn ? "16 / 45" : "4 / 45";
      if (pDesc) {
        if (state.row === 9 && isFinn) {
          pDesc.textContent = "Dorsal Fin Cruise — sinks under blue pixel waves leaving only its shark fin gliding.";
        } else {
          pDesc.textContent = isFinn
            ? "Cheery blue shark who zooms through ocean waves with a big grin."
            : "Big-eared loaf dog with an unstoppable bouncy waddle.";
        }
      }

      // Action buttons & quirk keycaps
      const isQuirk = state.row === 9;
      document.getElementById("ss-act-chill")?.classList.toggle("active", !isQuirk);
      document.getElementById("ss-act-goof")?.classList.toggle("active", isQuirk);
      const goofLbl = document.getElementById("ss-goof-label");
      if (goofLbl) goofLbl.textContent = isQuirk ? "Goof 1/4" : "Goof";
      document.getElementById("ss-quirk-keys")?.classList.toggle("hidden", !isQuirk);

      // Bottom magnifying strip
      document.getElementById("ss-strip-corgi")?.classList.toggle("active", !isFinn);
      document.getElementById("ss-strip-finn")?.classList.toggle("active", isFinn);

      // Accessories on Spotlight, Mirror & Desktop Satellite
      document.getElementById("ss-main-acc")?.classList.toggle("hidden", !state.wearingBeanie);
      document.getElementById("ss-mirror-acc")?.classList.toggle("hidden", !(state.tryingBeanie || state.wearingBeanie));
      document.getElementById("ss-sat-acc")?.classList.toggle("hidden", !state.wearingBeanie);
      document.getElementById("ss-sat-heart")?.classList.toggle("hidden", !state.wearingBeanie);

      // Care & Wardrobe Mirror state
      const careStars = document.getElementById("ss-care-stars");
      if (careStars) careStars.textContent = String(state.stars);
      document.getElementById("ss-mirror-box")?.classList.toggle("trying", state.tryingBeanie);
      document.getElementById("ss-mirror-badge")?.classList.toggle("hidden", !state.tryingBeanie);
      document.getElementById("ss-mirror-status")?.classList.toggle("hidden", state.tryingBeanie);
      document.getElementById("ss-buy-row")?.classList.toggle("hidden", !state.tryingBeanie);

      document.getElementById("ss-w-none")?.classList.toggle("active", !state.wearingBeanie && !state.tryingBeanie);
      const noneSt = document.getElementById("ss-w-none-status");
      if (noneSt) noneSt.textContent = state.wearingBeanie ? "Owned" : "Wearing";

      const beanieTile = document.getElementById("ss-w-beanie");
      const beanieSt = document.getElementById("ss-w-beanie-status");
      if (beanieTile) {
        beanieTile.classList.toggle("trying", state.tryingBeanie);
        beanieTile.classList.toggle("active", state.wearingBeanie);
      }
      if (beanieSt) {
        beanieSt.classList.toggle("cost", !state.tryingBeanie && !state.wearingBeanie);
        beanieSt.textContent = state.tryingBeanie ? "Trying On" : state.wearingBeanie ? "Wearing" : "★ 25";
      }

      // Desktop Satellite caption
      const satFoot = document.getElementById("ss-sat-foot");
      if (satFoot) {
        const moodWord = state.wearingBeanie ? "Wearing Beanie!" : state.row === 9 ? "Dorsal Fin Cruise" : "Chill";
        satFoot.textContent = `${petName} · ${moodWord}`;
      }

      // Beat progress pills
      document.querySelectorAll(".ss-beat-pill").forEach((pill) => {
        pill.classList.toggle("active", Number(pill.dataset.beat) === state.beat);
      });
    }

    function moveCursorTo(targetName, fx = 0.78, fy = 0.62) {
      const target = viewport.querySelector(`[data-ss-target="${targetName}"]`);
      if (!target || !cursorEl) return;
      const vr = viewport.getBoundingClientRect();
      const tr = target.getBoundingClientRect();
      if (vr.width === 0 || tr.width === 0) return;
      const x = tr.left - vr.left + tr.width * fx;
      const y = tr.top - vr.top + tr.height * fy;
      cursorEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }

    function sleep(ms, token) {
      return new Promise((resolve) => {
        setTimeout(() => resolve(state.playing && state.runToken === token), ms);
      });
    }

    async function clickPulse(targetEl, token) {
      if (!cursorEl) return false;
      cursorEl.classList.add("pressing");
      if (targetEl) targetEl.classList.add("pressed");
      if (ringEl) {
        ringEl.classList.remove("burst");
        void ringEl.offsetWidth;
        ringEl.classList.add("burst");
      }
      const ok = await sleep(150, token);
      cursorEl.classList.remove("pressing");
      if (targetEl) targetEl.classList.remove("pressed");
      return ok;
    }

    function animateStarCount(from, to) {
      let cur = from;
      const step = () => {
        if (cur <= to) {
          state.stars = to;
          syncUI();
          return;
        }
        cur = Math.max(to, cur - 3);
        state.stars = cur;
        syncUI();
        setTimeout(step, 26);
      };
      step();
    }

    function resetToOpening() {
      state.pet = "corgi";
      state.page = "pets";
      state.row = 0;
      state.tryingBeanie = false;
      state.wearingBeanie = false;
      state.stars = 54;
      state.beat = 0;
      syncUI();
    }

    async function runLoop(startBeat = 0) {
      const token = ++state.runToken;

      while (state.playing && state.runToken === token) {
        // Opening calm poster frame
        if (startBeat === 0) {
          resetToOpening();
          if (!(await sleep(850, token))) return;

          // BEAT 1: Slide Spotlight from Corgi -> Finn
          moveCursorTo("btn-next", 0.58, 0.58);
          if (!(await sleep(740, token))) return;
          if (!(await clickPulse(document.getElementById("ss-btn-next"), token))) return;
          const wrap = document.querySelector(".ss-center-pet-wrap");
          if (wrap) wrap.classList.add("switching");
          if (!(await sleep(160, token))) return;
          state.pet = "finn";
          syncUI();
          if (wrap) wrap.classList.remove("switching");
          if (!(await sleep(1350, token))) return;
        }

        // BEAT 2: Trigger Finn's Silly Quirk ("Goof")
        if (startBeat <= 1) {
          if (startBeat === 1) {
            resetToOpening();
            state.pet = "finn";
            syncUI();
            if (!(await sleep(300, token))) return;
          }
          state.beat = 1;
          syncUI();
          moveCursorTo("btn-goof", 0.80, 0.62);
          if (!(await sleep(740, token))) return;
          if (!(await clickPulse(document.getElementById("ss-act-goof"), token))) return;
          state.row = 9;
          syncUI();
          if (!(await sleep(2350, token))) return;
        }

        // BEAT 3: Open Care & Wardrobe Live Mirror
        if (startBeat <= 2) {
          if (startBeat === 2) {
            resetToOpening();
            state.pet = "finn";
            state.row = 9;
            syncUI();
            if (!(await sleep(250, token))) return;
          }
          state.beat = 2;
          syncUI();
          moveCursorTo("nav-care", 0.82, 0.60);
          if (!(await sleep(740, token))) return;
          if (!(await clickPulse(document.getElementById("ss-nav-care"), token))) return;
          state.page = "care";
          state.row = 0;
          syncUI();
          if (!(await sleep(1250, token))) return;
        }

        // BEAT 4: Try On Knit Beanie -> Buy -> Desktop Satellite immediately wears it!
        if (startBeat <= 3) {
          if (startBeat === 3) {
            resetToOpening();
            state.pet = "finn";
            state.page = "care";
            syncUI();
            if (!(await sleep(250, token))) return;
          }
          state.beat = 3;
          syncUI();
          moveCursorTo("tile-beanie", 0.72, 0.64);
          if (!(await sleep(740, token))) return;
          if (!(await clickPulse(document.getElementById("ss-w-beanie"), token))) return;
          state.tryingBeanie = true;
          syncUI();
          if (!(await sleep(1300, token))) return;

          moveCursorTo("btn-buy", 0.72, 0.62);
          if (!(await sleep(700, token))) return;
          if (!(await clickPulse(document.getElementById("ss-btn-buy"), token))) return;
          state.tryingBeanie = false;
          state.wearingBeanie = true;
          animateStarCount(54, 29);
          syncUI();

          // Payoff hold (2.4s so viewer enjoys beanie-wearing Finn on Mirror + Desktop Satellite!)
          if (!(await sleep(2400, token))) return;
        }

        // Caused clean reset: click Pets in sidebar to loop cleanly!
        moveCursorTo("nav-pets", 0.78, 0.60);
        if (!(await sleep(680, token))) return;
        if (!(await clickPulse(document.getElementById("ss-nav-pets"), token))) return;
        startBeat = 0;
      }
    }

    // Beat pill manual jump controls
    document.querySelectorAll(".ss-beat-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const beatIdx = Number(pill.dataset.beat) || 0;
        state.playing = true;
        if (toggleBtn) toggleBtn.textContent = "Pause";
        runLoop(beatIdx);
      });
    });

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        state.playing = !state.playing;
        toggleBtn.textContent = state.playing ? "Pause" : "Play";
        if (state.playing) {
          runLoop(state.beat);
        } else {
          state.runToken++;
        }
      });
    }

    if (replayBtn) {
      replayBtn.addEventListener("click", () => {
        state.playing = true;
        if (toggleBtn) toggleBtn.textContent = "Pause";
        runLoop(0);
      });
    }

    resetToOpening();
    requestAnimationFrame(renderStageshowSprites);
    runLoop(0);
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

  // 6. Live Animated Meadow Footer Pets (Corgi patrolling + butt wiggle, Pingu ice fishing, Finn bouncing!)
  function initMeadowPets() {
    const canvases = Array.from(document.querySelectorAll(".meadow-pet-canvas"));
    if (!canvases.length) return;

    const actors = canvases.map((el) => {
      const petID = el.dataset.pet || "corgi";
      const behavior = el.dataset.behavior || "chill";
      const sheet = new Image();
      sheet.src = `assets/sprites/${petID}.png`;

      const actor = {
        el,
        ctx: el.getContext("2d"),
        sheet,
        behavior,
        row: behavior === "fishing" ? 9 : 0,
        fps: behavior === "fishing" ? 4.8 : 5.2,
        frame: Math.floor(Math.random() * 6),
        lastFrameTs: 0,
        lastTickTs: 0,
        offsetX: 0,
        dir: 1,
        facingLeft: false,
        phase: behavior === "patrol" ? "walk" : "loop",
        phaseUntil: performance.now() + 2600,
        jumpUntil: 0,
      };

      el.addEventListener("click", () => {
        actor.jumpUntil = performance.now() + 1100;
        actor.frame = 0;
      });
      return actor;
    });

    function tickMeadow(ts) {
      for (const a of actors) {
        const dt = a.lastTickTs ? Math.min(0.05, (ts - a.lastTickTs) / 1000) : 0.016;
        a.lastTickTs = ts;

        if (ts < a.jumpUntil) {
          a.row = 4; // alertJump happy hop on click!
          a.fps = 10;
        } else if (a.behavior === "patrol") {
          if (ts >= a.phaseUntil) {
            if (a.phase === "walk") {
              a.phase = "quirk";
              a.phaseUntil = ts + 2800;
              a.facingLeft = false;
            } else {
              a.phase = "walk";
              a.dir = a.offsetX > 36 ? -1 : a.offsetX < -8 ? 1 : -a.dir;
              a.facingLeft = a.dir < 0;
              a.phaseUntil = ts + 2600;
            }
          }
          if (a.phase === "walk") {
            a.row = 2; // walking side profile!
            a.fps = 8.5;
            a.offsetX += a.dir * 26 * dt;
            if (a.offsetX > 72) { a.offsetX = 72; a.dir = -1; a.facingLeft = true; }
            if (a.offsetX < -10) { a.offsetX = -10; a.dir = 1; a.facingLeft = false; }
          } else {
            a.row = 9; // Corgi butt wiggle quirk!
            a.fps = 5.5;
          }
          a.el.style.transform = `translateX(${a.offsetX.toFixed(1)}px)`;
        } else if (a.behavior === "fishing") {
          a.row = 9; // Pingu ice-hole fishing!
          a.fps = 4.6;
        } else {
          // Finn alternates between happy cheer & dorsal fin cruise!
          if (ts >= a.phaseUntil) {
            a.phase = a.phase === "quirk" ? "happy" : "quirk";
            a.phaseUntil = ts + 3200;
          }
          a.row = a.phase === "quirk" ? 9 : 6;
          a.fps = 5.8;
        }

        if (a.sheet.complete && a.sheet.naturalWidth >= 192 && a.ctx) {
          if (ts - a.lastFrameTs >= 1000 / a.fps) {
            a.lastFrameTs = ts;
            a.frame = (a.frame + 1) % 6;
          }
          a.ctx.imageSmoothingEnabled = false;
          a.ctx.clearRect(0, 0, 64, 64);
          a.ctx.save();
          if (a.facingLeft && a.row === 2) {
            a.ctx.translate(64, 0);
            a.ctx.scale(-1, 1);
          }
          a.ctx.drawImage(a.sheet, a.frame * 32, a.row * 32, 32, 32, 0, 0, 64, 64);
          a.ctx.restore();
        }
      }
      requestAnimationFrame(tickMeadow);
    }

    requestAnimationFrame(tickMeadow);
  }

  loadReleaseStats();
  initHeroStage();
  initScreenshots();
  initStageshowDemo();
  initRoster();
  initCopyButtons();
  initMeadowPets();
})();
