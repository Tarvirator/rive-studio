const vendor = (file) => new URL(`../vendor/${file}`, import.meta.url).href;
let runtime;

// The Rive player is large, so it loads only when an animation is really needed.
function loadRuntime() {
  return (runtime ??= new Promise((resolve, reject) => {
    const script = h("script", { src: vendor("rive.js"), onerror: () => reject(new Error("The Rive player could not be loaded.")) });
    script.onload = () => {
      window.rive.RuntimeLoader.setWasmUrl(vendor("rive.wasm"));
      window.rive.RuntimeLoader.setWasmFallbackUrl(vendor("rive_fallback.wasm"));
      resolve();
    };
    document.head.append(script);
  }));
}

export async function loadCatalog() {
  const res = await fetch("projects.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`projects.json: ${res.status}`);
  const catalog = await res.json();
  const { name, byline = "" } = catalog.site;
  catalog.site.fullName = `${name} ${byline}`.trim();
  for (const el of document.querySelectorAll("[data-site-name]")) el.replaceChildren(`${name} `, h("span", {}, byline));
  return catalog;
}

/** Make an element: h("p", { className: "x" }, "text", child) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.includes("-") || k === "role" ? el.setAttribute(k, v) : (el[k] = v);
  el.append(...children);
  return el;
}

const open = (options) =>
  new Promise((resolve, reject) => {
    const r = new window.rive.Rive({
      ...options,
      onLoad: () => resolve(r),
      onLoadError: () => reject(new Error("The animation could not be loaded.")),
    });
  });

// The runtime wants the state machine's name up front. Unless projects.json
// gives one, read it from the file with a throwaway instance.
async function findStateMachine(buffer, artboard) {
  const probe = await open({ canvas: document.createElement("canvas"), buffer, artboard, autoplay: false, useOffscreenRenderer: true });
  const board = probe.contents.artboards.find((a) => a.name === probe.activeArtboard);
  const name = board?.stateMachines[0]?.name;
  probe.cleanup();
  return name;
}

export async function mountRive(canvas, project, extra = {}) {
  await loadRuntime();
  const { rive } = window;
  const res = await fetch(project.file);
  if (!res.ok) throw new Error("The animation file is missing.");
  const buffer = await res.arrayBuffer();
  const stateMachine = project.stateMachine || (await findStateMachine(buffer, project.artboard));
  const r = await open({
    canvas,
    buffer,
    artboard: project.artboard,
    ...(stateMachine ? { stateMachine } : {}),
    autoplay: true,
    autoBind: true,
    layout: new rive.Layout({ fit: rive.Fit.Contain, alignment: rive.Alignment.Center }),
    ...extra,
  });
  // Rive measures the canvas as it looks right now. On the home page it may still be growing into
  // place, so this draws for its full size.
  const resize = () => {
    const seen = canvas.getBoundingClientRect().width;
    r.resizeDrawingSurfaceToCanvas(devicePixelRatio * (seen ? canvas.offsetWidth / seen : 1));
  };
  resize();
  const sizer = new ResizeObserver(resize);
  sizer.observe(canvas);
  const dispose = () => { sizer.disconnect(); r.cleanup(); };
  return { rive: r, stateMachine, dispose };
}
