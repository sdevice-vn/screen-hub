/* Screen Hub - dashboard điện thoại */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const BAD = ["unavailable", "unknown"];
const ic = (n) => `<ha-icon icon="${esc(n)}"></ha-icon>`;
const DEF = { light: "lightbulb", switch: "power-socket", fan: "fan", lock: "lock", cover: "curtains", climate: "air-conditioner", media_player: "speaker", scene: "palette", script: "play", sensor: "gauge", binary_sensor: "eye", weather: "weather-partly-cloudy", solar: "solar-power", energy: "meter-electric" };
const MODE = { off: "Tắt", cool: "Lạnh", heat: "Sưởi", dry: "Hút ẩm", fan_only: "Quạt", auto: "Tự động", heat_cool: "Tự động" };
const WX = { sunny: "Nắng", cloudy: "Nhiều mây", partlycloudy: "Ít mây", rainy: "Mưa", pouring: "Mưa to", "clear-night": "Trời quang", fog: "Sương mù", lightning: "Dông", "lightning-rainy": "Mưa dông", windy: "Gió" };
const SOLAR = { pv1_power: "PV1", pv2_power: "PV2", battery_soc: "Pin", grid_import_power: "Lưới", load_power: "Tải" };

class ScreenHubHome extends HTMLElement {
  set hass(h) {
    this._h = h;
    if (!this.shadowRoot) this._boot(); else if (!this._drag) this._render();
  }
  async _boot() {
    this.attachShadow({ mode: "open" });
    this.floor = 0;
    const r = this.shadowRoot;
    r.innerHTML = `<style>${CSS}</style><main></main><div class="toast" role="status"></div>`;
    r.addEventListener("click", (e) => this._click(e));
    r.addEventListener("change", (e) => this._change(e));
    r.addEventListener("pointerdown", (e) => this._down(e));
    r.addEventListener("pointermove", (e) => this._move(e));
    r.addEventListener("pointerup", () => this._up());
    r.addEventListener("pointercancel", () => { this._drag = null; this._last = ""; this._render(); });
    await this._load();
  }
  async _load() {
    try {
      this.screens = await this._h.callWS({ type: "screen_hub/home" });
      let saved; try { saved = localStorage.getItem("shub-screen"); } catch (_) {}
      this.screen = this.screens.find((s) => s.entry_id === saved) || this.screens[0];
      this.err = "";
    } catch (e) { this.err = "Không tải được bố cục. " + (e.message || ""); }
    this._last = ""; this._render();
  }
  _st(id) { return this._h.states[id]; }
  _call(domain, service, data) {
    this._h.callService(domain, service, data).catch((e) => this._toast("Không thực hiện được: " + (e.message || service)));
  }
  _toast(t) {
    const el = this.shadowRoot.querySelector(".toast");
    el.textContent = t; el.classList.add("show");
    clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove("show"), 2500);
  }
  get _floors() { return this.screen?.layout.floors || []; }
  _devices() { return this._floors.flatMap((f) => f.rooms.flatMap((r) => r.devices)); }
  _lights(list) { return [...new Set(list.map((d) => d.entity_id).filter((i) => i.startsWith("light.") && this._st(i)?.state === "on"))]; }

  _render() {
    const floors = this._floors;
    this.floor = Math.min(this.floor, Math.max(0, floors.length - 1));
    const lit = this._lights(this._devices()).length;
    const rooms = floors[this.floor]?.rooms.filter((r) => r.devices.length) || [];
    const sel = (this.screens?.length || 0) > 1 ? `<select data-screen aria-label="Chọn bố cục">${this.screens.map((s) => `<option value="${esc(s.entry_id)}"${s === this.screen ? " selected" : ""}>${esc(s.title)}</option>`).join("")}</select>` : "";
    const html = `<header><button class="ib" data-a="menu" aria-label="Mở menu">${ic("mdi:menu")}</button>${sel}</header>
      <section class="sum"><h1>${lit ? `${lit} đèn đang bật` : "Đèn đã tắt hết"}</h1>
      ${lit ? `<button class="off${this.armed === "all" ? " arm" : ""}" data-a="alloff">${this.armed === "all" ? "Chạm lần nữa để tắt" : "Tắt hết đèn"}</button>` : ""}</section>
      ${floors.length > 1 ? `<nav>${floors.map((f, i) => `<button class="${i === this.floor ? "on" : ""}" data-a="floor" data-i="${i}">${esc(f.name)}</button>`).join("")}</nav>` : ""}
      ${this.err ? `<p class="empty">${esc(this.err)} <button data-a="reload">Thử lại</button></p>` : ""}
      ${rooms.map((room) => `<h2><span>${esc(room.name)}</span><small>${this._roomInfo(room)}</small></h2><div class="grid">${room.devices.map((d) => this._tile(d)).join("")}</div>`).join("")}
      ${!this.err && !rooms.length ? `<p class="empty">Chưa có thiết bị. Quản trị viên thêm thiết bị tại mục “Màn hình HA”.</p>` : ""}`;
    if (html === this._last) return;
    this._last = html;
    this.shadowRoot.querySelector("main").innerHTML = html;
  }
  _roomInfo(room) {
    return ["t", "h", "p"].map((k) => this._st(room.hs?.[k])).filter((s) => s && !BAD.includes(s.state))
      .map((s) => esc(`${s.state} ${s.attributes.unit_of_measurement || ""}`)).join("&ensp;");
  }
  _tile(d) {
    const id = d.entity_id, dom = id.split(".")[0];
    if (dom === "clock") return "";
    const virtual = dom === "solar" || dom === "energy";
    const st = this._st(id), a = st?.attributes || {}, s = st?.state;
    const name = d.name || a.friendly_name || id;
    const icon = d.icon || a.icon || "mdi:" + (DEF[dom] || "toggle-switch");
    const head = (sub) => `<span class="ico">${ic(icon)}</span><span class="tx"><b>${esc(name)}</b><em>${esc(sub)}</em></span>`;
    const box = (cls, inner, attr = "") => `<div class="tile ${cls}" data-id="${esc(id)}" ${attr}>${inner}</div>`;
    const btn = (act, i, label, on) => `<button class="${on ? "on" : ""}" data-a="${act}" aria-label="${label}">${ic("mdi:" + i)}</button>`;
    const val = (e) => { const x = this._st(e); return x && !BAD.includes(x.state) ? `${x.state} ${x.attributes.unit_of_measurement || ""}` : "--"; };
    if (virtual) {
      const rows = dom === "solar" ? Object.entries(d.sensors || {}).map(([k, e]) => [SOLAR[k] || k.replace(/_/g, " "), e]) : [["Tổng điện đã dùng", d.energy_sensor]];
      return box("wide", `<div class="row">${head("")}</div><dl>${rows.map(([k, e]) => `<div><dt>${esc(k)}</dt><dd>${esc(val(e))}</dd></div>`).join("")}</dl>`);
    }
    if (!st || (BAD.includes(s) && !["scene", "button", "input_button"].includes(dom))) return box("na", `<div class="row">${head("Mất kết nối")}</div>`);
    if (dom === "climate") {
      const t = a.temperature;
      return box(`wide${s !== "off" ? " cool" : ""}`, `<div class="row">${head(`${MODE[s] || s}${a.current_temperature != null ? `, phòng ${a.current_temperature}°` : ""}`)}
        <span class="ctl">${btn("tdown", "minus", "Giảm nhiệt độ")}<strong>${t != null ? t + "°" : "--"}</strong>${btn("tup", "plus", "Tăng nhiệt độ")}</span></div>
        <div class="chips">${(a.hvac_modes || []).map((m) => `<button class="${m === s ? "on" : ""}" data-a="mode" data-v="${esc(m)}">${esc(MODE[m] || m)}</button>`).join("")}</div>`);
    }
    if (dom === "cover") {
      const p = a.current_position, can = a.supported_features || 0;
      return box("wide", `<div class="row">${head(p != null ? `Mở ${p}%` : s === "open" ? "Đang mở" : "Đã đóng")}<span class="ctl">${btn("copen", "arrow-up", "Mở")}${btn("cstop", "stop", "Dừng")}${btn("cclose", "arrow-down", "Đóng")}</span></div>
        ${can & 4 ? `<input type="range" data-set="pos" value="${p ?? 0}" aria-label="Vị trí">` : ""}`);
    }
    if (dom === "media_player") return box("wide", `<div class="row">${head(a.media_title || (s === "playing" ? "Đang phát" : "Sẵn sàng"))}<span class="ctl">${btn("prev", "skip-previous", "Bài trước")}${btn("play", s === "playing" ? "pause" : "play", "Phát hoặc dừng")}${btn("next", "skip-next", "Bài sau")}</span></div>
      ${a.volume_level != null ? `<input type="range" data-set="vol" value="${Math.round(a.volume_level * 100)}" aria-label="Âm lượng">` : ""}`);
    if (dom === "weather") return box("wide", `<div class="row">${head(WX[s] || s)}<strong>${a.temperature ?? "--"}°</strong></div>`);
    if (dom === "sensor" || dom === "binary_sensor") {
      const door = ["door", "window", "garage_door", "opening"].includes(a.device_class);
      const txt = dom === "sensor" ? `${s} ${a.unit_of_measurement || ""}` : door ? (s === "on" ? "Đang mở" : "Đã đóng") : (s === "on" ? "Có phát hiện" : "Bình thường");
      return box("read", `<div class="row">${head(txt)}</div>`);
    }
    const run = ["scene", "script", "button", "input_button"].includes(dom);
    const on = dom === "lock" ? s === "unlocked" : s === "on";
    const level = !on ? 0 : dom === "light" && a.brightness ? Math.round(a.brightness / 2.55) : dom === "fan" && a.percentage != null ? Math.round(a.percentage) : 100;
    const dim = (dom === "light" && (a.supported_color_modes || []).some((m) => m !== "onoff")) || (dom === "fan" && a.percentage != null);
    const sub = this.armed === id ? "Chạm lần nữa để mở khóa" : run ? "Chạm để chạy" : dom === "lock" ? (on ? "Đang mở khóa" : "Đã khóa") : !on ? "Tắt" : dim ? `Bật, ${level}%` : "Bật";
    return box(`tap${on ? " on" : ""}${this.armed === id ? " arm" : ""}`, `<i class="fill" style="width:${level}%"></i><div class="row">${head(sub)}</div>`,
      `role="button" tabindex="0" data-a="tap"${dim ? ' data-dim="1"' : ""} aria-pressed="${on}"`);
  }
  _arm(key) {
    if (this.armed === key) { this.armed = null; return true; }
    this.armed = key; clearTimeout(this._at);
    this._at = setTimeout(() => { this.armed = null; this._render(); }, 3000);
    this._render(); return false;
  }
  _click(e) {
    const el = e.target.closest("[data-a]");
    if (!el || this._swiped) { this._swiped = false; return; }
    const act = el.dataset.a, id = el.closest("[data-id]")?.dataset.id;
    if (act === "menu") return this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
    if (act === "reload") return this._load();
    if (act === "floor") { this.floor = +el.dataset.i; return this._render(); }
    if (act === "alloff") { if (this._arm("all")) this._call("light", "turn_off", { entity_id: this._lights(this._devices()) }); return; }
    const dom = id.split(".")[0], st = this._st(id), d = { entity_id: id };
    if (act === "tap") {
      if (dom === "lock") { if (st.state !== "locked") this._call("lock", "lock", d); else if (this._arm(id)) this._call("lock", "unlock", d); return; }
      if (dom === "scene" || dom === "script") { this._call(dom, "turn_on", d); return this._toast("Đã gửi lệnh"); }
      if (dom.endsWith("button")) { this._call(dom, "press", d); return this._toast("Đã gửi lệnh"); }
      return this._call("homeassistant", "toggle", d);
    }
    const svc = { copen: "open_cover", cstop: "stop_cover", cclose: "close_cover" }[act];
    if (svc) return this._call("cover", svc, d);
    const media = { prev: "media_previous_track", play: "media_play_pause", next: "media_next_track" }[act];
    if (media) return this._call("media_player", media, d);
    if (act === "mode") return this._call("climate", "set_hvac_mode", { ...d, hvac_mode: el.dataset.v });
    const a = st.attributes;
    if (a.temperature == null) return this._toast("Hãy bật chế độ có đặt nhiệt độ");
    const step = a.target_temp_step || 1, t = a.temperature + (act === "tup" ? step : -step);
    this._call("climate", "set_temperature", { ...d, temperature: Math.max(a.min_temp ?? 16, Math.min(a.max_temp ?? 30, t)) });
  }
  _change(e) {
    const el = e.target;
    if (el.matches("[data-screen]")) {
      this.screen = this.screens.find((s) => s.entry_id === el.value); this.floor = 0;
      try { localStorage.setItem("shub-screen", el.value); } catch (_) {}
      return this._render();
    }
    const entity_id = el.closest("[data-id]").dataset.id;
    this._drag = null;
    if (el.dataset.set === "pos") this._call("cover", "set_cover_position", { entity_id, position: +el.value });
    else this._call("media_player", "volume_set", { entity_id, volume_level: el.value / 100 });
  }
  /* kéo ngang trên ô đèn / quạt để chỉnh mức */
  _down(e) {
    this._swiped = false;
    if (e.target.matches("input[type=range]")) { this._drag = { range: true }; return; }
    const el = e.target.closest("[data-dim]");
    if (el) this._drag = { el, x: e.clientX };
  }
  _move(e) {
    const g = this._drag;
    if (!g?.el || (!g.on && Math.abs(e.clientX - g.x) < 10)) return;
    g.on = true; g.el.setPointerCapture(e.pointerId);
    const b = g.el.getBoundingClientRect();
    g.v = Math.max(1, Math.min(100, Math.round(((e.clientX - b.left) / b.width) * 100)));
    g.el.querySelector(".fill").style.width = g.v + "%";
    g.el.querySelector("em").textContent = g.v + "%";
  }
  _up() {
    const g = this._drag;
    if (g?.range) { setTimeout(() => { this._drag = null; }, 0); return; }
    this._drag = null;
    if (!g?.on) return;
    this._swiped = true;
    const id = g.el.dataset.id;
    if (id.startsWith("light.")) this._call("light", "turn_on", { entity_id: id, brightness_pct: g.v });
    else this._call("fan", "set_percentage", { entity_id: id, percentage: g.v });
  }
  connectedCallback() {
    this._key ||= (e) => { if ((e.key === "Enter" || e.key === " ") && e.composedPath()[0].matches?.(".tap")) { e.preventDefault(); e.composedPath()[0].click(); } };
    this.addEventListener("keydown", this._key);
    if (this.shadowRoot) this._load();
  }
}
const CSS = `
:host{display:block;min-height:100vh;background:var(--primary-background-color,#eef1f4);color:var(--primary-text-color,#17232e);font-family:"Be Vietnam Pro",system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
main{max-width:720px;margin:auto;padding:calc(8px + env(safe-area-inset-top)) 14px calc(32px + env(safe-area-inset-bottom))}
button,select{font:inherit;color:inherit;border:0;background:var(--card-background-color,#fff);border-radius:12px;min-height:44px;min-width:44px;cursor:pointer}
button:focus-visible,.tap:focus-visible{outline:3px solid #2f7de1}
header{display:flex;justify-content:space-between}header select{padding:0 12px}
.sum{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin:14px 2px}
h1{font-size:28px;margin:0;letter-spacing:-.02em}.off{padding:0 16px}.arm{outline:2px solid #db4437}
nav{display:flex;gap:6px;overflow-x:auto;position:sticky;top:0;z-index:2;padding:8px 0;background:var(--primary-background-color,#eef1f4)}
nav button{padding:0 18px;white-space:nowrap}nav .on{background:var(--primary-text-color,#17232e);color:var(--primary-background-color,#fff)}
h2{display:flex;justify-content:space-between;gap:8px;font-size:17px;margin:22px 2px 10px}h2 small{font-weight:400;opacity:.7}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tile{position:relative;overflow:hidden;background:var(--card-background-color,#fff);border-radius:18px;padding:12px;min-width:0}
.wide{grid-column:1/-1}.read{background:transparent;border:1px solid var(--divider-color,#d5dbe1)}.na{opacity:.45}
.tap{cursor:pointer;min-height:96px;touch-action:pan-y;user-select:none}
.fill{position:absolute;inset:0 auto 0 0;background:#ffc93c;transition:width .2s}
.on .ico,.on .tx{color:#17232e}.on .tx{background:#ffc93ccc;border-radius:8px;padding:2px 6px;margin-left:-6px}
.row{position:relative;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.tap .row{flex-direction:column;align-items:flex-start}
.tx{flex:1;min-width:90px}b{display:block;font-size:14px;overflow-wrap:anywhere}em{display:block;font-style:normal;font-size:13px;opacity:.75}
.ctl{display:flex;align-items:center;gap:6px;margin-left:auto}.ctl button,.chips button{background:var(--secondary-background-color,#e8ecf0)}
strong{font-size:24px;min-width:48px;text-align:center}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.chips button{padding:0 12px}
.cool{box-shadow:inset 4px 0 #2f7de1}button.on{background:#2f7de1;color:#fff}
input[type=range]{width:100%;height:36px;margin-top:8px;accent-color:#2f7de1}
dl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0 0}dt{font-size:12px;opacity:.7}dd{margin:0;font-weight:600}
.empty{text-align:center;padding:32px 12px}
.toast{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));background:#17232e;color:#fff;padding:12px;border-radius:12px;text-align:center;opacity:0;pointer-events:none;z-index:5}.toast.show{opacity:1}`;
customElements.define("screen-hub-home", ScreenHubHome);
