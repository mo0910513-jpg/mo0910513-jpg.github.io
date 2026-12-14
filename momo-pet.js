(() => {
  "use strict";
  const host = document.createElement("momo-walker");
  if (document.querySelector(host.localName)) return;

  const visibility = document.createElement("style");
  visibility.textContent = "body:has(#mv-panel:not([hidden]), dialog[open]) > momo-walker { display: none; }";
  document.head.append(visibility);

  const widget = host.attachShadow({ mode: "open" });
  widget.innerHTML = `
    <style>
      :host {
        position: fixed;
        inset: auto 0 calc(8px + env(safe-area-inset-bottom, 0px));
        z-index: 8;
        display: block;
        pointer-events: none;
        color: #eaffff;
        font: 600 13px/1.4 system-ui, sans-serif;
      }
      *, *::before, *::after { box-sizing: border-box; }
      [hidden] { display: none !important; }
      button { font: inherit; cursor: pointer; pointer-events: auto; color: inherit; }
      button:focus-visible { outline: 2px solid #7cece0; outline-offset: 3px; }
      .lane { position: relative; margin-inline: 12px 112px; height: 61px; }
      .pet {
        position: relative; display: block; padding: 0; width: 57px; height: 61px;
        background: none; border: 0; border-radius: 13px;
        animation: patrol var(--duration, 16s) linear infinite alternate;
      }
      .lane:focus-within .pet { animation-play-state: paused; }
      @media (hover: hover) { .pet:hover { animation-play-state: paused; } }
      @keyframes patrol { to { translate: var(--distance, 0px) 0; } }
      .robot { position: absolute; inset: 5px 5px 5px; }
      .shadow {
        position: absolute; inset: auto 3px 0; height: 8px; border-radius: 50%;
        background: #061019aa; filter: blur(2px);
      }
      .shell {
        position: absolute; inset: 4px 0 10px; border-radius: 12px; z-index: 1;
        border: 1px solid #93acae;
        background: linear-gradient(148deg, #d4e7e6 0%, #86a7a9 38%, #43696f 82%);
        box-shadow: inset 0 1px 0 #faffffb0, inset 0 -3px 0 #132e405e, 0 2px 5px #03121d9e;
        animation: bob .53s ease-in-out infinite alternate;
      }
      .display {
        position: absolute; inset: 5px 5px 8px; display: flex; align-items: center;
        justify-content: center; gap: 7px; border-radius: 7px;
        background: #0b2230; border: 1px solid #d9f8f38c; box-shadow: inset 0 2px 5px #030c16;
      }
      .eye {
        width: 5px; height: 9px; border-radius: 3px;
        background: #9dfbee; box-shadow: 0 0 7px #77fae2b5;
        animation: blink 5s linear infinite;
      }
      .pet[aria-pressed="true"] .eye {
        height: 5px; border-radius: 7px 7px 0 0;
        animation: none;
      }
      .foot {
        position: absolute; bottom: 3px; width: 13px; height: 11px; border-radius: 3px 3px 5px 5px;
        background: linear-gradient(#587681, #253945); border-bottom: 2px solid #121f2b;
        animation: step .53s ease-in-out infinite alternate;
      }
      .foot:first-of-type { left: 7px; }
      .foot + .foot { right: 7px; animation-direction: alternate-reverse; }
      @keyframes step { from { translate: -2px 0; } to { translate: 3px -4px; } }
      @keyframes bob { to { translate: 0 -1px; } }
      @keyframes blink { 0%, 92%, 98%, 100% { scale: 1; } 95% { scale: 1 .15; } }
      .pet[aria-pressed="true"], .pet[aria-pressed="true"] .shell,
      .pet[aria-pressed="true"] .foot, .pet:hover .foot,
      .pet:focus-visible .foot { animation-play-state: paused; }
      .toggle {
        position: absolute; right: 12px; bottom: 0; min-height: 44px;
        padding: 5px 11px; border: 1px solid #426c71; border-radius: 12px;
        background: #132932; color: #d7f6f2; box-shadow: 0 2px 8px #06101970;
      }
      @media (prefers-reduced-motion: reduce) {
        .pet, .shell, .foot, .eye { animation: none !important; }
      }
      @media print { :host { display: none; } }
    </style>
    <div class="lane" id="pet-lane">
      <button class="pet" type="button" aria-label="暫停 MOMO 散步" aria-pressed="false">
        <span class="robot" aria-hidden="true">
          <span class="foot"></span><span class="foot"></span><span class="shadow"></span>
          <span class="shell"><span class="display"><span class="eye"></span><span class="eye"></span></span></span>
        </span>
      </button>
    </div>
    <button class="toggle" type="button" aria-controls="pet-lane" aria-expanded="true">收起 MOMO</button>
  `;

  const lane = widget.querySelector(".lane");
  const pet = widget.querySelector(".pet");
  const toggle = widget.querySelector(".toggle");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const storageKey = "momo-portfolio-pet-collapsed";

  function readPreference() {
    try { return localStorage.getItem(storageKey) === "1"; }
    catch { return false; }
  }

  function setCollapsed(collapsed, remember) {
    lane.hidden = collapsed;
    toggle.textContent = collapsed ? "叫出 MOMO" : "收起 MOMO";
    toggle.setAttribute("aria-expanded", String(!collapsed));
    if (remember) {
      try { localStorage.setItem(storageKey, collapsed ? "1" : "0"); }
      catch { /* The control still works for this page visit. */ }
    }
  }

  function measureLane() {
    const distance = Math.max(0, lane.clientWidth - pet.offsetWidth);
    pet.style.setProperty("--distance", distance + "px");
    pet.style.setProperty("--duration", Math.max(4, distance / 49) + "s");
  }

  function updateMotion() {
    pet.disabled = reduceMotion.matches;
    if (reduceMotion.matches) pet.setAttribute("aria-label", "MOMO 電子寵物");
    else pet.setAttribute("aria-label", pet.getAttribute("aria-pressed") === "true" ? "繼續散步" : "暫停 MOMO 散步");
  }

  toggle.addEventListener("click", () => setCollapsed(!lane.hidden, true));
  pet.addEventListener("click", () => {
    const pause = pet.getAttribute("aria-pressed") !== "true";
    pet.setAttribute("aria-pressed", String(pause));
    updateMotion();
  });
  reduceMotion.addEventListener("change", updateMotion);
  document.body.append(host);
  setCollapsed(readPreference(), false);
  updateMotion();
  measureLane();
  new ResizeObserver(measureLane).observe(lane);
})();
