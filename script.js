// ---------------------------------------------------------------------------
// Theme toggle — the actual light/dark switch lives in CSS (styles.css,
// [data-theme] blocks); this just flips the attribute and remembers an
// explicit choice. The initial theme (system preference, or a saved
// choice) is already applied by the inline script in <head>, before this
// file even loads, so there's no flash on first paint.
// ---------------------------------------------------------------------------

const THEME_KEY = "theme";
const themeToggleEl = document.getElementById("themeToggle");
const themeToggleIconEl = document.getElementById("themeToggleIcon");
const prefersDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  // Icon shows the theme a click will switch TO.
  themeToggleIconEl.textContent = theme === "dark" ? "☀" : "☽";
  themeToggleEl.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
}

applyTheme(document.documentElement.getAttribute("data-theme") || (prefersDarkQuery.matches ? "dark" : "light"));

themeToggleEl.addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
});

// If the user never made an explicit choice, keep following the system.
prefersDarkQuery.addEventListener("change", (e) => {
  if (localStorage.getItem(THEME_KEY)) return;
  applyTheme(e.matches ? "dark" : "light");
});

// ---------------------------------------------------------------------------
// PAGE_CONFIG — the single source of truth for the horizontal pager.
//
// To add a new column: create pages/<name>.html (just the content that goes
// inside that column — no <html>/<body> wrapper) and add one entry below.
// Nothing else needs to change: the topbar tabs and the pager itself are
// both built from this list.
//
// `file: null` means the content already lives inline in index.html (used
// for "about", since it's the page that must be visible immediately, before
// any JS has run). Everything else is fetched as soon as the script loads
// and slotted into place, ready before the user ever clicks to it.
// ---------------------------------------------------------------------------

const PAGE_CONFIG = [
  { hash: "home", label: "Home", file: "pages/home.html" },
  { hash: "about", label: "About", file: null },
  { hash: "2dart", label: "2D", file: "pages/2d.html" },
  { hash: "3dart", label: "3D", file: "pages/3d.html" },
  { hash: "contact", label: "Contact", file: "pages/contact.html" }
];

const DEFAULT_HASH = "about";

// ---------------------------------------------------------------------------
// Build the pager shell from PAGE_CONFIG
// ---------------------------------------------------------------------------

const pagerEl = document.getElementById("pager");
const mobileTabsEl = document.getElementById("mobileTabs");

const pages = PAGE_CONFIG.map((config) => {
  let section = document.getElementById("page-" + config.hash);

  if (!section) {
    section = document.createElement("section");
    section.className = "pager-page";
    section.id = "page-" + config.hash;
    section.dataset.hash = config.hash;

    const inner = document.createElement("div");
    inner.className = "page-inner";
    section.appendChild(inner);
  }

  pagerEl.appendChild(section); // (re)establishes PAGE_CONFIG order

  // Custom scroll indicator — native scrollbars are hidden on .page-inner
  // (see styles.css) in favor of this, because a real scrollbar (a) starts
  // at the very top of the column and gets visually clipped by the fixed,
  // blurred navbar sitting above it, and (b) slides left/right along with
  // the column during a pager move, which reads as broken. This track is
  // positioned to start below the navbar instead, and only ever shown
  // while its column is actually being scrolled (see wireScrollbar below).
  let scrollbarThumb = section.querySelector(".page-scrollbar-thumb");
  if (!scrollbarThumb) {
    const track = document.createElement("div");
    track.className = "page-scrollbar";
    scrollbarThumb = document.createElement("div");
    scrollbarThumb.className = "page-scrollbar-thumb";
    track.appendChild(scrollbarThumb);
    section.appendChild(track);
  }

  return { config, section, inner: section.querySelector(".page-inner"), scrollbarThumb };
});

const pageCount = pages.length;
let currentPage = 0;

// ---------------------------------------------------------------------------
// Custom scroll indicators (see the comment above where they're created).
// Sized/positioned from the column's own scroll metrics, shown while
// actively scrolling, faded out after a short idle period or the instant
// its column starts moving.
// ---------------------------------------------------------------------------

const SCROLLBAR_MIN_PX = 24;
const SCROLLBAR_IDLE_MS = 700;
const scrollbarHideTimers = new Map();

