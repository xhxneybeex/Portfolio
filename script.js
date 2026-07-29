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
// for "home" — it doubles as the About page and is the default landing
// column, so it has to be visible immediately, before any JS has run).
// Everything else is fetched as soon as the script loads and slotted into
// place, ready before the user ever clicks to it.
// ---------------------------------------------------------------------------

const PAGE_CONFIG = [
  { hash: "home", label: "Home", file: null },
  { hash: "2dart", label: "2D", file: "pages/2d.html" },
  { hash: "3dart", label: "3D", file: "pages/3d.html" },
  { hash: "contact", label: "Contact", file: "pages/contact.html" }
];

const DEFAULT_HASH = "home";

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

    const content = document.createElement("div");
    content.className = "page-content";
    inner.appendChild(content);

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

  const inner = section.querySelector(".page-inner");
  return { config, section, inner, content: inner.querySelector(".page-content"), scrollbarThumb };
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
// Page menu — the narrow-screen dropdown stand-in for the tab strip above
// (see the max-width breakpoint in styles.css). Built from the same
// PAGE_CONFIG list, kept in sync with the tab strip by updateIndicators().
// ---------------------------------------------------------------------------

const pageMenuEl = document.getElementById("pageMenu");
const pageMenuToggleEl = document.getElementById("pageMenuToggle");
const pageMenuLabelEl = document.getElementById("pageMenuLabel");
const pageMenuListEl = document.getElementById("pageMenuList");

pages.forEach(({ config }, i) => {
  const item = document.createElement("button");
  item.type = "button";
  item.className = "page-menu-item";
  item.dataset.index = i;
  item.setAttribute("role", "menuitem");
  item.textContent = config.label;
  item.addEventListener("click", () => {
    goToPage(i);
    closePageMenu();
  });
  pageMenuListEl.appendChild(item);
});
const pageMenuItems = Array.from(pageMenuListEl.children);

function openPageMenu() {
  pageMenuEl.classList.add("open");
  pageMenuToggleEl.setAttribute("aria-expanded", "true");
}

function closePageMenu() {
  pageMenuEl.classList.remove("open");
  pageMenuToggleEl.setAttribute("aria-expanded", "false");
}

pageMenuToggleEl.addEventListener("click", () => {
  if (pageMenuEl.classList.contains("open")) closePageMenu();
  else openPageMenu();
});

document.addEventListener("click", (e) => {
  if (!pageMenuEl.contains(e.target)) closePageMenu();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closePageMenu();
});

// ---------------------------------------------------------------------------
// Load each column's content. Inline pages (file: null) are already there;
// everything else is fetched right away so it's ready before it's needed.
// ---------------------------------------------------------------------------

