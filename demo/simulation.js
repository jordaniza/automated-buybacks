// Local simulation. Each change is recorded on the timeline so a replay reproduces the fills.
(() => {
  const el = (id) => document.getElementById(id);
  const form = el("parameters");
  const clock = el("clock");
  const speed = el("speed");
  const duration = 48;
  const cost = 2;
  const margin = 3;
  const format = (value) =>
    value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const fields = Array.from(form.querySelectorAll("input"));
  const epsilon = 1e-8;

  let time = Number(clock.value) / 60;
  let edits = [{ time: 0, ...settings() }];
  let timeline = plan();
  let playing = false;
  let settlement = null;
  let lastFrame;
  let frame;

  function settings() {
    return {
      rate: Number(el("rate").value),
      cap: Number(el("cap").value),
      demand: Number(el("demand").value),
      price: Number(el("price").value),
      destination: el("destination").value,
    };
  }

  // Calculate the cap and automatic settlement points for every policy segment.
  function plan() {
    const history = [];
    const fills = [];
    let offer = 0;
    let cycleStart = 0;
    for (const [i, policy] of edits.entries()) {
      let hour = policy.time;
      const end = edits[i + 1]?.time ?? duration;
      const { demand, price, cap, rate } = policy;
      const marketValue = Number((demand * price).toFixed(6));
      const threshold = marketValue + cost + margin;
      const point = () =>
        history.push({
          ...policy,
          marketValue,
          threshold,
          time: hour,
          cycleStart,
          offer,
        });
      if (i && edits[i - 1].demand !== demand) {
        cycleStart = hour;
        offer = 0;
      }
      offer = Math.min(offer, cap);
      point();
      while (true) {
        const limit = Math.min(threshold, cap);
        const reaches = hour + Math.max(0, limit - offer) / rate;
        if (reaches > end + epsilon) {
          offer += (end - hour) * rate;
          hour = end;
          point();
          break;
        }
        hour = Math.min(end, reaches);
        offer = Math.max(offer, limit);
        point();
        if (cap < threshold) {
          hour = end;
          point();
          break;
        }
        fills.push({ ...history.at(-1), paid: offer });
        offer = 0;
        cycleStart = hour;
        point();
      }
    }
    return { history, fills };
  }

  // Sample a continuous offer while keeping every earlier policy change and fill.
  function current() {
    const history = timeline.history.filter((p) => p.time <= time + epsilon);
    const p = history.at(-1);
    const offer = Math.min(
      p.cap,
      p.offer + Math.max(0, time - p.time) * p.rate,
    );
    const state = { ...p, time, offer };
    if (p.time !== time) history.push(state);
    const fills = timeline.fills.filter((f) => f.time <= time + epsilon);
    return {
      ...state,
      duration,
      cost,
      margin,
      playing,
      fills,
      history,
      plannedHistory: timeline.history,
      settlement,
    };
  }

  // Keep the blue vessel proportional to the current offer cap.
  const layers = Array.from({ length: 12 }, () => {
    const layer = document.createElementNS("http://www.w3.org/2000/svg", "use");
    layer.setAttribute("href", "#block");
    el("layers").append(layer);
    return layer;
  });

  function drawBudget(fraction) {
    const filled = fraction * layers.length;
    layers.forEach((layer, i) => {
      layer.style.display = i < filled ? "" : "none";
      layer.setAttribute("y", -11 * Math.min(filled, i + 1));
    });
    el("lid").setAttribute("transform", "translate(0 " + -132 * fraction + ")");
    el("lid").style.display = fraction ? "" : "none";
  }

  function explain(state) {
    const { cap, threshold, offer, rate, cycleStart, fills } = state;
    const latest = fills.at(-1);
    if (
      settlement ||
      (latest &&
        Math.abs(time - latest.time) < epsilon &&
        latest.demand === state.demand)
    ) {
      const fill = settlement || latest;
      return [
        "Buyback settled",
        "The DAO paid " +
          format(fill.paid) +
          " USDC and " +
          fill.destination +
          " " +
          format(fill.demand) +
          " tokens.",
      ];
    }
    if (offer >= cap - epsilon)
      return [
        "Waiting at the cap",
        "The solver needs " +
          format(threshold) +
          " USDC. The offer stays at " +
          format(cap) +
          " USDC.",
      ];
    if (threshold > cap)
      return [
        "Cap below threshold",
        "The offer stops at " +
          format(cap) +
          " USDC. The solver needs " +
          format(threshold) +
          " USDC.",
      ];
    const next = clockTime(time + (threshold - offer) / rate);
    return [
      cycleStart && Math.abs(cycleStart - time) < epsilon
        ? "Offer restarted"
        : "Offer growing",
      "At this rate, the offer reaches " +
        format(threshold) +
        " USDC at " +
        next +
        ".",
    ];
  }

  function clockTime(hours) {
    const minutes = Math.round(hours * 60);
    return (
      Math.floor(minutes / 60) +
      "h " +
      String(minutes % 60).padStart(2, "0") +
      "m"
    );
  }

  function syncInputs(state) {
    for (const input of fields) {
      const id = input.id;
      input.value = state[id];
      const label =
        id === "price"
          ? state.price.toFixed(2) + " USDC"
          : format(state[id]) +
            { rate: " USDC/h", cap: " USDC", demand: " tokens" }[id];
      el(id + "-label").textContent = label;
      input.setAttribute("aria-valuetext", label);
    }
    el("destination").value = state.destination;
    const minutes = Math.round(time * 60);
    clock.value = minutes;
    const stamp = clockTime(time);
    clock.setAttribute("aria-valuetext", stamp + " of 48 hours");
    el("time").textContent = stamp;
    for (const input of [...fields, clock]) {
      input.style.setProperty(
        "--progress",
        (100 * (input.value - input.min)) / (input.max - input.min) + "%",
      );
    }
  }

  function render(announce = false) {
    const state = current();
    const { offer, fills, cap, demand } = state;
    const [phase, details] = explain(state);
    const paid = fills.reduce((n, f) => n + f.paid, 0);
    const total = fills.reduce((n, f) => n + f.demand, 0);
    const destinations = new Set(fills.map((f) => f.destination));
    const verb =
      destinations.size > 1
        ? "routed"
        : fills[0]?.destination || state.destination;
    syncInputs(state);
    el("offer").textContent = offer.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    el("quantity").textContent = format(demand);
    el("phase").textContent = phase;
    el("explanation").textContent = details;
    el("route-label").textContent = "Tokens " + verb;
    el("fills").textContent = fills.length;
    el("spent").textContent = format(paid);
    el("routed").textContent = format(total);
    if (announce)
      el("status").textContent =
        phase +
        ". " +
        details +
        " Total of " +
        format(total) +
        " tokens " +
        verb +
        ".";
    drawBudget(offer / cap);
    window.renderAuctionChart(state);
    window.renderRoute(state);
  }

  function setPlaying(active) {
    playing = active;
    cancelAnimationFrame(frame);
    el("play-icon").setAttribute(
      "d",
      playing ? "M3 1H7V15H3ZM10 1H14V15H10Z" : "M3 1 15 8 3 15Z",
    );
    el("play-label").textContent = playing
      ? "Pause"
      : time >= duration
        ? "Replay"
        : "Play";
    if (playing) {
      lastFrame = performance.now();
      frame = requestAnimationFrame(advance);
    }
  }

  // Hold the simulated clock while illustrating one atomic settlement.
  function advance(now) {
    const delta = Math.min(now - lastFrame, 250);
    if (delta < (reduced.matches ? 150 : 1000 / 30)) {
      frame = requestAnimationFrame(advance);
      return;
    }
    lastFrame = now;
    let announce = false;
    if (settlement) {
      settlement.progress += delta / 3000;
      if (settlement.progress >= 1) settlement = null;
    } else {
      const next = timeline.fills.find((f) => f.time > time + epsilon);
      time = Math.min(
        duration,
        next?.time ?? duration,
        time + (delta * Number(speed.value)) / 500,
      );
      if (next && time === next.time) {
        settlement = { ...next, progress: reduced.matches ? 0.7 : 0 };
        announce = true;
      }
    }
    if (time >= duration && !settlement) setPlaying(false);
    render(announce || !playing);
    if (playing) frame = requestAnimationFrame(advance);
  }

  function seek(hours) {
    if (!Number.isFinite(hours)) return;
    time = Math.max(0, Math.min(duration, hours));
    settlement = null;
    setPlaying(false);
    render(true);
  }

  window.seekAuction = seek;
  el("play").addEventListener("click", () => {
    if (!playing && time >= duration && !settlement) time = 0;
    setPlaying(!playing);
    render(!playing);
  });
  el("reset-settings").addEventListener("click", () => {
    form.reset();
    speed.value = "1";
    edits = [{ time: 0, ...settings() }];
    timeline = plan();
    seek(0);
  });
  clock.addEventListener("input", () => seek(Number(clock.value) / 60));
  form.addEventListener("input", () => {
    const before = current();
    edits = edits.filter((e) => e.time <= time);
    edits.push({ time, ...settings() });
    timeline = plan();
    const after = current();
    settlement = null;
    if (playing && after.fills.length > before.fills.length) {
      settlement = {
        ...after.fills.at(-1),
        progress: reduced.matches ? 0.7 : 0,
      };
    }
    render(true);
  });

  document.documentElement.classList.add("interactive");
  render();
})();