function updateScrollbarThumb({ inner, scrollbarThumb }) {
  const { scrollTop, scrollHeight, clientHeight } = inner;
  const track = scrollbarThumb.parentElement;

  if (scrollHeight <= clientHeight + 1) {
    scrollbarThumb.style.height = "0px";
    return;
  }

  const trackHeight = track.clientHeight;
  const thumbHeight = Math.max(SCROLLBAR_MIN_PX, trackHeight * (clientHeight / scrollHeight));
  const maxTravel = trackHeight - thumbHeight;
  const scrollRatio = scrollTop / (scrollHeight - clientHeight);

  scrollbarThumb.style.height = thumbHeight + "px";
  scrollbarThumb.style.top = maxTravel * scrollRatio + "px";
}

function hideScrollbarThumb(page) {
  clearTimeout(scrollbarHideTimers.get(page.config.hash));
  page.scrollbarThumb.classList.remove("visible");
}

function hideAllScrollbarThumbs() {
  pages.forEach(hideScrollbarThumb);
}

function wireScrollbar(page) {
  page.inner.addEventListener("scroll", () => {
    updateScrollbarThumb(page);
    page.scrollbarThumb.classList.add("visible");
    clearTimeout(scrollbarHideTimers.get(page.config.hash));
    scrollbarHideTimers.set(
      page.config.hash,
      window.setTimeout(() => page.scrollbarThumb.classList.remove("visible"), SCROLLBAR_IDLE_MS)
    );
  });
}

pages.forEach(wireScrollbar);
window.addEventListener("resize", () => pages.forEach(updateScrollbarThumb));

// Mobile tab strip
pages.forEach(({ config }, i) => {
  const tab = document.createElement("button");
  tab.type = "button";
  tab.className = "mobile-tab";
  tab.dataset.index = i;
  tab.textContent = config.label;
  tab.addEventListener("click", () => goToPage(i));
  mobileTabsEl.appendChild(tab);
});
const mobileTabs = Array.from(mobileTabsEl.children);

// ---------------------------------------------------------------------------
// Load each column's content. Inline pages (file: null) are already there;
// everything else is fetched right away so it's ready before it's needed.
// ---------------------------------------------------------------------------

pages.forEach((page) => {
  const { config, inner } = page;
  if (!config.file) return;

  fetch(config.file)
    .then((res) => {
      if (!res.ok) throw new Error(config.file + " → " + res.status);
      return res.text();
    })
    .then((html) => {
      inner.innerHTML = html;
      // Bootstrap only auto-initializes [data-bs-ride] carousels present at
      // load time, so anything injected after that needs a manual nudge.
      inner.querySelectorAll('[data-bs-ride="carousel"]').forEach((el) => {
        bootstrap.Carousel.getOrCreateInstance(el);
      });
      const yearEl = inner.querySelector("#year");
      if (yearEl) yearEl.textContent = new Date().getFullYear();

      // The column's scroll height just changed (and will keep changing as
      // images load), so keep the scroll indicator's size in sync.
      updateScrollbarThumb(page);
      inner.querySelectorAll("img").forEach((img) => {
        img.addEventListener("load", () => updateScrollbarThumb(page), { once: true });
      });
    })
    .catch((err) => {
      inner.innerHTML = '<p class="text-center text-muted">Failed to load this section.</p>';
      console.error(err);
    });
});

// ---------------------------------------------------------------------------
// Pager — every column stays mounted in the DOM, but at rest only the
// current column and its two neighbors are ever actually on screen (or off
// just to either side, ready to slide in) — everything else is
// `display: none`, fully out of the layout. Moving to a neighbor animates
// normally (slideToAdjacent). Jumping further (a distant tab, or the very
// first paint) either slides through every column on the shortest path with
// a skip effect (slideThroughJump) or, for the very first paint, snaps
// straight to the resting layout with no animation at all (teleportTo).
// ---------------------------------------------------------------------------

function wrap(i) {
  return ((i % pageCount) + pageCount) % pageCount;
}

function shortestDelta(index, from) {
  let delta = index - from;
  if (delta > pageCount / 2) delta -= pageCount;
  if (delta < -pageCount / 2) delta += pageCount;
  return delta;
}

function visibleSet(index) {
  return new Set([wrap(index - 1), index, wrap(index + 1)]);
}

function updateIndicators() {
  mobileTabs.forEach((tab, i) => tab.classList.toggle("active", i === currentPage));
}

// ---------------------------------------------------------------------------
// Motion lines — a handful of streaks scattered across the overlay, built
// procedurally (varied position/length/thickness) rather than fixed markup,
// so re-running it gives a slightly different sweep each time.
// ---------------------------------------------------------------------------

