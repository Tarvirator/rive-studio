// Builds one control for every data binding found in a .riv file.
import { h } from "./common.js?v=055c0f1e";

let uid = 0;

const toHex = (argb) => "#" + (argb & 0xffffff).toString(16).padStart(6, "0");
const nice = (n) => String(Math.round(n * 1000) / 1000);

/** Returns { reset, set }. `overrides` and `start` are "controls" and "start" from projects.json. */
export function buildControls(root, instance, overrides = {}, start = {}) {
  const resets = [];
  const setters = new Map();
  root.replaceChildren(...renderInstance(instance, ""));
  if (!root.children.length) root.append(h("p", { className: "note" }, "This file has no adjustable controls."));

  function renderInstance(vmi, prefix) {
    // Controls named in projects.json come first, in the order written there.
    const order = Object.keys(overrides);
    const rank = ({ name }) => (order.includes(prefix + name) ? order.indexOf(prefix + name) : order.length);
    return [...vmi.properties].sort((a, b) => rank(a) - rank(b)).map(({ name, type }) => {
      const path = prefix + name;
      const config = overrides[path] || {};
      if (config.hidden) return "";
      const label = config.label || name;
      try {
        return render(vmi, name, type, path, label, config) ||
          row(label, h("span", { className: "meta" }, `${type}, not adjustable here`));
      } catch (err) {
        console.error(path, err);
        return row(label, h("span", { className: "meta" }, "unavailable"));
      }
    });
  }

  // Keeps a control and its property in step, both ways.
  function bind(prop, path, show) {
    if (path in start) prop.value = start[path];
    const initial = prop.value;
    const set = (v) => { prop.value = v; show(v); };
    prop.on(() => show(prop.value));
    show(initial);
    resets.push(() => set(initial));
    setters.set(path, set);
    return set;
  }

  function render(vmi, name, type, path, label, config) {
    switch (type) {
      case "number": {
        const prop = vmi.number(name);
        return config.options ? choices(prop, path, label, Object.entries(config.options).map(([v, text]) => [Number(v), text])) : slider(prop, path, label, config);
      }
      case "enumType":
      case "enum": {
        const prop = vmi.enum(name);
        return choices(prop, path, label, prop.values.map((v) => [v, config.options?.[v] || v]));
      }
      case "boolean": {
        const input = h("input", { type: "checkbox", className: "switch", id: `c${uid++}` });
        const set = bind(vmi.boolean(name), path, (v) => (input.checked = v));
        input.onchange = () => set(input.checked);
        return row(label, input);
      }
      case "string": {
        const input = h("input", { type: "text", id: `c${uid++}` });
        const set = bind(vmi.string(name), path, (v) => { if (input.value !== v) input.value = v; });
        input.oninput = () => set(input.value);
        return stack(label, input);
      }
      case "color": {
        const prop = vmi.color(name);
        const input = h("input", { type: "color", id: `c${uid++}` });
        const set = bind(prop, path, (v) => (input.value = toHex(v)));
        // Keep the file's own opacity, change only the color.
        input.oninput = () => set(((prop.value & 0xff000000) | parseInt(input.value.slice(1), 16)) >>> 0);
        return row(label, input);
      }
      case "trigger": {
        const prop = vmi.trigger(name);
        return row(label, h("button", { type: "button", className: "btn small", onclick: () => prop.trigger(), "aria-label": `Fire ${label}` }, "Fire"));
      }
      case "image": {
        const prop = vmi.image(name);
        const input = h("input", { type: "file", accept: "image/*", id: `c${uid++}` });
        input.onchange = async () => {
          const file = input.files[0];
          if (!file) return;
          const image = await window.rive.decodeImage(new Uint8Array(await file.arrayBuffer()));
          prop.value = image;
          image.unref();
        };
        return stack(label, input);
      }
      case "viewModel": {
        const child = vmi.viewModel(name);
        return child && group(label, renderInstance(child, `${path}/`));
      }
      case "list": {
        const list = vmi.list(name);
        const items = Array.from({ length: list.length }, (_, i) => {
          const item = list.instanceAt(i);
          return item ? group(`Item ${i + 1}`, renderInstance(item, `${path}/${i}/`)) : "";
        });
        return group(label, items.length ? items : [h("p", { className: "note" }, "Empty list")]);
      }
    }
  }

  function choices(prop, path, label, options) {
    const buttons = options.map(([value, text]) => h("button", { type: "button", className: "chip" }, text));
    const set = bind(prop, path, (v) => buttons.forEach((b, i) => b.setAttribute("aria-pressed", options[i][0] === v)));
    buttons.forEach((b, i) => {
      const value = options[i][0];
      b.onclick = () => {
        if (prop.value !== value) return set(value);
        // Picking the current choice plays it again: step off it for a moment.
        const other = options.find(([v]) => v !== value);
        if (!other) return;
        prop.value = other[0];
        setTimeout(() => { if (prop.value === other[0]) set(value); }, 60);
      };
    });
    const id = `c${uid++}`;
    return h("div", { className: "control" },
      h("div", { className: "control-head" }, h("span", { id, className: "control-name" }, label), codeName(path, label)),
      h("div", { className: "chips", role: "group", "aria-labelledby": id }, ...buttons));
  }

  function slider(prop, path, label, { min = 0, max = 100, step = "any" }) {
    const id = `c${uid++}`;
    const range = h("input", { type: "range", id, min: Math.min(min, prop.value), max: Math.max(max, prop.value), step });
    const exact = h("input", { type: "number", className: "exact", step, "aria-label": `${label}, exact value` });
    const set = bind(prop, path, (v) => {
      range.value = v;
      if (document.activeElement !== exact) exact.value = nice(v);
    });
    range.oninput = () => set(range.valueAsNumber);
    exact.oninput = () => { if (Number.isFinite(exact.valueAsNumber)) set(exact.valueAsNumber); };
    exact.onblur = () => (exact.value = nice(prop.value));
    return h("div", { className: "control" },
      h("div", { className: "control-head" }, h("label", { htmlFor: id, className: "control-name" }, label), codeName(path, label), exact), range);
  }

  return {
    reset: () => resets.forEach((fn) => fn()),
    set: (values) => { for (const [path, v] of Object.entries(values)) setters.get(path)?.(v); },
  };
}

// The property's real name, shown when projects.json gives it a friendlier label.
const codeName = (path, label) => (path === label ? "" : h("code", {}, path));

const row = (label, input) =>
  h("div", { className: "control row" }, h("label", { htmlFor: input.id || "", className: "control-name" }, label), input);
const stack = (label, input) =>
  h("div", { className: "control" }, h("label", { htmlFor: input.id, className: "control-name" }, label), input);
const group = (label, children) =>
  h("details", { className: "group", open: true }, h("summary", {}, label), ...children);