pages.forEach((page) => {
  const { config, inner, content } = page;
  if (!config.file) return;

  fetch(config.file)
    .then((res) => {
      if (!res.ok) throw new Error(config.file + " → " + res.status);
      return res.text();
    })
    .then((html) => {
      content.innerHTML = html;
      const yearEl = inner.querySelector("#year");
      if (yearEl) yearEl.textContent = new Date().getFullYear();

      // The column's scroll height just changed (and will keep changing as
      // images load), so keep the scroll indicator's size in sync.
      updateScrollbarThumb(page);
      inner.querySelectorAll("img").forEach((img) => {
        img.addEventListener("load", () => updateScrollbarThumb(page), { once: true });
      });

      if (pages.indexOf(page) === currentPage) preloadColumnFullImages(page);
    })
    .catch((err) => {
      content.innerHTML = '<p class="text-center text-muted">Failed to load this section.</p>';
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
  pageMenuItems.forEach((item, i) => item.classList.toggle("active", i === currentPage));
  pageMenuLabelEl.textContent = pages[currentPage].config.label;
  closePageMenu();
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
  preloadColumnFullImages(pages[newIndex]);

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
  preloadColumnFullImages(pages[newIndex]);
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
  preloadColumnFullImages(pages[newIndex]);

  // Deferred cleanup, kept cancelable (see pendingJump/finishPendingJump)
  // — without that, a nav triggered before this fires would leave it to run
  // ~1s later against a `path`/`finalVisible` that's gone stale (computed
  // for an earlier target), yanking display:none onto whatever page happens
  // to share an index with them now. That's the "active column just
  // doesn't render" bug: two or three quick clicks and one of these stale
  // timeouts hides the actual current page out from under the user.
  const finishJump = () => {
    pendingJump = null;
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
  };
  pendingJump = { run: finishJump, timeoutId: window.setTimeout(finishJump, JUMP_DURATION_MS) };
}

// Set by slideThroughJump while its pass-through animation is still
// running its course; render() force-finishes it (synchronously, before
// starting whatever move was just requested) instead of letting a new nav
// overlap it — see the comment above finishJump() in slideThroughJump.
let pendingJump = null;

function finishPendingJump() {
  if (!pendingJump) return;
  window.clearTimeout(pendingJump.timeoutId);
  pendingJump.run();
}

function render(newIndex) {
  finishPendingJump();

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

// Initial page: whatever's in the URL hash, else the default (home).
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
// Project cards → lightbox. Delegated on the pager so it works no matter
// when (or whether) a given column's cards have finished loading.
//
// The clicked card's thumbnail (already loaded — every card image loads as
// soon as its column's fragment is inserted, see the fetch loop above) is
// what the lightbox shows first, positioned/sized to exactly cover the
// thumbnail via a FLIP transform, then animated out to fill the screen. The
// high-res image only swaps in once it's actually finished loading, so a
// cold cache never leaves a broken/blank frame or shifts the layout — it
// just means the thumbnail stays visible a little longer while the sharper
// version loads in behind it. See preloadColumnFullImages() below for
// warming that cache ahead of the click.
// ---------------------------------------------------------------------------

const lightboxEl = document.getElementById("lightbox");
const lightboxBackdropEl = document.getElementById("lightboxBackdrop");
const lightboxImgEl = document.getElementById("lightboxImg");
const lightboxCloseEl = document.getElementById("lightboxClose");
const lightboxTitleEl = document.getElementById("lightboxTitle");
const lightboxDescriptionEl = document.getElementById("lightboxDescription");
const lightboxSoftwareEl = document.getElementById("lightboxSoftware");

let lightboxSourceImg = null; // the card thumbnail the open lightbox grew out of

function setLightboxRect(rect) {
  lightboxImgEl.style.top = rect.top + "px";
  lightboxImgEl.style.left = rect.left + "px";
  lightboxImgEl.style.width = rect.width + "px";
  lightboxImgEl.style.height = rect.height + "px";
}

// The reserved area for the expanded (non-zoomed) view: matches the old
// hard-coded .expanded CSS rule (92vw × 62vh, inset 3vh/4vw), but the box
// actually handed to the image is fitted to ITS aspect ratio within that
// area instead of stretching to fill it — with object-fit: contain, a box
// that doesn't match the image's own ratio leaves unpainted letterbox
// space at the corners, and border-radius has nothing there to round.
function computeExpandedRect(naturalWidth, naturalHeight) {
  const maxWidth = window.innerWidth * 0.92;
  const maxHeight = window.innerHeight * 0.62;
  const scale = Math.min(maxWidth / naturalWidth, maxHeight / naturalHeight);
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  return {
    top: window.innerHeight * 0.03 + (maxHeight - height) / 2,
    left: window.innerWidth * 0.04 + (maxWidth - width) / 2,
    width,
    height
  };
}

// Re-applies the fitted box for whatever image is currently loaded — called
// after the initial expand, after the high-res swap (in case its aspect
// ratio ever ends up slightly different from the thumbnail's), and on
// window resize. No-ops outside the expanded (non-zoomed) view.
function applyExpandedRect(img) {
  if (!lightboxImgEl.classList.contains("expanded")) return;
  if (!img.naturalWidth || !img.naturalHeight) return;
  setLightboxRect(computeExpandedRect(img.naturalWidth, img.naturalHeight));
}

window.addEventListener("resize", () => applyExpandedRect(lightboxImgEl));

function openProjectCard(card) {
  const thumb = card.querySelector("img");
  if (!thumb) return;
  lightboxSourceImg = thumb;

  lightboxTitleEl.textContent = card.dataset.name;
  lightboxDescriptionEl.textContent = card.dataset.description;
  lightboxSoftwareEl.textContent = "Software Used: " + card.dataset.software;

  // First frame: the thumbnail's own (already-loaded) image, pinned exactly
  // over the thumbnail it came from, at the thumbnail's own corner radius —
  // nothing new to wait on yet, and nothing to visibly snap into place.
  lightboxImgEl.src = thumb.currentSrc || thumb.src;
  lightboxImgEl.alt = thumb.alt;
  lightboxImgEl.style.visibility = "visible";
  setLightboxRect(thumb.getBoundingClientRect());
  lightboxImgEl.style.borderRadius = getComputedStyle(thumb).borderRadius;
  lightboxImgEl.style.transition = "none";
  lightboxEl.classList.add("active");
  lightboxEl.setAttribute("aria-hidden", "false");
  void lightboxImgEl.offsetWidth; // commit the starting rect before animating

  requestAnimationFrame(() => {
    lightboxImgEl.style.transition = "";
    lightboxImgEl.classList.add("expanded");
    setLightboxRect(computeExpandedRect(thumb.naturalWidth, thumb.naturalHeight));
    // borderRadius is left as-is (the thumbnail's own radius, set above) —
    // corners stay rounded through the expanded view and only sharpen when
    // enterZoomMode() explicitly animates it to 0.
    lightboxEl.classList.add("caption-visible");
  });

  // Swapped in once actually loaded — see the comment on .lightbox-img in
  // styles.css and the aspect-ratio note on the data-full URLs in
  // pages/2d.html and 3d.html: the low-res and high-res images have to
  // share an aspect ratio, or this swap visibly resizes the contained
  // image even though the box itself never moves.
  const fullSrc = card.dataset.full;
  if (fullSrc && fullSrc !== lightboxImgEl.src) {
    const preload = new Image();
    preload.onload = () => {
      if (lightboxSourceImg !== thumb) return;
      lightboxImgEl.src = fullSrc;
      applyExpandedRect(preload);
    };
    preload.src = fullSrc;
  }
}

function closeLightbox() {
  if (!lightboxEl.classList.contains("active")) return;

  const rect = lightboxSourceImg ? lightboxSourceImg.getBoundingClientRect() : null;
  const radius = lightboxSourceImg ? getComputedStyle(lightboxSourceImg).borderRadius : "16px";

  // Dropped immediately (not after the shrink finishes) so the backdrop,
  // close button, and caption fade out over their own short transitions
  // concurrently with the geometry shrinking back down, instead of the
  // dim/caption/button just vanishing once the shrink is already done.
  lightboxEl.classList.remove("active", "caption-visible");
  lightboxImgEl.classList.remove("expanded");
  exitZoomMode();
  lightboxEl.setAttribute("aria-hidden", "true");

  if (rect && rect.width > 0) {
    setLightboxRect(rect);
  } else {
    // Source thumbnail isn't on screen any more (its column was navigated
    // away from) — just shrink toward the middle instead of a specific card.
    lightboxImgEl.style.top = "45vh";
    lightboxImgEl.style.left = "45vw";
    lightboxImgEl.style.width = "10vw";
    lightboxImgEl.style.height = "10vh";
  }
  lightboxImgEl.style.borderRadius = radius;

  lightboxImgEl.addEventListener(
    "transitionend",
    () => {
      // Clearing the src leaves a broken-image icon + stray alt text
      // sitting at the element's default (top-left) position once its
      // inline rect is gone — visibility:hidden keeps that invisible until
      // the next open sets it back to "visible" above.
      lightboxImgEl.removeAttribute("style");
      lightboxImgEl.style.visibility = "hidden";
      lightboxImgEl.src = "";
      lightboxImgEl.alt = "";
      lightboxSourceImg = null;
    },
    { once: true }
  );
}

lightboxBackdropEl.addEventListener("click", closeLightbox);
lightboxCloseEl.addEventListener("click", closeLightbox);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeLightbox();
});

// ---------------------------------------------------------------------------
// Zoom/pan mode — clicking the (already expanded) lightbox image drops the
// caption and switches it to an edge-to-edge view that can be scrolled to
// zoom, dragged to pan, and pinched/panned with touch. Scale and pan are
// applied as a `transform` on top of whatever top/left/width/height the
// open/close FLIP animation is doing, so they never fight each other.
// ---------------------------------------------------------------------------

const ZOOM_MIN = 1;
const ZOOM_MAX = 4;

let zoomScale = 1;
let zoomX = 0;
let zoomY = 0;
const activePointers = new Map(); // pointerId -> last {x, y}
let dragStart = null; // {x, y, zoomX, zoomY} for single-pointer panning
let pinchStart = null; // {dist, scale, mid, zoomX, zoomY} for two-finger pinch

function applyZoomTransform() {
  lightboxImgEl.style.transform = `translate(${zoomX}px, ${zoomY}px) scale(${zoomScale})`;
}

function clampPan() {
  const maxX = (window.innerWidth * (zoomScale - 1)) / 2;
  const maxY = (window.innerHeight * (zoomScale - 1)) / 2;
  zoomX = Math.min(maxX, Math.max(-maxX, zoomX));
  zoomY = Math.min(maxY, Math.max(-maxY, zoomY));
}

function enterZoomMode() {
  lightboxEl.classList.remove("caption-visible");
  lightboxImgEl.classList.remove("expanded");
  lightboxImgEl.classList.add("zoomed");
  // The expanded view's fitted box (computeExpandedRect()) is inline
  // top/left/width/height px values, which would otherwise keep overriding
  // .zoomed's 100vw/100vh rule forever — clear them so the image can
  // actually go edge-to-edge instead of staying pinned in its old,
  // smaller, caption-clearing box.
  lightboxImgEl.style.top = "";
  lightboxImgEl.style.left = "";
  lightboxImgEl.style.width = "";
  lightboxImgEl.style.height = "";
  // Explicit (rather than relying on .zoomed's CSS default) so it animates
  // from whatever rounded radius the expanded view left inline, instead of
  // corners only sharpening once .expanded's radius override is removed.
  lightboxImgEl.style.borderRadius = "0";
  zoomScale = 1;
  zoomX = 0;
  zoomY = 0;
  applyZoomTransform();
}

function exitZoomMode() {
  lightboxImgEl.classList.remove("zoomed");
  lightboxImgEl.style.transform = "";
  zoomScale = 1;
  zoomX = 0;
  zoomY = 0;
  activePointers.clear();
  dragStart = null;
  pinchStart = null;
}

function pointerDist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pointerMid(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

lightboxImgEl.addEventListener("click", (e) => {
  if (lightboxImgEl.classList.contains("zoomed")) {
    e.stopPropagation();
    return;
  }
  enterZoomMode();
});

lightboxImgEl.addEventListener(
  "wheel",
  (e) => {
    if (!lightboxImgEl.classList.contains("zoomed")) return;
    e.preventDefault();
    zoomScale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomScale - e.deltaY * 0.0015 * zoomScale));
    clampPan();
    applyZoomTransform();
  },
  { passive: false }
);

// Backstop for the CSS user-drag/user-select rules above — without this,
// mousedown-drag on the image can still kick off the browser's native
// image drag-and-drop instead of panning.
lightboxImgEl.addEventListener("dragstart", (e) => e.preventDefault());

lightboxImgEl.addEventListener("pointerdown", (e) => {
  if (!lightboxImgEl.classList.contains("zoomed")) return;
  lightboxImgEl.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 1) {
    dragStart = { x: e.clientX, y: e.clientY, zoomX, zoomY };
    pinchStart = null;
  } else if (activePointers.size === 2) {
    const [a, b] = Array.from(activePointers.values());
    pinchStart = { dist: pointerDist(a, b), scale: zoomScale, mid: pointerMid(a, b), zoomX, zoomY };
    dragStart = null;
  }
});