const motionLinesEl = document.getElementById("motionLines");
const SVG_NS = "http://www.w3.org/2000/svg";

// Back/mid/front give the sweep a bit of parallax: fewer, thicker, faster
// lines up front; more, thinner, slower ones further back. Speeds and
// easing live in styles.css (--ml-duration-*/--ml-ease-*), not here.
const MOTION_LAYERS = [
  { selector: ".motion-layer-back", count: 6, length: [12, 30], width: [0.2, 0.4] },
  { selector: ".motion-layer-mid", count: 5, length: [22, 45], width: [0.35, 0.6] },
  { selector: ".motion-layer-front", count: 4, length: [35, 65], width: [0.55, 1] }
];
const MOTION_FLASH_MS = 1300; // >= the longest --ml-duration-* layer

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function generateMotionLines() {
  MOTION_LAYERS.forEach(({ selector, count, length, width }) => {
    const layer = motionLinesEl.querySelector(selector);
    layer.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const y = randomBetween(4, 96);
      const lineLength = randomBetween(length[0], length[1]);
      const line = document.createElementNS(SVG_NS, "line");
      line.setAttribute("x1", "0");
      line.setAttribute("y1", y.toFixed(1));
      line.setAttribute("x2", lineLength.toFixed(1));
      line.setAttribute("y2", y.toFixed(1));
      line.style.strokeWidth = randomBetween(width[0], width[1]).toFixed(2);
      layer.appendChild(line);
    }
  });
}

function flashMotionLines(dir) {
  generateMotionLines();
  motionLinesEl.classList.remove("active", "reverse");
  void motionLinesEl.offsetWidth; // restart the CSS animation
  // dir > 0 ("next") moves column content leftward, so the lines should
  // sweep the same way the content does — the base sweep runs left→right,
  // so it's mirrored for the "next" direction rather than "prev".
  if (dir > 0) motionLinesEl.classList.add("reverse");
  motionLinesEl.classList.add("active");
  window.setTimeout(() => {
    motionLinesEl.classList.remove("active", "reverse");
  }, MOTION_FLASH_MS);
}

const JUMP_DURATION_MS = 1000; // matches --jump-duration in styles.css

function teleportTo(newIndex) {
  hideAllScrollbarThumbs();
  const newVisible = visibleSet(newIndex);

  pages.forEach(({ section }, i) => {
    if (!newVisible.has(i)) {
      section.style.display = "none";
      return;
    }
    section.style.display = "";
    section.style.transition = "none";
    section.style.transform = `translateX(${shortestDelta(i, newIndex) * 100}%)`;
  });

  currentPage = newIndex;
  updateIndicators();

  void pagerEl.offsetHeight; // force reflow so the "none" transition is committed
  requestAnimationFrame(() => {
    pages.forEach(({ section }, i) => {
      if (newVisible.has(i)) section.style.transition = "";
    });
  });
}

function slideToAdjacent(newIndex) {
  hideAllScrollbarThumbs();
  const oldVisible = visibleSet(currentPage);
  const newVisible = visibleSet(newIndex);

  pages.forEach(({ section }, i) => {
    if (!newVisible.has(i)) {
      section.style.display = "none";
      return;
    }

    section.style.display = "";
    const pos = `translateX(${shortestDelta(i, newIndex) * 100}%)`;

    if (oldVisible.has(i)) {
      // Was already visible and correctly placed relative to the old
      // current column — just animate it to its new spot.
      section.style.transition = "";
      section.style.transform = pos;
    } else {
      // Newly revealed edge column: teleport straight into its off-screen
      // slot (no transition), then re-enable transitions for next time.
      section.style.transition = "none";
      section.style.transform = pos;
      void section.offsetHeight;
      requestAnimationFrame(() => {
        section.style.transition = "";
      });
    }
  });

  currentPage = newIndex;
  updateIndicators();
}

