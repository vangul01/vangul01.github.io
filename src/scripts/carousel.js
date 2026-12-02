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
    this.realSlides = Array.from(
      el.querySelectorAll(".carousel-slide:not([data-clone])"),
    );
    this.current = 0;
    this.interval = parseInt(el.dataset.interval || "", 10) || 5000;
    this.autoplay = el.dataset.autoplay !== "false";
    this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.isJumping = false;
    this.isProgrammatic = false;
    this.pointerActive = false;

    if (!this.track || this.realSlides.length < 2) return;

    this.setupInfinite();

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

    this.track.addEventListener(
      "scroll",
      () => {
        if (this.isJumping) return;
        this.normalizeIfNeeded();
        window.clearTimeout(this.scrollTimer);
        this.scrollTimer = window.setTimeout(() => this.handleScrollEnd(), 120);
      },
      { passive: true },
    );

    this.track.addEventListener("scrollend", () => {
      this.isProgrammatic = false;
      this.handleScrollEnd();
    });

    const setPointer = (value) => {
      this.pointerActive = value;
      if (!value) this.handleScrollEnd();
    };
    this.track.addEventListener("pointerdown", () => setPointer(true));
    window.addEventListener("pointerup", () => setPointer(false));
    this.track.addEventListener("touchstart", () => setPointer(true), {
      passive: true,
    });
    window.addEventListener("touchend", () => setPointer(false), {
      passive: true,
    });

    el.addEventListener("mouseenter", () => this.stop());
    el.addEventListener("mouseleave", () => this.start());
    el.addEventListener("focusin", () => this.stop());
    el.addEventListener("focusout", (event) => {
      if (!el.contains(event.relatedTarget)) this.start();
    });
    el.addEventListener("touchstart", () => this.stop(), { passive: true });
    el.addEventListener("touchend", () => this.start(), { passive: true });

    this.jumpToReal(0, "auto");
    this.start();
  }

  setupInfinite() {
    this.realSlides = Array.from(
      this.el.querySelectorAll(".carousel-slide:not([data-clone])"),
    );
    this.track
      .querySelectorAll(".carousel-slide[data-clone]")
      .forEach((n) => n.remove());
    this.cloneCount = this.realSlides.length;
    const makeClone = (slide, position) => {
      const clone = slide.cloneNode(true);
      clone.setAttribute("data-clone", position);
      clone.setAttribute("aria-hidden", "true");
      clone.querySelectorAll("a, button, input, [tabindex]").forEach((n) => {
        n.setAttribute("tabindex", "-1");
      });
      return clone;
    };
    this.realSlides
      .slice(-this.cloneCount)
      .map((slide) => makeClone(slide, "before"))
      .forEach((clone) =>
        this.track.insertBefore(clone, this.track.firstChild),
      );
    this.realSlides
      .slice(0, this.cloneCount)
      .map((slide) => makeClone(slide, "after"))
      .forEach((clone) => this.track.appendChild(clone));
    this.allSlides = Array.from(this.track.querySelectorAll(".carousel-slide"));
  }

  getStep() {
    if (this.allSlides.length < 2) return this.track.clientWidth;
    const a = this.allSlides[this.cloneCount];
    const b = this.allSlides[this.cloneCount + 1];
    return b && a ? b.offsetLeft - a.offsetLeft : this.track.clientWidth;
  }

  getRealIndexFromScroll() {
    const step = this.getStep();
    const realCount = this.realSlides.length;
    if (!step || !realCount) return 0;
    const raw = Math.round(this.track.scrollLeft / step) - this.cloneCount;
    return ((raw % realCount) + realCount) % realCount;
  }

  jumpToReal(index, behavior = "auto") {
    const step = this.getStep();
    const realCount = this.realSlides.length;
    this.current = ((index % realCount) + realCount) % realCount;
    this.isJumping = true;
    this.track.scrollTo({
      left: step * (this.current + this.cloneCount),
      behavior,
    });
    this.updateDots();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.isJumping = false;
      });
    });
  }

  updateDots() {
    this.dots.forEach((dot, i) => {
      dot.classList.toggle("active", i === this.current);
      dot.setAttribute("aria-selected", String(i === this.current));
    });
  }

  normalizeIfNeeded() {
    if (this.isJumping || this.isProgrammatic || this.pointerActive) return;
    const step = this.getStep();
    const realCount = this.realSlides.length;
    if (!step || !realCount) return;

    const raw = Math.round(this.track.scrollLeft / step) - this.cloneCount;
    let shift = 0;
    if (raw < 0) shift = realCount * step;
    else if (raw >= realCount) shift = -realCount * step;
    if (shift === 0) return;

    const prevSnap = this.track.style.scrollSnapType;
    const prevBehavior = this.track.style.scrollBehavior;
    this.isJumping = true;
    this.track.style.scrollSnapType = "none";
    this.track.style.scrollBehavior = "auto";
    this.track.scrollLeft += shift;
    this.track.style.scrollSnapType = prevSnap;
    this.track.style.scrollBehavior = prevBehavior;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.isJumping = false;
      });
    });
  }

  handleScrollEnd() {
    this.isProgrammatic = false;
    this.normalizeIfNeeded();
    this.current = this.getRealIndexFromScroll();
    this.updateDots();
  }

  go(index) {
    const realCount = this.realSlides.length;
    const next = ((index % realCount) + realCount) % realCount;
    const delta = next - this.current;
    const wrappedDelta =
      Math.abs(delta) <= realCount / 2
        ? delta
        : delta > 0
          ? delta - realCount
          : delta + realCount;
    const step = this.getStep();
    const target = this.track.scrollLeft + step * wrappedDelta;
    this.current = next;
    this.updateDots();
    this.isProgrammatic = !this.reduceMotion.matches;
    window.clearTimeout(this.programmaticTimer);
    this.track.scrollTo({
      left: target,
      behavior: this.reduceMotion.matches ? "auto" : "smooth",
    });
    this.programmaticTimer = window.setTimeout(() => {
      this.isProgrammatic = false;
      this.handleScrollEnd();
    }, 500);
  }

  start() {
    this.stop();
    if (!this.autoplay || this.reduceMotion.matches) return;
    this.timer = setInterval(() => {
      if (!this.isJumping && !this.pointerActive) this.go(this.current + 1);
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
    el.querySelectorAll(".carousel-btn, .carousel-dots").forEach((node) => {
      node.remove();
    });
    return;
  }

  rebuildDots(el, remaining);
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
    if (el.dataset.carouselVariant === "peek") {
      new PeekCarousel(el);
      return;
    }
    new FadeCarousel(el);
  });
}
