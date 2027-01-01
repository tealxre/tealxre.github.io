// Animate pre-painted columns at the display's refresh rate. Only the small
// colour disturbance around a moving pointer needs a JS drawing loop.
(() => {
  const layer = document.getElementById("matrixStream");
  const halo = document.getElementById("matrixCanvas");
  const ink = halo.getContext("2d");
  const coords = document.getElementById("hudCoords");
  const paper = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
  const chars = "ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ0123456789ABCDEF∆∇∑∏√∞≠≡⌁∅REV1VOIDISO";
  const pick = () => chars[Math.floor(Math.random() * chars.length)];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const streams = [];
  const bands = [];
  let colors = ["#ff0051", "#ffcc00"];
  let width = 0, height = 0, spacing, resizeTimer;
  let x, y, lastMove, frame;

  // Neighbouring columns share a pair of rolling layers. Each strip has a
  // second copy one period below it, so looping never jumps on screen.
  function makeBand(first, fast) {
    const node = document.createElement("div");
    const left = first * spacing;
    node.className = "rain-band";
    node.style.left = `${left}px`;
    // Reserve room for the longest trail in each layer (31 or 22 glyphs).
    const distance = height + (fast ? 604 : 332);
    const speed = fast ? 122 + Math.random()*75 : 48 + Math.random()*46;
    const fall = node.animate([
      {transform: `translate3d(0,${-distance}px,0)`},
      {transform: "translate3d(0,0,0)"}
    ], {duration: distance * 1000 / speed, iterations: Infinity});
    if (motion.matches || document.hidden) fall.pause();
    const band = {node, left, fast, distance, fall};
    bands.push(band);
    return band;
  }
  function makeStream(i, band) {
    const size = band.fast ? (Math.random() < .52 ? 14 : 11) : (Math.random() < .58 ? 9 : 11);
    const step = size * 1.35;
    const count = Math.round((size - 4) * (1.45 + Math.random() * 1.7) * (spacing > 15 ? .72 : 1));
    const strip = document.createElement("span");
    const center = spacing * (i + .5);
    strip.className = "rain-strip";
    strip.style.left = `${center - band.left - 11}px`;
    strip.style.setProperty("--size", `${size}px`);
    strip.style.setProperty("--tail", size === 14 ? "82%" : size === 11 ? "52%" : "30%");
    strip.textContent = Array.from({length: count - 1}, pick).join("\n");
    strip.dataset.head = pick();
    const accent = Math.random() < .24 ? Math.round(Math.random()) : -1;
    if (accent >= 0) strip.style.setProperty("--lead", colors[accent]);
    const offset = Math.random() * band.distance;
    strip.style.top = `${offset - count * step}px`;
    const copy = strip.cloneNode(true);
    copy.style.top = `${offset - count * step + band.distance}px`;
    band.node.append(strip, copy);
    return {strip, copy, center, size, step, count, accent, offset, band};
  }

  function layout() {
    if (document.hidden || !innerWidth || !innerHeight) return;
    // Mobile browser chrome changes height during scrolling. Keep the same
    // strips and give them room to travel behind the address bar.
    const mobile = innerWidth < 768;
    const travelHeight = mobile ? Math.max(innerHeight, screen.height) : innerHeight;
    if (width === innerWidth && height === travelHeight) return;
    width = innerWidth;
    height = travelHeight;
    spacing = Math.max(mobile || navigator.hardwareConcurrency <= 4 ? 19 : 15, Math.ceil(width / 160));
    for (const {fall, node} of bands) {
      fall.cancel();
      node.remove();
    }
    bands.length = 0;
    streams.length = 0;
    const columns = Math.ceil(width / spacing);
    const groupSize = Math.ceil(columns / (mobile ? 2 : 5));
    for (let start = 0; start < columns; start += groupSize) {
      const slow = makeBand(start, false), fast = makeBand(start, true);
      for (let i = start; i < Math.min(start + groupSize, columns); i++) {
        streams.push(makeStream(i, Math.random() < .42 ? fast : slow));
      }
      layer.append(slow.node, fast.node);
    }
  }

  function hideHalo() {
    cancelAnimationFrame(frame);
    frame = null;
    halo.style.opacity = "0";
  }
  function spark(ts) {
    frame = null;
    if (document.hidden) return;
    const position = `X:${(x/innerWidth).toFixed(2)} Y:${(1-y/innerHeight).toFixed(2)}`;
    if (coords.textContent !== position) coords.textContent = position;
    if (!ink || motion.matches || ts - lastMove > 380) return hideHalo();
    halo.style.transform = `translate3d(${Math.round(x)-80}px, ${Math.round(y)-80}px, 0)`;
    halo.style.opacity = ".9";
    ink.clearRect(0, 0, 160, 160);
    ink.textAlign = "center";
    const first = Math.max(0, Math.floor((x - 80) / spacing));
    const end = Math.min(streams.length, Math.ceil((x + 80) / spacing));
    for (let i = first; i < end; i++) {
      const s = streams[i];
      const progress = s.band.fall.effect.getComputedTiming().progress;
      const head = (s.offset + progress * s.band.distance) % s.band.distance;
      const bottom = head - y - s.step / 2;
      const dx = s.center - x;
      ink.font = `600 ${s.size}px IntraNet, monospace`;
      for (let j = Math.max(0, Math.ceil((bottom-80)/s.step)); j < s.count; j++) {
        const dy = bottom - s.step * j;
        if (dy < -80) break;
        const r = Math.hypot(dx,dy);
        if (r >= 80) continue;
        ink.globalAlpha = Math.min(1, (80-r)/42);
        ink.fillStyle = paper;
        ink.fillRect(72+dx,80+dy-s.step/2,16,s.step);
        ink.fillStyle = colors[(j + Math.floor(ts/160)) % 2];
        ink.fillText(chars[(i+j+Math.floor(ts/110)) % chars.length],80+dx,80+dy+s.size*.35);
      }
    }
    frame = requestAnimationFrame(spark);
  }

  window.setMatrixPalette = (primary, secondary) => {
    colors = [primary, secondary];
    for (const {strip, copy, accent} of streams) {
      if (accent < 0) continue;
      strip.style.setProperty("--lead", colors[accent]);
      copy.style.setProperty("--lead", colors[accent]);
    }
  };
  window.addEventListener("pointermove", e => {
    x = e.clientX;
    y = e.clientY;
    lastMove = performance.now();
    if (!frame && !document.hidden) frame = requestAnimationFrame(spark);
  }, {passive: true});
  window.addEventListener("pointerout", e => { if (!e.relatedTarget) hideHalo(); });
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layout, 160);
  });
  function sync() {
    hideHalo();
    clearTimeout(resizeTimer);
    if (!document.hidden) layout();
    for (const {fall} of bands) {
      if (motion.matches || document.hidden) fall.pause();
      else fall.play();
    }
  }
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  document.fonts.load("14px IntraNet").then(layout, layout);
})();
