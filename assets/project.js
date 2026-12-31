import { h, loadCatalog, mountRive } from "./common.js?v=055c0f1e";
import { buildControls } from "./controls.js?v=055c0f1e";

const $ = (id) => document.getElementById(id);

function fail(message) {
  $("problem").textContent = message;
  $("problem").hidden = false;
}

function describe(site, project) {
  document.title = `${project.title} | ${site.fullName}`;
  $("title").textContent = project.title;
  $("back").href = `./#${project.id}`;
  $("description").textContent = project.description || "";
  $("description").hidden = !project.description;
  if (site.creator) {
    $("creator").textContent = `by ${site.creator}`;
    $("creator").hidden = false;
  }
  $("tags").append(...(project.tags || []).map((t) => h("li", {}, t)));
  if (project.updated) {
    const date = new Date(`${project.updated}T00:00:00`);
    $("updated").textContent = `Updated ${date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`;
  }
}

function wireButtons() {
  const stage = $("stage");
  if (!stage.requestFullscreen) $("fullscreen").hidden = true; // iPhone Safari
  $("fullscreen").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen());
  document.addEventListener("fullscreenchange", () => {
    $("fullscreen").textContent = document.fullscreenElement ? "Exit full screen" : "Full screen";
  });
  $("copy").onclick = async () => {
    let text = "Link copied";
    try { await navigator.clipboard.writeText(location.href); } catch { text = "Copy it from the address bar"; }
    $("copy").textContent = text;
    setTimeout(() => ($("copy").textContent = "Copy link"), 2000);
  };
}

/** Steps one property through a list of values until stopped, then returns it to rest. */
function play({ set, cycle: { property, values, every = 140 } }, button, controls) {
  let i = 0;
  const step = () => controls.set({ [property]: values[i++ % values.length] });
  step();
  const timer = setInterval(step, every);
  button.setAttribute("aria-pressed", true);
  return () => {
    if (button.getAttribute("aria-pressed") !== "true") return;
    clearInterval(timer);
    button.setAttribute("aria-pressed", false);
    controls.set({ [property]: set[property] ?? values[0] });
  };
}

/** Adds the ready-made looks and returns a function that ends a running cycle. */
function presetButtons(root, project, controls) {
  let stop = () => {};
  const buttons = (project.presets || []).map((p) => {
    const button = h("button", { type: "button", className: "btn small" }, p.label);
    if (p.cycle) button.setAttribute("aria-pressed", false);
    button.onclick = () => {
      const wasRunning = button.getAttribute("aria-pressed") === "true";
      stop();
      if (wasRunning) return controls.reset();
      controls.set(p.set);
      if (p.cycle) stop = play(p, button, controls);
    };
    return button;
  });
  // Using any other control ends a running cycle first.
  const interrupt = (e) => { if (e.target.closest("button, input") && !buttons.includes(e.target)) stop(); };
  root.addEventListener("click", interrupt, true);
  root.addEventListener("input", interrupt, true);
  if (buttons.length) {
    root.prepend(h("div", { className: "control" },
      h("span", { className: "control-name", id: "presets" }, "Ready-made looks"),
      h("div", { className: "chips", role: "group", "aria-labelledby": "presets" }, ...buttons)));
  }
  return () => stop();
}

function makeCanvas(project, name = project.title) {
  const canvas = h("canvas", { role: "img", "aria-label": `${name}, interactive animation` });
  if (project.background) canvas.style.background = project.background;
  return canvas;
}

/** A page layout around several artboards at once: "board" in projects.json. */
function makeBoard({ eyebrow, title, accent, text, buttons = [] }, canvases, background) {
  const board = h("div", { className: "board" }, h("div", { className: "board-page" },
    h("div", { className: "board-copy" },
      h("p", { className: "board-eyebrow" }, eyebrow),
      h("p", { className: "board-title" }, `${title} `, h("span", {}, accent)),
      h("p", {}, text),
      // Part of the picture, so they are not real buttons.
      h("div", { className: "board-buttons", "aria-hidden": "true" }, ...buttons.map((b) => h("span", {}, b)))),
    h("div", { className: "board-art" }, ...canvases)));
  board.style.background = background;
  return board;
}

let mounted; // what is on stage now
let turn = 0;

