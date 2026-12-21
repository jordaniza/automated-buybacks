// Show one solver's example quotes. The best quote matches the chart's token cost.
(() => {
  const root = document.getElementById("solver-route");
  const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tokens = new Intl.NumberFormat("en-US");
  const paths = {
    burned: "M12 2c0 5-7 7-7 13a7 7 0 0 0 14 0c0-2-1-5-3-7 0 2-1 3-2 4 0-3 1-6-2-10ZM12 15c-1 2-3 3-3 5m3-5c1 2 3 3 3 5",
    retained: "M3 9h18L12 3 3 9ZM5 12v6m5-6v6m4-6v6m5-6v6M3 21h18",
    donated: "M5 3h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM7 20v2m10-2v2M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0Zm8-1h2v2h-2",
  };
  const names = {burned: "Burn", retained: "Treasury", donated: "Vault donation"};

  // Use one set of nodes throughout playback so the route and focus stay stable.
  root.innerHTML = `
    <div class="route-flow">
      <div class="route-end route-dao">
        <span class="route-label">DAO offer</span>
        <b data-route="offer"></b>
        <span data-route="status"></span>
      </div>
      <span class="route-arrow route-out" aria-hidden="true"></span>
      <div class="route-solver">
        <div class="route-label">Solver quotes · USDC</div>
        <div class="route-pools">${["A", "B", "C"].map(pool => `
          <div><svg role="img" aria-label="Lowest quote" width="14" height="14" viewBox="0 0 14 14"><path d="M2 7l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2"/></svg> Pool ${pool}<b></b></div>
        `).join("")}</div>
      </div>
      <span class="route-arrow route-in" aria-hidden="true"></span>
      <div class="route-end route-destination">
        <span class="route-label" data-route="delivery"></span>
        <b data-route="tokens"></b>
        <span class="route-action">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg>
          <span data-route="action"></span>
        </span>
      </div>
    </div>
    <div class="route-profit">
      <span data-route="when"></span>
      <span class="route-math">
        <span data-route="gross"></span> − <span data-route="cost"></span> = <b data-route="net"></b>
      </span>
    </div>`;
  const fields = Object.fromEntries(Array.from(
    root.querySelectorAll("[data-route]"), el => [el.dataset.route, el]
  ));
  const icon = root.querySelector(".route-action path");
  const pools = root.querySelectorAll(".route-pools div");
  const show = (key, value) => {
    if (fields[key].textContent !== value) fields[key].textContent = value;
  };

  // Each mock pool favors a different order size. Keep the cheapest quote at
  // market value and add a premium for the other pools based on relative distance.
  let quotedDemand, quotedValue;
  function compareQuotes(demand, marketValue) {
    if (demand === quotedDemand && marketValue === quotedValue) return;
    quotedDemand = demand;
    quotedValue = marketValue;
    const penalties = [500, 1000, 2000].map((size, i) =>
      Math.abs(demand - size) / (demand + size) * [0.015, 0.012, 0.009][i]
    );
    const best = Math.min(...penalties);
    pools.forEach((pool, i) => {
      const price = marketValue * (1 + penalties[i] - best);
      pool.classList.toggle("route-best", penalties[i] === best);
      pool.querySelector("b").textContent = money.format(price);
    });
  }

  // Follow the simulation clock, including pauses, seeking and replay.
  window.renderRoute = (state) => {
    const latest = state.fills.at(-1);
    const justFilled = latest && Math.abs(state.time - latest.time) < 1e-8 && latest.demand === state.demand;
    const fill = state.settlement || (justFilled && latest);
    const { demand, marketValue, threshold, destination } = fill || state;
    const paid = fill ? fill.paid : threshold;
    const blocked = !fill && threshold > state.cap;
    const spread = paid - marketValue;
    const phase = !fill ? "quotes" : fill.progress < 0.3 ? "offer" : fill.progress < 0.65 ? "swap" : "deliver";
    if (root.dataset.phase !== phase) root.dataset.phase = phase;
    if (phase === "offer" || phase === "deliver") {
      const travel = phase === "offer" ? fill.progress / 0.3 : ((fill.progress ?? 1) - 0.65) / 0.35;
      root.style.setProperty("--route-delay", -travel + "s");
    }

    show("offer", money.format(fill ? paid : state.offer) + " USDC");
    show("status", fill ? "One transaction" : blocked ? "Cap too low" : "Awaiting fill");
    compareQuotes(demand, marketValue);
    show("delivery", phase === "deliver" ? "DAO received" : "DAO requests");
    show("tokens", tokens.format(demand) + " tokens");
    show("action", names[destination]);
    if (icon.getAttribute("d") !== paths[destination]) icon.setAttribute("d", paths[destination]);

    show("when", (fill ? "Filled at " : "Solver needs ") + number.format(paid) + " USDC");
    show("gross", number.format(spread) + " gross");
    show("cost", number.format(state.cost) + " cost");
    show("net", number.format(spread - state.cost) + " USDC net");
  };
})();
