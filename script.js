const GAP = 12;

let allPhotos = [];
let displayedPhotos = [];
let activeView = "wall";
let activeYear = "all";
let activeCollection = null;
let lightboxIndex = 0;

// Éléments du DOM
const wallView = document.getElementById("wall-view");
const collectionsView = document.getElementById("collections-view");
const galleryEl = document.getElementById("gallery");
const yearFiltersEl = document.getElementById("year-filters");
const collectionsGridEl = document.getElementById("collections-grid");
const collectionHeaderEl = document.getElementById("collection-header");
const collectionTitleEl = document.getElementById("collection-title");
const collectionMetaEl = document.getElementById("collection-meta");
const navBtns = document.querySelectorAll(".nav-btn");

// Lightbox
const lightboxEl = document.getElementById("lightbox");
const lbImg = document.getElementById("lb-img");
const lbTitle = document.getElementById("lb-title");
const lbDate = document.getElementById("lb-date");
const lbDetails = document.getElementById("lb-details");

document.getElementById("current-year").textContent = new Date().getFullYear();

function hidePreloader() {
  const preloader = document.getElementById("preloader");
  if (!preloader || preloader.dataset.hidden === "true") return;
  preloader.dataset.hidden = "true";
  preloader.classList.add("is-hidden");
  setTimeout(() => {
    preloader.style.display = "none";
  }, 350);
}

// Attend le décodage des premières photos visibles (plafonné à 800 ms max)
async function waitForVisibleImages() {
  const selector = activeView === "collections"
    ? "#collections-grid img"
    : "#gallery img";
  const imgs = Array.from(document.querySelectorAll(selector)).slice(0, 6);

  const decodePromises = imgs.map((img) => {
    if (img.complete) {
      return (img.naturalWidth > 0 && img.decode)
        ? img.decode().catch(() => {})
        : Promise.resolve();
    }
    return new Promise((resolve) => {
      const done = () => {
        if (img.decode) {
          img.decode().catch(() => {}).finally(resolve);
        } else {
          resolve();
        }
      };
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", resolve, { once: true });
    });
  });

  await Promise.race([
    Promise.all(decodePromises),
    new Promise((r) => setTimeout(r, 800))
  ]);
}

// Chargement des photos et calcul de leur ratio d'origine
async function init() {
  // Filet de sécurité ramené à 4 s pour ne pas pénaliser les petites connexions
  const safetyTimer = setTimeout(hidePreloader, 4000);

  try {
    const res = await fetch("photos.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("Erreur HTTP " + res.status);
    const data = await res.json();

    // Tri chronologique décroissant (les plus récentes en haut)
    const sorted = [...data].sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    allPhotos = await Promise.all(
      sorted.map(async (photo) => {
        const ratio = (photo.w && photo.h)
          ? (photo.w / photo.h)
          : await getImageRatio(photo.src);
        return {
          ...photo,
          ratio: ratio || 1.5,
          year: photo.date ? photo.date.slice(0, 4) : "Autre",
          collections: Array.isArray(photo.collections) ? photo.collections : []
        };
      })
    );

    buildYearFilters();
    buildCollectionsView();
    bindEvents();
    handleHashRoute();

    // Décodage rapide sans pause artificielle ajoutée
    await waitForVisibleImages();
  } catch (err) {
    galleryEl.innerHTML = `<p class="loading-msg">Impossible de charger photos.json.</p>`;
    console.error(err);
  } finally {
    clearTimeout(safetyTimer);
    requestAnimationFrame(hidePreloader);
  }
}

// Chargement des photos et calcul de leur ratio d'origine
async function init() {
  // Filet de sécurité porté à 8 s pour éviter de lever le logo sur une grille vide
  const safetyTimer = setTimeout(hidePreloader, 8000);

  try {
    const res = await fetch("photos.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("Erreur HTTP " + res.status);
    const data = await res.json();

    // Tri chronologique décroissant (les plus récentes en haut)
    const sorted = [...data].sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    allPhotos = await Promise.all(
      sorted.map(async (photo) => {
        const ratio = (photo.w && photo.h)
          ? (photo.w / photo.h)
          : await getImageRatio(photo.src);
        return {
          ...photo,
          ratio: ratio || 1.5,
          year: photo.date ? photo.date.slice(0, 4) : "Autre",
          collections: Array.isArray(photo.collections) ? photo.collections : []
        };
      })
    );

    buildYearFilters();
    buildCollectionsView();
    bindEvents();
    handleHashRoute();

    // Laisse le navigateur décoder et stabiliser la grille avant le fondu
    await waitForVisibleImages();
    await new Promise((r) => setTimeout(r, 250));
  } catch (err) {
    galleryEl.innerHTML = `<p class="loading-msg">Impossible de charger photos.json.</p>`;
    console.error(err);
  } finally {
    clearTimeout(safetyTimer);
    requestAnimationFrame(hidePreloader);
  }
}

function getImageRatio(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth / img.naturalHeight);
    img.onerror = () => resolve(1.5);
    img.src = src;
  });
}

