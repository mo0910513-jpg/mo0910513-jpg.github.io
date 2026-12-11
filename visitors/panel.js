(() => {
  "use strict";
  const mount = document.querySelector("[data-visitor-page]");
  if (!mount) return;
  const page = mount.dataset.visitorPage;
  const siteRoot = new URL("../", document.currentScript.src);
  const pages = {
    home: "作品集首頁", rov: "水下無人載具", momo: "MOMO 桌面電子寵物", camera: "ESP32 動物攝影機",
    gps: "GPS 手持離線地圖", sumo: "相撲機器人", cleaner: "Arduino 自動掃拖地機器人", lora: "LoRa 無線通訊系統", crawler: "AI 識別履帶救援車", "local-ai": "樹莓派離線 AI 互動系統", dog: "ESP32 電子機械狗", line: "循跡車", vision: "MOMO Vision Studio 1.1", vrchat: "VRChat 角色製作", nfc: "NFC 可攜式標籤讀寫器"
  };
  const byId = id => document.getElementById("mv-" + id);
  const button = mount.querySelector("button");
  const dock = document.createElement("aside");
  dock.className = "mv-dock";
  dock.setAttribute("aria-label", "訪客服務");
  dock.innerHTML = `
    <section id="mv-panel" aria-labelledby="mv-title" hidden>
      <div class="mv-heading"><h2 id="mv-title" tabindex="-1">訪客紀錄</h2><button type="button" id="mv-close" aria-label="關閉訪客紀錄">關閉</button></div>
      <div class="mv-meter"><strong id="mv-total">—</strong><span>簽到瀏覽器</span></div>
      <div class="mv-filters" role="group" aria-label="選擇訪客紀錄">
        <button type="button" id="mv-visits" aria-pressed="true">最近來訪</button>
        <button type="button" id="mv-notes" aria-pressed="false">最近留言</button>
      </div>
      <ul id="mv-feed" aria-label="最近來訪"></ul><p id="mv-empty"></p>
      <div class="mv-actions">
        <button type="button" id="mv-sign" hidden>訪客簽到</button>
        <button type="button" id="mv-compose" aria-controls="mv-form" aria-expanded="false" hidden>留一句話</button>
        <button type="button" id="mv-retry" hidden>重新連線</button>
      </div>
      <form id="mv-form" hidden>
        <label for="mv-name">公開暱稱 <small>選填</small></label>
        <input type="text" id="mv-name" maxlength="36" placeholder="匿名訪客" autocomplete="off">
        <label for="mv-note">公開留言 <small>最多 100 字</small></label>
        <textarea id="mv-note" maxlength="200" rows="2" required></textarea>
        <div class="mv-actions"><button type="submit" id="mv-send">送出留言</button><button type="button" id="mv-remove" hidden>撤下我的留言</button></div>
      </form>
      <p id="mv-status" role="status"></p>
      <details class="mv-method"><summary>人數怎麼算？</summary>
        <p>我用瀏覽器識別碼計算簽到。同一個識別碼只計一次，新的識別碼另計。</p>
        <p>我會在最近來訪列出入口頁和台灣時間。你可以用原瀏覽器修改或撤下公開留言。</p>
      </details>
    </section>`;
  document.body.append(dock);
  mount.hidden = false;
  document.documentElement.classList.add("mv-ready");

  const panel = byId("panel");
  const form = byId("form");
  const header = mount.closest("header");
  const welcome = document.getElementById("orb-welcome");
  const formatter = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  const number = new Intl.NumberFormat("zh-TW");
  const isFile = location.protocol === "file:";
  let endpoint = null;
  if (!isFile && window.MOMO_VISITOR_API) {
    try {
      const url = new URL(window.MOMO_VISITOR_API, location.href);
      if (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
        endpoint = url.href.replace(/\/+$/, "");
      }
    } catch { /* An incomplete setup keeps the site readable. */ }
  }
  let current = null;
  let mode = "visits";
  let queryInFlight = null;
  let lastRead = 0;
  let checked = false;
  let busy = false;
  let ownNote = "";
  let ownName = "";
  let browserKey;
  let networkProblem = false;
  const unavailable = isFile ? "離線瀏覽" : "本機簽到";
  const signKey = "momo.portfolio.check-in";
  let signed = stored("localStorage", signKey) === "yes";
  const skipped = () => stored("sessionStorage", signKey) === "skip";

  function stored(storage, key, value) {
    try {
      if (value !== undefined) window[storage].setItem(key, value);
      return window[storage].getItem(key);
    } catch { return null; }
  }

  const gate = document.createElement("dialog");
  gate.className = "mv-gate";
  gate.setAttribute("aria-labelledby", "mv-gate-title");
  gate.innerHTML = '<h2 id="mv-gate-title">訪客簽到</h2><div class="mv-gate-slot"></div><button type="button" class="mv-skip">先瀏覽</button>';
  document.body.append(gate);
  const gateSlot = gate.querySelector(".mv-gate-slot");
  const inlineSlot = document.getElementById("mv-intro-slot");
  const introButton = document.getElementById("orb-enter");
  const checkContent = document.createElement("div");
  checkContent.className = "mv-check-content";
  checkContent.innerHTML = '<label class="mv-check"><input type="checkbox" /><span class="mv-check-box" aria-hidden="true"></span><span>我不是機器人</span></label><p class="mv-check-caption"></p>';
  const checkbox = checkContent.querySelector("input");
  const caption = checkContent.querySelector("p");
  caption.textContent = endpoint ? "勾選即同意匿名簽到，公開顯示來訪時間與入口頁。" : "勾選即可簽到並繼續瀏覽。";
  gateSlot.append(checkContent);

  function dismissGate() {
    stored("sessionStorage", signKey, "skip");
    gate.close();
  }
  gate.querySelector(".mv-skip").addEventListener("click", dismissGate);
  gate.addEventListener("cancel", event => { event.preventDefault(); dismissGate(); });
  byId("sign").addEventListener("click", () => openCheck());

  function openCheck() {
    if (signed || gate.open || typeof gate.showModal !== "function") return;
    gateSlot.append(checkContent);
    gate.showModal();
    checkbox.focus();
  }
  function resetIntro() {
    if (!inlineSlot || !inlineSlot.hasChildNodes()) return;
    gateSlot.append(checkContent);
    if (introButton) introButton.firstChild.textContent = "進入作品集";
    welcome.classList.remove("mv-signup");
  }

  checkbox.addEventListener("change", () => {
    if (!checkbox.checked || signed) return;
    const inline = Boolean(inlineSlot?.contains(checkbox) && welcome.open);
    signed = true;
    stored("localStorage", signKey, "yes");
    draw();
    const finish = () => {
      if (inline && welcome.open) introButton.click();
      else if (gate.open) gate.close();
      if (endpoint) void enter();
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
    else setTimeout(finish, 370);
  });

  if (page === "home" && !signed && !skipped()) {
    if (welcome?.open && inlineSlot && introButton) {
      inlineSlot.append(checkContent);
      welcome.classList.add("mv-signup");
      introButton.firstChild.textContent = "先瀏覽";
      checkbox.focus();
      welcome.addEventListener("close", () => {
        if (!signed) stored("sessionStorage", signKey, "skip");
        resetIntro();
      }, { once: true });
    } else if (!location.hash || location.hash === "#home") {
      openCheck();
    }
  }

  function position() {
    const rect = header.getBoundingClientRect();
    const anchor = button.getBoundingClientRect();
    dock.style.setProperty("--mv-top", Math.max(8, Math.round(rect.bottom + 7)) + "px");
    dock.style.setProperty("--mv-right", Math.max(10, Math.round(document.documentElement.clientWidth - anchor.right)) + "px");
  }
  position();
  window.addEventListener("resize", position, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(position).observe(header);

  function status(text, retryLabel) {
    byId("status").textContent = text;
    byId("retry").hidden = !retryLabel;
    if (retryLabel) byId("retry").textContent = retryLabel;
  }
  function setOpen(open, restoreFocus = false) {
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (open) {
      position();
      byId("title").focus({ preventScroll: true });
      if (endpoint && !busy && Date.now() - lastRead > 15000) pullSummary().catch(() => {});
    } else if (restoreFocus) button.focus({ preventScroll: true });
  }
  button.addEventListener("click", () => setOpen(panel.hidden));
  byId("close").addEventListener("click", () => setOpen(false, true));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden && !document.querySelector("dialog[open]")) {
      event.preventDefault(); setOpen(false, true);
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!panel.hidden && !dock.contains(event.target) && !mount.contains(event.target)) setOpen(false);
  });

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function pageLink(key) {
    const valid = Object.hasOwn(pages, key) ? key : "home";
    const link = element("a", "", pages[valid]);
    link.href = new URL(valid === "home" ? "index.html#home" : valid + "/index.html", siteRoot).href;
    return link;
  }
  function draw() {
    const count = current ? number.format(current.total) : "—";
    mount.querySelector(".mv-count").textContent = count;
    byId("total").textContent = count;
    const newest = current?.notes[0];
    const visitor = current?.visits[0];
    let hint = endpoint ? (networkProblem ? "連線中斷" : "讀取紀錄中") : (signed ? "此瀏覽器已簽到" : unavailable);
    if (current) hint = newest ? "留言 · " + newest.note : (visitor ? "最近 · " + (pages[visitor.page] || pages.home) : "簽到 0 次");
    mount.querySelector(".mv-hint").textContent = hint;
    button.title = "訪客紀錄 · " + hint;
    const feed = byId("feed");
    feed.replaceChildren();
    const notes = mode === "notes";
    feed.setAttribute("aria-label", notes ? "最近留言" : "最近來訪");
    byId("visits").setAttribute("aria-pressed", String(!notes));
    byId("notes").setAttribute("aria-pressed", String(notes));
    const rows = current?.[mode] || [];
    for (const row of rows) {
      const li = element("li", "mv-entry");
      const meta = element("div", "mv-entry-head");
      const when = element("time");
      const date = new Date(row.at * 1000);
      when.dateTime = date.toISOString();
      when.textContent = formatter.format(date);
      when.title = "台灣時間";
      meta.append(notes ? element("strong", "", row.nickname || "匿名訪客") : pageLink(row.page), when);
      li.append(meta);
      if (notes) {
        const related = element("small", "mv-source");
        related.append(pageLink(row.page));
        li.append(element("p", "", row.note), related);
      }
      feed.append(li);
    }
    byId("empty").hidden = rows.length > 0;
    byId("empty").textContent = current ? (notes ? "留言 0 則。" : "簽到 0 次。")
      : (!endpoint ? (isFile ? "離線版使用此瀏覽器的簽到狀態。" : "此版本使用本機簽到。")
        : (networkProblem ? "載入全站訪客紀錄失敗。" : "正在讀取全站訪客紀錄。"));
    byId("sign").hidden = signed;
    byId("compose").hidden = !checked || !current;
    byId("compose").textContent = ownNote ? "編輯我的留言" : "留一句話";
    byId("remove").hidden = !ownNote;
    byId("send").disabled = busy || !checked || !current;
    byId("remove").disabled = busy || !current;
  }
  for (const choice of ["visits", "notes"]) {
    byId(choice).addEventListener("click", () => { mode = choice; draw(); });
  }
  function setForm(open) {
    form.hidden = !open;
    byId("compose").setAttribute("aria-expanded", String(open));
    if (open) {
      byId("name").value = ownName;
      byId("note").value = ownNote;
      byId("note").focus();
    }
  }
  byId("compose").addEventListener("click", () => setForm(form.hidden));

  async function api(path, body) {
    const options = { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: AbortSignal.timeout(16000) };
    if (body) Object.assign(options, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await fetch(endpoint + "/v1/" + path, options);
    const data = await result.json();
    if (!result.ok) throw new Error(data.error || "service_unavailable");
    return data;
  }
  function pullSummary() {
    if (queryInFlight) return queryInFlight;
    queryInFlight = (async () => {
      try {
        const data = await api("summary");
        if (!Number.isSafeInteger(data.total) || data.total < 0 || !Array.isArray(data.visits) ||
            !Array.isArray(data.notes)) throw new Error("service_unavailable");
        current = data;
        networkProblem = false;
      } catch (err) {
        current = null;
        networkProblem = true;
        status("訪客服務連線失敗。", "重新連線");
        throw err;
      } finally {
        lastRead = Date.now(); queryInFlight = null; draw();
      }
    })();
    return queryInFlight;
  }
  function freshHex(length) {
    return Array.from(crypto.getRandomValues(new Uint8Array(length)), byte => byte.toString(16).padStart(2, "0")).join("");
  }
  // A read/write transaction serializes first-time registration across tabs of this origin.
  function identity() {
    return new Promise((resolve, reject) => {
      let open;
      try { open = indexedDB.open("momo-portfolio-visitors", 1); }
      catch { reject(new Error("storage_unavailable")); return; }
      open.onupgradeneeded = () => open.result.createObjectStore("identity");
      open.onerror = open.onblocked = () => reject(new Error("storage_unavailable"));
      open.onsuccess = () => {
        const database = open.result;
        const tx = database.transaction("identity", "readwrite");
        const table = tx.objectStore("identity");
        const get = table.get("browser");
        let value;
        get.onsuccess = () => {
          value = get.result;
          if (!value || !/^[a-f0-9]{64}$/.test(value)) { value = freshHex(32); table.put(value, "browser"); }
        };
        tx.oncomplete = () => { database.close(); resolve(value); };
        tx.onabort = tx.onerror = () => { database.close(); reject(new Error("storage_unavailable")); };
      };
    });
  }
  const messages = {
    storage_unavailable: "儲存瀏覽器識別碼失敗。請檢查網站儲存設定。",
    note_cooldown: "兩次修改需間隔一分鐘，請稍後再送出。",
    invalid_text: "請檢查暱稱及留言的長度與文字。",
    visit_first: "請先在這個瀏覽器完成簽到。"
  };
  async function enter() {
    if (!endpoint || busy || welcome?.open || document.hidden) return;
    busy = true; draw();
    try {
      await pullSummary();
      if (!signed) { status(""); return; }
      if (!window.isSecureContext || !window.crypto?.subtle) throw new Error("storage_unavailable");
      browserKey ||= await identity();
      const previous = await api("me", { browserKey });
      ownNote = previous.note; ownName = previous.nickname; checked = previous.current;
      if (!checked) {
        status("正在同步簽到。");
        await api("visit", { browserKey, page });
        checked = true;
        await pullSummary();
      }
      status("這個瀏覽器已簽到。");
    } catch (err) {
      status(messages[err.message] || "訪客服務連線失敗。", "重新連線");
    } finally { busy = false; draw(); }
  }
  async function saveNote(remove) {
    if (busy || !checked || !current) return;
    const note = remove ? "" : byId("note").value.trim().normalize("NFC").replace(/\s+/gu, " ");
    const nickname = remove ? "" : byId("name").value.trim().normalize("NFC").replace(/\s+/gu, " ");
    if (!remove && !note) { status("請先寫下想公開的留言。"); byId("note").focus(); return; }
    if (Array.from(nickname).length > 18) { status("暱稱最多 18 字。"); byId("name").focus(); return; }
    if (Array.from(note).length > 100) { status("留言最多 100 字。"); byId("note").focus(); return; }
    busy = true; draw(); status("正在儲存留言。");
    try {
      await api("note", { browserKey, page, note, nickname });
      ownNote = note; ownName = nickname;
      setForm(false); mode = "notes";
      await pullSummary();
      status(remove ? "已撤下你的留言。" : "你的留言已公開。");
      byId("compose").focus();
    } catch (err) {
      if (err.message === "visit_first") {
        checked = false; setForm(false);
        status(messages.visit_first, "重新連線");
      } else {
        status(messages[err.message] || "請重新連線，再查看留言。", current ? null : "重新連線");
      }
    } finally { busy = false; draw(); }
  }
  form.addEventListener("submit", event => { event.preventDefault(); void saveNote(false); });
  byId("remove").addEventListener("click", () => { void saveNote(true); });
  byId("retry").addEventListener("click", () => { void enter(); });
  draw();
  if (!endpoint) return;
  let started = false;
  function initialVisit() {
    if (started || welcome?.open || document.hidden) return;
    started = true;
    void enter();
  }
  if (welcome) {
    welcome.addEventListener("close", initialVisit);
    new MutationObserver(() => { if (welcome.open && !panel.hidden) setOpen(false); }).observe(welcome, { attributes: true, attributeFilter: ["open"] });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    initialVisit();
    if (!panel.hidden && !busy && Date.now() - lastRead > 60000) pullSummary().catch(() => {});
  });
  setInterval(() => {
    if (!document.hidden && !panel.hidden && !busy && Date.now() - lastRead >= 45000) pullSummary().catch(() => {});
  }, 60000);
  initialVisit();
})();