lightboxImgEl.addEventListener("pointermove", (e) => {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 2 && pinchStart) {
    const [a, b] = Array.from(activePointers.values());
    const dist = pointerDist(a, b);
    zoomScale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, pinchStart.scale * (dist / pinchStart.dist)));
    const mid = pointerMid(a, b);
    zoomX = pinchStart.zoomX + (mid.x - pinchStart.mid.x);
    zoomY = pinchStart.zoomY + (mid.y - pinchStart.mid.y);
    clampPan();
    applyZoomTransform();
  } else if (activePointers.size === 1 && dragStart) {
    zoomX = dragStart.zoomX + (e.clientX - dragStart.x);
    zoomY = dragStart.zoomY + (e.clientY - dragStart.y);
    clampPan();
    applyZoomTransform();
  }
});

function releaseLightboxPointer(e) {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) pinchStart = null;
  if (activePointers.size === 1) {
    const [[, point]] = Array.from(activePointers.entries());
    dragStart = { x: point.x, y: point.y, zoomX, zoomY };
  } else {
    dragStart = null;
  }
}

lightboxImgEl.addEventListener("pointerup", releaseLightboxPointer);
lightboxImgEl.addEventListener("pointercancel", releaseLightboxPointer);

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

// ---------------------------------------------------------------------------
// Pre-load the current column's high-res images ahead of any click, so by
// the time a card is actually opened the swap from thumbnail → full-res is
// as fast as the cache allows. Only the current column, not every column at
// once — the other columns' fragments load immediately (see the fetch loop
// above), but their full-res images stay untouched until they're actually
// paged to.
// ---------------------------------------------------------------------------

