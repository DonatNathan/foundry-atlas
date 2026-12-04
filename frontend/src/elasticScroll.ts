/**
 * Elastic overscroll for every vertical scroll area.
 *
 * When a scroll area is already at its top or bottom and the user keeps
 * scrolling (wheel, trackpad or touch), its content follows a little past the
 * edge with growing resistance, then springs back once the scrolling stops.
 * Browsers only do this natively in some places (Firefox, Safari, macOS), so
 * it is drawn here the same way everywhere and the native one is turned off
 * in index.css (`overscroll-behavior: none`).
 *
 * The content is moved with the `translate` property on the scroll area's
 * children, so the panel itself, its border and its scrollbar stay put, and
 * any `transform` a child already has is left alone.
 *
 * Wheel events the page already handled (the graph canvas uses the wheel to
 * zoom) and anything inside a canvas are ignored.
 */

/** Furthest the content can be pulled past the edge, in px. */
const MAX_OFFSET = 90;
/** Share of the scroll distance turned into overscroll before resistance. */
const WHEEL_FACTOR = 0.35;
const TOUCH_FACTOR = 0.5;
/** How long without wheel events counts as "the user stopped scrolling". */
const RELEASE_DELAY = 110;
/** Spring constants (per second²): slightly under-damped for a soft bounce. */
const STIFFNESS = 260;
const DAMPING = 24;

interface State {
  offset: number;
  velocity: number;
  frame: number;
  releaseTimer: number;
  lastTime: number;
}

const states = new WeakMap<HTMLElement, State>();

function stateOf(el: HTMLElement): State {
  let s = states.get(el);
  if (!s) {
    s = { offset: 0, velocity: 0, frame: 0, releaseTimer: 0, lastTime: 0 };
    states.set(el, s);
  }
  return s;
}

function apply(el: HTMLElement, offset: number) {
  const value = Math.abs(offset) < 0.1 ? '' : `0 ${offset.toFixed(2)}px`;
  for (const child of Array.from(el.children)) {
    if (child instanceof HTMLElement || child instanceof SVGElement) {
      child.style.translate = value;
    }
  }
}

/** Adds `delta` px of pull, eased so it gets harder the further it goes. */
function pull(el: HTMLElement, delta: number) {
  const s = stateOf(el);
  cancelSpring(s);
  const resistance = 1 - Math.min(Math.abs(s.offset) / MAX_OFFSET, 1);
  s.offset = clamp(s.offset + delta * resistance * resistance, -MAX_OFFSET, MAX_OFFSET);
  s.velocity = 0;
  apply(el, s.offset);
}

function cancelSpring(s: State) {
  if (s.frame) cancelAnimationFrame(s.frame);
  s.frame = 0;
}

/** Springs the content back to rest. */
function release(el: HTMLElement) {
  const s = stateOf(el);
  window.clearTimeout(s.releaseTimer);
  if (s.frame || s.offset === 0) return;
  s.lastTime = performance.now();
  const step = (now: number) => {
    const dt = Math.min((now - s.lastTime) / 1000, 1 / 30);
    s.lastTime = now;
    const accel = -STIFFNESS * s.offset - DAMPING * s.velocity;
    s.velocity += accel * dt;
    s.offset += s.velocity * dt;
    if (Math.abs(s.offset) < 0.15 && Math.abs(s.velocity) < 4) {
      s.offset = 0;
      s.velocity = 0;
      s.frame = 0;
      apply(el, 0);
      return;
    }
    apply(el, s.offset);
    s.frame = requestAnimationFrame(step);
  };
  s.frame = requestAnimationFrame(step);
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function isScrollableY(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  const oy = getComputedStyle(el).overflowY;
  return oy === 'auto' || oy === 'scroll' || oy === 'overlay';
}

/** Nearest vertically scrollable ancestor of the event target, if any. */
function findScroller(target: EventTarget | null): HTMLElement | null {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el instanceof HTMLCanvasElement) return null;
    if (isScrollableY(el)) return el;
    el = el.parentElement;
  }
  return null;
}

const atTop = (el: HTMLElement) => el.scrollTop <= 0;
const atBottom = (el: HTMLElement) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1;

function wheelPixels(e: WheelEvent, el: HTMLElement) {
  if (e.deltaMode === WheelEvent.DOM_DELTA_LINE) return e.deltaY * 16;
  if (e.deltaMode === WheelEvent.DOM_DELTA_PAGE) return e.deltaY * el.clientHeight;
  return e.deltaY;
}

function onWheel(e: WheelEvent) {
  if (e.defaultPrevented || e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
  const el = findScroller(e.target);
  if (!el) return;
  const s = stateOf(el);
  const dy = wheelPixels(e, el);

  // Scrolling back the other way while stretched: let it settle right away.
  if ((s.offset > 0 && dy > 0) || (s.offset < 0 && dy < 0)) {
    release(el);
    return;
  }

  if ((dy < 0 && atTop(el)) || (dy > 0 && atBottom(el))) {
    pull(el, -dy * WHEEL_FACTOR);
    window.clearTimeout(s.releaseTimer);
    s.releaseTimer = window.setTimeout(() => release(el), RELEASE_DELAY);
  }
}

// ---- touch ----

let touchEl: HTMLElement | null = null;
let touchY = 0;

function onTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1) {
    touchEl = null;
    return;
  }
  touchEl = findScroller(e.target);
  touchY = e.touches[0].clientY;
  if (touchEl) cancelSpring(stateOf(touchEl));
}

function onTouchMove(e: TouchEvent) {
  if (!touchEl || e.touches.length !== 1) return;
  const y = e.touches[0].clientY;
  const dy = y - touchY; // > 0: finger moves down, content pulled down
  touchY = y;
  const s = stateOf(touchEl);
  if (s.offset !== 0 || (dy > 0 && atTop(touchEl)) || (dy < 0 && atBottom(touchEl))) {
    if (s.offset !== 0 && Math.sign(s.offset + dy) !== Math.sign(s.offset)) {
      // Pushed back past the rest point: hand scrolling back to the browser.
      s.offset = 0;
      apply(touchEl, 0);
      return;
    }
    pull(touchEl, dy * TOUCH_FACTOR);
  }
}

function onTouchEnd() {
  if (touchEl) release(touchEl);
  touchEl = null;
}

let installed = false;

/** Turns on the elastic overscroll for the whole page. Safe to call twice. */
export function installElasticScroll() {
  if (installed || typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  installed = true;
  // Bubble phase, so handlers that claim the wheel (graph zoom) run first.
  window.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });
}
