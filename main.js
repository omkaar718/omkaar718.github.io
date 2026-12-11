// Small enhancements for the site: highlights the top-bar tab for the section
// on screen, adds a shadow to the top bar once the page scrolls, shows a
// reading-progress bar on project pages, and fades content in as it scrolls
// into view. Everything still works without this file.
(function () {
  "use strict";

  window.__siteReady = true;
  var root = document.documentElement;
  /* ---------- light / dark switch (light by default, choice remembered) ---------- */
  var toggle = document.querySelector(".theme-toggle");
  if (toggle) {
    var root = document.documentElement;
    var label = function () {
      var t = root.dataset.theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
      toggle.setAttribute("aria-label", t); toggle.title = t;
    };
    label();
    toggle.addEventListener("click", function () {
      var dark = root.dataset.theme !== "dark";
      if (dark) root.dataset.theme = "dark"; else delete root.dataset.theme;
      try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch (e) {}
      label();
    });
  }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- photo gallery: open photos in a viewer ---------- */
  var photos = Array.prototype.slice.call(document.querySelectorAll(".gallery a.photo"));
  var box = document.querySelector("dialog.lightbox");
  if (photos.length && box && box.showModal) {
    var boxImg = box.querySelector("img"), shown = 0;
    var show = function (i) {
      shown = (i + photos.length) % photos.length;
      var thumb = photos[shown].querySelector("img");
      boxImg.src = photos[shown].getAttribute("href");
      boxImg.alt = thumb ? thumb.alt : "";
    };
    photos.forEach(function (a, i) {
      a.addEventListener("click", function (e) { e.preventDefault(); show(i); box.showModal(); });
    });
    box.querySelector(".lb-prev").addEventListener("click", function () { show(shown - 1); });
    box.querySelector(".lb-next").addEventListener("click", function () { show(shown + 1); });
    box.querySelector(".lb-close").addEventListener("click", function () { box.close(); });
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });  // click outside the photo
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") show(shown - 1);
      if (e.key === "ArrowRight") show(shown + 1);
    });
    var startX = null;  // swipe on touch screens
    box.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX; startX = null;
      if (Math.abs(dx) > 40) show(shown + (dx < 0 ? 1 : -1));
    });
  }

  /* ---------- YouTube: show a thumbnail, load the player on click ---------- */
  // Keeps the page fast and sets no YouTube cookies until a visitor presses play.
  Array.prototype.forEach.call(document.querySelectorAll("a.yt[data-yt]"), function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      var frame = document.createElement("iframe");
      frame.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(a.dataset.yt) + "?autoplay=1&rel=0";
      frame.title = (a.parentNode.querySelector(".video-title") || {}).textContent || "YouTube video";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.className = "yt-frame";
      a.replaceWith(frame);
    });
  });

  /* ---------- top bar: active tab, shadow, progress ---------- */
  var topbar = document.querySelector(".topbar");
  var nav = topbar && topbar.querySelector("nav");
  if (!topbar || !nav) return;

  var tabs = Array.prototype.slice
    .call(nav.querySelectorAll('a[href^="#"]'))
    .map(function (a) {
      return { link: a, target: document.getElementById(a.getAttribute("href").slice(1)) };
    })
    .filter(function (t) {
      if (!t.target) return false;
      // A hidden section (for example one with nothing in it yet) gets no tab.
      if (!t.target.getClientRects().length) { t.link.hidden = true; return false; }
      return true;
    });

  var progress = null;
  if (document.body.classList.contains("project-page")) {
    progress = document.createElement("div");
    progress.className = "progress";
    progress.setAttribute("aria-hidden", "true");
    topbar.appendChild(progress);
  }

  var current = null;
  function setActive(link) {
    if (link === current) return;
    if (current) { current.classList.remove("active"); current.removeAttribute("aria-current"); }
    current = link;
    if (!link) return;
    link.classList.add("active");
    link.setAttribute("aria-current", "true");
    // On narrow screens the tabs scroll sideways; keep the active one in view.
    var left = link.offsetLeft, right = left + link.offsetWidth;
    if (left < nav.scrollLeft || right > nav.scrollLeft + nav.clientWidth) {
      nav.scrollTo({ left: Math.max(0, left - 16), behavior: reduceMotion ? "auto" : "smooth" });
    }
  }

  var ticking = false;
  function update() {
    ticking = false;
    var y = window.scrollY;
    var doc = document.documentElement;
    topbar.classList.toggle("scrolled", y > 8);

    // The active tab is the last section whose top has passed a line
    // about a third of the way down the screen.
    var line = topbar.offsetHeight + window.innerHeight * 0.3;
    var active = null;
    for (var i = 0; i < tabs.length; i++) {
      if (tabs[i].target.getBoundingClientRect().top <= line) active = tabs[i].link;
    }
    // At the very bottom, the last section may be too short to reach the line.
    if (tabs.length && window.innerHeight + y >= doc.scrollHeight - 4) active = tabs[tabs.length - 1].link;
    setActive(active);

    if (progress) {
      var max = doc.scrollHeight - window.innerHeight;
      progress.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0) + ")";
    }
  }
  function requestUpdate() {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  update();

  /* ---------- fade content in as it scrolls into view ---------- */
  // Keep this list in sync with the matching selector in style.css.
  var REVEAL = "main h2, .project, .pubs > li, .dated > li, .bullets > li, main figure:not(.hero), .table-wrap, .bibtex, .gallery > .photo, .videos > .video";

  if (reduceMotion || !("IntersectionObserver" in window)) {
    root.classList.remove("js-anim");
    return;
  }

  var observer = new IntersectionObserver(function (entries) {
    var n = 0;
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var el = entry.target;
      // Items that appear together come in one after another.
      el.style.transitionDelay = Math.min(n++, 6) * 70 + "ms";
      el.classList.add("in");
      el.addEventListener("transitionend", function () { el.style.transitionDelay = ""; }, { once: true });
      observer.unobserve(el);
    });
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });

  document.querySelectorAll(REVEAL).forEach(function (el) { observer.observe(el); });
})();
