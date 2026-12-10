import { getStripePrices } from "../lib/stripe-client";

class FadeCarousel {
  constructor(el) {
    this.slides = el.querySelectorAll(".carousel-slide");
    this.dots = el.querySelectorAll(".carousel-dot");
    this.current = 0;
    this.interval = parseInt(el.dataset.interval || "", 10) || 5000;
    this.autoplay = el.dataset.autoplay !== "false";
    this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    if (this.slides.length < 2) return;

    el.querySelector(".carousel-prev")?.addEventListener("click", () =>
      this.go(this.current - 1),
    );
    el.querySelector(".carousel-next")?.addEventListener("click", () =>
      this.go(this.current + 1),
    );

    this.dots.forEach((dot) => {
      const index = parseInt(dot.dataset.index || "", 10);
      if (!Number.isNaN(index)) {
        dot.addEventListener("click", () => this.go(index));
      }
    });

    el.addEventListener("mouseenter", () => this.stop());
    el.addEventListener("mouseleave", () => this.start());
    el.addEventListener("focusin", () => this.stop());
    el.addEventListener("focusout", (event) => {
      if (!el.contains(event.relatedTarget)) this.start();
    });

    this.start();
  }

  go(index) {
    const next =
      ((index % this.slides.length) + this.slides.length) % this.slides.length;

    this.slides[this.current].classList.remove("active");
    this.slides[next].classList.add("active");

    this.dots.forEach((dot, i) => {
      dot.classList.toggle("active", i === next);
      dot.setAttribute("aria-selected", String(i === next));
    });

    this.current = next;
    const el = this.slides[0]?.closest(".carousel");
    if (el) updateCounter(el, next + 1, this.slides.length);
  }

  start() {
    this.stop();
    if (!this.autoplay || this.reduceMotion.matches) return;
    this.timer = setInterval(() => this.go(this.current + 1), this.interval);
  }

  stop() {
    clearInterval(this.timer);
  }
}
class PeekCarousel {
  constructor(el) {
    this.el = el;
    this.track = el.querySelector(".carousel-track");
    this.dots = Array.from(el.querySelectorAll(".carousel-dot"));
    this.slides = Array.from(
      el.querySelectorAll(".carousel-slide:not([data-clone])"),
    );
    this.prevBtn = el.querySelector(".carousel-prev");
    this.nextBtn = el.querySelector(".carousel-next");
    this.current = 0;
    this.interval = parseInt(el.dataset.interval || "", 10) || 5000;
    this.autoplay = el.dataset.autoplay !== "false";
    this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.pointerActive = false;
    this.hovered = false;
    this.focused = false;
    this.lastTrackWidth = 0;

    if (!this.track || this.slides.length < 2) return;

    this.prevBtn?.addEventListener("click", () => this.go(this.current - 1));
    this.nextBtn?.addEventListener("click", () => this.go(this.current + 1));

    this.dots.forEach((dot) => {
      const index = parseInt(dot.dataset.index || "", 10);
      if (!Number.isNaN(index)) {
        dot.addEventListener("click", () => this.go(index));
      }
    });

    this.track.addEventListener(
      "scroll",
      () => {
        if (this.scrollFrame) return;
        this.scrollFrame = requestAnimationFrame(() => {
          this.scrollFrame = 0;
          this.syncFromScroll();
        });
      },
      { passive: true },
    );

    const setPointer = (value) => {
      this.pointerActive = value;
      if (value) this.stop();
      else this.maybeStart();
    };
    this.track.addEventListener("pointerdown", () => setPointer(true));
    window.addEventListener("pointerup", () => setPointer(false));
    window.addEventListener("pointercancel", () => setPointer(false));
    this.track.addEventListener("touchstart", () => setPointer(true), {
      passive: true,
    });
    window.addEventListener("touchend", () => setPointer(false), {
      passive: true,
    });
    window.addEventListener("touchcancel", () => setPointer(false), {
      passive: true,
    });

    el.addEventListener("mouseenter", () => {
      this.hovered = true;
      this.stop();
    });
    el.addEventListener("mouseleave", () => {
      this.hovered = false;
      this.maybeStart();
    });
    el.addEventListener("focusin", () => {
      this.focused = true;
      this.stop();
    });
    el.addEventListener("focusout", (event) => {
      if (!el.contains(event.relatedTarget)) {
        this.focused = false;
        this.maybeStart();
      }
    });

    this.handleResize = () => {
      const width = this.track.clientWidth;
      if (Math.abs(width - this.lastTrackWidth) < 1) return;
      this.lastTrackWidth = width;
      this.syncLayout();
    };
    window.addEventListener("resize", this.handleResize);

    this.syncLayout();
  }

  maxScroll() {
    return Math.max(0, this.track.scrollWidth - this.track.clientWidth);
  }

  canScroll() {
    return this.maxScroll() > 1;
  }

  targetLeft(slide) {
    return Math.min(slide.offsetLeft, this.maxScroll());
  }

