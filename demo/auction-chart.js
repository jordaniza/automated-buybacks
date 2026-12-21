(() => {
  const host = document.getElementById("auction-chart");
  const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const swatch = field => `<svg aria-hidden="true"><path class="${field}" d="M0 5H20"/></svg>`;
  host.innerHTML = `
    <div class="chart-key">
      <span class="offer">${swatch("offer")}Offer</span>
      <span>${swatch("projection")}Forecast</span>
      <span>${swatch("cap")}Cap <b></b></span>
      <span>${swatch("threshold")}Threshold <b></b> <small></small></span>
    </div>
    <svg class="timeline" role="slider" tabindex="0" aria-label="Buyback timeline, hours elapsed" aria-valuemin="0">
      <defs>
        <linearGradient id="offer-fill" x1="0" y1="0" x2="0" y2="1">
          <stop stop-color="var(--color-primary)" stop-opacity=".15"/>
          <stop offset="1" stop-color="var(--color-primary)" stop-opacity=".03"/>
        </linearGradient>
      </defs>
      <g class="axes"></g>
      <polygon fill="url(#offer-fill)"/>
      <path class="threshold"/><path class="cap"/>
      <path class="projection"/><path class="offer"/>
      <path class="clock-line"/>
      <g class="fills"></g>
      <g class="head">
        <circle class="cobalt" r="10" opacity=".13"/>
        <circle class="point" r="5.5"/>
      </g>
      <g class="time">
        <rect class="cobalt" x="-32" y="-11" width="64" height="22" rx="6"/>
        <text class="time-label" text-anchor="middle" y="4"/>
      </g>
    </svg>`;
  const svg = host.querySelector(".timeline");
  const layer = selector => svg.querySelector(selector);
  const [capLabel, thresholdLabel, formula] = host.querySelectorAll(".chart-key b, .chart-key small");
  const left = 48;
  let width, height, state, drag, axesKey, eventKey;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  // Keep a steady scale as the timeline plays, including through policy changes.
  function draw() {
    if (!state || !width) return;
    const { time, duration, history, plannedHistory, fills, offer } = state;
    // A settings slider can emit several changes at hour zero. Only its final
    // setting defines the opening reference levels and the chart scale.
    const plan = (plannedHistory || history).filter((p, i, rows) => p.time || rows[i+1]?.time !== 0);
    const top = 30, base = height - 31, right = width - 18;
    const peak = plan.reduce((max, p) => Math.max(max, p.cap, p.threshold, p.offer), 1);
    const step = Math.ceil(peak / 200) * 50;
    const x = t => left + (right - left) * t / duration;
    const y = amount => base - (base - top) * amount / (4 * step);
    const now = x(time);
    const timeX = clamp(now, 32, width - 32);

    // On this scale the market and threshold are under two pixels apart.
    // Display the exact difference alongside one reference line.
    capLabel.textContent = format.format(state.cap);
    thresholdLabel.textContent = format.format(state.threshold);
    formula.textContent = `(market ${format.format(state.marketValue)} + ${state.cost + state.margin})`;

    // Keep the clock legible when the playhead crosses an axis tick.
    const ticks = width < 355 ? 3 : width < 545 ? 4 : 8;
    const hidden = Array.from({length: ticks + 1}, (_, i) =>
      Math.abs(timeX - x(i * duration / ticks)) < 51);
    const thresholdAtStart = plan[0].threshold;
    const axes = [width, height, step, duration, hidden, thresholdAtStart].join();
    if (axesKey !== axes) {
      axesKey = axes;
      let html = '<text class="tick" y="14">USDC</text>';
      for (let i = 0; i <= 4; i++) {
        // Show the fill value when it is too close to a rounded grid label.
        const near = Math.abs(y(thresholdAtStart) - y(step * i)) < 13;
        const value = near && Number.isInteger(thresholdAtStart) ? thresholdAtStart : step * i;
        const row = y(value);
        html += `<path class="grid" d="M${left} ${row}H${right}"/>
          <text class="tick" text-anchor="end" x="${left - 8}" y="${row + 4}">${format.format(value)}</text>`;
      }
      for (let i = 0; i <= ticks; i++) {
        const hour = i * duration / ticks;
        if (!hidden[i]) html += `<text class="tick" text-anchor="middle" x="${x(hour)}" y="${base + 23}">${hour}h</text>`;
      }
      layer(".axes").innerHTML = html;
    }

    // A second observation at the same time records a vertical reset or settings edit.
    const coordinates = (points, field) => points.map(p => x(p.time) + "," + y(p[field])).join(" ");
    for (const field of ["threshold", "cap"]) {
      layer("." + field).setAttribute("d", "M" + coordinates(plan, field) + " H" + right);
    }
    const trace = coordinates(history, "offer");
    layer("polygon").setAttribute("points", left + "," + base + " " + trace + " " + now + "," + base);
    layer(".offer").setAttribute("d", "M" + trace);

    // Stop the faint forecast at the next drop, keeping the rest of the plot open.
    let forecast = "M" + now + "," + y(offer);
    let previous = offer;
    for (const p of plan) {
      if (p.time <= time) continue;
      if (p.offer < previous) break;
      forecast += " L" + x(p.time) + "," + y(p.offer);
      previous = p.offer;
    }
    layer(".projection").setAttribute("d", forecast);

    // Prioritize recent fill labels on crowded timelines. Keep a dot for every fill.
    const markers = [width, height, step, duration, fills.map(f => [f.time, f.paid])].join();
    if (eventKey !== markers) {
      eventKey = markers;
      let dots = "", occupied = width + 64;
      const spacing = (right - left) / (fills.length + 1);
      const radius = Math.min(4.5, spacing / 4);
      layer(".offer").style.strokeWidth = Math.min(3, spacing / 4);
      for (let i = fills.length - 1; i >= 0; i--) {
        const cx = x(fills[i].time), cy = y(fills[i].paid);
        const labelX = Math.min(cx, width - 24);
        if (labelX >= 55 && occupied - labelX >= 50) {
          occupied = labelX;
          dots += `<path class="lead" d="M${cx} 19V${cy}"/>
            <text class="cobalt" text-anchor="middle" x="${labelX}" y="14">Fill ${i + 1}</text>`;
        }
        dots += `<circle class="point" cx="${cx}" cy="${cy}" r="${radius}" style="stroke-width:${Math.min(2,radius/2)}"/>`;
      }
      layer(".fills").innerHTML = dots;
    }
    layer(".clock-line").setAttribute("d", "M" + now + " " + top + "V" + base);
    layer(".head").setAttribute("transform", `translate(${now} ${y(offer)})`);
    layer(".time").setAttribute("transform", `translate(${timeX} ${base + 19})`);
    const minutes = Math.round(time * 60);
    layer(".time-label").textContent = Math.floor(minutes / 60) + "h " + String(minutes % 60).padStart(2, "0") + "m";
    svg.setAttribute("aria-valuemax", duration);
    svg.setAttribute("aria-valuenow", time.toFixed(2));
    svg.setAttribute("aria-valuetext", `${format.format(time)} hours, ${format.format(offer)} USDC offered, ${fills.length} fills`);
  }

  // Capture drags outside the plot and let vertical touch gestures scroll the article.
  function seek(event) {
    const local = event.clientX - svg.getBoundingClientRect().left;
    window.seekAuction(clamp((local - left) / (width - left - 18), 0, 1) * state.duration);
  }
  svg.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || !state) return;
    drag = event.pointerId;
    svg.setPointerCapture(drag);
    seek(event);
  });
  svg.addEventListener("pointermove", event => {
    if (event.pointerId === drag) seek(event);
  });
  svg.addEventListener("lostpointercapture", () => { drag = undefined; });
  svg.addEventListener("keydown", event => {
    if (!state) return;
    const t = state.time, end = state.duration;
    const targets = {ArrowLeft:t-1, ArrowDown:t-1, ArrowRight:t+1, ArrowUp:t+1, Home:0, End:end};
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    window.seekAuction(clamp(targets[event.key], 0, end));
  });

  new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    draw();
  }).observe(svg);
  window.renderAuctionChart = next => {
    state = next;
    draw();
  };
})();
