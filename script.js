// tlrOS — player, rotary controls and photo viewer.
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, "0");
  const clamp = n => Math.min(1, Math.max(0, n));
  const mod = (n, length) => ((n % length) + length) % length;
  const time = n => `${Math.floor(n / 60)}:${pad(Math.floor(n % 60))}`;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const ease = "cubic-bezier(.22,.74,.2,1)";
  const app = $("app");
  const resources = [
    ["SoundCloud", "https://soundcloud.com/tealore"],
    ["Spotify", "https://open.spotify.com/artist/3iN2E3VlQ4GpYIarupSbTe"],
    ["Main TGC", "https://telegram.me/tlr_channel"],
    ["Design TGC", "https://telegram.me/tlr_basement"],
    ["GitHub", "https://github.com/tealxre"]
  ];

  function reveal(el) {
    if (motion.matches) return;
    el.getAnimations().forEach(a => a.cancel());
    el.animate([{opacity: .3, transform: "translateY(4px)"}, {opacity: 1, transform: "none"}],
      {duration: 380, easing: ease});
  }
  function boot() {
    $("loader").classList.add("is-done");
    document.documentElement.classList.add("is-ready");
  }
  setTimeout(boot, motion.matches ? 0 : 680);
  function clock() {
    const now = new Date();
    $("clock").textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    setTimeout(clock, 60000 - Date.now() % 60000);
  }
  clock();

  // A turn is relative to the grip point, including when crossing twelve o'clock.
  // Pointer capture keeps a drag active even outside a small wheel.
  function rotary(el, {start, turn, end, wheel, key}) {
    let grip;
    function angle(e) {
      const x = e.clientX - grip.x, y = grip.y - e.clientY;
      return Math.hypot(x, y) < 4 ? null : Math.atan2(x, y) * 180 / Math.PI;
    }
    el.addEventListener("pointerdown", e => {
      if (grip || e.button !== 0 || !e.isPrimary || start?.() === false) return;
      const box = el.getBoundingClientRect();
      grip = {x: box.left + box.width/2, y: box.top + box.height/2, id: e.pointerId};
      grip.last = angle(e);
      el.focus({preventScroll: true});
      el.setPointerCapture(e.pointerId);
      el.classList.add("is-dragging");
      e.preventDefault();
    });
    el.addEventListener("pointermove", e => {
      if (e.pointerId !== grip?.id) return;
      const next = angle(e);
      const delta = next === null || grip.last === null ? 0 : mod(next - grip.last + 180, 360) - 180;
      grip.last = next;
      turn(delta);
    });
    function release(e) {
      if (e.pointerId !== grip?.id) return;
      grip = null;
      el.classList.remove("is-dragging");
      end?.(e.type === "pointercancel");
    }
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(name, release);
    el.addEventListener("keydown", e => {
      if (!grip && !e.ctrlKey && !e.metaKey && !e.altKey && key(e.key)) e.preventDefault();
    });
    if (wheel) wheelSteps(el, step => { if (!grip) wheel(step); });
  }

  function wheelSteps(el, step) {
    let pixels = 0, last = -Infinity;
    el.addEventListener("wheel", e => {
      if (e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      if (e.timeStamp - last > 180 || pixels * e.deltaY < 0) pixels = 0;
      last = e.timeStamp;
      pixels += e.deltaY * (e.deltaMode ? 40 : 1);
      if (Math.abs(pixels) < 40) return;
      step(Math.sign(pixels));
      pixels = 0;
    }, {passive: false});
  }
  function sliderKey(k, value, step, set) {
    const values = {ArrowRight: value + step, ArrowUp: value + step,
      ArrowLeft: value - step, ArrowDown: value - step, Home: 0, End: 1,
      PageUp: value + .1, PageDown: value - .1};
    if (!Object.hasOwn(values, k)) return false;
    set(clamp(values[k]));
    return true;
  }

  // Only a dial turn arms the arrow. The list has no links or event handlers.
  const dial = $("discSelect"), spin = $("selectSpin"), arrow = $("linkOpen");
  const rowAngle = 360 / resources.length;
  dial.setAttribute("aria-valuemax", resources.length);
  $("selectTicks").setAttribute("pathLength", resources.length * 100);
  $("links").style.setProperty("--link-count", resources.length);
  $("linkTotal").textContent = pad(resources.length);
  const rows = resources.map(([label]) => {
    const li = document.createElement("li");
    li.textContent = label;
    $("linksList").append(li);
    return li;
  });
  let selected = -1, rotation = 0, origin = 0;
  function pointTo(index) {
    if (index === selected) return;
    rows[selected]?.classList.remove("is-selected");
    selected = index;
    rows[index].classList.add("is-selected");
    $("links").style.setProperty("--step", index);
    $("links").classList.add("has-selection");
    const label = resources[index][0];
    dial.setAttribute("aria-valuemin", "1");
    dial.setAttribute("aria-valuenow", index + 1);
    dial.setAttribute("aria-valuetext", label);
    $("linkIndex").textContent = pad(index + 1);
    arrow.disabled = false;
    arrow.title = `Open ${label} in a new tab`;
    arrow.setAttribute("aria-label", arrow.title);
  }
  function rotate(degrees, snap) {
    rotation = degrees;
    spin.style.transition = snap ? `transform .46s ${ease}` : "none";
    spin.style.transform = `rotate(${degrees}deg)`;
    const tick = Math.round(degrees / rowAngle);
    if (selected === -1) {
      if (!tick) return;
      origin = tick > 0 ? 1 : 0;
    }
    pointTo(mod(tick - origin, rows.length));
  }
  function nudge(step) { rotate((Math.round(rotation / rowAngle) + step) * rowAngle, true); }
  rotary(dial, {
    turn: delta => rotate(rotation + delta, false),
    end: () => nudge(0),
    wheel: nudge,
    key(k) {
      if (k === "ArrowRight" || k === "ArrowDown") nudge(1);
      else if (k === "ArrowLeft" || k === "ArrowUp") nudge(-1);
      else if (k === "Home") nudge(selected < 0 ? 1 : -selected);
      else if (k === "End") nudge(selected < 0 ? -1 : rows.length - 1 - selected);
      else return false;
      return true;
    }
  });
  arrow.addEventListener("click", () => {
    if (selected >= 0) window.open(resources[selected][1], "_blank", "noopener,noreferrer");
  });

  const dialog = $("photoOverlay"), prints = [...document.querySelectorAll(".polaroid")];
  let photo = 0;
  function showPhoto(n) {
    photo = mod(n, prints.length);
    const source = prints[photo].querySelector("img");
    $("photoImage").src = source.src;
    $("photoImage").alt = source.alt;
    $("photoCap").textContent = `TEALORE // ${pad(photo + 1)} / ${pad(prints.length)}`;
    if (dialog.open) reveal($("photoImage"));
    else dialog.showModal();
  }
  prints.forEach((button, i) => button.addEventListener("click", () => showPhoto(i)));
  $("photoPrev").onclick = () => showPhoto(photo - 1);
  $("photoNext").onclick = () => showPhoto(photo + 1);
  $("photoClose").onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  dialog.onkeydown = e => {
    if (e.key === "ArrowRight") showPhoto(photo + 1);
    if (e.key === "ArrowLeft") showPhoto(photo - 1);
  };

  // Keep the spectrum independent of the listening volume.
  const audio = new Audio();
  audio.preload = "metadata";
  const knob = $("ipodKnob"), seek = $("discSeek"), platter = $("seekSpin");
  let context, gain, analyser, bins, bounds;
  let volume = .5, saved = .5, index = 0, preview = null, wheelTimer, settleTimer;
  const duration = () => Number.isFinite(audio.duration) ? audio.duration : 0;
  function initAudio() {
    if (!context && window.AudioContext) {
      try {
        context = new AudioContext();
        analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        analyser.minDecibels = -72;
        analyser.maxDecibels = -12;
        analyser.smoothingTimeConstant = .25;
        bins = new Uint8Array(analyser.frequencyBinCount);
        const bin = i => 30 * (16000 / 30) ** (i / cols) * analyser.fftSize / context.sampleRate;
        bounds = Array.from({length: cols}, (_, i) => {
          const low = Math.max(1, Math.floor(bin(i)));
          return [low, Math.min(bins.length, Math.max(low+1, Math.ceil(bin(i+1))))];
        });
        gain = context.createGain();
        gain.gain.value = volume;
        context.createMediaElementSource(audio).connect(analyser).connect(gain).connect(context.destination);
        audio.volume = 1;
      } catch {
        gain = analyser = null;
        audio.volume = volume;
      }
    }
    if (context?.state === "suspended") context.resume();
  }
  function applyGain() {
    const target = preview === null ? volume : 0;
    if (gain) gain.gain.setTargetAtTime(target, context.currentTime, .022);
    else audio.volume = target;
  }
  function setVolume(value) {
    volume = clamp(value);
    applyGain();
    const percent = Math.round(volume * 100);
    $("ipodVolume").textContent = `${percent}%`;
    $("ipodVolume").setAttribute("aria-label", volume ? `Mute (${percent}%)` : "Unmute");
    knob.setAttribute("aria-valuenow", percent);
    knob.style.transform = `rotate(${volume * 300 - 150}deg)`;
  }
  function mute() {
    if (volume > 0) { saved = volume; setVolume(0); }
    else setVolume(saved);
  }
  setVolume(volume);
  rotary(knob, {
    turn: delta => setVolume(volume + delta / 300),
    key: k => sliderKey(k, volume, .05, setVolume)
  });
  wheelSteps($("ipodWheel"), step => setVolume(volume - step * .04));
  $("ipodVolume").onclick = mute;

  function position() { return duration() ? clamp(audio.currentTime / duration()) : 0; }
  function smoothJump() {
    clearTimeout(settleTimer);
    seek.classList.add("is-jumping");
    settleTimer = setTimeout(() => seek.classList.remove("is-jumping"), 260);
  }
  let lastArc;
  function progress() {
    const fraction = preview ?? position();
    const now = time(fraction * duration()), total = time(duration() || tracks[index]?.duration || 0);
    platter.style.transform = `rotate(${fraction * 360}deg)`;
    // Skip SVG repaints until the end of the arc has moved a fraction of a pixel.
    const arc = Math.round(fraction * 4000) / 40;
    if (arc !== lastArc) {
      $("seekArc").style.strokeDasharray = `${arc} 100`;
      lastArc = arc;
    }
    if ($("timeCurrent").textContent !== now) $("timeCurrent").textContent = now;
    if ($("timeTotal").textContent !== total) $("timeTotal").textContent = total;
    const text = `${now} of ${total}`;
    if (seek.getAttribute("aria-valuetext") !== text) {
      seek.setAttribute("aria-valuenow", Math.round(fraction * 100));
      seek.setAttribute("aria-valuetext", text);
    }
  }
  function finishSeek(cancel = false) {
    clearTimeout(wheelTimer);
    if (!cancel && preview !== null && duration()) audio.currentTime = preview * duration();
    preview = null;
    applyGain();
    progress();
  }
  rotary(seek, {
    start() {
      if (!duration()) return false;
      clearTimeout(wheelTimer);
      seek.classList.remove("is-jumping");
      preview ??= position();
      applyGain();
      return true;
    },
    turn(delta) {
      if (preview === null) return;
      preview = clamp(preview + delta / 360);
      progress();
    },
    end: finishSeek,
    wheel(step) {
      if (!duration()) return;
      clearTimeout(wheelTimer);
      smoothJump();
      preview = clamp((preview ?? position()) + step * 7 / duration());
      applyGain();
      progress();
      wheelTimer = setTimeout(finishSeek, 180);
    },
    key: k => duration() && sliderKey(k, preview ?? position(), 5 / duration(), v => {
      smoothJump();
      preview = v;
      finishSeek();
    })
  });

  const playlist = $("playlist");
  let tracks = [], items = [];
  function trackButton({title, artist}, i) {
    const button = document.createElement("button");
    button.className = "pl-item";
    button.type = "button";
    button.title = `${title} — ${artist}`;
    button.setAttribute("aria-label", button.title);
    const num = document.createElement("span");
    num.className = "pl-item__num";
    num.textContent = pad(i + 1);
    const name = document.createElement("span");
    name.textContent = title;
    button.append(num, name);
    button.onclick = () => i === index ? toggle() : load(i, true);
    return button;
  }
  async function readPlaylist() {
    const controls = [$("btnPlay"), $("btnNext"), $("btnPrev")];
    controls.forEach(button => button.disabled = true);
    try {
      const response = await fetch("./playlist.json", {cache: "no-cache"});
      if (!response.ok) throw new Error(`Playlist: HTTP ${response.status}`);
      const data = await response.json();
      tracks = data.filter(t => t && typeof t.file === "string" && !/[/\\]/.test(t.file)
        && typeof t.title === "string" && typeof t.artist === "string");
      $("trackTotal").textContent = pad(tracks.length);
      if (!tracks.length) {
        $("trackTitle").textContent = "No tracks";
        return;
      }
      items = tracks.map(trackButton);
      const longest = [0, 0];
      tracks.forEach(({title}, i) => { longest[i % 2] = Math.max(longest[i % 2], title.length); });
      const left = Math.min(1.34, Math.max(.75, (longest[0] + 4) / (longest[1] + 4)));
      playlist.style.setProperty("--columns", `minmax(0,${left}fr) minmax(0,1fr)`);
      playlist.replaceChildren(...items);
      controls.forEach(button => button.disabled = false);
      load(0, false);
    } catch (error) {
      console.warn("Could not read playlist.json", error);
      $("trackTitle").textContent = "Playlist offline";
      const retry = document.createElement("button");
      retry.textContent = "Retry";
      retry.className = "pl-item";
      retry.onclick = () => {
        retry.remove();
        $("trackTitle").textContent = "Loading…";
        readPlaylist();
      };
      playlist.replaceChildren(retry);
    }
  }
  function load(n, autoplay) {
    if (!tracks.length) return;
    finishSeek(true);
    smoothJump();
    items[index].classList.remove("is-current");
    items[index].removeAttribute("aria-current");
    index = mod(n, tracks.length);
    const track = tracks[index];
    audio.src = `audio/${encodeURIComponent(track.file)}`;
    $("trackTitle").textContent = $("trackTitle").title = track.title;
    $("trackTitle").classList.toggle("long", track.title.length > 15);
    $("trackArtist").textContent = $("trackArtist").title = track.artist;
    $("trackIndex").textContent = pad(index + 1);
    const format = track.file.split(".").pop().toUpperCase();
    $("trackFormat").textContent = track.kbps ? `${format} // ${track.kbps} KBIT/S` : format;
    const channels = ["", "MONO", "STEREO"][track.channels] ?? `${track.channels} CH`;
    $("trackChannels").textContent = channels ? ` // ${channels}` : "";
    const item = items[index];
    item.classList.add("is-current");
    item.setAttribute("aria-current", "true");
    // Keep auto-advance inside the list, without scrolling the whole page.
    const top = item.offsetTop, bottom = top + item.offsetHeight;
    if (top < playlist.scrollTop) playlist.scrollTop = top;
    else if (bottom > playlist.scrollTop + playlist.clientHeight) playlist.scrollTop = bottom - playlist.clientHeight;
    progress();
    reveal($("trackCard"));
    if (autoplay) play();
    else playbackChanged();
  }
  async function play() {
    initAudio();
    try { await audio.play(); }
    catch (error) {
      if (error.name === "AbortError") return;
      $("trackArtist").textContent = "Playback unavailable";
      playbackChanged();
    }
  }
  function toggle() {
    if (!tracks.length) return;
    if (audio.paused) play(); else audio.pause();
  }
  function playbackChanged() {
    app.classList.toggle("is-playing", !audio.paused);
    $("btnPlay").setAttribute("aria-label", audio.paused ? "Play" : "Pause");
    requestDraw();
  }
  $("btnPlay").onclick = toggle;
  $("btnNext").onclick = () => load(index + 1, !audio.paused);
  $("btnPrev").onclick = () => load(index - 1, !audio.paused);
  audio.onended = () => load(index + 1, true);
  audio.onplay = audio.onpause = playbackChanged;
  audio.onloadedmetadata = audio.onseeked = progress;
  document.addEventListener("keydown", e => {
    if (e.defaultPrevented || e.repeat || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === "KeyM") mute();
    else if (e.code === "Space" && !e.target.closest("button")) toggle();
    else return;
    e.preventDefault();
  });

  // One frame loop for both the platter and the 36 x 14 LED display.
  const canvas = $("vizCanvas"), ctx = canvas.getContext("2d");
  const cols = 36;
  let levels = 14;
  const bars = new Float32Array(cols), peaks = new Float32Array(cols), hold = new Float64Array(cols);
  const dots = document.createElement("canvas");
  let dx, dy, radius, frame, lastFrame = 0, accent, themeUntil = 0;
  function requestDraw() {
    if (!document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function dot(c, r, pen) {
    const x = (c + .5) * dx, y = (levels - r - .5) * dy;
    pen.moveTo(x + radius,y);
    pen.arc(x,y,radius,0,Math.PI * 2);
  }
  new ResizeObserver(([entry]) => {
    const dpr = Math.min(devicePixelRatio, 2);
    dots.width = canvas.width = Math.round(entry.contentRect.width * dpr);
    dots.height = canvas.height = Math.round(entry.contentRect.height * dpr);
    dx = canvas.width / cols;
    levels = Math.max(9, Math.min(14, Math.round(2 * canvas.height / dx)));
    dy = canvas.height / levels;
    radius = Math.min(dx, dy) * .405;
    const pen = dots.getContext("2d");
    pen.fillStyle = "#ffffff1b";
    pen.beginPath();
    for (let c = 0; c < cols; c++) for (let r = 0; r < levels; r++) dot(c,r,pen);
    pen.fill();
    requestDraw();
  }).observe(canvas);

  function draw(ts) {
    frame = null;
    const dt = Math.min(60, ts - lastFrame);
    lastFrame = ts;
    progress();
    if (!dots.width || !dots.height) return;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(dots,0,0);
    const active = !audio.paused && analyser;
    if (active) analyser.getByteFrequencyData(bins);
    let fading = false;
    ctx.beginPath();
    for (let i = 0; i < cols; i++) {
      let level = 0;
      if (active) {
        const [lo, hi] = bounds[i];
        let sum = 0, max = 0;
        for (let b = lo; b < hi; b++) {
          sum += bins[b];
          max = Math.max(max, bins[b]);
        }
        const energy = (.72 * max + .28 * sum / Math.max(1, hi - lo)) / 255;
        level = clamp((energy * (1 + .9 * (i / (cols - 1)) ** .75)) ** 1.05 * 1.15);
      }
      bars[i] += (level - bars[i]) * (1 - Math.exp(-dt / (level > bars[i] ? 24 : 128)));
      if (bars[i] >= peaks[i]) { peaks[i] = bars[i]; hold[i] = ts + 170; }
      else if (ts > hold[i]) peaks[i] = Math.max(0, peaks[i] - dt / 600);
      fading ||= peaks[i] > .025 || bars[i] > .025;
      for (let r = 0; r < Math.round(bars[i] * levels); r++) dot(i,r,ctx);
    }
    ctx.fillStyle = ts < themeUntil ? getComputedStyle(app).getPropertyValue("--hot").trim() : accent;
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < cols; i++) {
      if (peaks[i] > .04) dot(i,Math.round(peaks[i] * (levels-1)),ctx);
    }
    ctx.fillStyle = "#fff";
    ctx.fill();
    if (!audio.paused || fading) requestDraw();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = null; }
    else requestDraw();
  });

  const chips = [...document.querySelectorAll(".chip")];
  function theme(primary) {
    const secondary = chips[(chips.indexOf(primary) + 2) % chips.length];
    accent = primary.style.backgroundColor;
    themeUntil = performance.now() + 430;
    for (const scope of [app, dialog]) {
      scope.style.setProperty("--hot", accent);
      scope.style.setProperty("--yel", secondary.style.backgroundColor);
    }
    chips.forEach(chip => {
      chip.classList.toggle("is-primary", chip === primary);
      chip.classList.toggle("is-secondary", chip === secondary);
      chip.setAttribute("aria-pressed", chip === primary ? "true" : "false");
    });
    window.setMatrixPalette?.(accent, secondary.style.backgroundColor);
    try { localStorage.setItem("tealore-theme", primary.dataset.theme); } catch {}
  }
  chips.forEach(chip => chip.onclick = () => theme(chip));
  let initial;
  try { initial = localStorage.getItem("tealore-theme"); } catch {}
  theme(chips.find(chip => chip.dataset.theme === initial) || chips[0]);
  readPlaylist();
})();
