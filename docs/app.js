(() => {
  const REPO = "outlawcode/pikopet";
  const FALLBACK_DMG = "https://github.com/outlawcode/pikopet/releases/latest/download/PikoPet-1.0.0.dmg";
  const FALLBACK_ZIP = "https://github.com/outlawcode/pikopet/releases/latest/download/PikoPet-1.0.0.zip";

  // Spritesheet layout: 6 columns (frames 0..5) x 13 rows (32x32 each)
  // 0:idle, 1:sleeping, 2:walking, 3:watching, 4:alertJump, 5:urgent, 6:happy, 7:eating, 8:dangle, 9..12:quirk1..4
  const spriteCache = new Map();

  function loadSpriteSheet(petID) {
    if (spriteCache.has(petID)) return spriteCache.get(petID);
    const img = new Image();
    img.src = `assets/sprites/${petID}.png`;
    spriteCache.set(petID, img);
    return img;
  }

  function drawSpriteFrame(ctx, img, row, frame, size, flipX = false) {
    ctx.clearRect(0, 0, size, size);
    if (!img || !img.complete || !img.naturalWidth) return;
    ctx.imageSmoothingEnabled = false;
    const sx = (frame % 6) * 32;
    const sy = row * 32;
    ctx.save();
    if (flipX) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, sx, sy, 32, 32, 0, 0, size, size);
    ctx.restore();
  }

  // ========================================================================
  // 1. Live GitHub Releases Download Counter & Auto-Synced Changelog
  // ========================================================================
  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function loadReleaseStats() {
    const dlText = document.getElementById("download-count-text");
    const installCount = document.getElementById("install-dl-count");
    const dmgMeta = document.getElementById("dmg-meta");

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
      if (dlText) dlText.textContent = "macOS 14+ · Free";
      if (installCount) installCount.textContent = "v1.0.0 · macOS 14+";
      for (const id of ["hero-dmg-btn", "nav-download", "install-dmg-btn"]) {
        const el = document.getElementById(id);
        if (el && !el.href) el.href = FALLBACK_DMG;
      }
      const zipEl = document.getElementById("hero-zip-btn");
      if (zipEl && !zipEl.href) zipEl.href = FALLBACK_ZIP;
    }
  }

  function renderLiveChangelog(releases) {
    const container = document.getElementById("changelog-list");
    if (!container || !Array.isArray(releases) || releases.length <= 1) return;

    container.innerHTML = releases.slice(0, 5).map((rel) => {
      const ver = escapeHTML(rel.tag_name || "v1.0.0");
      const dateStr = rel.published_at
        ? new Date(rel.published_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : "";
      const rawLines = (rel.body || "")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.startsWith("- ") || l.startsWith("* "))
        .slice(0, 6);

      const bullets = rawLines.length
        ? rawLines
            .map((line) => {
              const cleaned = escapeHTML(line.replace(/^[-*]\s+/, "")).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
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
    }).join("");
  }

  // ========================================================================
  // 2. Hero Interactive BIG 144px Pet Stage
  // ========================================================================
  const HERO_PETS = [
    { id: "corgi", name: "Corgi" },
    { id: "mochi", name: "Mochi" },
    { id: "kero", name: "Kero" },
    { id: "pingu", name: "Pingu" },
    { id: "finn", name: "Finn" },
  ];

  const heroCanvas = document.getElementById("hero-pet-canvas");
  const heroCtx = heroCanvas ? heroCanvas.getContext("2d") : null;
  let heroPetID = "corgi";
  let heroMode = "brain";
  let heroQuirkCycle = 0;

  function applyHeroMode(mode) {
    heroMode = mode;
    document.querySelectorAll(".stage-btn-group .chip-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.demo === mode);
    });

    const bubble = document.getElementById("demo-bubble");
    const appLabel = document.getElementById("demo-bubble-app");
    const titleLabel = document.getElementById("demo-bubble-title");
    const dot = document.getElementById("demo-bubble-dot");
    const hp = document.getElementById("stage-headphones");
    const spk = document.getElementById("stage-speaker");
    const laptop = document.getElementById("stage-laptop");
    const pocket = document.getElementById("stage-pocket-catch");

    hp?.classList.add("hidden");
    spk?.classList.add("hidden");
    laptop?.classList.add("hidden");
    pocket?.classList.add("hidden");
    bubble?.classList.add("hidden");

    if (mode === "brain") {
      bubble?.classList.remove("hidden");
      if (dot) dot.style.background = "#4ec45a";
      if (appLabel) appLabel.textContent = "macOS Brain · Tool Called";
      if (titleLabel) titleLabel.textContent = "Started 25m Focus & added 2 to-dos!";
    } else if (mode === "pocket") {
      pocket?.classList.remove("hidden");
    } else if (mode === "alert") {
      bubble?.classList.remove("hidden");
      if (dot) dot.style.background = "#ef5350";
      if (appLabel) appLabel.textContent = "Terminal · 42s";
      if (titleLabel) titleLabel.textContent = "Build succeeded · 0 errors";
    } else if (mode === "music") {
      hp?.classList.remove("hidden");
      spk?.classList.remove("hidden");
    } else if (mode === "coding") {
      laptop?.classList.remove("hidden");
    } else if (mode === "quirk") {
      heroQuirkCycle = (heroQuirkCycle + 1) % 4;
    }
  }

  function initHeroStage() {
    const switcher = document.getElementById("stage-pet-switcher");
    if (switcher) {
      switcher.innerHTML = HERO_PETS.map((p) => `
        <button type="button" class="pet-mini-btn ${p.id === heroPetID ? "active" : ""}" data-hero-pet="${p.id}">
          <img src="assets/pets/${p.id}.png" alt="${p.name}" class="px-art" />
          <span>${p.name}</span>
        </button>
      `).join("");

      switcher.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-hero-pet]");
        if (!btn) return;
        heroPetID = btn.dataset.heroPet;
        loadSpriteSheet(heroPetID);
        switcher.querySelectorAll(".pet-mini-btn").forEach((b) => b.classList.toggle("active", b === btn));
      });
    }

    document.querySelectorAll(".stage-btn-group .chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyHeroMode(btn.dataset.demo));
    });

    document.getElementById("demo-bubble-close")?.addEventListener("click", () => {
      document.getElementById("demo-bubble")?.classList.add("hidden");
    });

    heroCanvas?.addEventListener("click", () => {
      applyHeroMode("quirk");
    });

    HERO_PETS.forEach((p) => loadSpriteSheet(p.id));
    applyHeroMode("brain");
  }

  // ========================================================================
  // 3. BIG FUNNY ANIMATED SPOTLIGHT PETS (6 Iconic Pets · Live Modes!)
  // ========================================================================
  const SPOTLIGHT_PETS = [
    {
      id: "corgi",
      name: "Corgi",
      species: "Pembroke Corgi",
      modes: [
        { label: "Booty Wiggle", row: 9, caption: "Turns around and wiggles its fluffy corgi loaf butt." },
        { label: "Sploot Loaf", row: 10, caption: "Flattens out into a cozy toasted bread sploot." },
        { label: "Nom Bone", row: 7, caption: "Happily chomping a crispy dog bone." },
        { label: "Nap", row: 1, caption: "Snoozes beside your Dock with floating Zzzs." },
      ],
    },
    {
      id: "pingu",
      name: "Pingu",
      species: "Emperor Penguin",
      modes: [
        { label: "Ice Fishing", row: 9, caption: "Sits by a tiny ice hole casting a pixel fishing rod." },
        { label: "Belly Slide", row: 10, caption: "Zooms across the snow on its round penguin belly." },
        { label: "Nom Fish", row: 7, caption: "Gulping down a fresh chilled salmon." },
        { label: "Alert!", row: 4, caption: "Flaps wildly when your background build finishes." },
      ],
    },
    {
      id: "kero",
      name: "Kero",
      species: "Tree Frog",
      modes: [
        { label: "Tongue Zap", row: 9, caption: "Fires its pink tongue at buzzing desktop flies." },
        { label: "Croak Puff", row: 10, caption: "Puffs up its cheeks croaking cheerful 8-bit notes." },
        { label: "Bug Snack", row: 7, caption: "Snapping up juicy crickets & dragonflies." },
        { label: "Happy Hop", row: 6, caption: "Bouncing with rosy cheeks when a task clears." },
      ],
    },
    {
      id: "finn",
      name: "Finn",
      species: "Baby Shark",
      modes: [
        { label: "Fin Cruise", row: 9, caption: "Prowls through pixel waves with a tiny dorsal fin." },
        { label: "Chomp Splash", row: 10, caption: "Snaps friendly shark teeth splashing ocean foam." },
        { label: "Sushi Feast", row: 7, caption: "Chomping tuna rolls & pixel sashimi." },
        { label: "Sleep", row: 1, caption: "Floats peacefully with tiny ocean bubbles." },
      ],
    },
    {
      id: "giraffe",
      name: "Gigi",
      species: "Mini Giraffe",
      modes: [
        { label: "Periscope Neck", row: 9, caption: "Stretches its spotted neck tall to spy on finished windows." },
        { label: "Purple Blep", row: 10, caption: "Sticks out a hilariously long purple giraffe tongue." },
        { label: "Acacia Munch", row: 7, caption: "Nibbling fresh green treetop leaves." },
        { label: "Zoomies", row: 2, caption: "Prancing side-to-side across your Dock." },
      ],
    },
    {
      id: "draco",
      name: "Draco",
      species: "Pocket Dragon",
      modes: [
        { label: "Fire Breath", row: 9, caption: "Puffs a cozy mini fireball to roast snacks." },
        { label: "Wing Flap", row: 10, caption: "Hovers proudly flapping tiny emerald dragon wings." },
        { label: "Spicy Snack", row: 7, caption: "Crunching fire-roasted jalapeño peppers." },
        { label: "Alert!", row: 4, caption: "Leaps sky-high whenever an urgent alert hits." },
      ],
    },
  ];

  const spotlightInstances = [];

  function initSpotlightPets() {
    const grid = document.getElementById("spotlight-grid");
    if (!grid) return;

    grid.innerHTML = SPOTLIGHT_PETS.map((pet, idx) => `
      <article class="spot-pet" data-spot-idx="${idx}">
        <div class="spot-stage" title="Click ${pet.name} to cycle antics!">
          <canvas class="spot-canvas" width="128" height="128" id="spot-canvas-${pet.id}"></canvas>
          <div class="spot-shadow" aria-hidden="true"></div>
          <div class="spot-grass-strip" aria-hidden="true"></div>
          <div class="spot-brick-strip" aria-hidden="true"></div>
        </div>
        <div class="spot-meta">
          <div class="spot-title-row">
            <span class="spot-name">${pet.name}</span>
            <span class="spot-species">· ${pet.species}</span>
          </div>
          <p class="spot-action-caption" id="spot-cap-${pet.id}">${pet.modes[0].caption}</p>
          <div class="spot-modes">
            ${pet.modes.map((m, mi) => `
              <button type="button" class="mode-pill ${mi === 0 ? "active" : ""}" data-spot-idx="${idx}" data-mode-idx="${mi}">${m.label}</button>
            `).join("")}
          </div>
        </div>
      </article>
    `).join("");

    SPOTLIGHT_PETS.forEach((pet, idx) => {
      const canvas = document.getElementById(`spot-canvas-${pet.id}`);
      const ctx = canvas ? canvas.getContext("2d") : null;
      loadSpriteSheet(pet.id);
      spotlightInstances.push({
        pet,
        ctx,
        modeIdx: 0,
        frameOffset: idx * 2,
      });
    });

    grid.addEventListener("click", (e) => {
      const pill = e.target.closest(".mode-pill");
      if (pill) {
        const sIdx = Number(pill.dataset.spotIdx);
        const mIdx = Number(pill.dataset.modeIdx);
        setSpotlightMode(sIdx, mIdx);
        return;
      }
      const stage = e.target.closest(".spot-stage");
      if (stage) {
        const card = stage.closest("[data-spot-idx]");
        if (!card) return;
        const sIdx = Number(card.dataset.spotIdx);
        const inst = spotlightInstances[sIdx];
        setSpotlightMode(sIdx, (inst.modeIdx + 1) % inst.pet.modes.length);
      }
    });
  }

  function setSpotlightMode(spotIdx, modeIdx) {
    const inst = spotlightInstances[spotIdx];
    if (!inst) return;
    inst.modeIdx = modeIdx;
    const mode = inst.pet.modes[modeIdx];
    const cap = document.getElementById(`spot-cap-${inst.pet.id}`);
    if (cap) cap.textContent = mode.caption;
    const card = document.querySelector(`[data-spot-idx="${spotIdx}"]`);
    card?.querySelectorAll(".mode-pill").forEach((b, i) => b.classList.toggle("active", i === modeIdx));
  }

  // ========================================================================
  // 4. Full 45-Pet Roster Modal (Opened via "View All 45 Pets →")
  // ========================================================================
  let allRoster = [];
  let selectedRosterPet = null;
  let rosterPreviewRow = 9;
  const rosterCanvas = document.getElementById("roster-detail-canvas");
  const rosterCtx = rosterCanvas ? rosterCanvas.getContext("2d") : null;
  const rosterModal = document.getElementById("roster-modal");

  async function initRosterModal() {
    try {
      const res = await fetch("assets/roster.json");
      allRoster = await res.json();
    } catch {
      allRoster = [];
    }

    const openBtn = document.getElementById("open-roster-btn");
    const closeBtn = document.getElementById("roster-close");
    const searchInput = document.getElementById("roster-search");
    const randomBtn = document.getElementById("roster-random");

    openBtn?.addEventListener("click", () => {
      rosterModal?.classList.remove("hidden");
      if (!selectedRosterPet && allRoster.length) {
        const corgi = allRoster.find((p) => p.id === "corgi") || allRoster[0];
        selectRosterPet(corgi);
      }
      renderRosterGrid(searchInput?.value || "");
    });

    closeBtn?.addEventListener("click", () => rosterModal?.classList.add("hidden"));
    rosterModal?.addEventListener("click", (e) => {
      if (e.target === rosterModal) rosterModal.classList.add("hidden");
    });

    searchInput?.addEventListener("input", () => renderRosterGrid(searchInput.value));
    randomBtn?.addEventListener("click", () => {
      if (!allRoster.length) return;
      const pick = allRoster[Math.floor(Math.random() * allRoster.length)];
      selectRosterPet(pick);
      renderRosterGrid(searchInput?.value || "");
    });

    document.getElementById("roster-mode-pills")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-row]");
      if (!btn) return;
      rosterPreviewRow = Number(btn.dataset.row);
      document.querySelectorAll("#roster-mode-pills .mode-pill").forEach((b) => b.classList.toggle("active", b === btn));
    });
  }

  function selectRosterPet(pet) {
    selectedRosterPet = pet;
    loadSpriteSheet(pet.id);
    const n = document.getElementById("detail-name");
    const s = document.getElementById("detail-species");
    const t = document.getElementById("detail-tagline");
    if (n) n.textContent = pet.name;
    if (s) s.textContent = pet.species;
    if (t) t.textContent = pet.tagline;
  }

  function renderRosterGrid(query) {
    const grid = document.getElementById("roster-grid");
    if (!grid) return;
    const q = query.trim().toLowerCase();
    const list = q
      ? allRoster.filter((p) => p.name.toLowerCase().includes(q) || p.species.toLowerCase().includes(q))
      : allRoster;

    grid.innerHTML = list.map((p) => `
      <button type="button" class="roster-pet-btn ${selectedRosterPet?.id === p.id ? "active" : ""}" data-pet-id="${p.id}">
        <img src="assets/pets/${p.id}.png" alt="${escapeHTML(p.name)}" class="px-art" loading="lazy" />
        <span>${escapeHTML(p.name)}</span>
      </button>
    `).join("");

    grid.querySelectorAll("[data-pet-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pet = allRoster.find((x) => x.id === btn.dataset.petId);
        if (!pet) return;
        selectRosterPet(pet);
        grid.querySelectorAll(".roster-pet-btn").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });
  }

  // ========================================================================
  // 5. Choreographed Stageshow Multi-Screen Walkthrough + Copy Buttons
  // ========================================================================
  const ssPetsCanvas = document.getElementById("ss-pets-canvas");
  const ssPetsCtx = ssPetsCanvas ? ssPetsCanvas.getContext("2d") : null;
  const ssCareCanvas = document.getElementById("ss-care-canvas");
  const ssCareCtx = ssCareCanvas ? ssCareCanvas.getContext("2d") : null;

  let ssActivePet = "corgi";
  let ssActiveScreen = "pets";
  let ssPaused = false;
  let ssBeatTimer = null;
  let ssSubTimers = [];
  let ssBeatIndex = 0;

  function ssClearSubTimers() {
    ssSubTimers.forEach((t) => clearTimeout(t));
    ssSubTimers = [];
  }

  function ssSchedule(ms, fn) {
    const id = setTimeout(fn, ms);
    ssSubTimers.push(id);
  }

  function ssMoveCursorTo(targetName) {
    const win = document.querySelector(".ss-window");
    const cursor = document.getElementById("ss-cursor");
    const el = win?.querySelector(`[data-target="${targetName}"]`);
    if (!win || !cursor || !el) return;
    const wRect = win.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const x = eRect.left - wRect.left + eRect.width * 0.52;
    const y = eRect.top - wRect.top + eRect.height * 0.55;
    cursor.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  function ssPulseClick() {
    const ring = document.getElementById("ss-click-ring");
    if (!ring) return;
    ring.classList.remove("pulse");
    void ring.offsetWidth;
    ring.classList.add("pulse");
  }

  function ssShowScreen(name) {
    ssActiveScreen = name;
    document.querySelectorAll(".ss-nav-item").forEach((n) => n.classList.toggle("active", n.dataset.ssNav === name));
    document.querySelectorAll(".ss-screen").forEach((s) => s.classList.toggle("active", s.dataset.ssScreen === name));
  }

  function ssSelectPetUI(petID) {
    ssActivePet = petID;
    loadSpriteSheet(petID);
    const isPingu = petID === "pingu";
    const hdrImg = document.getElementById("ss-hdr-pet-img");
    const hdrName = document.getElementById("ss-hdr-pet-name");
    const title = document.getElementById("ss-pets-title");
    const species = document.getElementById("ss-pets-species");
    const food = document.getElementById("ss-pets-food");
    if (hdrImg) hdrImg.src = `assets/pets/${petID}.png`;
    if (hdrName) hdrName.textContent = isPingu ? "Pingu" : "Corgi";
    if (title) title.textContent = isPingu ? "Pingu" : "Corgi";
    if (species) species.textContent = isPingu ? "· Emperor Penguin" : "· Pembroke Corgi";
    if (food) food.textContent = isPingu ? "Salmon · 4 dishes" : "Bone · 4 dishes";
    document.getElementById("ss-q-corgi")?.classList.toggle("ss-spotlit", !isPingu);
    document.getElementById("ss-q-pingu")?.classList.toggle("ss-spotlit", isPingu);
  }

  function ssRunBeat(index, manual = false) {
    ssClearSubTimers();
    clearTimeout(ssBeatTimer);
    ssBeatIndex = index % 6;

    document.querySelectorAll(".ss-chap").forEach((c) => c.classList.toggle("active", Number(c.dataset.beat) === ssBeatIndex));

    if (ssBeatIndex === 0) {
      // Beat 1: Pets & Twin Spotlights (click Pingu into the twin spotlights!)
      ssShowScreen("pets");
      ssSelectPetUI("corgi");
      ssSchedule(350, () => ssMoveCursorTo("pick-pingu"));
      ssSchedule(1150, () => {
        ssPulseClick();
        ssSelectPetUI("pingu");
      });
    } else if (ssBeatIndex === 1) {
      // Beat 2: Care & Wardrobe (Try on Gold Crown + 4 Foods + 10 Games)
      ssMoveCursorTo("nav-care");
      ssSchedule(520, () => {
        ssPulseClick();
        ssShowScreen("care");
        document.getElementById("ss-mirror-crown")?.classList.add("hidden");
        document.getElementById("ss-hat-crown")?.classList.remove("lit");
        document.getElementById("ss-food-1")?.classList.remove("lit");
        const b = document.getElementById("ss-mirror-badge");
        if (b) b.textContent = "Happy & full";
      });
      ssSchedule(1200, () => ssMoveCursorTo("care-crown"));
      ssSchedule(1900, () => {
        ssPulseClick();
        document.getElementById("ss-mirror-crown")?.classList.remove("hidden");
        document.getElementById("ss-hat-crown")?.classList.add("lit");
        const b = document.getElementById("ss-mirror-badge");
        if (b) b.textContent = "Trying: Gold Crown";
      });
      ssSchedule(2700, () => ssMoveCursorTo("care-food"));
      ssSchedule(3300, () => {
        ssPulseClick();
        document.getElementById("ss-food-1")?.classList.add("lit");
      });
    } else if (ssBeatIndex === 2) {
      // Beat 3: Native macOS Brain (Type prompt + Click Send + Tool Calling!)
      ssMoveCursorTo("nav-brain");
      ssSchedule(520, () => {
        ssPulseClick();
        ssShowScreen("brain");
        document.getElementById("ss-brain-q")?.classList.add("hidden");
        document.getElementById("ss-brain-a")?.classList.add("hidden");
        const draft = document.getElementById("ss-brain-draft");
        if (draft) draft.textContent = "Start 25m focus & check meetings";
      });
      ssSchedule(1150, () => ssMoveCursorTo("brain-send"));
      ssSchedule(1750, () => {
        ssPulseClick();
        const draft = document.getElementById("ss-brain-draft");
        if (draft) draft.textContent = "Ask Pingu in any language…";
        document.getElementById("ss-brain-q")?.classList.remove("hidden");
      });
      ssSchedule(2450, () => {
        document.getElementById("ss-brain-a")?.classList.remove("hidden");
      });
    } else if (ssBeatIndex === 3) {
      // Beat 4: Work & Focus (Pomodoro + Pet Pocket 1-Click OCR!)
      ssMoveCursorTo("nav-focus");
      ssSchedule(520, () => {
        ssPulseClick();
        ssShowScreen("focus");
        document.getElementById("ss-ocr-toast")?.classList.add("hidden");
        document.getElementById("ss-btn-ocr")?.classList.remove("lit");
      });
      ssSchedule(1200, () => ssMoveCursorTo("focus-ocr"));
      ssSchedule(1850, () => {
        ssPulseClick();
        document.getElementById("ss-btn-ocr")?.classList.add("lit");
        document.getElementById("ss-ocr-toast")?.classList.remove("hidden");
      });
    } else if (ssBeatIndex === 4) {
      // Beat 5: 2-Day Local Habit Learner
      ssMoveCursorTo("nav-habits");
      ssSchedule(520, () => {
        ssPulseClick();
        ssShowScreen("habits");
      });
    } else if (ssBeatIndex === 5) {
      // Beat 6: Per-App Activity Watch Options
      ssMoveCursorTo("nav-activity");
      ssSchedule(520, () => {
        ssPulseClick();
        ssShowScreen("activity");
        document.getElementById("ss-act-popover")?.classList.add("hidden");
      });
      ssSchedule(1200, () => ssMoveCursorTo("act-options"));
      ssSchedule(1850, () => {
        ssPulseClick();
        document.getElementById("ss-act-popover")?.classList.remove("hidden");
      });
    }

    if (!ssPaused) {
      const durations = [3200, 4200, 4000, 3400, 2900, 3500];
      ssBeatTimer = setTimeout(() => ssRunBeat((ssBeatIndex + 1) % 6), durations[ssBeatIndex]);
    }
  }

  function initUIControls() {
    loadSpriteSheet("corgi");
    loadSpriteSheet("pingu");

    document.querySelectorAll(".ss-chap").forEach((btn) => {
      btn.addEventListener("click", () => {
        ssRunBeat(Number(btn.dataset.beat), true);
      });
    });

    document.querySelectorAll(".ss-nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const map = { pets: 0, care: 1, brain: 2, focus: 3, habits: 4, activity: 5 };
        ssRunBeat(map[btn.dataset.ssNav] ?? 0, true);
      });
    });

    const toggleBtn = document.getElementById("ss-toggle-play");
    toggleBtn?.addEventListener("click", () => {
      ssPaused = !ssPaused;
      toggleBtn.textContent = ssPaused ? "Resume Tour" : "Pause Tour";
      if (ssPaused) {
        clearTimeout(ssBeatTimer);
      } else {
        ssRunBeat((ssBeatIndex + 1) % 6);
      }
    });

    ssRunBeat(0);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        rosterModal?.classList.add("hidden");
      }
    });

    document.querySelectorAll(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const el = document.getElementById(btn.dataset.copy);
        if (!el) return;
        try {
          await navigator.clipboard.writeText(el.textContent.trim());
          const orig = btn.textContent;
          btn.textContent = "Copied!";
          setTimeout(() => { btn.textContent = orig; }, 1400);
        } catch {}
      });
    });
  }

  // ========================================================================
  // 6. Live Animated 3-Pet Meadow Footer
  // ========================================================================
  const meadowPets = [];

  function initMeadowFooter() {
    document.querySelectorAll(".meadow-pet-canvas").forEach((canvas, idx) => {
      const petID = canvas.dataset.pet;
      const behavior = canvas.dataset.behavior;
      loadSpriteSheet(petID);
      const state = {
        canvas,
        ctx: canvas.getContext("2d"),
        petID,
        behavior,
        offsetX: 0,
        dir: 1,
        happyUntil: 0,
        idx,
      };
      canvas.addEventListener("click", () => {
        state.happyUntil = performance.now() + 1800;
      });
      meadowPets.push(state);
    });
  }

  // ========================================================================
  // 7. Single Unified Animation Loop (Smooth 60fps canvas + crisp 6-FPS pixel frames)
  // ========================================================================
  function animationLoop(now) {
    const frameSlow = Math.floor(now / 180) % 6;
    const frameMed = Math.floor(now / 145) % 6;
    const frameFast = Math.floor(now / 110) % 6;

    // A. Hero BIG 144px Pet
    if (heroCtx) {
      let row = 0;
      let f = frameSlow;
      if (heroMode === "brain") { row = 6; f = frameMed; }
      else if (heroMode === "pocket") { row = 6; f = frameMed; }
      else if (heroMode === "alert") { row = 4; f = frameFast; }
      else if (heroMode === "music") { row = 6; f = frameMed; }
      else if (heroMode === "coding") { row = 3; f = frameSlow; }
      else if (heroMode === "quirk") { row = 9 + heroQuirkCycle; f = frameMed; }
      drawSpriteFrame(heroCtx, loadSpriteSheet(heroPetID), row, f, 144, false);
    }

    // B. 6 BIG Spotlight Animated Pets
    for (const inst of spotlightInstances) {
      if (!inst.ctx) continue;
      const mode = inst.pet.modes[inst.modeIdx];
      const f = (frameMed + inst.frameOffset) % 6;
      drawSpriteFrame(inst.ctx, loadSpriteSheet(inst.pet.id), mode.row, f, 128, false);
    }

    // C. Full Roster Modal Live Preview
    if (rosterCtx && selectedRosterPet && rosterModal && !rosterModal.classList.contains("hidden")) {
      drawSpriteFrame(rosterCtx, loadSpriteSheet(selectedRosterPet.id), rosterPreviewRow, frameMed, 96, false);
    }

    // C2. Stageshow Window Live Animated Pet Canvases
    if (ssPetsCtx && ssActiveScreen === "pets") {
      drawSpriteFrame(ssPetsCtx, loadSpriteSheet(ssActivePet), 9, frameMed, 112, false);
    }
    if (ssCareCtx && ssActiveScreen === "care") {
      drawSpriteFrame(ssCareCtx, loadSpriteSheet(ssActivePet), 6, frameMed, 84, false);
    }

    // D. Meadow Footer 3 Pets
    for (const mp of meadowPets) {
      let row = 0;
      let flip = false;
      if (now < mp.happyUntil) {
        row = 6;
      } else if (mp.behavior === "patrol") {
        row = 2;
        mp.offsetX += mp.dir * 0.45;
        if (mp.offsetX > 36) mp.dir = -1;
        if (mp.offsetX < -24) mp.dir = 1;
        flip = mp.dir < 0;
        mp.canvas.style.transform = `translateX(${mp.offsetX.toFixed(1)}px)`;
      } else if (mp.behavior === "fishing") {
        row = 9;
      } else {
        row = (Math.floor(now / 4200) % 2 === 0) ? 9 : 0;
      }
      drawSpriteFrame(mp.ctx, loadSpriteSheet(mp.petID), row, (frameMed + mp.idx * 2) % 6, 80, flip);
    }

    requestAnimationFrame(animationLoop);
  }

  // Boot
  loadReleaseStats();
  initHeroStage();
  initSpotlightPets();
  initRosterModal();
  initUIControls();
  initMeadowFooter();
  requestAnimationFrame(animationLoop);
})();
