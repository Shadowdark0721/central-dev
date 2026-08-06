const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

const TARGET = ".liquid-glass";
const HOST_ID = "liquify-filter-host";
const SUPPORT_CACHE_KEY = "lg-support";

let host: SVGSVGElement | null = null;
let defs: SVGDefsElement | null = null;
let counter = 0;
const instances = new WeakMap<HTMLElement, ResizeObserver>();
const rafPending = new WeakSet<HTMLElement>();

function supportsSVGFilters(): boolean {
  const cached = (window as unknown as Record<string, boolean | undefined>)[
    SUPPORT_CACHE_KEY
  ];
  if (typeof cached === "boolean") return cached;
  const ua = navigator.userAgent || "";
  let supported = true;
  if (/Firefox\//.test(ua)) supported = false;
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua) && !/Chromium\//.test(ua) && !/Edg\//.test(ua)) {
    supported = false;
  }
  if (supported) {
    try {
      const probe = document.createElement("div");
      const style = probe.style as CSSStyleDeclaration & {
        webkitBackdropFilter?: string;
      };
      style.backdropFilter = "url(#liquify-probe)";
      style.webkitBackdropFilter = "url(#liquify-probe)";
      const value = style.backdropFilter || style.webkitBackdropFilter || "";
      supported = value.includes("url(");
    } catch {
      supported = false;
    }
  }
  (window as unknown as Record<string, boolean | undefined>)[
    SUPPORT_CACHE_KEY
  ] = supported;
  return supported;
}

function fe(name: string, attrs: Record<string, string>) {
  const node = document.createElementNS(SVG_NS, name);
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
    "position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;";
  defs = fe("defs", {}) as SVGDefsElement;
  host.appendChild(defs);
  document.body.appendChild(host);
  return defs;
}

function displacementMapDataUrl(
  w: number,
  h: number,
  borderRadius: number,
): string {
  const borderWidth = 0.07;
  const brightness = 50;
  const opacity = 0.93;
  const blur = 2;
  const edge = Math.min(w, h) * (borderWidth * 0.5);
  const red = "lg-r";
  const blue = "lg-b";
  const svg =
    `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">` +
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
) {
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
  });
  feImage.setAttributeNS(XLINK_NS, "xlink:href", mapUrl);
  filter.appendChild(feImage);

  const channels: [string, number, string][] = [
    ["Red", 0, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"],
    ["Green", 6, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"],
    ["Blue", 10, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"],
  ];
  for (const [name, offset, matrix] of channels) {
    filter.appendChild(
      fe("feDisplacementMap", {
        in: "SourceGraphic",
        in2: "map",
        scale: String(-80 + offset),
        xChannelSelector: "R",
        yChannelSelector: "G",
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
  filter.appendChild(fe("feGaussianBlur", { in: "output", stdDeviation: "0.2" }));
  defsNode.appendChild(filter);
  return feImage;
}

function applyGlass(el: HTMLElement) {
  const svgMode = supportsSVGFilters();
  el.classList.add("liquid-glass--svg", "liquid-glass--before");
  el.classList.toggle("liquid-glass--svg", svgMode);
  el.classList.toggle("liquid-glass--simple", !svgMode);
  el.classList.add("liquid-glass--before");

  if (!svgMode) return;

  const radiusValue = getComputedStyle(el).borderRadius;
  const parsed = Number.parseFloat(radiusValue);
  const borderRadius = Number.isFinite(parsed) && parsed > 0 ? parsed : 20;
  const filterId = `liquify-filter-${++counter}`;
  const defsNode = ensureHost();
  const rect = el.getBoundingClientRect();
  const mapUrl = displacementMapDataUrl(
    Math.max(1, Math.round(rect.width)),
    Math.max(1, Math.round(rect.height)),
    borderRadius,
  );
  const feImage = buildFilter(defsNode, filterId, mapUrl);
  el.style.setProperty("--lg-filter", `url(#${filterId})`);

  let lastW = 0;
  let lastH = 0;
  const updateMap = () => {
    const bounds = el.getBoundingClientRect();
    const w = Math.max(1, Math.round(bounds.width));
    const h = Math.max(1, Math.round(bounds.height));
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    const url = displacementMapDataUrl(w, h, borderRadius);
    feImage.setAttribute("href", url);
    feImage.setAttributeNS(XLINK_NS, "xlink:href", url);
  };

  const schedule = () => {
    if (rafPending.has(el)) return;
    rafPending.add(el);
    requestAnimationFrame(() => {
      rafPending.delete(el);
      updateMap();
    });
  };

  const existing = instances.get(el);
  if (existing) existing.disconnect();
  const observer = new ResizeObserver(schedule);
  observer.observe(el);
  instances.set(el, observer);
  updateMap();
}

export function initLiquidGlass() {
  if (typeof window === "undefined") return;

  const scan = () => {
    document.querySelectorAll<HTMLElement>(TARGET).forEach(applyGlass);
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof HTMLElement) {
          if (node.matches?.(TARGET)) applyGlass(node);
          node.querySelectorAll?.<HTMLElement>(TARGET).forEach(applyGlass);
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
