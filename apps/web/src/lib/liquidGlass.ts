const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";
const HOST_ID = "lg-filter-host";
const BULK_HOST_ID = "lg-bulk-filter-host";
const SUPPORT_CACHE_KEY = "__lg_svg_supported__";
const ENABLED_KEY = "lg-glass-enabled";
const DATA_FILTER = "data-lg-filter";
const DATA_INST = "data-lg-instance";

const SVG_DEFAULTS = {
  borderRadius: 18,
  borderWidth: 0.07,
  brightness: 50,
  opacity: 0.93,
  blur: 2,
  displace: 0.2,
  distortionScale: -80,
  chromaticAberration: true,
  redOffset: 0,
  greenOffset: 6,
  blueOffset: 10,
  xChannel: "R",
  yChannel: "G",
  mixBlendMode: "screen",
  glassBlur: "2px",
  saturation: 1.1,
  applyTo: "element" as "element" | "before",
};

const BULK_MAP_W = 400;
const BULK_MAP_H = 200;
const BULK_BORDER_RADIUS = 18;

type Mode = "svg" | "simple";
type GlassOptions = Partial<typeof SVG_DEFAULTS> & {
  forceSimple?: boolean;
  applyTo?: "element" | "before";
  filterId?: string;
};

let host: SVGSVGElement | null = null;
let bulkHost: SVGSVGElement | null = null;
let defs: SVGDefsElement | null = null;
let bulkDefs: SVGDefsElement | null = null;
let bulkFilterId: string | null = null;
let counter = 0;
let globalEnabled = true;
let instanceSeq = 0;
const rafPending = new WeakSet<Element>();
const instances = new WeakMap<Element, { disconnect: () => void }>();

function fe(name: string, attrs: Record<string, string>): SVGElement {
  const node = document.createElementNS(SVG_NS, name) as SVGElement;
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, value);
  }
  return node;
}

function ensureHost(): SVGDefsElement {
  if (defs && host?.isConnected) return defs;
  host = fe("svg", {
    id: HOST_ID,
    width: "0",
    height: "0",
    "aria-hidden": "true",
  }) as SVGSVGElement;
  host.style.cssText =
    "position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;z-index:-1;";
  defs = fe("defs", {}) as SVGDefsElement;
  host.appendChild(defs);
  document.body.appendChild(host);
  return defs;
}

function ensureBulkHost(): SVGDefsElement {
  if (bulkDefs && bulkHost?.isConnected) return bulkDefs;
  bulkHost = fe("svg", {
    id: BULK_HOST_ID,
    width: "0",
    height: "0",
    "aria-hidden": "true",
  }) as SVGSVGElement;
  bulkHost.style.cssText =
    "position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;z-index:-1;";
  bulkDefs = fe("defs", {}) as SVGDefsElement;
  bulkHost.appendChild(bulkDefs);
  document.body.appendChild(bulkHost);
  return bulkDefs;
}