function preloadColumnFullImages(page) {
  if (!page || page.fullImagesPreloaded) return;
  page.fullImagesPreloaded = true;
  page.inner.querySelectorAll(".menu-card[data-full]").forEach((card) => {
    const preload = new Image();
    preload.src = card.dataset.full;
  });
}

// ---------------------------------------------------------------------------
// Featured-work tiles on Home → jump to the piece's column and scroll that
// column to the specific card. The scroll has to wait for the pager move to
// finish (a plain slide vs. a multi-column jump take different amounts of
// time — see slideToAdjacent/slideThroughJump above), otherwise it'd fire
// on a column that's still mid-transition.
// ---------------------------------------------------------------------------

function goToPageWithAnchor(hash, anchorId) {
  const targetIndex = indexForHash(hash);
  if (targetIndex === null) return;

  const delta = shortestDelta(targetIndex, currentPage);
  const moveDuration = Math.abs(delta) <= 1 ? 600 : JUMP_DURATION_MS;

  goToPage(targetIndex);

  window.setTimeout(() => {
    const anchorEl = pages[targetIndex].inner.querySelector("#" + anchorId);
    if (anchorEl) anchorEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }, moveDuration + 100);
}

pagerEl.addEventListener("click", (e) => {
  const tile = e.target.closest(".featured-tile");
  if (tile) goToPageWithAnchor(tile.dataset.targetHash, tile.dataset.targetAnchor);
});