/** Puts the project on stage with fresh controls, replacing whatever was there. */
async function show(project, artboard = project.artboard) {
  const mine = ++turn;
  mounted?.takeDown();
  mounted = null;
  const board = artboard && project.board?.name === artboard ? project.board : null;
  const names = board ? project.artboards : [artboard];
  const canvases = names.map((name) => makeCanvas(project, name));
  const view = board ? makeBoard(board, canvases, project.background) : canvases[0];
  view.id = "view";
  $("view").replaceWith(view);
  $("stage").classList.toggle("has-board", Boolean(board));
  const root = h("div");
  $("controls").replaceChildren(root);

  const shown = await Promise.all(canvases.map((canvas, i) =>
    mountRive(canvas, { ...project, artboard: names[i] }, board ? { useOffscreenRenderer: true } : {})));
  const dispose = () => shown.forEach((s) => s.dispose());
  if (mine !== turn) return dispose(); // another version was picked meanwhile
  const { minX, minY, maxX, maxY } = shown[0].rive.bounds;
  $("stage").style.setProperty("--ratio", board ? board.ratio : (maxX - minX) / (maxY - minY));

  const instance = shown[0].rive.viewModelInstance;
  let stop = () => {};
  if (board) {
    // Every artboard brings its own controls, under its own name.
    const all = shown.map(({ rive }, i) => {
      const part = h("div");
      root.append(part);
      return buildControls(part, rive.viewModelInstance, board.controls?.[names[i]] || project.controls);
    });
    $("reset").onclick = () => all.forEach((c) => c.reset());
  } else if (instance?.properties.length) {
    const controls = buildControls(root, instance, project.controls, project.start);
    stop = presetButtons(root, project, controls);
    $("reset").onclick = () => {
      stop();
      if (project.restartOnReset) run(project, artboard);
      else controls.reset();
    };
  } else if (!project.note) {
    root.append(h("p", { className: "note" }, "This file has no controls to adjust."));
  }
  $("reset").hidden = !instance?.properties.length;
  if (project.note) root.prepend(h("p", { className: "note hint" }, project.note));
  mounted = { takeDown: () => { stop(); dispose(); } };
}

/** A project that is a page of its own, such as Yokoyoma, runs inside the stage. */
function showApp(project) {
  const frame = h("iframe", { id: "view", src: project.app, title: project.title, allow: "autoplay; fullscreen" });
  $("view").replaceWith(frame);
  $("stage").classList.add("has-app");
  $("stage").style.setProperty("--ratio", 16 / 9);
  $("controls").replaceChildren(...(project.note ? [h("p", { className: "note" }, project.note)] : []));
  // Its own buttons run along the bottom, so this one moves out of the way.
  $("fullscreen").classList.remove("on-stage");
  $("controls").append($("fullscreen"));
  $("reset").textContent = "Restart";
  $("reset").onclick = () => frame.contentWindow.location.reload();
}

async function run(project, artboard) {
  try {
    await show(project, artboard);
  } catch (err) {
    console.error(err);
    $("controls").replaceChildren();
    $("reset").hidden = true;
    fail(`${err.message} Refresh the page to try again.`);
  }
}

const versions = ({ board, artboards = [] }) => (board ? [board.name, ...artboards] : artboards);

/** One file can hold several artboards; "artboards" in projects.json lists the ones to offer. */
function versionButtons(project) {
  if (!project.artboards?.length) return;
  const buttons = versions(project).map((name) => {
    const button = h("button", { type: "button", className: "chip" }, name);
    button.onclick = () => {
      buttons.forEach((b) => b.setAttribute("aria-pressed", b === button));
      run(project, name);
    };
    return button;
  });
  buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === 0));
  $("version-list").append(...buttons);
  $("versions").hidden = false;
}

try {
  const { site, projects } = await loadCatalog();
  const project = projects.find((p) => p.id === new URLSearchParams(location.search).get("p"));
  if (!project) {
    document.title = `Not found | ${site.fullName}`;
    fail("There is no project at this link. It may have been renamed or removed.");
  } else {
    describe(site, project);
    wireButtons();
    versionButtons(project);
    $("project").hidden = false;
    if (project.app) showApp(project);
    else await run(project, versions(project)[0]);
  }
} catch (err) {
  console.error(err);
  fail("The project list could not be loaded. Refresh the page to try again.");
}