// Construction de la barre de filtres par année
function buildYearFilters() {
  const years = [...new Set(allPhotos.map((p) => p.year))].sort((a, b) => b.localeCompare(a));
  yearFiltersEl.innerHTML = "";

  const createBtn = (label, value) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-btn" + (activeYear === value ? " active" : "");
    btn.textContent = label;
    btn.addEventListener("click", () => {
      activeYear = value;
      yearFiltersEl.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderWall();
    });
    return btn;
  };

  yearFiltersEl.appendChild(createBtn("Tout", "all"));
  years.forEach((y) => yearFiltersEl.appendChild(createBtn(y, y)));
}

// Rendu de la grille justifiée dynamique (0 % recadrage)
function renderWall() {
  if (activeView === "collection-detail" && activeCollection) {
    displayedPhotos = allPhotos.filter((p) => p.collections.includes(activeCollection));
  } else {
    displayedPhotos = activeYear === "all"
      ? allPhotos
      : allPhotos.filter((p) => p.year === activeYear);
  }

  galleryEl.innerHTML = "";
  if (displayedPhotos.length === 0) {
    galleryEl.innerHTML = `<p class="loading-msg">Aucune photo pour cette sélection.</p>`;
    return;
  }

  const containerWidth = galleryEl.clientWidth;
  if (containerWidth <= 0) return;

  if (containerWidth < 520) {
    displayedPhotos.forEach((photo, idx) => {
      const row = document.createElement("div");
      row.className = "gallery-row";
      row.appendChild(createPhotoTile(photo, idx, { flex: "1 1 100%" }));
      galleryEl.appendChild(row);
    });
    return;
  }

  const targetHeight = containerWidth >= 1100 ? 370 : 280;
  let currentRow = [];
  let sumRatio = 0;

  const flushRow = (items, totalRatio, isLastRow) => {
    const rowEl = document.createElement("div");
    rowEl.className = "gallery-row";

    const rowHeight = (containerWidth - (items.length - 1) * GAP) / totalRatio;
    const justify = !isLastRow || rowHeight <= targetHeight * 1.25;

    items.forEach(({ photo, idx }) => {
      if (justify) {
        rowEl.appendChild(createPhotoTile(photo, idx, { flex: `${photo.ratio} 1 0%` }));
      } else {
        const fixedWidth = Math.round(targetHeight * photo.ratio);
        rowEl.appendChild(createPhotoTile(photo, idx, { flex: `0 0 ${fixedWidth}px` }));
      }
    });

    galleryEl.appendChild(rowEl);
  };

  displayedPhotos.forEach((photo, idx) => {
    currentRow.push({ photo, idx });
    sumRatio += photo.ratio;

    const estHeight = (containerWidth - (currentRow.length - 1) * GAP) / sumRatio;
    if (estHeight <= targetHeight) {
      flushRow(currentRow, sumRatio, false);
      currentRow = [];
      sumRatio = 0;
    }
  });

  if (currentRow.length > 0) {
    flushRow(currentRow, sumRatio, true);
  }
}

function createPhotoTile(photo, idx, styleObj) {
  const item = document.createElement("div");
  item.className = "gallery-item";
  Object.assign(item.style, styleObj, {
    aspectRatio: String(photo.ratio),
    minWidth: "0"
  });

  const img = document.createElement("img");
  img.src = photo.src;
  img.alt = photo.title || "Photographie";
  img.style.height = "100%";
  img.style.objectFit = "cover";
  if (idx >= 8) {
    img.loading = "lazy";
  }

  item.appendChild(img);
  item.addEventListener("click", () => openLightbox(idx));
  return item;
}

// Construction de la page Collections
function buildCollectionsView() {
  const map = new Map();

  allPhotos.forEach((photo) => {
    photo.collections.forEach((name) => {
      if (!map.has(name)) {
        map.set(name, { name, photos: [], cover: photo.src });
      }
      map.get(name).photos.push(photo);
    });
  });

  collectionsGridEl.innerHTML = "";
  if (map.size === 0) {
    collectionsGridEl.innerHTML = `<p class="loading-msg">Aucune collection définie pour le moment.</p>`;
    return;
  }

  map.forEach((col) => {
    const card = document.createElement("article");
    card.className = "collection-card";
    const count = col.photos.length;
    card.innerHTML = `
      <div class="collection-cover">
        <img src="${col.cover}" alt="${col.name}" loading="lazy" />
      </div>
      <div class="collection-card-info">
        <h2 class="collection-card-title">${col.name}</h2>
        <span class="collection-card-count">${count} ${count > 1 ? "photos" : "photo"}</span>
      </div>
    `;
    card.addEventListener("click", () => {
      window.location.hash = "collection/" + encodeURIComponent(col.name);
    });
    collectionsGridEl.appendChild(card);
  });
}