// Jumping to a non-adjacent column: slide through every column on the
// shortest path instead of cutting straight there. Columns strictly between
// the old and new current get a blur/desaturate/dim treatment (and a flash
// of motion lines) for the duration of the pass-through, then the whole
// thing settles back to just current + neighbors visible, like any other
// move.
function slideThroughJump(newIndex) {
  hideAllScrollbarThumbs();
  const oldIndex = currentPage;
  const delta = shortestDelta(newIndex, oldIndex);
  const dir = Math.sign(delta);
  const steps = Math.abs(delta);

  const path = [];
  for (let k = 0; k <= steps; k++) path.push(wrap(oldIndex + dir * k));
  const skipped = path.slice(1, -1);

  const trailingOld = wrap(oldIndex - dir); // old neighbor left behind, off the path
  const leadingNew = wrap(newIndex + dir); // new neighbor not yet revealed
  const finalVisible = visibleSet(newIndex);

  if (!path.includes(trailingOld)) pages[trailingOld].section.style.display = "none";

  // Place every column on the path at its starting offset (relative to the
  // old current column), instantly, then force a reflow before animating so
  // the browser commits the starting position first.
  path.forEach((i) => {
    const section = pages[i].section;
    section.style.display = "";
    section.style.transition = "none";
    section.style.transform = `translateX(${shortestDelta(i, oldIndex) * 100}%)`;
  });
  skipped.forEach((i) => pages[i].section.classList.add("pager-page-skip"));

  void pagerEl.offsetHeight;

  flashMotionLines(dir);

  path.forEach((i) => {
    const section = pages[i].section;
    section.classList.add("pager-page-jumping");
    section.style.transition = "";
    section.style.transform = `translateX(${shortestDelta(i, newIndex) * 100}%)`;
  });

  currentPage = newIndex;
  updateIndicators();

  window.setTimeout(() => {
    path.forEach((i) => {
      const section = pages[i].section;
      section.classList.remove("pager-page-jumping", "pager-page-skip");
      if (!finalVisible.has(i)) section.style.display = "none";
    });

    if (!path.includes(leadingNew)) {
      const section = pages[leadingNew].section;
      section.style.display = "";
      section.style.transition = "none";
      section.style.transform = `translateX(${shortestDelta(leadingNew, newIndex) * 100}%)`;
      void section.offsetHeight;
      requestAnimationFrame(() => {
        section.style.transition = "";
      });
    }
  }, JUMP_DURATION_MS);
}

function render(newIndex) {
  const delta = shortestDelta(newIndex, currentPage);
  if (delta === 0) return;
  if (Math.abs(delta) === 1) {
    slideToAdjacent(newIndex);
  } else {
    slideThroughJump(newIndex);
  }
}

function goToPage(index) {
  index = wrap(index);
  const hash = pages[index].config.hash;
  if (window.location.hash.slice(1) !== hash) {
    window.location.hash = hash; // triggers hashchange → render()
  } else {
    render(index);
  }
}

function indexForHash(hash) {
  const i = pages.findIndex((p) => p.config.hash === hash);
  return i === -1 ? null : i;
}

window.addEventListener("hashchange", () => {
  const index = indexForHash(window.location.hash.slice(1));
  if (index !== null) render(index);
});

document.getElementById("arrowPrev").addEventListener("click", () => goToPage(currentPage - 1));
document.getElementById("arrowNext").addEventListener("click", () => goToPage(currentPage + 1));

document.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") goToPage(currentPage - 1);
  if (e.key === "ArrowRight") goToPage(currentPage + 1);
});

// Initial page: whatever's in the URL hash, else the default (about).
const startHash = window.location.hash.slice(1);
const startIndex = indexForHash(startHash);
if (startIndex === null) {
  window.history.replaceState(null, "", "#" + DEFAULT_HASH);
  teleportTo(indexForHash(DEFAULT_HASH));
} else {
  teleportTo(startIndex);
}

pagerEl.classList.add("ready");

// ---------------------------------------------------------------------------
// Project cards → modal. Delegated on the pager so it works no matter when
// (or whether) a given column's cards have finished loading.
// ---------------------------------------------------------------------------

const projectModalEl = document.getElementById("projectModal");
const projectModal = new bootstrap.Modal(projectModalEl);
const modalImg = document.getElementById("modal-img");
const modalName = document.getElementById("projectModalLabel");
const modalDescription = document.getElementById("modal-description");
const modalSoftware = document.getElementById("modal-software");

function openProjectCard(card) {
  modalImg.src = card.dataset.full;
  modalImg.alt = card.dataset.name;
  modalName.innerText = card.dataset.name;
  modalDescription.innerText = card.dataset.description;
  modalSoftware.innerText = "Software Used: " + card.dataset.software;
  projectModal.show();
}

pagerEl.addEventListener("click", (e) => {
  const card = e.target.closest(".menu-card");
  if (card) openProjectCard(card);
});

pagerEl.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const card = e.target.closest(".menu-card");
  if (card) {
    e.preventDefault();
    openProjectCard(card);
  }
});

