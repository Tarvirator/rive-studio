import { h, loadCatalog, mountRive } from "./common.js";

const $ = (id) => document.getElementById(id);

// People who ask their device for less motion get the still picture.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Each project shows its looping clip, or its thumbnail. With neither, or with "live": true, the
// animation itself plays, over the thumbnail until it is ready. All of it runs only near the screen.
const media = new WeakMap();
const watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const m = media.get(target);
    m.visible = isIntersecting;
    if (target.tagName === "VIDEO") isIntersecting ? target.play().catch(() => {}) : target.pause();
    else if (isIntersecting && !m.started) start(target, m);
    else if (m.rive) isIntersecting ? m.rive.play() : m.rive.pause();
  }
}, { rootMargin: "25%" });

async function start(canvas, m) {
  m.started = true;
  try {
    const { rive } = await mountRive(canvas, m.project, {
      useOffscreenRenderer: true, // shares one WebGL context between all projects
      shouldDisableRiveListeners: true,
    });
    m.rive = rive;
    m.waiting?.remove();
    if (!m.visible) rive.pause();
  } catch (err) {
    console.error(err);
    if (!m.waiting) canvas.replaceWith(h("span", {}, "Preview unavailable"));
  }
}

function picture(project) {
  const { clip, thumbnail, live } = project;
  const still = thumbnail && h("img", { src: thumbnail, alt: "", loading: "lazy", decoding: "async" });
  if (still && (calm || !(clip || live))) return [still];
  const el = clip && !live
    ? h("video", { muted: true, loop: true, playsInline: true, preload: "none", src: clip, ...(thumbnail ? { poster: thumbnail } : {}) })
    : h("canvas");
  const waiting = live && still;
  media.set(el, { project, waiting });
  watcher.observe(el);
  return waiting ? [waiting, el] : [el];
}

/** True when light text reads better than dark text on this hex color. */
function isDark(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18;
}

function makeShow(project) {
  const href = `project.html?p=${encodeURIComponent(project.id)}`;
  const color = project.color || project.background || "#252129"; // one color for the whole screen
  const show = h("section", { className: `show${isDark(color) ? " on-dark" : ""}`, id: project.id, "aria-label": project.title },
    // The button is the real link; the picture is a bigger target for the mouse.
    h("a", { className: "art", href, tabIndex: -1, "aria-hidden": "true" }, ...picture(project)),
    h("div", { className: "words" },
      h("h2", {}, project.title),
      ...(project.description ? [h("p", {}, project.description)] : []),
      h("a", { className: "btn go", href, "aria-label": `Play with ${project.title}` }, "Play with it")));
  show.style.setProperty("--color", color);
  // Coming back lands on this project again.
  show.addEventListener("click", (e) => { if (e.target.closest("a")) history.replaceState(null, "", `#${project.id}`); });
  return show;
}

/** The project names and arrows in the top bar. */
function wireJump(shows) {
  const links = [...$("names").querySelectorAll("a")];
  let at = -1;
  const update = () => {
    const line = innerHeight * 0.35; // a project counts once it reaches the upper third
    const now = Math.max(0, shows.findLastIndex((s) => s.getBoundingClientRect().top <= line));
    if (now === at) return;
    at = now;
    links.forEach((a, i) => (i === at ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    $("pick").selectedIndex = at;
    $("prev").disabled = at === 0;
    $("next").disabled = at === shows.length - 1;
  };
  const fit = () => {
    $("top").classList.remove("tight");
    $("top").classList.toggle("tight", $("top").scrollWidth > $("top").clientWidth);
    update();
  };
  $("prev").onclick = () => shows[at - 1]?.scrollIntoView();
  $("next").onclick = () => shows[at + 1]?.scrollIntoView();
  $("pick").onchange = (e) => shows[e.target.selectedIndex].scrollIntoView();
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", fit);
  document.fonts.ready.then(fit);
  $("jump").hidden = false;
  fit();
}

try {
  const { site, projects } = await loadCatalog();
  document.title = site.fullName;
  const shows = projects.map(makeShow);
  $("shows").append(...shows);
  $("names").append(...projects.map((p) => h("li", {}, h("a", { href: `#${p.id}` }, p.title))));
  $("pick").append(...projects.map((p) => h("option", {}, p.title)));
  if (projects.length) wireJump(shows);
  else $("empty").textContent = "No projects yet.";
  const wanted = decodeURIComponent(location.hash.slice(1));
  if (wanted) shows.find((s) => s.id === wanted)?.scrollIntoView({ behavior: "instant" });
} catch (err) {
  console.error(err);
  $("empty").textContent = "The project list could not be loaded. Refresh the page to try again.";
}