// Changement de vue & navigation par URL
function switchView(view, collectionName = null) {
  activeView = view;
  activeCollection = collectionName;

  navBtns.forEach((btn) => {
    const isMatch =
      (btn.dataset.view === "wall" && view === "wall") ||
      (btn.dataset.view === "collections" && (view === "collections" || view === "collection-detail"));
    btn.classList.toggle("active", isMatch);
  });

  if (view === "collections") {
    wallView.classList.add("hidden");
    collectionsView.classList.remove("hidden");
  } else {
    collectionsView.classList.add("hidden");
    wallView.classList.remove("hidden");

    if (view === "collection-detail" && collectionName) {
      yearFiltersEl.classList.add("hidden");
      collectionHeaderEl.classList.remove("hidden");
      collectionTitleEl.textContent = collectionName;
      const count = allPhotos.filter((p) => p.collections.includes(collectionName)).length;
      collectionMetaEl.textContent = `${count} ${count > 1 ? "photographies" : "photographie"}`;
    } else {
      collectionHeaderEl.classList.add("hidden");
      yearFiltersEl.classList.remove("hidden");
    }

    renderWall();
  }

  window.scrollTo({ top: 0, behavior: "instant" });
}

function handleHashRoute() {
  const hash = window.location.hash.replace(/^#/, "");
  if (hash === "collections") {
    switchView("collections");
  } else if (hash.startsWith("collection/")) {
    const name = decodeURIComponent(hash.slice("collection/".length));
    switchView("collection-detail", name);
  } else {
    switchView("wall");
  }
}

// Visionneuse plein écran (Lightbox)
function openLightbox(idx) {
  lightboxIndex = idx;
  updateLightbox();
  lightboxEl.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  lightboxEl.classList.add("hidden");
  document.body.style.overflow = "";
}

function stepLightbox(delta) {
  lightboxIndex = (lightboxIndex + delta + displayedPhotos.length) % displayedPhotos.length;
  updateLightbox();
}

function updateLightbox() {
  const photo = displayedPhotos[lightboxIndex];
  if (!photo) return;

  lbImg.src = photo.src;
  lbImg.alt = photo.title || "";
  lbTitle.textContent = photo.title || "";
  lbDate.textContent = formatDate(photo.date);

  const metaParts = [];
  if (photo.location) metaParts.push(photo.location);
  if (photo.specs) metaParts.push(photo.specs);
  lbDetails.textContent = metaParts.join(" · ");
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}

// Événements
function bindEvents() {
  navBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      window.location.hash = btn.dataset.view === "collections" ? "collections" : "";
    });
  });

  document.getElementById("brand-link").addEventListener("click", (e) => {
    e.preventDefault();
    activeYear = "all";
    buildYearFilters();
    window.location.hash = "";
    handleHashRoute();
  });

  document.getElementById("back-to-collections").addEventListener("click", () => {
    window.location.hash = "collections";
  });

  window.addEventListener("hashchange", handleHashRoute);

  // Recalcul uniquement si la largeur change (évite le retour en haut sur mobile)
  let lastWindowWidth = window.innerWidth;
  let resizeTimer;
  window.addEventListener("resize", () => {
    if (window.innerWidth === lastWindowWidth) return;
    lastWindowWidth = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (activeView !== "collections") renderWall();
    }, 150);
  });

  // Contrôles Lightbox
  document.getElementById("lb-close").addEventListener("click", closeLightbox);
  document.getElementById("lb-prev").addEventListener("click", () => stepLightbox(-1));
  document.getElementById("lb-next").addEventListener("click", () => stepLightbox(1));

  lightboxEl.addEventListener("click", (e) => {
    if (e.target === lightboxEl) closeLightbox();
  });

  document.addEventListener("keydown", (e) => {
    if (lightboxEl.classList.contains("hidden")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") stepLightbox(-1);
    if (e.key === "ArrowRight") stepLightbox(1);
  });

  // Glissement tactile (mobile)
  let touchStartX = 0;
  lightboxEl.addEventListener("touchstart", (e) => {
    touchStartX = e.changedTouches[0].screenX;
  }, { passive: true });
  lightboxEl.addEventListener("touchend", (e) => {
    const diff = e.changedTouches[0].screenX - touchStartX;
    if (Math.abs(diff) > 45) stepLightbox(diff > 0 ? -1 : 1);
  }, { passive: true });
}

init();
