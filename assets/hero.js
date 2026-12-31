import { h } from "./common.js?v=055c0f1e";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LAP = 18; // seconds for a tile to travel the whole curve

/** The first screen: the site's name beside every project, drifting past along a curve. */
export function makeHero(site, projects) {
  const tiles = projects.map(makeTile);
  const sweep = h("ul", { className: "sweep", "aria-label": "Projects" }, ...tiles.map((t) => t.li));
  const hero = h("div", { className: "hero" },
    h("div", { className: "title" }, h("h1", {}, site.name), ...(site.intro ? [h("p", {}, site.intro)] : [])),
    sweep);
  drift(hero, sweep, tiles);
  return hero;
}

function makeTile(project) {
  const { id, title, tile, thumbnail } = project;
  const still = tile ? tile.replace(/\.\w+$/, ".webp") : thumbnail;
  const video = tile && !calm && h("video", { muted: true, loop: true, playsInline: true, preload: "auto", src: tile, poster: still });
  const link = h("a", { href: `#${id}`, "aria-label": `Go to ${title}` }, ...(video ? [video] : still ? [h("img", { src: still, alt: "" })] : []));
  link.style.background = project.color || project.background || "#252129";
  const li = h("li", {}, link, h("span", { className: "tip", "aria-hidden": "true" }, `Go to ${title} ↓`));
  return { li, link, video };
}

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

function drift(hero, sweep, tiles) {
  let W = 0, H = 0, size = 0;
  let phase = 0.5 / tiles.length, speed = 1, held = false, age = calm ? 99 : 0;
  let last = 0, frame = 0;

  const place = () => {
    const bend = Math.min(W * 0.52, H * 0.62); // how far the curve swings out to the left
    const middle = W * 0.61 + bend * 0.37;
    tiles.forEach(({ li }, i) => {
      const t = (phase + i / tiles.length) % 1; // 0 at the top end of the curve, 1 at the bottom end
      const angle = (285 - 200 * t) * Math.PI / 180;
      const x = middle + bend * Math.cos(angle), y = H * (0.5 + 0.38 * Math.sin(angle));
      const arrive = smooth((age - i * 0.09) / 0.7);
      const scale = arrive * smooth(Math.min(t, 1 - t) / 0.055) * (0.4 + 0.6 * Math.sin(Math.PI * t));
      li.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      li.style.zIndex = Math.round(t * 1000);
      li.classList.toggle("flip", x + size * scale / 2 + 250 > hero.clientWidth); // no room for the tooltip on the right
      li.style.setProperty("--scale", scale.toFixed(4));
    });
  };
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    age += dt;
    speed += ((held ? 0 : 1) - speed) * Math.min(1, dt * 7); // ease to a stop and away again
    phase = (phase + speed * dt / LAP) % 1;
    place();
    frame = requestAnimationFrame(step);
  };

  new ResizeObserver(() => {
    W = sweep.clientWidth;
    H = sweep.clientHeight;
    size = Math.min(W * 0.34, H * 0.27);
    sweep.style.setProperty("--size", `${size.toFixed(1)}px`);
    place();
  }).observe(sweep);
  if (calm) return;

  // Hold still while someone aims at a project or moves through them with the keyboard.
  let over = false;
  const hold = () => { held = over || !!sweep.querySelector("a:focus-visible"); };
  for (const { link } of tiles) {
    link.addEventListener("pointerenter", (e) => { over = e.pointerType === "mouse"; hold(); });
    link.addEventListener("pointerleave", () => { over = false; hold(); });
  }
  sweep.addEventListener("focusin", hold);
  sweep.addEventListener("focusout", () => requestAnimationFrame(hold));

  new IntersectionObserver(([{ isIntersecting }]) => {
    cancelAnimationFrame(frame);
    for (const { video } of tiles) if (video) isIntersecting ? video.play().catch(() => {}) : video.pause();
    if (isIntersecting) { last = performance.now(); frame = requestAnimationFrame(step); }
  }).observe(hero);
}
