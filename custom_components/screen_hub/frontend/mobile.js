/* Screen Hub - dashboard điện thoại */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const copy = (o) => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36);
const BAD = ["unavailable", "unknown"];
const ic = (n) => `<ha-icon icon="${esc(n)}"></ha-icon>`;
const DEF = { light: "lightbulb", switch: "power-socket", fan: "fan", lock: "lock", cover: "curtains", climate: "air-conditioner", media_player: "speaker", scene: "palette", script: "play", sensor: "gauge", binary_sensor: "eye", weather: "weather-partly-cloudy", solar: "solar-power", energy: "meter-electric" };
const MODE = { off: "Tắt", cool: "Lạnh", heat: "Sưởi", dry: "Hút ẩm", fan_only: "Quạt", auto: "Tự động", heat_cool: "Tự động" };
const WX = { sunny: "Nắng", cloudy: "Nhiều mây", partlycloudy: "Ít mây", rainy: "Mưa", pouring: "Mưa to", "clear-night": "Trời quang", fog: "Sương mù", lightning: "Dông", "lightning-rainy": "Mưa dông", windy: "Gió" };
/* [role, nhãn ngắn trên thẻ, nhãn trong bảng chọn cảm biến]. Role phải khớp ROLES trong solar.py. */
const SOLAR = [
  ...[1, 2, 3].flatMap((i) => [[`pv${i}_voltage`, `Áp PV${i}`, `Điện áp PV${i}`], [`pv${i}_current`, `Dòng PV${i}`, `Dòng điện PV${i}`], [`pv${i}_power`, `PV${i}`, `Công suất PV${i}`]]),
  ["battery_voltage", "Áp pin", "Điện áp pin"], ["battery_soc", "Pin", "Phần trăm pin"],
  ["battery_charge_power", "Sạc", "Công suất sạc"], ["battery_discharge_power", "Xả", "Công suất xả"],
  ["battery_charge_today", "Sạc hôm nay", "Sạc hôm nay"], ["battery_discharge_today", "Xả hôm nay", "Xả hôm nay"],
  ["grid_voltage", "Áp lưới", "Điện áp lưới"], ["grid_import_power", "Lấy lưới", "Công suất lấy lưới"], ["grid_export_power", "Đẩy lưới", "Công suất đẩy lưới"],
  ["grid_import_today", "Lấy lưới hôm nay", "Lấy lưới hôm nay"], ["grid_export_today", "Phát lưới hôm nay", "Phát lưới hôm nay"],
  ["load_power", "Tải", "Công suất tải"], ["load_today", "Tải hôm nay", "Tải hôm nay"],
  ["backup_power", "Backup", "Công suất cổng backup"], ["backup_voltage", "Áp backup", "Điện áp cổng backup"],
  ["inverter_temp", "Nhiệt độ", "Nhiệt độ inverter"], ["yield_today", "PV hôm nay", "Sản lượng PV hôm nay"],
];
const fold = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
const num = (v) => String(Math.round(v * 100) / 100);
const watt = (v) => (v == null ? "--" : Math.abs(v) >= 1000 ? `${vi(v / 1000, 2)} kW` : `${vi(v, 0)} W`);
const vi = (v, d) => v.toLocaleString("vi-VN", { maximumFractionDigits: d });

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
    r.addEventListener("wheel", (e) => {
      const nav = e.target.closest("nav");
      if (nav && nav.scrollWidth > nav.clientWidth) { e.preventDefault(); nav.scrollLeft += e.deltaY || e.deltaX; }
    }, { passive: false });
    /* không để app Home Assistant bắt mất thao tác vuốt trên thanh tầng */
    for (const t of ["touchstart", "touchmove"]) r.addEventListener(t, (e) => { if (e.target.closest("nav")) e.stopPropagation(); }, { passive: true });
    r.addEventListener("change", (e) => this._change(e));
    r.addEventListener("pointerdown", (e) => this._down(e));
    r.addEventListener("pointermove", (e) => this._move(e));
    r.addEventListener("pointerup", () => this._up());
    r.addEventListener("input", (e) => {
      if (e.target.matches("[data-q]")) this._list(e.target.value);
      else if (e.target.type === "range") {
        this._fillRange(e.target);
        /* số lớn và hình cửa chạy theo tay ngay khi đang kéo */
        const set = e.target.dataset.set, out = set && r.querySelector(`[data-out="${set}"]`);
        if (out) out.innerHTML = `${+e.target.value}<small>%</small>`;
        if (set === "pos") { const shade = e.target.parentNode.querySelector("i"); if (shade) shade.style.height = `${100 - e.target.value}%`; }
      }
    });
    /* trình duyệt phát pointercancel ngay khi bắt đầu vuốt cuộn: chỉ vẽ lại nếu đang kéo dở một thẻ, nếu không thanh tầng bị thay mới và không cuộn được */
    r.addEventListener("pointercancel", () => { const g = this._drag; this._drag = null; if (g?.card || g?.on) { this._last = ""; this._render(); } });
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
  _fillRange(el) { el.style.setProperty("--n", (el.value - el.min) / (el.max - el.min)); }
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
    const floors = this._floors, E = this.edit;
    this.floor = Math.min(this.floor, Math.max(0, floors.length - 1));
    const rooms = floors[this.floor]?.rooms || [];
    const b = (a, i, l, extra = "") => `<button class="ib" data-a="${a}" ${extra} aria-label="${l}">${ic("mdi:" + i)}</button>`;
    const head = E ? `<header>${b("cancel", "close", "Hủy")}<span class="title">Đang chỉnh sửa</span><button class="save" data-a="save">Lưu</button></header>` : this._hero();
    const bar = E ? `<nav class="tabs">${floors.map((f, i) => `<button class="${i === this.floor ? "on" : ""}" data-a="floor" data-i="${i}">${esc(f.name)}</button>`).join("")}${b("addfloor", "plus", "Thêm tầng")}</nav>
      ${floors.length ? `<div class="bar"><button data-a="renfloor">Đổi tên tầng</button><button data-a="delfloor">Xóa tầng</button><button data-a="addroom">+ Thêm phòng</button></div>` : ""}` : "";
    const empty = `<p class="empty">Chưa có thiết bị. Mở menu ⋮ để chỉnh sửa hoặc lấy cấu hình từ màn hình HA.</p>`;
    const body = this.err ? `<p class="empty">${esc(this.err)} <button data-a="reload">Thử lại</button></p>`
      : E ? rooms.map((room, ri) => `<div class="room"><h2><span>${esc(room.name)}</span><span>${b("upr", "arrow-up", "Đưa phòng lên", `data-r="${ri}"`)}${b("renroom", "pencil", "Đổi tên phòng", `data-r="${ri}"`)}${b("delroom", "delete", "Xóa phòng", `data-r="${ri}"`)}</span></h2>
          <div class="grid" data-r="${ri}">${room.devices.map((d, di) => this._card(d, ri, di, b)).join("")}<button class="add" data-a="add" data-r="${ri}">+ Thêm thiết bị</button></div></div>`).join("")
      : rooms.some((r) => r.devices.length) ? rooms.map((r, ri) => (r.devices.length ? this._room(r, ri) : "")).join("") : empty;
    const tab = (act, i, icon, label, on) => `<button class="${on ? "on" : ""}" data-a="${act}" data-i="${i}">${ic("mdi:" + icon)}<span>${esc(label)}</span></button>`;
    const dock = !E && floors.length > 1 ? `<nav class="dock">${floors.map((f, i) => tab("gofloor", i, "layers", f.name, i === this.floor)).join("")}</nav>` : "";
    const main = this.shadowRoot.querySelector("main");
    if (!main.firstChild) main.innerHTML = "<div></div>".repeat(5);
    const force = this._last !== 1;
    this._last = 1;
    [head, bar, body, dock, this.view ? this._detail() : ""].forEach((html, i) => {
      const part = main.children[i];
      if (!force && part._html === html) return;
      const x = part.querySelector("nav")?.scrollLeft, y = part.querySelector(".view,.sheet")?.scrollTop;
      part._html = html; part.innerHTML = html;
      if (x && part.querySelector("nav")) part.querySelector("nav").scrollLeft = x;
      if (y && part.querySelector(".view,.sheet")) part.querySelector(".view,.sheet").scrollTop = y;
    });
  }
  _hero() {
    const all = this._devices(), lit = this._lights(all).length, now = new Date();
    const day = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"][now.getDay()];
    const wx = all.find((d) => d.entity_id.startsWith("weather.")), so = all.find((d) => d.entity_id.startsWith("solar."));
    const st = wx && this._st(wx.entity_id), pv = so ? this._power(so.sensors || {}).pv : null;
    const hasLight = this._controllable(all).length > 0;
    return `<div class="top-bar"><button class="round" data-a="menu" aria-label="Mở menu">${ic("mdi:menu")}</button><span class="sp"></span>
        ${st && !BAD.includes(st.state) ? `<span class="pill">${ic("mdi:weather-partly-cloudy")}${Math.round(st.attributes.temperature)}°</span>` : ""}
        ${pv != null ? `<span class="pill">${ic("mdi:flash")}${watt(pv)}</span>` : ""}
        ${this._h.user?.is_admin ? `<button class="round" data-a="more" aria-label="Tùy chọn">${ic("mdi:cog")}</button>` : ""}</div>
      <p class="date">${day}, ${now.getDate()} tháng ${now.getMonth() + 1}</p>
      <p class="clock">${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}</p>
      <p class="status">${lit ? `<b>${lit} đèn</b> đang bật trong nhà` : "Tất cả đèn đã tắt"}</p>
      ${hasLight ? `<div class="quickall"><button class="${this.armed === "allon" ? "arm" : ""}" data-a="allon">${this.armed === "allon" ? "Chạm lần nữa" : "Bật hết"}</button><button class="off${this.armed === "all" ? " arm" : ""}" data-a="alloff">${this.armed === "all" ? "Chạm lần nữa" : "Tắt hết"}</button></div>` : ""}`;
  }
  _lightIds(devs) { return [...new Set(devs.map((d) => d.entity_id).filter((i) => i.startsWith("light.")))]; }
  /* thiết bị bật/tắt được; cửa cuốn, rèm và khóa cố ý không nằm trong nhóm này */
  _controllable(devs) {
    return [...new Set(devs.map((d) => d.entity_id).filter((i) => ["light", "switch", "input_boolean", "fan", "climate", "media_player"].includes(i.split(".")[0])))]
      .filter((i) => this._st(i) && !BAD.includes(this._st(i).state));
  }
  _isOn(id) {
    const st = this._st(id), dom = id.split(".")[0];
    if (dom === "climate") return st.state !== "off";
    if (dom === "media_player") /* loa chỉ tính là bật khi đang phát và có thể tắt hoặc tạm dừng được */
      return st.attributes.supported_features & 256 ? ["playing", "on"].includes(st.state) : !!(st.attributes.supported_features & 1) && st.state === "playing";
    return st.state === "on";
  }
  _onCount(devs) { return this._controllable(devs).filter((i) => this._isOn(i)).length; }
  _setPower(ids, on) {
    const of = (dom) => ids.filter((i) => i.startsWith(dom + "."));
    for (const dom of ["light", "switch", "input_boolean", "fan"]) {
      const list = of(dom);
      if (list.length) this._call(dom, on ? "turn_on" : "turn_off", { entity_id: list });
    }
    for (const id of of("climate")) {
      if (this._isOn(id) === on) continue;
      const a = this._st(id).attributes, d = { entity_id: id };
      if ((a.supported_features || 0) & (on ? 256 : 128)) this._call("climate", on ? "turn_on" : "turn_off", d);
      else {
        const modes = a.hvac_modes || [];
        this._call("climate", "set_hvac_mode", { ...d, hvac_mode: on ? (modes.includes("cool") ? "cool" : modes.find((m) => m !== "off")) : "off" });
      }
    }
    for (const id of of("media_player")) {
      const f = this._st(id).attributes.supported_features || 0, d = { entity_id: id };
      if (f & (on ? 128 : 256)) this._call("media_player", on ? "turn_on" : "turn_off", d);
      else if (!on && f & 1 && this._isOn(id)) this._call("media_player", "media_pause", d);
    }
  }
  _room(room, ri) {
    const ids = this._controllable(room.devices), lit = this._onCount(room.devices);
    return `<div class="room"><h2><span>${esc(room.name)}</span><small>${this._roomInfo(room)}</small>
      ${ids.length ? `<button class="round rpw${lit ? " on" : ""}" data-a="roompw" data-i="${ri}" aria-label="${lit ? "Tắt" : "Bật"} tất cả thiết bị ${esc(room.name)}">${ic("mdi:power")}</button>` : ""}</h2>
      <div class="grid">${room.devices.map((d) => this._tile(d)).join("")}</div></div>`;
  }
  _val(e) {
    const x = this._st(e);
    if (!x || BAD.includes(x.state)) return "--";
    const v = x.state !== "" && Number.isFinite(+x.state) ? num(+x.state) : x.state;
    return `${v} ${x.attributes.unit_of_measurement || ""}`;
  }
  /* đọc số và quy về W / kWh; không có số liệu = null */
  _num(e) {
    const x = e && this._st(e);
    if (!x || BAD.includes(x.state) || x.state === "" || !Number.isFinite(+x.state)) return null;
    return +x.state * ({ kW: 1000, MW: 1e6, Wh: 0.001, MWh: 1000, GWh: 1e6 }[x.attributes.unit_of_measurement] || 1);
  }
  _power(sen) {
    const n = (k) => this._num(sen[k]), sum = (list) => { const v = list.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
    const diff = (a, b) => (a == null && b == null ? null : (a || 0) - (b || 0));
    return { pv: sum([1, 2, 3].map((i) => n(`pv${i}_power`) ?? (n(`pv${i}_voltage`) != null && n(`pv${i}_current`) != null ? n(`pv${i}_voltage`) * n(`pv${i}_current`) : null))),
      grid: diff(n("grid_export_power"), n("grid_import_power")), bat: diff(n("battery_charge_power"), n("battery_discharge_power")),
      load: n("load_power"), soc: n("battery_soc") };
  }
  _solar(sen) {
    const { pv, grid, bat, load, soc } = this._power(sen);
    /* dòng chi tiết chỉ hiện khi đã chọn cảm biến */
    const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    const info = (label, k, unit) => (sen[k] ? row(label, `${this._num(sen[k]) == null ? "--" : vi(this._num(sen[k]), 1)} ${unit}`) : "");
    const raw = (label, k) => (sen[k] ? row(label, esc(this._val(sen[k]))) : "");
    const node = (cls, icon, label, value, rows) => `<div class="node ${cls}"><div class="nh"><i>${ic("mdi:" + icon)}</i><em>${label}</em></div><b>${value}</b><dl>${rows}</dl></div>`;
    const line = (d, v, back) => `<path d="${d}" class="${v != null && Math.abs(v) >= 1 ? "live" + (back ? " back" : "") : ""}"/>`;
    const link = (paths) => `<svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
    const strings = [1, 2, 3].map((i) => raw(`Áp PV${i}`, `pv${i}_voltage`) + raw(`Dòng PV${i}`, `pv${i}_current`)).join("");
    return `<div class="flow">
      ${node("sun", "white-balance-sunny", "Mặt trời", watt(pv), info("Hôm nay", "yield_today", "kWh") + strings)}
      ${node("house", "home", "Tải nhà", watt(load), info("Hôm nay", "load_today", "kWh") + raw("Backup", "backup_power") + raw("Áp", "backup_voltage"))}
      <div class="link">${link(line("M25 0C25 25 40 25 50 25", pv) + line("M50 25C60 25 75 25 75 0", load) + line("M25 50C25 25 40 25 50 25", bat, bat > 0) + line("M75 50C75 25 60 25 50 25", grid, grid > 0))}
        <span class="hub">${ic("mdi:flash")}</span>${sen.inverter_temp ? `<span class="temp">${esc(this._val(sen.inverter_temp))}</span>` : ""}</div>
      ${node("bat", "battery", bat > 0 ? "Đang sạc" : bat < 0 ? "Đang xả" : "Pin lưu trữ", soc == null ? watt(bat == null ? null : Math.abs(bat)) : `${vi(soc, 0)}%`,
        (soc != null && bat != null ? row("Công suất", watt(Math.abs(bat))) : "") + info("Sạc", "battery_charge_today", "kWh") + info("Xả", "battery_discharge_today", "kWh") + raw("Áp", "battery_voltage"))}
      ${node("net", "transmission-tower", grid > 0 ? "Đẩy lưới" : grid < 0 ? "Lấy lưới" : "Lưới điện", grid == null ? "--" : watt(Math.abs(grid)),
        info("Đã lấy", "grid_import_today", "kWh") + info("Đã phát", "grid_export_today", "kWh") + raw("Áp", "grid_voltage"))}</div>`;
  }
  /* Điện năng theo ngày lấy từ thống kê dài hạn của Recorder, tải lại sau mỗi 5 phút */
  _stats(sensor) {
    this.stats ||= {};
    const c = (this.stats[sensor] ||= { at: 0 });
    if (!c.busy && Date.now() - c.at > 300000) {
      c.busy = true;
      const now = new Date();
      this._h.callWS({ type: "recorder/statistics_during_period", start_time: new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString(),
        statistic_ids: [sensor], period: "day", types: ["change"], units: { energy: "kWh" } })
        .then((r) => { c.rows = r[sensor] || []; c.err = false; })
        .catch(() => { c.err = true; })
        .finally(() => { c.busy = false; c.at = Date.now(); this._render(); });
    }
    return c;
  }
  _days(sensor) {
    const c = this._stats(sensor);
    if (!c.rows?.length) return null;
    const now = new Date(), month = now.getMonth(), today = now.getDate(), days = Array(today).fill(0);
    let prev = null;
    for (const r of c.rows) {
      const t = new Date(r.start), v = Math.max(0, r.change || 0);
      if (t.getMonth() !== month) prev = (prev || 0) + v;
      else if (t.getDate() <= days.length) days[t.getDate() - 1] = v;
    }
    return { now, month, today, days, prev };
  }
  _chart(sensor) {
    const c = this._stats(sensor), data = this._days(sensor);
    if (!data) return `<p class="note">${c.err ? "Không tải được số liệu" : c.rows ? "Cảm biến chưa có số liệu thống kê" : "Đang tải…"} (hiện tại: ${esc(this._val(sensor))})</p>`;
    const { now, month, today, days, prev } = data;
    const count = new Date(now.getFullYear(), month + 1, 0).getDate(), pick = Math.min(this.day?.[sensor] || today, count);
    const max = Math.max(...days, 0.001), kpi = (l, v) => `<div><dt>${l}</dt><dd>${v == null ? "--" : vi(v, 1) + " kWh"}</dd></div>`;
    const bars = Array.from({ length: count }, (_, i) => `<button class="${i + 1 === pick ? "on" : ""}" data-a="bar" data-s="${esc(sensor)}" data-v="${i + 1}" aria-label="Ngày ${i + 1}"><i style="height:${Math.round(((days[i] || 0) / max) * 100)}%"></i></button>`).join("");
    const ticks = [1, 5, 10, 15, 20, 25, count].map((n) => `<span style="left:${((n - 0.5) / count) * 100}%">${n}</span>`).join("");
    const mid = ((pick - 0.5) / count) * 100, high = Math.round(((days[pick - 1] || 0) / max) * 100);
    const tip = `<span class="tip" style="left:${mid}%;bottom:calc(${high}% + 6px);transform:translateX(-${mid}%)">${pick}/${month + 1}: ${pick > today ? "chưa đến" : vi(days[pick - 1], 2) + " kWh"}</span>`;
    const total = days.reduce((a, v) => a + v, 0);
    return `<div class="headline"><span>${pick === today ? "Hôm nay" : `Ngày ${pick}/${month + 1}`}</span><strong>${pick > today ? "--" : vi(days[pick - 1], 2)}<small>kWh</small></strong></div>
      <div class="card-box grow"><div class="plot"><div class="chart">${bars}${tip}</div></div><div class="axis">${ticks}</div></div>
      <dl class="stats">${kpi("Tháng này", total)}${kpi("Tháng trước", prev)}${kpi("TB mỗi ngày", total / today)}</dl>`;
  }
  _detail() {
    const d = this._devices().find((x) => x.entity_id === this.view);
    if (!d || this.edit) { this.view = null; return ""; }
    const dom = d.entity_id.split(".")[0], info = this._info(d);
    let cls = "ctrl", body, name = info.name;
    if (dom === "solar") { cls = "sun-panel"; name = d.name || "Hệ thống NLMT"; body = Object.keys(d.sensors || {}).length ? this._solar(d.sensors) : ""; }
    else if (dom === "energy") { cls = "energy-panel"; name = d.name || "Biểu đồ ĐNTT"; body = d.energy_sensor ? this._chart(d.energy_sensor) : ""; }
    else body = this._control(d);
    const room = this._floors.flatMap((f) => f.rooms).find((r) => r.devices.includes(d));
    const power = ["light", "fan", "climate"].includes(dom) && !info.lost
      ? `<button class="round pwr${info.on ? " on" : ""}" data-a="quick" aria-label="${info.on ? "Tắt" : "Bật"}">${ic("mdi:power")}</button>` : "<span></span>";
    return `<div class="view" role="dialog" data-id="${esc(d.entity_id)}" aria-label="${esc(name)}"><header><button class="round" data-a="closeview" aria-label="Quay lại">${ic("mdi:chevron-left")}</button>
      <div class="ttl"><span class="title">${esc(name)}</span><small>${esc(room?.name || "")}</small></div>${power}</header>
      <div class="panel ${cls}">${body || `<p class="note center">Chưa chọn cảm biến. Mở Chỉnh sửa rồi bấm nút bút chì trên thẻ.</p>`}</div></div>`;
  }
  _roomInfo(room) {
    return ["t", "h", "p"].map((k) => this._st(room.hs?.[k])).filter((s) => s && !BAD.includes(s.state))
      .map((s) => esc(`${s.state} ${s.attributes.unit_of_measurement || ""}`)).join("&ensp;");
  }
  _info(d) {
    const id = d.entity_id, dom = id.split(".")[0], st = this._st(id), a = st?.attributes || {}, s = st?.state;
    const run = ["scene", "script", "button", "input_button"].includes(dom);
    const lost = !["solar", "energy", "clock"].includes(dom) && (!st || (BAD.includes(s) && !run));
    const on = !lost && (dom === "lock" ? s === "unlocked" : dom === "cover" ? s !== "closed" : dom === "climate" ? s !== "off" : dom === "media_player" ? s === "playing" || s === "on" : s === "on");
    const level = !on ? 0 : dom === "light" && a.brightness ? Math.round(a.brightness / 2.55) : dom === "fan" && a.percentage != null ? Math.round(a.percentage) : 100;
    return { id, dom, st, a, s, run, lost, on, level, name: d.name || a.friendly_name || id, icon: d.icon || a.icon || "mdi:" + (DEF[dom] || "toggle-switch") };
  }
  _tile(d, edit) {
    const { id, dom, a, s, run, lost, on, level, name, icon } = this._info(d);
    if (dom === "clock" && !edit) return "";
    let sub = "", val = "", act = "", quick = "", dim = false;
    if (dom === "clock") sub = "Đồng hồ";
    else if (dom === "solar") {
      act = "open"; sub = "Chưa chọn cảm biến";
      if (Object.keys(d.sensors || {}).length) { const v = this._power(d.sensors); val = watt(v.pv); sub = `Tải ${watt(v.load)}`; }
    } else if (dom === "energy") {
      act = "open"; sub = "Chưa chọn cảm biến";
      if (d.energy_sensor) { const c = this._days(d.energy_sensor); sub = c ? "Hôm nay" : "Chạm để xem"; val = c ? `${vi(c.days[c.days.length - 1], 1)} kWh` : ""; }
    } else if (lost) sub = "Mất kết nối";
    else if (dom === "sensor" || dom === "binary_sensor") {
      const door = ["door", "window", "garage_door", "opening"].includes(a.device_class);
      sub = dom === "sensor" ? `${s} ${a.unit_of_measurement || ""}` : door ? (s === "on" ? "Đang mở" : "Đã đóng") : (s === "on" ? "Có phát hiện" : "Bình thường");
    } else if (dom === "weather") { sub = WX[s] || s; val = `${a.temperature ?? "--"}°`; }
    else if (run) { act = "tap"; sub = "Chạm để chạy"; }
    else {
      quick = { cover: "Mở hoặc đóng", media_player: "Phát hoặc dừng", lock: "Khóa hoặc mở khóa" }[dom] || "Bật hoặc tắt";
      act = ["light", "fan", "climate", "cover", "media_player"].includes(dom) ? "open" : "tap";
      dim = (dom === "light" && (a.supported_color_modes || []).some((m) => m !== "onoff")) || (dom === "fan" && a.percentage != null);
      if (dom === "climate") { sub = MODE[s] || s; val = a.temperature != null ? `${a.temperature}°` : ""; }
      else if (dom === "cover") { const p = a.current_position; sub = p != null ? (p ? `Mở ${p}%` : "Đã đóng") : on ? "Đang mở" : "Đã đóng"; }
      else if (dom === "media_player") sub = a.media_title || (on ? "Đang phát" : "Sẵn sàng");
      else if (dom === "lock") sub = this.armed === id ? "Chạm lần nữa để mở" : on ? "Đang mở khóa" : "Đã khóa";
      else sub = !on ? "Tắt" : dim ? `Bật, ${level}%` : "Bật";
    }
    const ico = quick ? `<button class="ico" data-a="quick" aria-label="${quick}">${ic(icon)}</button>` : `<span class="ico">${ic(icon)}</span>`;
    const inner = `${dim ? `<i class="fill" style="width:${level}%"></i>` : ""}<div class="top">${ico}<span class="val">${esc(val)}</span></div><div class="tx"><b>${esc(name)}</b><em>${esc(sub)}</em></div>`;
    const cls = `${act ? "tap" : ""}${on ? " on" : ""}${lost ? " na" : ""}${this.armed === id ? " arm" : ""}`;
    return edit
      ? `<div class="tile card ${cls}" data-r="${edit.ri}" data-d="${edit.di}">${inner}${edit.tools}</div>`
      : `<div class="tile ${cls}" data-id="${esc(id)}" ${act ? `role="button" tabindex="0" data-a="${act}"` : ""}${dim ? ' data-dim="1"' : ""}>${inner}</div>`;
  }
  /* màn hình điều khiển đầy đủ */
  _control(d) {
    const { id, dom, a, s, lost, on, level, name, icon } = this._info(d);
    if (lost) return `<div class="stage"><p class="note center">Thiết bị mất kết nối</p></div>`;
    const act = (name2, i, label, sel, v = "") => `<button class="act${sel ? " sel" : ""}" data-a="${name2}" data-v="${esc(v)}">${ic("mdi:" + i)}<small>${esc(label)}</small></button>`;
    const group = (title, list) => (list ? `<section><h3>${title}</h3><div class="acts">${list}</div></section>` : "");
    const slider = (title, set, value, min, max, text, cls = "") => `<section><h3>${title}<span>${text}</span></h3><input class="${cls}" type="range" data-set="${set}" min="${min}" max="${max}" value="${value}" style="--n:${(value - min) / (max - min)}" aria-label="${title}"></section>`;
    /* vòng cung 270°: phần đã tô ứng với độ sáng / tốc độ / nhiệt độ */
    const dial = (pct, inner, color = "#ffc93c") => `<div class="dial"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90" pathLength="100" class="track"/>
      ${pct > 0 ? `<circle cx="100" cy="100" r="90" pathLength="100" style="stroke:${color};stroke-dasharray:${Math.min(100, pct) * 0.75} 100"/>` : ""}</svg><div class="core">${inner}</div></div>`;
    const stage = (main, value, sub = "") => `<div class="stage">${main}<strong>${value}</strong>${sub ? `<span>${sub}</span>` : ""}</div>`;
    const sheet = (html) => (html ? `<div class="card-box">${html}</div>` : "");
    const orb = `<button class="power${on ? " on" : ""}" data-a="quick" aria-label="Bật hoặc tắt">${ic(icon)}</button>`;
    /* số lớn phía trên + thanh trượt dọc ở giữa màn hình */
    const tall = (title, set, value, min, color) => `<div class="stage"><div class="read"><strong data-out="${set}">${on ? `${value}<small>%</small>` : "Tắt"}</strong><span>${title}</span></div>
      <div class="vs" style="--c:${color}"><input type="range" data-set="${set}" min="${min}" max="100" value="${Math.max(min, value)}" style="--n:${(Math.max(min, value) - min) / (100 - min)}" aria-label="${title}"><i>${ic(icon)}</i></div></div>`;
    /* mỗi lúc chỉ hiện một nhóm tùy chọn, chọn bằng thanh chuyển */
    const tabs = (list) => {
      const shown = list.filter((t) => t[2]);
      if (!shown.length) return "";
      const cur = shown.find((t) => t[0] === this.seg?.[id]) || shown[0];
      return sheet((shown.length > 1 ? `<div class="seg" role="tablist">${shown.map((t) => `<button role="tab" aria-selected="${t === cur}" class="${t === cur ? "on" : ""}" data-a="seg" data-v="${t[0]}">${t[1]}</button>`).join("")}</div>` : `<h3>${shown[0][1]}</h3>`) + `<div class="pane">${cur[2]}</div>`);
    };
    const acts = (list) => (list ? `<div class="acts">${list}</div>` : "");
    if (dom === "light") {
      const modes = a.supported_color_modes || [], k = a.color_temp_kelvin;
      const dimmable = modes.some((m) => m !== "onoff"), color = modes.some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m));
      const now = String(a.rgb_color || "");
      const tint = a.rgb_color && color && now !== "255,255,255" ? `rgb(${now})` : "#ffc93c";
      return (dimmable ? tall("Độ sáng", "bri", on ? level : 0, 1, tint) : stage(dial(on ? 100 : 0, orb), on ? "Đang bật" : "Đã tắt"))
        + tabs([
          ["color", "Màu sắc", color ? `<div class="swatches">${["255,255,255", "255,180,90", "255,60,60", "255,140,0", "255,220,0", "60,220,90", "0,210,220", "50,110,255", "150,80,255", "255,70,180"]
            .map((c) => `<button class="${on && c === now ? "sel" : ""}" style="background:rgb(${c})" data-a="color" data-v="${c}" aria-label="Màu ${c}"></button>`).join("")}</div>` : ""],
          ["white", "Nhiệt độ màu", modes.includes("color_temp") ? slider("Ấm ↔ Lạnh", "kelvin", k || 4000, a.min_color_temp_kelvin || 2700, a.max_color_temp_kelvin || 6500, on && k ? `${k} K` : "", "warm") : ""],
          ["effect", "Hiệu ứng", (a.effect_list || []).length ? `<div class="chips">${a.effect_list.map((x) => `<button class="${x === a.effect ? "sel" : ""}" data-a="effect" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""],
        ]);
    }
    if (dom === "fan") {
      const PRESET = { auto: "fan-auto", sleep: "power-sleep", nature: "leaf", natural: "leaf", smart: "brain" };
      return (a.percentage != null || a.percentage_step ? tall("Tốc độ", "speed", on ? level : 0, 0, "#ffc93c") : stage(dial(on ? 100 : 0, orb), on ? "Đang bật" : "Đã tắt"))
        + tabs([["mode", "Chế độ", acts((a.preset_modes || []).map((m) => act("preset", PRESET[m.toLowerCase()] || "fan", m, m === a.preset_mode, m)).join("")
          + (a.oscillating != null ? act("osc", "arrow-oscillating", "Quay", a.oscillating) : "")
          + (a.direction ? act("dir", a.direction === "reverse" ? "rotate-left" : "rotate-right", "Đổi chiều", a.direction === "reverse") : ""))]]);
    }
    if (dom === "climate") {
      const HVAC = { off: "power", cool: "snowflake", heat: "fire", dry: "water-percent", fan_only: "fan", auto: "autorenew", heat_cool: "sun-snowflake-variant" };
      const tint = { cool: "#7cc6e6", heat: "#fb923c", dry: "#5eead4", fan_only: "#8bdc9b" }[s] || "#ffc93c";
      const t = a.temperature, lo = a.min_temp ?? 16, hi = a.max_temp ?? 30;
      return `<div class="stage">${dial(t != null && on ? Math.max(2, ((t - lo) / (hi - lo)) * 100) : 0,
          `<div class="temp-read"><small>${esc(MODE[s] || s)}</small><span class="big">${t != null ? t + "°" : "--"}</span><small>${a.current_temperature != null ? `Phòng ${a.current_temperature}°` : ""}</small></div>`, tint)}
          <div class="temp-set"><button data-a="tdown" aria-label="Giảm nhiệt độ">${ic("mdi:minus")}</button><button data-a="tup" aria-label="Tăng nhiệt độ">${ic("mdi:plus")}</button></div></div>`
        + tabs([
          ["mode", "Chế độ", acts((a.hvac_modes || []).map((m) => act("mode", HVAC[m] || "air-conditioner", MODE[m] || m, m === s, m)).join(""))],
          ["fan", "Tốc độ gió", acts((a.fan_modes || []).map((m) => act("fanmode", "fan", m, m === a.fan_mode, m)).join(""))],
          ["swing", "Đảo gió", acts((a.swing_modes || []).map((m) => act("swing", "arrow-oscillating", m, m === a.swing_mode, m)).join(""))],
        ]);
    }
    if (dom === "cover") {
      const p = a.current_position, closed = p != null ? 100 - p : on ? 0 : 100, move = (a.supported_features || 0) & 4;
      return `<div class="stage"><div class="read"><strong data-out="pos">${p != null ? `${p}<small>%</small>` : on ? "Đang mở" : "Đã đóng"}</strong><span>${s === "opening" ? "Đang mở…" : s === "closing" ? "Đang đóng…" : p != null ? "Độ mở" : ""}</span></div>
          <div class="window"><i style="height:${closed}%"></i>${move ? `<input type="range" data-set="pos" min="0" max="100" value="${p ?? 0}" aria-label="Vị trí">` : ""}</div>
          ${move ? `<span>Kéo lên hoặc xuống để chỉnh</span>` : ""}</div>`
        + sheet(acts(act("copen", "arrow-up", "Mở") + act("cstop", "stop", "Dừng") + act("cclose", "arrow-down", "Đóng")));
    }
    const vol = a.volume_level != null ? Math.round(a.volume_level * 100) : null;
    return stage(a.entity_picture ? `<img class="art" src="${esc(a.entity_picture)}" alt="">` : `<div class="art disc${on ? " spin" : ""}">${ic(icon)}</div>`, esc(a.media_title || (on ? "Đang phát" : "Sẵn sàng")), esc(a.media_artist || ""))
      + sheet(`<section><div class="transport"><button data-a="prev" aria-label="Bài trước">${ic("mdi:skip-previous")}</button><button class="main" data-a="play" aria-label="${on ? "Tạm dừng" : "Phát"}">${ic(on ? "mdi:pause" : "mdi:play")}</button><button data-a="next" aria-label="Bài sau">${ic("mdi:skip-next")}</button></div></section>`
      + (vol != null ? `<section><h3>Âm lượng<span>${a.is_volume_muted ? "Đã tắt tiếng" : vol + "%"}</span></h3><div class="vol"><button class="round${a.is_volume_muted ? " sel" : ""}" data-a="mute" aria-label="Tắt tiếng">${ic(a.is_volume_muted ? "mdi:volume-off" : "mdi:volume-high")}</button><input type="range" data-set="vol" min="0" max="100" value="${vol}" style="--n:${vol / 100}" aria-label="Âm lượng"></div></section>` : ""));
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
    if (this.edit && !["menu", "floor", "reload"].includes(el.dataset.a)) return;
    const act = el.dataset.a, id = el.closest("[data-id]")?.dataset.id;
    if (act === "menu") return this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
    if (act === "reload") return this._load();
    if (act === "floor") { this.floor = +el.dataset.i; return this._render(); }
    if (act === "gofloor") { this.floor = +el.dataset.i; scrollTo(0, 0); return this._render(); }
    if (act === "roompw") {
      const devs = this._floors[this.floor].rooms[+el.dataset.i].devices;
      return this._setPower(this._controllable(devs), !this._onCount(devs));
    }
    if (act === "allon") { if (this._arm("allon")) this._setPower(this._controllable(this._devices()).filter((i) => /^(light|switch)\./.test(i)), true); return; }
    if (act === "alloff") { if (this._arm("all")) this._setPower(this._controllable(this._devices()), false); return; }
    if (act === "open") { this.view = id; return this._render(); }
    if (act === "closeview") { this.view = null; return this._render(); }
    if (act === "bar") { (this.day ||= {})[el.dataset.s] = +el.dataset.v; return this._render(); }
    if (act === "seg") { (this.seg ||= {})[id] = el.dataset.v; return this._render(); }
    const dom = id.split(".")[0], st = this._st(id), d = { entity_id: id };
    if (act === "quick") {
      if (dom === "cover") return this._call("cover", "toggle", d);
      if (dom === "climate") return this._call("climate", "toggle", d);
      if (dom === "media_player") return this._call("media_player", "media_play_pause", d);
    }
    const v = el.dataset.v;
    if (act === "color") return this._call("light", "turn_on", { ...d, rgb_color: v.split(",").map(Number) });
    if (act === "effect") return this._call("light", "turn_on", { ...d, effect: v });
    if (act === "preset") return this._call("fan", "set_preset_mode", { ...d, preset_mode: v });
    if (act === "osc") return this._call("fan", "oscillate", { ...d, oscillating: !st.attributes.oscillating });
    if (act === "dir") return this._call("fan", "set_direction", { ...d, direction: st.attributes.direction === "reverse" ? "forward" : "reverse" });
    if (act === "fanmode") return this._call("climate", "set_fan_mode", { ...d, fan_mode: v });
    if (act === "swing") return this._call("climate", "set_swing_mode", { ...d, swing_mode: v });
    if (act === "mute") return this._call("media_player", "volume_mute", { ...d, is_volume_muted: !st.attributes.is_volume_muted });
    if (act === "tap" || act === "quick") {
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
    else if (el.dataset.set === "bri") this._call("light", "turn_on", { entity_id, brightness_pct: +el.value });
    else if (el.dataset.set === "kelvin") this._call("light", "turn_on", { entity_id, color_temp_kelvin: +el.value });
    else if (el.dataset.set === "speed") this._call("fan", "set_percentage", { entity_id, percentage: +el.value });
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
  disconnectedCallback() { clearInterval(this._tick); this._tick = null; }
  connectedCallback() {
    this._key ||= (e) => { if ((e.key === "Enter" || e.key === " ") && e.composedPath()[0].matches?.(".tap")) { e.preventDefault(); e.composedPath()[0].click(); } };
    this.addEventListener("keydown", this._key);
    this._tick ||= setInterval(() => { if (this.shadowRoot && this._h && !this._drag) this._render(); }, 10000);
    if (this.shadowRoot) this._load();
  }
}
Object.assign(ScreenHubHome.prototype, {
  _card(d, ri, di, b) {
    const tools = `<div class="tools"><span class="ib" data-grip aria-label="Kéo để di chuyển">${ic("mdi:drag")}</span>${b("dev", "pencil", "Sửa")}${b("del", "close", "Xóa")}</div>`;
    return this._tile(d, { ri, di, tools });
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
  /* cấu hình thẻ Inverter / Biểu đồ ĐNTT: sửa trên bản nháp, "Đồng ý" mới ghi vào thẻ */
  _config(dev) { this.cfg = { dev, name: dev.name || "", sensors: { ...(dev.sensors || {}) }, energy: dev.energy_sensor || "" }; this._form(); },
  _form() {
    const c = this.cfg, solar = c.dev.entity_id.startsWith("solar.");
    const row = (role, label, e) => `<div class="pickrow"><button class="mi2" data-a="role" data-v="${role}"><b>${label}</b><em>${esc(e ? this._st(e)?.attributes.friendly_name || e : "Chưa chọn")}</em></button>${e ? `<button class="ib" data-a="clear" data-v="${role}" aria-label="Bỏ chọn ${label}">${ic("mdi:close")}</button>` : ""}</div>`;
    const y = this.shadowRoot.querySelector(".box")?.scrollTop || 0;
    this._ask(solar ? "Cảm biến Inverter" : "Biểu đồ ĐNTT", `<input class="f" data-name maxlength="24" placeholder="Tên thẻ" value="${esc(c.name)}">
      ${solar ? SOLAR.map(([k, , l]) => row(k, l, c.sensors[k])).join("") : row("energy", "Cảm biến điện năng cộng dồn", c.energy)}`, () => {
      c.dev.name = c.name.trim();
      if (solar) c.dev.sensors = c.sensors; else c.dev.energy_sensor = c.energy;
    });
    this.shadowRoot.querySelector("[data-name]").oninput = (e) => { c.name = e.target.value; };
    this.shadowRoot.querySelector(".box").scrollTop = y;
  },
  _sensorList(q = "") {
    const energy = this.role === "energy", toks = fold(q).split(/\s+/).filter(Boolean);
    const found = Object.values(this._h.states)
      .filter((s) => (energy ? /^sensor\./ : /^(sensor|number|input_number)\./).test(s.entity_id))
      .filter((s) => !energy || s.attributes.device_class === "energy" || ["Wh", "kWh", "MWh", "GWh"].includes(s.attributes.unit_of_measurement))
      .filter((s) => toks.every((t) => fold(`${s.entity_id} ${s.attributes.friendly_name}`).includes(t))).slice(0, 60);
    this.shadowRoot.querySelector(".list").innerHTML = found
      .map((s) => `<button data-a="sensor" data-e="${esc(s.entity_id)}"><b>${esc(s.attributes.friendly_name || s.entity_id)}</b><em>${esc(s.entity_id)} · ${esc(this._val(s.entity_id))}</em></button>`).join("")
      || `<p class="note">Không có cảm biến phù hợp</p>`;
  },
  _list(q = "") {
    if (this.role) return this._sensorList(q);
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
      x: () => { this.role = null; this._close(); },
      role: () => {
        this.role = el.dataset.v;
        this._open(`<h3>Chọn cảm biến</h3><input class="f" data-q placeholder="Tìm theo tên hoặc entity"><div class="list"></div><div class="bar end"><button data-a="back">Quay lại</button></div>`);
        this._list();
      },
      back: () => { this.role = null; this._form(); },
      sensor: () => {
        if (this.role === "energy") this.cfg.energy = el.dataset.e; else this.cfg.sensors[this.role] = el.dataset.e;
        this.role = null; this._form();
      },
      clear: () => { if (el.dataset.v === "energy") this.cfg.energy = ""; else delete this.cfg.sensors[el.dataset.v]; this._form(); },
      newsolar: () => this._addVirtual({ entity_id: "solar." + uid(), name: "Hệ thống NLMT", icon: "mdi:solar-power", sensors: {} }),
      newenergy: () => this._addVirtual({ entity_id: "energy." + uid(), name: "Biểu đồ ĐNTT", icon: "mdi:meter-electric", energy_sensor: "" }),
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
      add: () => { this.role = null; this.target = room; this._open(`<h3>Thêm thiết bị</h3><div class="bar"><button data-a="newsolar">+ Inverter (NLMT)</button><button data-a="newenergy">+ Biểu đồ ĐNTT</button></div><input class="f" data-q placeholder="Tìm theo tên hoặc entity"><div class="list"></div><div class="bar end"><button data-a="x">Đóng</button></div>`); this._list(); },
      pick: () => { this.target.devices.push({ entity_id: el.dataset.e }); el.remove(); done(); this._toast("Đã thêm"); },
      del: () => { room.devices.splice(+card.dataset.d, 1); done(); },
      dev: async () => {
        const d = room.devices[+card.dataset.d];
        if (/^(solar|energy)\./.test(d.entity_id)) return this._config(d);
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
  _addVirtual(dev) { this.target.devices.push(dev); this._last = ""; this._render(); this._config(dev); },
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
:host{--plum:#3a2030;--ink:#2a1b22;--cream:#f4ecd8;--amber:#ffc93c;--dim:#c9b3bb;--glass:#ffffff17;--glass2:#ffffff29;--edge:#ffffff30;--primary-background-color:#2a1520;--card-background-color:#f4ecd8;--primary-text-color:#2a1b22;--secondary-background-color:#e8dcc2;--divider-color:#d9c8ab;display:block;min-height:100vh;color:#fff;font-family:"Plus Jakarta Sans",Roboto,system-ui,sans-serif;-webkit-tap-highlight-color:transparent;isolation:isolate}
:host::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(ellipse 120% 60% at 50% 34%,#7a4655 0%,#4a2635 58%,#2a1520 100%)}
main{max-width:720px;margin:auto;padding:0 16px calc(104px + env(safe-area-inset-bottom))}main>div{display:contents}
button,select{font:inherit;color:inherit;border:0;background:var(--glass);border-radius:999px;min-height:44px;min-width:44px;cursor:pointer}
button:focus-visible,.tap:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
ha-icon{display:inline-flex}
.round{display:grid;place-items:center;flex:none;width:44px;height:44px;padding:0;border-radius:50%;box-shadow:inset 0 0 0 1px var(--edge)}
.pill{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:999px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge);font-size:15px;white-space:nowrap;box-sizing:border-box}
.top-bar{display:flex;align-items:center;gap:8px;padding-top:calc(12px + env(safe-area-inset-top))}.sp{flex:1}
.date{margin:18px 2px 0;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--dim)}
.clock{margin:0;font-size:60px;line-height:1.15;font-weight:300;letter-spacing:-1px}
.status{margin:6px 2px 0;font-size:20px}.status b{display:inline;font-size:20px;font-weight:400;color:var(--amber)}
.quickall{display:flex;gap:10px;margin-top:12px}.quickall button{padding:0 22px;box-shadow:inset 0 0 0 1px var(--edge)}.quickall .off{background:var(--cream);color:var(--ink);box-shadow:none}
.arm{outline:2px solid #ff6b5e}
/* thanh tầng nổi ở đáy: 4 ô vừa khít, vuốt ngang không ló thẻ */
.dock{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:3;max-width:520px;margin:auto;padding:6px;border-radius:32px;background:#2a1520eb;box-shadow:inset 0 0 0 1px #ffffff1f,0 8px 24px #0006}
nav{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(calc((100% - 18px) / 4),1fr);gap:6px;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;touch-action:pan-x;scrollbar-width:none}
nav::-webkit-scrollbar{display:none}
nav button{scroll-snap-align:start;min-width:0;padding:0 6px;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
nav button.on{background:var(--cream);color:var(--ink);font-weight:600}
.dock button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:52px;background:transparent;color:var(--dim);border-radius:26px}
.dock span{max-width:100%;font-size:11px;overflow:hidden;text-overflow:ellipsis}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tile{position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;gap:12px;min-width:0;min-height:112px;box-sizing:border-box;padding:12px 14px;border-radius:26px;background:var(--glass);box-shadow:inset 0 0 0 1px #ffffff1f}
.tile.on{background:var(--cream);color:var(--ink);box-shadow:none}.na{opacity:.45}
.tap{cursor:pointer;touch-action:pan-y;user-select:none}.tap:active{transform:scale(.98)}
.top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.ico{display:grid;place-items:center;flex:none;width:44px;height:44px;min-width:44px;min-height:44px;padding:0;border-radius:50%;background:var(--glass2)}
.on .ico{background:var(--amber)}.val{font-size:20px;font-weight:300;white-space:nowrap}
.tx{min-width:0}.tx b,.tx em{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
b{display:block;font-size:14px;font-weight:600}em{display:block;font-style:normal;font-size:12px;opacity:.65}
.fill{position:absolute;left:18px;bottom:0;height:4px;max-width:calc(100% - 36px);background:var(--amber)}
/* chế độ sửa */
header{display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top)) 0 10px}
.title{flex:1;min-width:0;font-size:20px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ib{background:transparent;display:inline-grid;place-items:center}
.save{background:var(--amber);color:var(--ink);padding:0 20px;font-weight:600}
.tabs button{background:var(--glass)}.bar{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.bar button{padding:0 14px;font-size:13px}.end{justify-content:flex-end;margin-top:14px}
h2{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:18px;font-weight:400;margin:18px 2px 8px}
.room h2{min-height:40px}.room h2 small{flex:1;text-align:right;font-size:12px;color:var(--dim)}.rpw{width:40px;height:40px;min-width:40px;min-height:40px}.rpw.on{background:var(--amber);color:var(--ink);box-shadow:none}
.card>:not(.tools){pointer-events:none}.card .val{visibility:hidden}.tools{position:absolute;top:10px;right:8px;display:flex;z-index:2}
.tools .ib{display:inline-grid;place-items:center;min-width:34px;min-height:40px;padding:0}[data-grip]{touch-action:none;cursor:grab}
.over{outline:2px dashed var(--amber)}.add{border:1px dashed #ffffff66;background:transparent;min-height:112px;border-radius:26px;font-size:13px}
/* hộp thoại */
.shade{position:fixed;inset:0;z-index:6;background:#000a;display:grid;place-items:center;padding:16px}.box{width:min(100%,420px);max-height:85vh;overflow:auto;box-sizing:border-box;padding:18px;border-radius:28px;background:var(--cream);color:var(--ink)}
.box button{background:var(--secondary-background-color)}.box .save{background:var(--amber)}
.box h3{margin:0 0 12px}.f{width:100%;box-sizing:border-box;min-height:44px;font:inherit;padding:0 14px;border-radius:999px;border:1px solid var(--divider-color);background:#fff;color:inherit}
.mi{display:flex;gap:12px;align-items:center;width:100%;text-align:left;margin-top:8px;padding:0 16px}.list{max-height:50vh;overflow:auto}.list button{display:block;width:100%;text-align:left;padding:8px 14px;margin-top:6px;border-radius:18px}
.icons{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px;max-height:40vh;overflow:auto;margin-top:10px}.box .icons button.on{background:var(--amber)}
.pickrow{display:flex;gap:6px;margin-top:8px}.mi2{flex:1;min-width:0;text-align:left;padding:6px 16px;border-radius:18px}
.empty{text-align:center;padding:32px 12px;color:var(--dim)}.note{font-size:13px;opacity:.7;margin:10px 0 0}.center{text-align:center}
/* màn hình chi tiết */
.view{position:fixed;inset:0;z-index:5;overflow:auto;display:flex;flex-direction:column;box-sizing:border-box;padding:0 16px calc(16px + env(safe-area-inset-bottom));background:radial-gradient(ellipse 120% 55% at 50% 30%,#7a4655 0%,#4a2635 58%,#2a1520 100%)}
.view header{display:grid;grid-template-columns:44px 1fr 44px;gap:10px;width:100%;max-width:520px;margin:0 auto;flex:none}
.ttl{min-width:0;text-align:center}.ttl .title{display:block;font-size:18px}.ttl small{display:block;font-size:12px;color:var(--dim)}
.pwr.on{background:var(--amber);color:var(--ink);box-shadow:none}
.panel{flex:1 0 auto;display:flex;flex-direction:column;gap:12px;width:100%;max-width:520px;margin:0 auto}
.stage{flex:1 0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:12px 0;text-align:center}
.stage>strong{font-size:30px;font-weight:300}.stage>span{font-size:13px;color:var(--dim)}
.card-box{padding:16px;border-radius:30px;background:#ffffff10;box-shadow:inset 0 0 0 1px #ffffff1c}
.card-box section+section{margin-top:16px;padding-top:14px;border-top:1px solid #ffffff17}
.ctrl h3{display:flex;justify-content:space-between;margin:0 4px 10px;font-size:13px;font-weight:400;color:var(--dim)}
.dial{position:relative;width:min(68vw,252px,30vh);min-width:190px;aspect-ratio:1;margin-bottom:4px}.dial>svg{width:100%;height:100%;transform:rotate(135deg)}
.dial>svg circle{fill:none;stroke-width:9;stroke-linecap:round;stroke:#ffc93c}.dial>svg .track{stroke:#ffffff1f;stroke-dasharray:75 100}
.core{position:absolute;inset:0;display:grid;place-items:center}
.power{display:grid;place-items:center;width:66%;aspect-ratio:1;border-radius:50%;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.power.on{background:var(--amber);color:var(--ink);box-shadow:0 0 44px #ffc93c70}.power ha-icon{transform:scale(2.6)}
.temp-read{display:flex;flex-direction:column;align-items:center}.temp-read small{font-size:13px;color:var(--dim)}.big{font-size:68px;line-height:1.2;font-weight:200}
.temp-set{display:flex;gap:44px;margin-top:-46px;position:relative}.temp-set button{display:grid;place-items:center;width:60px;height:60px;border-radius:50%;box-shadow:inset 0 0 0 1px var(--edge)}
.window{position:relative;width:200px;height:clamp(220px,38vh,310px);overflow:hidden;border-radius:18px;border:8px solid var(--cream);background:linear-gradient(#8ecbe8,#dff1f8)}
.window input[type=range]{position:absolute;left:50%;top:50%;width:clamp(220px,38vh,310px);height:200px;margin:0;opacity:0;transform:translate(-50%,-50%) rotate(-90deg)}
.window input[type=range]::-webkit-slider-thumb{width:24px;height:200px}
.window i{pointer-events:none;border-bottom:6px solid var(--cream);box-sizing:border-box;position:absolute;left:0;right:0;top:0;background:repeating-linear-gradient(#7a5563 0 14px,#5d3d4b 14px 17px);transition:height .4s}
.art{width:200px;height:200px;object-fit:cover;border-radius:50%;box-shadow:0 0 0 10px #ffffff0f,0 16px 40px #0006;margin-bottom:18px}
.disc{display:grid;place-items:center;background:repeating-radial-gradient(circle,#2a1520 0 3px,#3a2030 3px 6px)}.disc ha-icon{transform:scale(2.6);color:var(--cream)}
.transport{display:flex;align-items:center;justify-content:center;gap:28px}.transport button{display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:var(--glass)}
.transport .main{width:76px;height:76px;background:var(--cream);color:var(--ink)}.transport .main ha-icon{transform:scale(1.5)}
.vol{display:flex;align-items:center;gap:10px}.vol .sel{background:var(--cream);color:var(--ink)}
input[type=range]{--n:0;-webkit-appearance:none;appearance:none;width:100%;height:52px;margin:0;border-radius:999px;background:linear-gradient(90deg,var(--amber) calc(26px + (100% - 52px) * var(--n)),var(--glass) calc(26px + (100% - 52px) * var(--n)));cursor:pointer;touch-action:none}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;box-sizing:border-box;width:52px;height:52px;border:5px solid var(--amber);border-radius:50%;background:var(--cream);box-shadow:0 2px 8px #0007}
input[type=range]::-moz-range-thumb{box-sizing:border-box;width:52px;height:52px;border:5px solid var(--amber);border-radius:50%;background:var(--cream)}
.stage .read strong{display:block;font-size:56px;line-height:1.15;font-weight:200;font-variant-numeric:tabular-nums}.read small{margin-left:4px;font-size:22px;color:var(--dim)}.read>span{font-size:13px;color:var(--dim)}
.read{margin-bottom:12px}
.vs{--w:136px;--h:clamp(220px,40vh,340px);position:relative;width:var(--w);height:var(--h);flex:none}
.vs input[type=range]{position:absolute;left:50%;top:50%;width:var(--h);height:var(--w);margin:0;border-radius:46px;transform:translate(-50%,-50%) rotate(-90deg);background:linear-gradient(90deg,var(--c) calc(22px + (100% - 44px) * var(--n)),#ffffff17 calc(22px + (100% - 44px) * var(--n)));box-shadow:inset 0 0 0 1px #ffffff26,0 18px 40px #0004}
.vs input[type=range]::-webkit-slider-thumb{width:44px;height:var(--w);border:0;border-radius:0;box-shadow:none;background:linear-gradient(90deg,transparent 9px,#2a1b2288 9px 15px,transparent 15px) center/100% 34% no-repeat}
.vs input[type=range]::-moz-range-thumb{width:44px;height:var(--w);border:0;border-radius:0;background:linear-gradient(90deg,transparent 9px,#2a1b2288 9px 15px,transparent 15px) center/100% 34% no-repeat}
.vs i{position:absolute;left:0;right:0;bottom:30px;display:flex;justify-content:center;pointer-events:none;color:#fff;filter:drop-shadow(0 1px 3px #000a)}.vs i ha-icon{transform:scale(1.5)}
.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;margin-bottom:14px;padding:4px;border-radius:999px;background:#2a152080}
.seg button{min-width:0;padding:0 6px;background:transparent;font-size:13px;white-space:nowrap;color:var(--dim)}.seg button.on{background:var(--cream);color:var(--ink);font-weight:600}
input.warm{background:linear-gradient(90deg,#ffb257,#fff4e0,#cfe4ff)}
.acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(64px,1fr));gap:8px}
.act{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-width:0;min-height:68px;padding:8px 2px;border-radius:22px}
.act small{font-size:11px;line-height:1.2;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.act.sel{background:var(--cream);color:var(--ink)}
.swatches{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;justify-items:center}.swatches button{width:44px;height:44px;min-width:44px;min-height:44px;border-radius:50%;box-shadow:inset 0 0 0 3px #ffffff66}.swatches .sel{outline:3px solid #fff;outline-offset:2px}
.chips{display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px}.chips button{padding:0 10px;font-size:13px}.chips .sel{background:var(--cream);color:var(--ink)}
/* biểu đồ */
.energy-panel .headline{padding:14px 0 2px;text-align:center}.headline span{font-size:13px;color:var(--dim)}.headline strong{display:block;font-size:52px;line-height:1.2;font-weight:200}.headline small{margin-left:6px;font-size:18px;color:var(--dim)}
.grow{flex:1 0 260px;display:flex;flex-direction:column;padding:16px 12px 12px}
.plot{flex:1;position:relative;min-height:200px;margin-top:30px}.chart{position:absolute;inset:0;display:flex;gap:2px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0}.stats>div{min-width:0;padding:12px 6px;border-radius:22px;background:#ffffff10;text-align:center}.stats dt{font-size:11px;color:var(--dim)}.stats dd{margin:4px 0 0;font-size:15px;white-space:nowrap}
.chart button{flex:1;min-width:0;min-height:0;height:100%;padding:0;background:transparent;border-radius:3px;display:flex;align-items:flex-end}
.chart i{width:100%;min-height:2px;border-radius:3px 3px 0 0;background:var(--amber);opacity:.45}.chart .on{background:#ffffff17}.chart .on i{opacity:1}
.tip{position:absolute;white-space:nowrap;background:var(--cream);color:var(--ink);font-size:12px;font-weight:600;padding:5px 10px;border-radius:999px;pointer-events:none}
.axis{position:relative;height:14px;margin-top:6px;font-size:10px;color:var(--dim)}.axis span{position:absolute;transform:translateX(-50%)}
/* NLMT: 2 thẻ trên, bộ biến tần ở giữa, 2 thẻ dưới */
.sun-panel{justify-content:center;padding:8px 0}.flow{display:grid;grid-template-columns:1fr 1fr;column-gap:12px}
.node{display:flex;flex-direction:column;min-width:0;padding:14px 12px;border-radius:28px;background:#ffffff12;box-shadow:inset 0 0 0 1px #ffffff1f}
.nh{display:flex;align-items:center;gap:8px}.nh em{font-size:12px;color:var(--dim);opacity:1;min-width:0}
.node i{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:50%;color:var(--ink);font-style:normal}
.node>b{margin-top:10px;font-size:26px;font-weight:300;white-space:nowrap}.node dl{margin:6px 0 0}.node dl:empty{display:none}
.node dl div{display:flex;justify-content:space-between;gap:6px;padding:5px 0;border-top:1px solid #ffffff17;font-size:11px;white-space:nowrap}.node dt{color:var(--dim)}.node dd{margin:0;font-weight:600}
.sun i{background:var(--amber)}.house i{background:var(--cream)}.bat i{background:#8bdc9b}.net i{background:#7cc6e6}
.link{grid-column:1/-1;position:relative;height:104px}.link>svg{width:100%;height:100%;display:block}
.link>svg path{fill:none;stroke:#fff3;stroke-width:3;stroke-linecap:round;vector-effect:non-scaling-stroke}
.link>svg path.live{stroke:#ffffffb0;stroke-width:4;stroke-dasharray:.1 11;animation:flow 1s linear infinite}.link>svg path.back{animation-direction:reverse}
@keyframes flow{to{stroke-dashoffset:-11.1}}@media (prefers-reduced-motion:reduce){.link>svg path.live{animation:none}.window i{transition:none}}
.hub{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:var(--cream);color:var(--ink);box-shadow:0 0 0 8px #ffffff12}.hub ha-icon{transform:scale(1.4)}
.temp{position:absolute;left:50%;top:calc(50% + 34px);transform:translateX(-50%);background:#2a1520;border-radius:999px;padding:1px 10px;font-size:11px;white-space:nowrap}
.toast{position:fixed;left:16px;right:16px;bottom:calc(96px + env(safe-area-inset-bottom));background:var(--cream);color:var(--ink);padding:12px;border-radius:999px;text-align:center;opacity:0;pointer-events:none;z-index:7}.toast.show{opacity:1}`;
customElements.define("screen-hub-home", ScreenHubHome);
