/* Screen Hub - dashboard điện thoại */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const copy = (o) => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36);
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
    r.innerHTML = `<style>${CSS}</style><main></main><div id="dlg"></div><div class="toast" role="status"></div>`;
    r.addEventListener("click", (e) => this._click(e));
    r.addEventListener("change", (e) => this._change(e));
    r.addEventListener("pointerdown", (e) => this._down(e));
    r.addEventListener("pointermove", (e) => this._move(e));
    r.addEventListener("pointerup", () => this._up());
    r.addEventListener("input", (e) => e.target.matches("[data-q]") && this._list(e.target.value));
    r.addEventListener("pointercancel", () => { this._drag = null; this._last = ""; this._render(); });
    await this._load();
  }
  async _load() {
    try {
      this.screens = await this._h.callWS({ type: "screen_hub/home" });
      if (!this.edit) {
        const { layout } = await this._h.callWS({ type: "screen_hub/dash/get" });
        this.layout = layout || copy(this.screens[0]?.layout || { floors: [] });
      }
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
  get _floors() { return this.layout?.floors || []; }
  _devices() { return this._floors.flatMap((f) => f.rooms.flatMap((r) => r.devices)); }
  _lights(list) { return [...new Set(list.map((d) => d.entity_id).filter((i) => i.startsWith("light.") && this._st(i)?.state === "on"))]; }

  _render() {
    const floors = this._floors;
    this.floor = Math.min(this.floor, Math.max(0, floors.length - 1));
    const lit = this._lights(this._devices()).length;
    const rooms = floors[this.floor]?.rooms.filter((r) => this.edit || r.devices.length) || [];
    const E = this.edit, b = (a, i, l, extra = "") => `<button class="ib" data-a="${a}" ${extra} aria-label="${l}">${ic("mdi:" + i)}</button>`;
    const html = `<header>${E ? b("cancel", "close", "Hủy") : b("menu", "menu", "Mở menu")}<span class="title">${E ? "Đang chỉnh sửa" : "Điều khiển nhà"}</span>
      ${E ? `<button class="save" data-a="save">Lưu</button>` : this._h.user?.is_admin ? b("more", "dots-vertical", "Tùy chọn") : ""}</header>
      ${E ? "" : `<section class="sum"><h1>${lit ? `${lit} đèn đang bật` : "Đèn đã tắt hết"}</h1>
      ${lit ? `<button class="off${this.armed === "all" ? " arm" : ""}" data-a="alloff">${this.armed === "all" ? "Chạm lần nữa để tắt" : "Tắt hết đèn"}</button>` : ""}</section>`}
      ${E || floors.length > 1 ? `<nav>${floors.map((f, i) => `<button class="${i === this.floor ? "on" : ""}" data-a="floor" data-i="${i}">${esc(f.name)}</button>`).join("")}${E ? b("addfloor", "plus", "Thêm tầng") : ""}</nav>` : ""}
      ${E && floors.length ? `<div class="bar"><button data-a="renfloor">Đổi tên tầng</button><button data-a="delfloor">Xóa tầng</button><button data-a="addroom">+ Thêm phòng</button></div>` : ""}
      ${this.err ? `<p class="empty">${esc(this.err)} <button data-a="reload">Thử lại</button></p>` : ""}
      ${rooms.map((room, ri) => E
        ? `<div class="room"><h2><span>${esc(room.name)}</span><span>${b("upr", "arrow-up", "Đưa phòng lên", `data-r="${ri}"`)}${b("renroom", "pencil", "Đổi tên phòng", `data-r="${ri}"`)}${b("delroom", "delete", "Xóa phòng", `data-r="${ri}"`)}</span></h2>
          <div class="grid" data-r="${ri}">${room.devices.map((d, di) => this._card(d, ri, di, b)).join("")}<button class="add" data-a="add" data-r="${ri}">+ Thêm thiết bị</button></div></div>`
        : `<div class="room"><h2><span>${esc(room.name)}</span><small>${this._roomInfo(room)}</small></h2><div class="grid">${room.devices.map((d) => this._tile(d)).join("")}</div></div>`).join("")}
      ${!this.err && !rooms.length ? `<p class="empty">Chưa có thiết bị. Mở menu ⋮ để chỉnh sửa hoặc lấy cấu hình từ màn hình HA.</p>` : ""}`;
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
    if (this._swiped) { this._swiped = false; return; }
    if (!el) { if (e.target.matches(".shade")) this._close(); return; }
    if (el.dataset.a !== "menu" && this._editor(el)) return;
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
    if (el.closest("#dlg")) return;
    const entity_id = el.closest("[data-id]").dataset.id;
    this._drag = null;
    if (el.dataset.set === "pos") this._call("cover", "set_cover_position", { entity_id, position: +el.value });
    else this._call("media_player", "volume_set", { entity_id, volume_level: el.value / 100 });
  }
  /* kéo ngang trên ô đèn / quạt để chỉnh mức */
  _down(e) {
    this._swiped = false;
    const h = e.target.closest("[data-grip]");
    if (h) { const c = h.closest(".card"); h.setPointerCapture(e.pointerId); this._drag = { card: c, x: e.clientX, y: e.clientY }; return; }
    if (e.target.matches("input[type=range]")) { this._drag = { range: true }; return; }
    const el = e.target.closest("[data-dim]");
    if (el) this._drag = { el, x: e.clientX };
  }
  _move(e) {
    const g = this._drag;
    if (g?.card) {
      g.card.style.cssText = `transform:translate(${e.clientX - g.x}px,${e.clientY - g.y}px);z-index:6;pointer-events:none;opacity:.85`;
      g.to?.classList.remove("over");
      g.to = this.shadowRoot.elementFromPoint(e.clientX, e.clientY)?.closest(".card,.grid,[data-a=floor]");
      g.to?.classList.add("over");
      if (e.clientY < 90) scrollBy(0, -12); else if (e.clientY > innerHeight - 60) scrollBy(0, 12);
      return;
    }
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
    if (g?.card) return this._drop(g);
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
Object.assign(ScreenHubHome.prototype, {
  _card(d, ri, di, b) {
    const dom = d.entity_id.split(".")[0], a = this._st(d.entity_id)?.attributes || {};
    return `<div class="tile card" data-r="${ri}" data-d="${di}"><div class="tools"><span class="ib" data-grip aria-label="Kéo để di chuyển">${ic("mdi:drag")}</span>${b("dev", "pencil", "Sửa")}${b("del", "close", "Xóa")}</div>
      <span class="ico">${ic(d.icon || a.icon || "mdi:" + (DEF[dom] || "toggle-switch"))}</span><b>${esc(d.name || a.friendly_name || d.entity_id)}</b></div>`;
  },
  _open(html) { this.shadowRoot.querySelector("#dlg").innerHTML = `<div class="shade"><div class="box" role="dialog">${html}</div></div>`; },
  _close() { this.shadowRoot.querySelector("#dlg").innerHTML = ""; this.ok = null; },
  _ask(title, body, ok) {
    this._open(`<h3>${title}</h3>${body}<div class="bar end"><button data-a="x">Hủy</button><button class="save" data-a="ok">Đồng ý</button></div>`);
    this.ok = ok;
  },
  _name(title, value, done) {
    this._ask(title, `<input class="f" maxlength="24" value="${esc(value)}">`, () => {
      const v = this.shadowRoot.querySelector(".f").value.trim(); if (v) done(v);
    });
  },
  _list(q = "") {
    q = q.toLowerCase();
    const ok = /^(light|switch|fan|input_boolean|automation|lock|cover|climate|media_player|scene|script|button|input_button|sensor|binary_sensor|weather)\./;
    this.shadowRoot.querySelector(".list").innerHTML = Object.values(this._h.states)
      .filter((s) => ok.test(s.entity_id) && `${s.entity_id} ${s.attributes.friendly_name}`.toLowerCase().includes(q)).slice(0, 60)
      .map((s) => `<button data-a="pick" data-e="${esc(s.entity_id)}"><b>${esc(s.attributes.friendly_name || s.entity_id)}</b><em>${esc(s.entity_id)}</em></button>`).join("");
  },
  _editor(el) {
    const a = el.dataset.a, rooms = this._floors[this.floor]?.rooms || [];
    const card = el.closest(".card"), ri = +(card || el).dataset.r, room = rooms[ri];
    const done = () => { this._last = ""; this._render(); };
    const acts = {
      more: () => this._open(`<button class="mi" data-a="edit">${ic("mdi:pencil")} Chỉnh sửa</button><button class="mi" data-a="import">${ic("mdi:monitor-arrow-down")} Lấy cấu hình từ màn hình HA</button>`),
      x: () => this._close(),
      ok: () => { this.ok?.(); this._close(); done(); },
      edit: () => { this._close(); this.bak = copy(this.layout); this.edit = true; done(); },
      cancel: () => { this.layout = this.bak; this.edit = false; done(); },
      save: () => this._save(),
      import: () => this._ask("Lấy cấu hình từ màn hình HA", `<p>Toàn bộ tầng, phòng, thiết bị của dashboard sẽ được thay thế.</p><select class="f">${this.screens.map((s, i) => `<option value="${i}">${esc(s.title)}</option>`).join("")}</select>`, async () => {
        const i = +this.shadowRoot.querySelector("select").value;
        this.screens = await this._h.callWS({ type: "screen_hub/home" });
        if (!this.screens[i]) return this._toast("Chưa có màn hình nào");
        this.layout = copy(this.screens[i].layout); this.floor = 0;
        await this._save();
      }),
      addfloor: () => this._name("Thêm tầng", "", (name) => { this.floor = this._floors.push({ id: "f" + uid(), name, rooms: [] }) - 1; }),
      renfloor: () => this._name("Đổi tên tầng", this._floors[this.floor].name, (v) => { this._floors[this.floor].name = v; }),
      delfloor: () => { if (confirm("Xóa tầng này cùng mọi phòng bên trong?")) { this._floors.splice(this.floor, 1); this.floor = 0; done(); } },
      addroom: () => this._name("Thêm phòng", "", (name) => rooms.push({ id: "r" + uid(), name, devices: [] })),
      renroom: () => this._name("Đổi tên phòng", room.name, (v) => { room.name = v; }),
      delroom: () => { if (confirm(`Xóa phòng "${room.name}"?`)) { rooms.splice(ri, 1); done(); } },
      upr: () => { if (ri) { [rooms[ri - 1], rooms[ri]] = [room, rooms[ri - 1]]; delete room.rp; delete rooms[ri].rp; done(); } },
      add: () => { this.target = room; this._open(`<h3>Thêm thiết bị</h3><input class="f" data-q placeholder="Tìm theo tên hoặc entity"><div class="list"></div><div class="bar end"><button data-a="x">Đóng</button></div>`); this._list(); },
      pick: () => { this.target.devices.push({ entity_id: el.dataset.e }); el.remove(); done(); this._toast("Đã thêm"); },
      del: () => { room.devices.splice(+card.dataset.d, 1); done(); },
      dev: async () => {
        const d = room.devices[+card.dataset.d];
        this.icons ||= await this._h.callWS({ type: "screen_hub/icons" });
        this.pick = d.icon || "";
        const list = this.icons.icons || this.icons;
        this._ask("Đổi tên, icon", `<input class="f" maxlength="24" placeholder="Tên mặc định" value="${esc(d.name)}"><div class="icons">${list.map((i) => `<button class="${i.name === this.pick ? "on" : ""}" data-a="icon" data-v="${i.name}" aria-label="${i.name}">${ic(i.name)}</button>`).join("")}</div>`,
          () => { d.name = this.shadowRoot.querySelector(".f").value.trim(); d.icon = this.pick; });
      },
      icon: () => { this.pick = el.dataset.v; el.parentNode.querySelector(".on")?.classList.remove("on"); el.classList.add("on"); },
    };
    if (!acts[a]) return false;
    acts[a](); return true;
  },
  _drop(g) {
    g.card.style.cssText = "";
    const t = g.to; if (!t) return;
    t.classList.remove("over");
    const rooms = this._floors[this.floor].rooms, from = rooms[+g.card.dataset.r];
    const toFloor = t.dataset.a === "floor";
    const to = toFloor ? this._floors[+t.dataset.i].rooms[0] : rooms[+t.dataset.r];
    if (!to || t === g.card) return;
    const [d] = from.devices.splice(+g.card.dataset.d, 1);
    delete d.gp; delete d.mp; delete d.fr;
    to.devices.splice(t.dataset.d != null ? +t.dataset.d : to.devices.length, 0, d);
    this._last = ""; this._render();
  },
  async _save() {
    try {
      const r = await this._h.callWS({ type: "screen_hub/dash/set", layout: this.layout });
      this.layout = r.layout; this.edit = false; this._toast("Đã lưu");
    } catch (e) { this._toast("Lỗi: " + (e.message || e.code)); }
    this._last = ""; this._render();
  },
});
const CSS = `
:host{display:block;min-height:100vh;background:var(--primary-background-color,#eef1f4);color:var(--primary-text-color,#17232e);font-family:"Be Vietnam Pro",system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
main{max-width:720px;margin:auto;padding:0 14px calc(32px + env(safe-area-inset-bottom))}
button,select{font:inherit;color:inherit;border:0;background:var(--card-background-color,#fff);border-radius:12px;min-height:44px;min-width:44px;cursor:pointer}
button:focus-visible,.tap:focus-visible{outline:3px solid #2f7de1}
header{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:12px;margin:0 -14px;padding:calc(10px + env(safe-area-inset-top)) 10px 10px;min-height:48px;background:var(--app-header-background-color,#1c1c1c);color:var(--app-header-text-color,#e1e1e1);border-bottom:1px solid var(--divider-color,#333)}
.title{flex:1;font-size:21px}.ib{background:transparent;display:inline-grid;place-items:center}.save{background:#2f7de1;color:#fff;padding:0 18px}
.bar{display:flex;flex-wrap:wrap;gap:8px}.bar button{padding:0 12px}.end{justify-content:flex-end;margin-top:14px}
.card{display:flex;flex-direction:column;gap:6px}.tools{display:flex;justify-content:space-between}[data-grip]{touch-action:none;cursor:grab;min-width:44px;min-height:44px}
.over{outline:2px dashed #2f7de1}.add{border:2px dashed var(--divider-color,#aab);background:transparent;min-height:96px}
.shade{position:fixed;inset:0;z-index:4;background:#0008;display:grid;place-items:center;padding:16px}.box{width:min(100%,420px);max-height:85vh;overflow:auto;box-sizing:border-box;padding:16px;border-radius:20px;background:var(--card-background-color,#fff)}
.box h3{margin:0 0 12px}.f{width:100%;box-sizing:border-box;min-height:44px;font:inherit;padding:0 12px;border-radius:12px;border:1px solid var(--divider-color,#ccc);background:var(--primary-background-color,#fff);color:inherit}
.mi{display:flex;gap:12px;align-items:center;width:100%;text-align:left}.list{max-height:50vh;overflow:auto}.list button{display:block;width:100%;text-align:left;padding:6px 0}
.icons{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px;max-height:40vh;overflow:auto;margin-top:10px}
.ico{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--secondary-background-color,#e8ecf0)}
.sum{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin:14px 2px}
h1{font-size:28px;margin:0;letter-spacing:-.02em}.off{padding:0 16px}.arm{outline:2px solid #db4437}
nav{display:flex;gap:6px;overflow-x:auto;position:sticky;top:calc(69px + env(safe-area-inset-top));z-index:2;padding:8px 0;background:var(--primary-background-color,#eef1f4)}
nav button{padding:0 18px;white-space:nowrap}nav .on{background:var(--primary-text-color,#17232e);color:var(--primary-background-color,#fff)}
h2{display:flex;justify-content:space-between;gap:8px;font-size:17px;margin:22px 2px 10px}h2 small{font-weight:400;opacity:.7}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tile{position:relative;overflow:hidden;background:var(--card-background-color,#fff);border-radius:20px;padding:14px;border:1px solid var(--divider-color,#e0e4e8);box-shadow:0 2px 8px #0000000f;min-width:0}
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
