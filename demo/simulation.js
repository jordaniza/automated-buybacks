(() => {
  const byId = id => document.getElementById(id);
  const clock = byId("clock");
  const play = byId("play");
  const ranges = document.querySelectorAll("input[type=range]");
  const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const duration = Number(clock.max);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const layers = Array.from({length: 12}, () => {
    const layer = document.createElementNS("http://www.w3.org/2000/svg", "use");
    layer.setAttribute("href", "#block");
    byId("layers").append(layer);
    return layer;
  });

  let elapsed = Number(clock.value);
  let playing = false;
  let frame;
  let previous;
  let holdUntil = 0;

  // The demonstration assumes ample funding and immediate settlement at the threshold.
  function scenario() {
    const cap = Number(byId("cap").value);
    const rate = Number(byId("rate").value);
    const cost = Number(byId("cost").value);
    const threshold = cost + 2;
    const interval = threshold > cap ? Infinity : threshold * 60 / rate;
    const fills = Math.floor(elapsed / interval);
    const sinceFill = fills ? elapsed - fills * interval : elapsed;
    const offer = Math.min(cap, sinceFill * rate / 60);
    return {cap, rate, cost, threshold, interval, fills, sinceFill, offer};
  }

  // Fill a twelve-layer vessel in proportion to the configured cap.
  function drawBudget(fraction) {
    const filled = fraction * layers.length;
    layers.forEach((layer, i) => {
      layer.style.display = i < filled ? "" : "none";
      layer.setAttribute("y", -11 * Math.min(filled, i + 1));
    });
    byId("lid").setAttribute("transform", "translate(0 " + (-132 * fraction) + ")");
    byId("lid").style.display = fraction ? "" : "none";
  }

  // Show separate explanations for a fill, an unreachable trade and an accruing offer.
  function explain({cap, rate, threshold, fills, offer, sinceFill, interval}) {
    if (fills && sinceFill < 120) {
      return ["Buyback settled", "The DAO spent " + threshold + " USDC and " + byId("destination").value + " 1,000 tokens. The offer reset."];
    }
    if (offer === cap) {
      return ["Waiting at the cap", "The solver needs " + threshold + " USDC. The offer stays at " + cap + " USDC."];
    }
    if (threshold > cap) {
      return ["Below the threshold", "The offer will stop at " + cap + " USDC. The solver needs " + threshold + " USDC."];
    }
    const next = format.format((fills + 1) * interval / 60);
    return ["Offer growing", "At " + rate + " USDC per hour, the offer reaches " + threshold + " USDC at hour " + next + "."];
  }

  function updateRanges() {
    for (const el of ranges) {
      const fraction = (el.value - el.min) / (el.max - el.min);
      el.style.setProperty("--progress", (fraction * 100) + "%");
    }
  }

  // Avoid announcing every animation frame to screen readers.
  function render(announce = false) {
    const state = scenario();
    const {rate, cap, cost, threshold, offer, fills} = state;
    const [phase, details] = explain(state);
    const route = byId("destination").value;
    const time = format.format(elapsed / 60);
    clock.value = elapsed;
    clock.setAttribute("aria-valuetext", time + " hours of 48");
    byId("time").textContent = time + "h / 48h";
    byId("cap-title").textContent = "Cap · " + cap + " USDC";
    byId("rate-label").textContent = rate + " USDC/h";
    byId("cost-label").textContent = cost + " USDC";
    byId("cap-label").textContent = cap + " USDC";
    byId("threshold").textContent = "Solver threshold of " + threshold + " USDC includes 2 USDC for costs and margin.";
    byId("offer").textContent = offer.toFixed(2);
    byId("phase").textContent = phase;
    byId("explanation").textContent = details;
    byId("route-label").textContent = "Tokens " + route;
    byId("fills").textContent = fills;
    byId("spent").textContent = threshold * fills;
    byId("routed").textContent = format.format(fills * 1000);
    if (announce) {
      byId("status").textContent = phase + ". " + details + " Total of " +
        format.format(fills * 1000) + " tokens " + route + ".";
    }
    drawBudget(offer / cap);
    updateRanges();
  }

  function setPlaying(active) {
    playing = active;
    cancelAnimationFrame(frame);
    byId("play-icon").setAttribute("d", playing ? "M3 1H7V15H3ZM10 1H14V15H10Z" : "M3 1 15 8 3 15Z");
    byId("play-label").textContent = playing ? "Pause" : elapsed >= duration ? "Replay" : "Play";
    if (playing) {
      previous = performance.now();
      holdUntil = 0;
      frame = requestAnimationFrame(advance);
    }
  }

  // Advance four simulated hours per second, briefly holding the moment of settlement.
  function advance(now) {
    const step = reducedMotion.matches ? 60 : 10;
    if (now < holdUntil || (now - previous) * 0.24 < step) {
      frame = requestAnimationFrame(advance);
      return;
    }
    previous = now;
    const before = scenario();
    const next = (before.fills + 1) * before.interval;
    elapsed = Math.min(next, duration, elapsed + step);
    if (elapsed === next) holdUntil = now + 1200;
    if (elapsed === duration) setPlaying(false);
    render(elapsed === next || elapsed === duration || before.offer < before.cap && scenario().offer === before.cap);
    if (playing) frame = requestAnimationFrame(advance);
  }

  play.addEventListener("click", () => {
    if (elapsed >= duration) elapsed = 0;
    setPlaying(!playing);
    render(!playing);
  });
  byId("reset-settings").addEventListener("click", () => {
    document.querySelector("form").reset();
    elapsed = 0;
    setPlaying(false);
    render(true);
  });
  clock.addEventListener("input", () => {
    elapsed = Number(clock.value);
    setPlaying(false);
    render(true);
  });
  document.querySelector("form").addEventListener("input", () => {
    holdUntil = 0;
    render(true);
  });
  render();
})();