  indexFromScroll() {
    const max = this.maxScroll();
    if (max <= 1) return 0;
    if (this.track.scrollLeft >= max - 2) return this.slides.length - 1;

    let nearest = 0;
    let nearestDistance = Infinity;
    this.slides.forEach((slide, i) => {
      const distance = Math.abs(slide.offsetLeft - this.track.scrollLeft);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = i;
      }
    });
    return nearest;
  }

  updateDots() {
    this.dots.forEach((dot, i) => {
      const active = i === this.current;
      dot.classList.toggle("active", active);
      dot.setAttribute("aria-selected", String(active));
    });
    updateCounter(this.el, this.current + 1, this.slides.length);
  }

  syncFromScroll() {
    this.current = this.indexFromScroll();
    this.updateDots();
  }

  setControlsVisible(visible) {
    [this.prevBtn, this.nextBtn].forEach((btn) => {
      if (btn) btn.hidden = !visible;
    });
    const dots = this.el.querySelector(".carousel-dots");
    if (dots) dots.hidden = !visible;
  }

  syncLayout() {
    const enabled = this.canScroll();
    this.setControlsVisible(enabled);
    if (!enabled) {
      this.stop();
      this.track.scrollLeft = 0;
      this.current = 0;
      this.updateDots();
      return;
    }
    this.syncFromScroll();
    this.maybeStart();
  }

  go(index) {
    if (!this.canScroll()) return;
    const last = this.slides.length - 1;
    const max = this.maxScroll();
    let left;

    if (index < 0) {
      left = this.current === 0 ? max : this.targetLeft(this.slides[this.current - 1]);
    } else if (index > last) {
      left = this.current === last ? 0 : max;
    } else {
      left = this.targetLeft(this.slides[index]);
    }

    this.track.scrollTo({
      left,
      behavior: this.reduceMotion.matches ? "auto" : "smooth",
    });
  }

  maybeStart() {
    if (this.pointerActive || this.hovered || this.focused) return;
    this.start();
  }

  start() {
    this.stop();
    if (
      !this.autoplay ||
      this.reduceMotion.matches ||
      !this.canScroll() ||
      this.pointerActive ||
      this.hovered ||
      this.focused
    ) {
      return;
    }
    this.timer = setInterval(() => {
      if (!this.pointerActive && !this.hovered && !this.focused && this.canScroll()) {
        this.go(this.current + 1);
      }
    }, this.interval);
  }

  stop() {
    clearInterval(this.timer);
  }
}

function rebuildDots(el, slides) {
  const dots = el.querySelector(".carousel-dots");
  if (!dots) return;

  dots.innerHTML = "";
  slides.forEach((_, i) => {
    const dot = document.createElement("button");
    dot.className = `carousel-dot${i === 0 ? " active" : ""}`;
    dot.dataset.index = String(i);
    dot.setAttribute("role", "tab");
    dot.setAttribute("aria-label", `Go to slide ${i + 1}`);
    dot.setAttribute("aria-selected", String(i === 0));
    dots.appendChild(dot);
  });
}

function updateCounter(el, current, total) {
  const counter = el.querySelector("[data-carousel-current]");
  if (counter) counter.textContent = String(current);
  const label = el.querySelector(".carousel-counter");
  if (label) label.setAttribute("aria-label", `Slide ${current} of ${total}`);
}

async function filterInactiveSlides(el) {
  const slides = Array.from(
    el.querySelectorAll(".carousel-slide[data-product-id]"),
  );
  if (slides.length === 0) return;

  const ids = slides
    .map((slide) => slide.dataset.productId)
    .filter((id) => typeof id === "string" && id.startsWith("prod_"));
  if (ids.length === 0) return;

  let statuses;
  try {
    statuses = await getStripePrices(ids);
  } catch (err) {
    console.error("Carousel status load failed:", err);
    return;
  }

  for (const slide of slides) {
    const id = slide.dataset.productId;
    const state = statuses?.[id]?.state || "not_found";
    if (state === "inactive" || state === "not_found") {
      slide.remove();
    }
  }

  const remaining = Array.from(el.querySelectorAll(".carousel-slide"));
  if (remaining.length === 0) {
    el.dataset.slides = "0";
    el.classList.add("is-empty");
    return;
  }

  el.dataset.slides = String(remaining.length);
  remaining.forEach((slide, i) => {
    slide.classList.toggle("active", i === 0);
  });

  if (remaining.length < 2) {
    el.querySelectorAll(".carousel-btn, .carousel-dots, .carousel-counter").forEach(
      (node) => {
        node.remove();
      },
    );
    return;
  }

  rebuildDots(el, remaining);
  updateCounter(el, 1, remaining.length);
}

export async function initCarousels() {
  const carousels = Array.from(document.querySelectorAll(".carousel"));

  try {
    await Promise.all(carousels.map(filterInactiveSlides));
  } catch (err) {
    console.error("Carousel initialization failed:", err);
  } finally {
    carousels.forEach((el) => el.removeAttribute("data-status-pending"));
  }

  carousels.forEach((el) => {
    const slides = Number(el.dataset.slides || 0);
    el.dataset.manySlides = String(slides > 6);
    updateCounter(el, 1, slides);
    if (el.dataset.carouselVariant === "peek") {
      new PeekCarousel(el);
      return;
    }
    new FadeCarousel(el);
  });
}