function displacementMapDataUrl(
  w: number,
  h: number,
  borderRadius: number,
  borderWidth = SVG_DEFAULTS.borderWidth,
  brightness = SVG_DEFAULTS.brightness,
  opacity = SVG_DEFAULTS.opacity,
  blur = SVG_DEFAULTS.blur,
): string {
  const edge = Math.min(w, h) * (borderWidth * 0.5);
  const red = "lg-r";
  const blue = "lg-b";
  const svg =
    `<svg viewBox="0 0 ${w} ${h}" xmlns="${SVG_NS}">` +
    "<defs>" +
    `<linearGradient id="${red}" x1="100%" y1="0%" x2="0%" y2="0%">` +
    '<stop offset="0%" stop-color="#0000"/>' +
    '<stop offset="100%" stop-color="red"/>' +
    "</linearGradient>" +
    `<linearGradient id="${blue}" x1="0%" y1="0%" x2="0%" y2="100%">` +
    '<stop offset="0%" stop-color="#0000"/>' +
    '<stop offset="100%" stop-color="blue"/>' +
    "</linearGradient>" +
    "</defs>" +
    `<rect width="${w}" height="${h}" fill="black"/>` +
    `<rect width="${w}" height="${h}" rx="${borderRadius}" fill="url(#${red})"/>` +
    `<rect width="${w}" height="${h}" rx="${borderRadius}" fill="url(#${blue})" style="mix-blend-mode:screen"/>` +
    `<rect x="${edge}" y="${edge}" width="${w - edge * 2}" height="${h - edge * 2}" rx="${borderRadius}" fill="hsl(0 0% ${brightness}% / ${opacity})" style="filter:blur(${blur}px)"/>` +
    "</svg>";
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

function buildFilter(
  defsNode: SVGDefsElement,
  filterId: string,
  mapUrl: string,
  options: GlassOptions = {},
): SVGFEImageElement {
  const opts = { ...SVG_DEFAULTS, ...options };
  const filter = fe("filter", {
    id: filterId,
    "color-interpolation-filters": "sRGB",
    x: "0%",
    y: "0%",
    width: "100%",
    height: "100%",
  });
  const feImage = fe("feImage", {
    href: mapUrl,
    result: "map",
    x: "0",
    y: "0",
    width: "100%",
    height: "100%",
    preserveAspectRatio: "none",
  }) as SVGFEImageElement;
  feImage.setAttributeNS(XLINK_NS, "xlink:href", mapUrl);
  filter.appendChild(feImage);

  if (opts.chromaticAberration) {
    const channels: [string, number, string][] = [
      ["Red", opts.redOffset, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"],
      ["Green", opts.greenOffset, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"],
      ["Blue", opts.blueOffset, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"],
    ];
    for (const [name, offset, matrix] of channels) {
      filter.appendChild(
        fe("feDisplacementMap", {
          in: "SourceGraphic",
          in2: "map",
          scale: String(opts.distortionScale + offset),
          xChannelSelector: opts.xChannel,
          yChannelSelector: opts.yChannel,
          result: `disp${name}`,
        }),
      );
      filter.appendChild(
        fe("feColorMatrix", {
          in: `disp${name}`,
          type: "matrix",
          values: matrix,
          result: name.toLowerCase(),
        }),
      );
    }
    filter.appendChild(
      fe("feBlend", { in: "red", in2: "green", mode: "screen", result: "rg" }),
    );
    filter.appendChild(
      fe("feBlend", { in: "rg", in2: "blue", mode: "screen", result: "output" }),
    );
  } else {
    filter.appendChild(
      fe("feDisplacementMap", {
        in: "SourceGraphic",
        in2: "map",
        scale: String(opts.distortionScale),
        xChannelSelector: opts.xChannel,
        yChannelSelector: opts.yChannel,
        result: "output",
      }),
    );
  }
  filter.appendChild(fe("feGaussianBlur", { in: "output", stdDeviation: String(opts.displace) }));
  defsNode.appendChild(filter);
  return feImage;
}

function filterUrlFor(id: string, saturation: number): string {
  const base = `url(#${id})`;
  return saturation && saturation !== 1 ? `${base} saturate(${saturation})` : base;
}

function supportsSVGFilters(): boolean {
  const w = window as unknown as Record<string, boolean | undefined>;
  const cached = w[SUPPORT_CACHE_KEY];
  if (typeof cached === "boolean") return cached;
  const ua = navigator.userAgent || "";
  let supported = true;
  if (/Firefox\//.test(ua)) supported = false;
  if (
    /Safari\//.test(ua) &&
    !/Chrome\//.test(ua) &&
    !/Chromium\//.test(ua) &&
    !/Edg\//.test(ua)
  ) {
    supported = false;
  }
  if (supported) {
    try {
      const probe = document.createElement("div");
      const style = probe.style as CSSStyleDeclaration & {
        webkitBackdropFilter?: string;
      };
      style.backdropFilter = "url(#lg-probe)";
      style.webkitBackdropFilter = "url(#lg-probe)";
      const value = style.backdropFilter || style.webkitBackdropFilter || "";
      supported = value.includes("url(");
    } catch {
      supported = false;
    }
  }
  w[SUPPORT_CACHE_KEY] = supported;
  return supported;
}

function resolveMode(forceSimple: boolean | undefined): Mode {
  if (!globalEnabled) return "simple";
  if (forceSimple) return "simple";
  return supportsSVGFilters() ? "svg" : "simple";
}

function setBaseClasses(el: HTMLElement, mode: Mode, applyTo: "element" | "before"): void {
  el.classList.add("liquid-glass");
  el.classList.toggle("liquid-glass--svg", mode === "svg");
  el.classList.toggle("liquid-glass--simple", mode === "simple");
  el.classList.toggle("liquid-glass--before", applyTo === "before");
}

function readRadius(el: HTMLElement, fallback: number): number {
  const value = getComputedStyle(el).borderRadius;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function applySvgTo(el: HTMLElement, options: GlassOptions = {}): void {
  const opts = { ...SVG_DEFAULTS, ...options };
  const filterId = options.filterId ?? `lg-filter-${++counter}`;
  const defsNode = ensureHost();
  const rect = el.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  const borderRadius = opts.borderRadius ?? readRadius(el, SVG_DEFAULTS.borderRadius);
  const mapUrl = displacementMapDataUrl(w, h, borderRadius);
  const feImage = buildFilter(defsNode, filterId, mapUrl, opts);
  el.setAttribute(DATA_FILTER, filterId);
  el.style.setProperty("--lg-filter", filterUrlFor(filterId, opts.saturation));

  let lastW = 0;
  let lastH = 0;
  const updateMap = (): void => {
    const bounds = el.getBoundingClientRect();
    const nw = Math.max(1, Math.round(bounds.width));
    const nh = Math.max(1, Math.round(bounds.height));
    if (nw === lastW && nh === lastH) return;
    lastW = nw;
    lastH = nh;
    const url = displacementMapDataUrl(nw, nh, borderRadius);
    feImage.setAttribute("href", url);
    feImage.setAttributeNS(XLINK_NS, "xlink:href", url);
  };

  const schedule = (): void => {
    if (rafPending.has(el)) return;
    rafPending.add(el);
    requestAnimationFrame(() => {
      rafPending.delete(el);
      updateMap();
    });
  };

  const previous = instances.get(el);
  if (previous) previous.disconnect();
  const ro = new ResizeObserver(schedule);
  ro.observe(el);
  const mo = new MutationObserver(() => {
    if (el.getAttribute(DATA_FILTER) !== filterId) {
      el.setAttribute(DATA_FILTER, filterId);
    }
  });
  mo.observe(el, { attributes: true, attributeFilter: ["class", "style"] });
  instances.set(el, {
    disconnect: () => {
      ro.disconnect();
      mo.disconnect();
      el.removeAttribute(DATA_FILTER);
      el.style.removeProperty("--lg-filter");
    },
  });
  updateMap();
}

function applyGlass(el: HTMLElement, options: GlassOptions = {}): void {
  if (!globalEnabled) {
    setBaseClasses(el, "simple", options.applyTo ?? "element");
    return;
  }
  const mode = resolveMode(options.forceSimple);
  const applyTo = options.applyTo ?? "element";
  setBaseClasses(el, mode, applyTo);
  if (mode === "simple") {
    const previous = instances.get(el);
    if (previous) previous.disconnect();
    return;
  }
  applySvgTo(el, options);
}

function attachTo<T extends HTMLElement>(el: T, options: GlassOptions = {}): () => void {
  const instId = `lg-inst-${++instanceSeq}`;
  el.setAttribute(DATA_INST, instId);
  applyGlass(el, options);
  return () => {
    const previous = instances.get(el);
    if (previous) previous.disconnect();
    el.classList.remove(
      "liquid-glass",
      "liquid-glass--svg",
      "liquid-glass--simple",
      "liquid-glass--before",
    );
    el.removeAttribute(DATA_FILTER);
    el.removeAttribute(DATA_INST);
    el.style.removeProperty("--lg-filter");
  };
}

function ensureBulkFilter(): string {
  if (bulkFilterId) return bulkFilterId;
  const defsNode = ensureBulkHost();
  bulkFilterId = `lg-bulk-filter-${++counter}`;
  const mapUrl = displacementMapDataUrl(BULK_MAP_W, BULK_MAP_H, BULK_BORDER_RADIUS);
  buildFilter(defsNode, bulkFilterId, mapUrl, {
    borderRadius: BULK_BORDER_RADIUS,
  });
  return bulkFilterId;
}

function applyBulkGlass(selectors: string | string[], options: GlassOptions = {}): void {
  const list = Array.isArray(selectors) ? selectors : [selectors];
  const filterId = options.filterId ?? ensureBulkFilter();
  const sat = options.saturation ?? SVG_DEFAULTS.saturation;
  const styleId = "lg-bulk-style";
  let style = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = styleId;
    document.head.appendChild(style);
  }
  const filterCss = filterUrlFor(filterId, sat);
  const blur = options.glassBlur ?? SVG_DEFAULTS.glassBlur;
  const rules: string[] = [];
  for (const sel of list) {
    rules.push(
      `${sel}{` +
        `background:transparent;` +
        `-webkit-backdrop-filter:${filterCss} blur(${blur});` +
        `backdrop-filter:${filterCss} blur(${blur});` +
        `box-shadow:var(--lg-shadow);` +
        `}`,
    );
    if (sel.includes(":")) {
      const base = sel.split(":")[0] ?? sel;
      rules.push(
        `${base}::before{` +
          `content:"";position:absolute;inset:0;border-radius:inherit;` +
          `z-index:-1;pointer-events:none;` +
          `-webkit-backdrop-filter:${filterCss} blur(${blur});` +
          `backdrop-filter:${filterCss} blur(${blur});` +
          `}`,
      );
    }
  }
  rules.push(
    `html.lg-disabled ${list.join(",")}{` +
      `background:transparent;` +
      `-webkit-backdrop-filter:blur(var(--lg-backdrop-blur,32px)) saturate(1.4);` +
      `backdrop-filter:blur(var(--lg-backdrop-blur,32px)) saturate(1.4);` +
      `}`,
  );
  style.textContent = rules.join("");
}

function setGlassEnabled(enabled: boolean): void {
  globalEnabled = enabled;
  document.documentElement.classList.toggle("lg-disabled", !enabled);
  try {
    window.localStorage?.setItem(ENABLED_KEY, enabled ? "on" : "off");
  } catch {
  }
  if (!enabled) {
    document.querySelectorAll<HTMLElement>(".liquid-glass").forEach((el) => {
      const previous = instances.get(el);
      if (previous) previous.disconnect();
      el.classList.remove("liquid-glass--svg");
      el.classList.add("liquid-glass--simple");
      el.removeAttribute(DATA_FILTER);
      el.style.removeProperty("--lg-filter");
    });
  } else {
    document.querySelectorAll<HTMLElement>(".liquid-glass").forEach((el) => {
      applyGlass(el);
    });
  }
}

function readEnabledPreference(): boolean {
  try {
    const raw = window.localStorage?.getItem(ENABLED_KEY);
    if (raw === "off") return false;
  } catch {
  }
  return true;
}

function initLiquidGlass(targetSelectors: string = ".liquid-glass, [data-liquid-glass]"): void {
  if (typeof window === "undefined") return;
  globalEnabled = readEnabledPreference();
  document.documentElement.classList.toggle("lg-disabled", !globalEnabled);

  const applyToNode = (node: HTMLElement): void => {
    applyGlass(node);
  };
  const scan = (): void => {
    document.querySelectorAll<HTMLElement>(targetSelectors).forEach(applyToNode);
  };
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof HTMLElement) {
          if (node.matches?.(targetSelectors)) applyToNode(node);
          node.querySelectorAll?.<HTMLElement>(targetSelectors).forEach(applyToNode);
        }
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scan, { once: true });
  } else {
    scan();
  }
}

export { initLiquidGlass, applyGlass, attachTo, applyBulkGlass, setGlassEnabled };
export type { GlassOptions };
export const DEFAULTS = SVG_DEFAULTS;
export { displacementMapDataUrl, supportsSVGFilters, SVG_DEFAULTS, filterUrlFor };
