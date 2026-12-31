/* Screen Hub - dashboard điện thoại */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const copy = (o) => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36);
const BAD = ["unavailable", "unknown"];
const ic = (n) => `<ha-icon icon="${esc(n)}"></ha-icon>`;
const DEF = { light: "lightbulb", switch: "power-socket", fan: "fan", lock: "lock", cover: "curtains", climate: "air-conditioner", media_player: "speaker", scene: "palette", script: "play", sensor: "gauge", binary_sensor: "eye", automation: "robot", weather: "weather-partly-cloudy", solar: "solar-power", energy: "meter-electric" };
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
    if (!this.shadowRoot) this._boot(); else if (!this._drag && !this._hold) this._render();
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
    r.addEventListener("pointercancel", () => {
      this._press();
      const g = this._drag;
      if (g?.card) { g.card.style.cssText = ""; g.card.classList.remove("lift"); g.to?.classList.remove("over"); }
      this._drag = null;
    });
    r.addEventListener("touchmove", (e) => { if (this._drag?.card) e.preventDefault(); }, { passive: false });
    r.addEventListener("contextmenu", (e) => { if (this.edit && !e.target.closest("input")) e.preventDefault(); });
    r.addEventListener("input", (e) => {
      if (e.target.matches("[data-q]")) this._list(e.target.value);
      else if (e.target.type === "range") {
        this._fillRange(e.target);
        /* số lớn và hình cửa chạy theo tay ngay khi đang kéo */
        const set = e.target.dataset.set, out = set && r.querySelector(`[data-out="${set}"]`);
        if (out) out.innerHTML = `${+e.target.value}<small>${set === "temp" ? "°C" : "%"}</small>`;
        const view = e.target.closest(".view");
        if (set === "bri") view?.style.setProperty("--lv", e.target.value / 100);
        if (set === "speed") view?.style.setProperty("--spin", `${(2.6 - e.target.value * 0.022).toFixed(2)}s`);
        if (set === "pos") e.target.parentNode.style.setProperty("--closed", 100 - e.target.value);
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
      ${floors.length ? `<div class="bar"><button data-a="renfloor">Đổi tên tầng</button><button data-a="delfloor">Xóa tầng</button><button data-a="addroom">+ Thêm phòng</button><button data-a="amopen">Quản lý đã tạo</button></div>` : ""}` : "";
    const empty = `<p class="empty">Chưa có thiết bị. Mở menu ⋮ để chỉnh sửa hoặc lấy cấu hình từ màn hình HA.</p>`;
    const body = this.err ? `<p class="empty">${esc(this.err)} <button data-a="reload">Thử lại</button></p>`
      : E ? rooms.map((room, ri) => `<div class="room"><h2><span>${esc(room.name)}</span><span>${b("upr", "arrow-up", "Đưa phòng lên", `data-r="${ri}"`)}${b("renroom", "pencil", "Đổi tên phòng", `data-r="${ri}"`)}${b("delroom", "delete", "Xóa phòng", `data-r="${ri}"`)}</span></h2>
          ${this._grids(room, (d, di) => this._card(d, ri, di, b), ri, `<button class="add" data-a="add" data-r="${ri}">+ Thêm thiết bị</button><button class="add" data-a="amadd" data-r="${ri}">+ Tạo cảnh, nút ảo…</button>`)}</div>`).join("")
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
    const all = this._devices(), ids = this._lightIds(all), lit = ids.filter((i) => this._st(i)?.state === "on").length, now = new Date();
    const day = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"][now.getDay()];
    const wx = all.find((d) => d.entity_id.startsWith("weather.")), so = all.find((d) => d.entity_id.startsWith("solar."));
    const st = wx && this._st(wx.entity_id), pv = so ? this._power(so.sensors || {}).pv : null;
    const hasLight = this._controllable(all).length > 0, total = ids.length;
    const part = now.getHours() < 11 ? "sáng" : now.getHours() < 13 ? "trưa" : now.getHours() < 18 ? "chiều" : "tối";
    const hh = String(now.getHours()).padStart(2, "0"), mm = String(now.getMinutes()).padStart(2, "0");
    /* nút cần chạm hai lần: lần đầu đổi nhãn thành "Chạm lại" */
    const quick = (act, key, icon, label, cls) => `<button class="qa${this.armed === key ? " arm" : cls}" data-a="${act}"><span>${ic("mdi:" + icon)}</span><small>${this.armed === key ? "Chạm lại" : label}</small></button>`;
    return `<div class="top-bar"><button class="round" data-a="menu" aria-label="Mở menu">${ic("mdi:menu")}</button><span class="sp"></span>
        ${st && !BAD.includes(st.state) ? `<span class="pill">${ic("mdi:weather-partly-cloudy")}${Math.round(st.attributes.temperature)}°</span>` : ""}
        ${pv != null ? `<span class="pill">${ic("mdi:flash")}${watt(pv)}</span>` : ""}
        <button class="round" data-a="more" aria-label="Tùy chọn">${ic("mdi:cog")}</button></div>
      <p class="date greet">Chào buổi ${part}</p>
      <div class="clock"><p class="time" aria-label="${hh} giờ ${mm} phút">${hh}<i aria-hidden="true"><u></u><u></u></i>${mm}</p><div class="when"><b>${day}</b><span>${now.getDate()} tháng ${now.getMonth() + 1}</span></div></div>
      ${hasLight ? `<div class="lights"><div class="sum${lit ? " lit" : ""}">${total ? `<span>${ic("mdi:lightbulb-on")}</span><div><b>${lit ? `${lit} thiết bị đang bật` : "Đã tắt hết"}</b><em>Tổng cộng ${total} thiết bị</em></div>` : ""}</div>
        ${quick("alloff", "all", "power", "Tắt hết", lit ? " hot" : "")}${quick("allon", "allon", "lightbulb-on", "Bật hết", "")}</div>` : ""}`;
  }
  _lightIds(devs) { return [...new Set(devs.map((d) => d.entity_id).filter((i) => /^(light|switch)\./.test(i)))]; }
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
  /* cảm biến (thẻ thấp) nằm khối riêng phía trên, không xen với thẻ cao nên không bị so le;
     di giữ nguyên là vị trí thật trong phòng để sửa, xóa, kéo thả */
  _grids(room, draw, ri, extra = "") {
    const sens = [], rest = [];
    room.devices.forEach((d, di) => (/^(binary_)?sensor\./.test(d.entity_id) ? sens : rest).push(draw(d, di)));
    const grid = (cls, list, tail = "") => list.length || tail ? `<div class="grid${cls}"${ri != null ? ` data-r="${ri}"` : ""}>${list.join("")}${tail}</div>` : "";
    return grid(" sens", sens) + grid("", rest, extra);
  }
  _room(room, ri) {
    const ids = this._controllable(room.devices), lit = this._onCount(room.devices);
    return `<div class="room"><h2><span>${esc(room.name)}</span><small>${this._roomInfo(room)}</small>
      ${ids.length ? `<button class="round rpw${lit ? " on" : ""}" data-a="roompw" data-i="${ri}" aria-label="${lit ? "Tắt" : "Bật"} tất cả thiết bị ${esc(room.name)}">${ic("mdi:power")}</button>` : ""}</h2>
      ${this._grids(room, (d) => this._tile(d))}</div>`;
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
    const flowing = (v) => v != null && Math.abs(v) >= 1;
    /* phần tải đang dùng không lấy từ lưới */
    const self = load > 0 && grid != null ? Math.round(Math.min(1, Math.max(0, 1 - Math.max(0, -grid) / load)) * 100) : null;
    const line = (d, v, color, back) => `<path d="${d}" class="base"/>${flowing(v) ? `<path d="${d}" class="run${back ? " back" : ""}" style="stroke:${color}"/>` : ""}`;
    const node = (cls, icon, value, label, active, fill = 100) => `<div class="orb ${cls}${active ? " live" : ""}" style="--f:${fill}%"><div>${ic("mdi:" + icon)}<b>${value}</b><em>${label}</em></div></div>`;
    const read = (k) => esc(this._val(sen[k]));
    const today = [["yield_today", "Sản lượng", "#ffc93c"], ["load_today", "Tiêu thụ", "#f4ecd8"], ["grid_import_today", "Lấy từ lưới", "#6fc3ea"], ["grid_export_today", "Đẩy lên lưới", "#b79cf5"], ["battery_charge_today", "Sạc pin", "#8bdc9b"], ["battery_discharge_today", "Xả pin", "#4fd8c6"]]
      .filter(([k]) => sen[k]).map(([k, label, color]) => `<div style="--k:${color}"><dt>${label}</dt><dd>${this._num(sen[k]) == null ? "--" : vi(this._num(sen[k]), 1)}<small>kWh</small></dd></div>`).join("");
    const tech = SOLAR.filter(([k]) => sen[k] && /voltage|current|^pv\d_power|backup|temp/.test(k)).map(([k, , label]) => `<div><dt>${label}</dt><dd>${read(k)}</dd></div>`).join("");
    const panes = [["today", "Hôm nay", today], ["tech", "Thông số", tech]].filter((x) => x[2]);
    const cur = panes.find((x) => x[0] === this.seg?.[this.view]) || panes[0];
    const sheet = !cur ? "" : `<div class="card-box">${panes.length > 1 ? `<div class="seg" role="tablist">${panes.map((x) => `<button role="tab" aria-selected="${x === cur}" class="${x === cur ? "on" : ""}" data-a="seg" data-v="${x[0]}">${x[1]}</button>`).join("")}</div>` : `<h3>${cur[1]}</h3>`}<dl class="${cur[0]}">${cur[2]}</dl></div>`;
    return `<div class="stage">${self == null ? "" : `<p class="self">Đang tự cấp <b>${self}%</b> tải</p>`}
      <div class="orbit"><svg viewBox="0 0 328 388" aria-hidden="true">
        ${line("M164 104V166", pv, "#ffc93c")}${line("M100 194H136", grid, "#6fc3ea", grid > 0)}${line("M192 194H228", load, "#f4ecd8")}${line("M164 222V284", bat, "#8bdc9b", bat < 0)}</svg>
        ${node("sun", "white-balance-sunny", watt(pv), "Mặt trời", flowing(pv))}
        ${node("net", "transmission-tower", grid == null ? "--" : watt(Math.abs(grid)), grid > 0 ? "Đẩy lưới" : grid < 0 ? "Lấy lưới" : "Lưới điện", flowing(grid))}
        <div class="core-inv">${ic("mdi:flash")}${sen.inverter_temp ? `<small>${read("inverter_temp")}</small>` : ""}</div>
        ${node("house", "home", watt(load), "Tải nhà", flowing(load))}
        ${node("bat", "battery", soc != null ? `${vi(soc, 0)}%` : bat == null ? "--" : watt(Math.abs(bat)), bat > 0 ? "Đang sạc" : bat < 0 ? "Đang xả" : "Pin", flowing(bat) || soc != null, soc ?? 100)}
      </div>${soc != null && flowing(bat) ? `<span>Công suất pin ${watt(Math.abs(bat))}</span>` : ""}</div>${sheet}`;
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
  _since(st, on) {
    const min = Math.floor((Date.now() - new Date(st?.last_changed || NaN)) / 60000);
    if (Number.isNaN(min)) return on ? "Đang bật" : "Đã tắt";
    const t = min < 1 ? "vừa xong" : min < 60 ? `${min} phút` : min < 1440 ? `${Math.floor(min / 60)} giờ` : `${Math.floor(min / 1440)} ngày`;
    return `${on ? "Bật" : "Tắt"} ${t}`;
  }
  _accent(dom, info) {
    const { a, s: state, on } = info;
    if (dom === "solar" || dom === "energy") return "#ffc93c";
    if (!on && dom !== "cover") return "#9b7585";
    if (dom === "climate") return { cool: "#6fc3ea", heat: "#fb8a4c", dry: "#4fd8c6", fan_only: "#7ed596" }[state] || "#ffc93c";
    if (dom === "light" && a.rgb_color && String(a.rgb_color) !== "255,255,255") return `rgb(${a.rgb_color})`;
    return { fan: "#4fd8c6", cover: "#7cc6e6", media_player: "#b79cf5" }[dom] || "#ffc93c";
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
    return `<div class="view${cls === "ctrl" ? " v2" : ""}" data-on="${info.on ? 1 : 0}" role="dialog" data-id="${esc(d.entity_id)}" aria-label="${esc(name)}" style="--accent:${this._accent(dom, info)};--lv:${info.level / 100};--spin:${(2.6 - info.level * 0.022).toFixed(2)}s"><header><button class="round" data-a="closeview" aria-label="Quay lại">${ic("mdi:chevron-left")}</button>
      <div class="ttl"><span class="title">${esc(name)}</span><small>${[esc(room?.name || ""), ["light", "fan", "climate", "switch"].includes(dom) && !info.lost ? this._since(this._st(d.entity_id), info.on) : ""].filter(Boolean).join(" · ")}</small></div>${power}</header>
      <div class="panel ${cls}">${body || `<p class="note center">Chưa chọn cảm biến. Mở Chỉnh sửa rồi bấm nút bút chì trên thẻ.</p>`}</div></div>`;
  }
  _roomInfo(room) {
    return ["t", "h", "p"].map((k) => this._st(room.hs?.[k])).filter((s) => s && !BAD.includes(s.state))
      .map((s) => esc(`${s.state} ${s.attributes.unit_of_measurement || ""}`)).join("&ensp;");
  }
  /* "curtain" (rèm) hay "roller" (cửa cuốn): người dùng chọn; chưa chọn thì đoán theo device_class như màn hình */
  _coverKind(d) {
    if (d.cover_style) return d.cover_style === "roller" ? "roller" : "curtain";
    return ["curtain", "blind", "shade", "awning"].includes(this._st(d.entity_id)?.attributes.device_class) ? "curtain" : "roller";
  }
  _styleDrop(d) {
    const list = [["curtain_both", "Rèm 2 bên"], ["curtain_left", "Rèm 1 bên (đặt bên trái)"], ["curtain_right", "Rèm 1 bên (đặt bên phải)"]];
    const cur = list.find((x) => x[0] === d.cover_style) || list[0];
    const item = ([k, label]) => `<i class="mini ${k.slice(8)}"></i><span>${label}</span>`;
    return `<div class="styles"${this._coverKind(d) === "curtain" ? "" : " hidden"}><p class="note">Kiểu rèm</p>
      <button class="drop" data-a="sdrop" data-v="${cur[0]}" aria-haspopup="listbox" aria-expanded="false">${item(cur)}${ic("mdi:chevron-down")}</button>
      <div class="menu" role="listbox" hidden>${list.map((x) => `<button role="option" aria-selected="${x === cur}" data-a="cstyle" data-v="${x[0]}">${item(x)}</button>`).join("")}</div></div>`;
  }
  _info(d) {
    const id = d.entity_id, dom = id.split(".")[0], st = this._st(id), a = st?.attributes || {}, s = st?.state;
    const run = ["scene", "script", "button", "input_button"].includes(dom);
    const lost = !["solar", "energy", "clock"].includes(dom) && (!st || (BAD.includes(s) && !run));
    const on = !lost && (dom === "lock" ? s === "unlocked" : dom === "cover" ? s !== "closed" : dom === "climate" ? s !== "off" : dom === "media_player" ? s === "playing" || s === "on" : s === "on");
    const level = !on ? 0 : dom === "light" && a.brightness ? Math.round(a.brightness / 2.55) : dom === "fan" && a.percentage != null ? Math.round(a.percentage) : 100;
    let icon = d.icon || a.icon || "mdi:" + (DEF[dom] || "toggle-switch");
    if (dom === "cover" && !d.icon) icon = this._coverKind(d) === "curtain" ? (on ? "mdi:curtains" : "mdi:curtains-closed") : (on ? "mdi:window-shutter-open" : "mdi:window-shutter");
    return { id, dom, st, a, s, run, lost, on, level, name: d.name || a.friendly_name || id, icon };
  }
  /* thẻ tự động hóa: cùng cỡ thẻ thường, công tắc cho phép chạy */
  _autoTile(d, edit) {
    const { id, lost, on, name, icon } = this._info(d);
    const inner = `<div class="arow"><button class="ico" role="switch" aria-checked="${on}" aria-label="Bật hoặc tạm dừng ${esc(name)}" data-a="aen"${lost ? " disabled" : ""}>${ic(icon)}</button></div>
      <div class="tx"><b>${esc(name)}</b><em>${lost ? "Mất kết nối" : on ? "Đang hoạt động" : "Đã tạm dừng"}</em></div>`;
    const cls = `auto${on ? " live" : ""}${lost ? " na" : ""}`;
    return edit
      ? `<div class="tile card ${cls}" data-r="${edit.ri}" data-d="${edit.di}">${inner}${edit.tools}</div>`
      : `<div class="tile ${cls}" data-id="${esc(id)}">${inner}</div>`;
  }
  _tile(d, edit) {
    const { id, dom, a, s, run, lost, on, level, name, icon } = this._info(d);
    if (dom === "clock" && !edit) return "";
    if (dom === "automation") return this._autoTile(d, edit);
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
    /* thẻ cảm biến: thẻ thấp một hàng, icon trần, tên nhỏ trên giá trị lớn */
    const sen = dom === "sensor" || dom === "binary_sensor";
    const inner = sen ? `${ico}<div class="tx"><b>${esc(name)}</b><em>${esc(sub)}</em></div>`
      : `${dim ? `<i class="fill" style="width:${level}%"></i>` : ""}<div class="top">${ico}<span class="val">${esc(val)}</span></div><div class="tx"><b>${esc(name)}</b><em>${esc(sub)}</em></div>`;
    const cls = `${sen ? "sen " : ""}${act ? "tap" : ""}${on ? " on" : ""}${lost ? " na" : ""}${this.armed === id ? " arm" : ""}`;
    return edit
      ? `<div class="tile card ${cls}" data-r="${edit.ri}" data-d="${edit.di}">${inner}${edit.tools}</div>`
      : `<div class="tile ${cls}" data-id="${esc(id)}" ${act ? `role="button" tabindex="0" data-a="${act}"` : ""}${dim ? ' data-dim="1"' : ""}>${inner}</div>`;
  }
  /* màn hình điều khiển đầy đủ: khung "sân khấu" tối mô phỏng thiết bị + các ô điều khiển sáng */
  _control(d) {
    const { id, dom, a, s, lost, on, level, icon } = this._info(d);
    if (lost) return `<div class="hero"><p class="h-mid">Thiết bị mất kết nối</p></div>`;
    const act = (n, i, label, sel, v = "") => `<button class="act${sel ? " sel" : ""}" data-a="${n}" data-v="${esc(v)}" aria-pressed="${!!sel}">${ic("mdi:" + i)}<small>${esc(label)}</small></button>`;
    const acts = (list) => (list ? `<div class="acts">${list}</div>` : "");
    const box = (html, title = "", right = "") => (html ? `<section class="box2">${title ? `<h3>${title}<span>${right}</span></h3>` : ""}${html}</section>` : "");
    const range = (set, value, min, max, label, cls = "") => `<input class="${cls}" type="range" data-set="${set}" min="${min}" max="${max}" value="${value}" style="--n:${(value - min) / (max - min)}" aria-label="${label}">`;
    const read = (big, sub, set = "") => `<div class="h-read"><strong${set ? ` data-out="${set}"` : ""}>${big}</strong><span>${sub}</span></div>`;
    const levels = (cur) => `<div class="levels">${[25, 50, 75, 100].map((v) => `<button class="${on && Math.abs(cur - v) < 3 ? "sel" : ""}" data-a="level" data-v="${v}">${v}%</button>`).join("")}</div>`;
    const tabs = (list) => {
      const shown = list.filter((t) => t[2]);
      if (!shown.length) return "";
      const cur = shown.find((t) => t[0] === this.seg?.[id]) || shown[0];
      return `<section class="box2">${shown.length > 1 ? `<div class="seg" role="tablist">${shown.map((t) => `<button role="tab" aria-selected="${t === cur}" class="${t === cur ? "on" : ""}" data-a="seg" data-v="${t[0]}">${t[1]}</button>`).join("")}</div>` : `<h3>${shown[0][1]}</h3>`}${cur[2]}</section>`;
    };
    const orb = `<button class="orb2${on ? " on" : ""}" data-a="quick" aria-label="Bật hoặc tắt">${ic(icon)}</button>`;

    if (dom === "light") {
      const modes = a.supported_color_modes || [], k = a.color_temp_kelvin, now = String(a.rgb_color || "");
      const dimmable = modes.some((m) => m !== "onoff"), color = modes.some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m));
      const lamp = `<div class="lamp" aria-hidden="true"><u></u><b></b><i></i></div>`;
      return `<div class="hero h-light${on ? " on" : ""}">${lamp}${read(on ? (dimmable ? `${level}<small>%</small>` : "Bật") : "Tắt", dimmable ? "Độ sáng" : "Đèn", dimmable ? "bri" : "")}</div>`
        + (dimmable ? box(range("bri", Math.max(1, on ? level : 1), 1, 100, "Độ sáng") + levels(level), "Độ sáng") : `<div class="h-mid">${orb}</div>`)
        + tabs([
          ["color", "Màu sắc", color ? `<div class="swatches">${["255,255,255", "255,180,90", "255,60,60", "255,140,0", "255,220,0", "60,220,90", "0,210,220", "50,110,255", "150,80,255", "255,70,180"]
            .map((c) => `<button class="${on && c === now ? "sel" : ""}" style="background:rgb(${c})" data-a="color" data-v="${c}" aria-label="Màu ${c}"></button>`).join("")}</div>` : ""],
          ["white", "Nhiệt độ màu", modes.includes("color_temp") ? range("kelvin", k || 4000, a.min_color_temp_kelvin || 2700, a.max_color_temp_kelvin || 6500, "Nhiệt độ màu", "warm") + `<div class="ends"><span>Ấm</span><b>${on && k ? k + " K" : ""}</b><span>Lạnh</span></div>` : ""],
          ["effect", "Hiệu ứng", (a.effect_list || []).length ? `<div class="chips">${a.effect_list.map((x) => `<button class="${x === a.effect ? "sel" : ""}" data-a="effect" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""],
        ]);
    }
    if (dom === "fan") {
      const PRESET = { auto: "fan-auto", sleep: "power-sleep", nature: "leaf", natural: "leaf", smart: "brain" };
      const speed = a.percentage != null || a.percentage_step;
      const blade = `<path d="M100 96C78 82 70 38 100 26C134 30 130 78 108 98Z"/>`;
      const art = `<svg class="fanart" viewBox="0 0 200 200" aria-hidden="true"><circle class="cage" cx="100" cy="100" r="96"/><circle class="cage" cx="100" cy="100" r="84"/><g class="blades">${[0, 120, 240].map((r) => `<g transform="rotate(${r} 100 100)">${blade}</g>`).join("")}</g><circle class="hub" cx="100" cy="100" r="17"/></svg>`;
      return `<div class="hero h-fan${on ? " on" : ""}${a.oscillating ? " osc" : ""}">${art}${read(on ? (speed ? `${level}<small>%</small>` : "Bật") : "Tắt", speed ? "Tốc độ" : "Quạt", speed ? "speed" : "")}</div>`
        + (speed ? box(range("speed", on ? level : 0, 0, 100, "Tốc độ") + levels(level), "Tốc độ gió") : `<div class="h-mid">${orb}</div>`)
        + tabs([["mode", "Chế độ", acts((a.preset_modes || []).map((m) => act("preset", PRESET[m.toLowerCase()] || "fan", m, m === a.preset_mode, m)).join("")
          + (a.oscillating != null ? act("osc", "arrow-oscillating", "Quay", a.oscillating) : "")
          + (a.direction ? act("dir", a.direction === "reverse" ? "rotate-left" : "rotate-right", "Đổi chiều", a.direction === "reverse") : ""))]]);
    }
    if (dom === "climate") {
      const HVAC = { off: "power", cool: "snowflake", heat: "fire", dry: "water-percent", fan_only: "fan", auto: "autorenew", heat_cool: "sun-snowflake-variant" };
      const t = a.temperature, lo = a.min_temp ?? 16, hi = a.max_temp ?? 30;
      const pos = (v) => Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100));
      const cur = a.current_temperature;
      return `<div class="hero h-ac${on ? " on" : ""}"><div class="ac" aria-hidden="true"><i></i></div><div class="wind" aria-hidden="true"><i></i><i></i><i></i></div>
          ${read(t != null ? `${t}<small>°C</small>` : "--", `${esc(MODE[s] || s)}${cur != null ? `, trong phòng ${cur}°` : ""}`, "temp")}</div>`
        + box(`<div class="stepper"><button data-a="tdown" aria-label="Giảm nhiệt độ">${ic("mdi:minus")}</button>
            <div class="ruler">${t != null ? `<input type="range" data-set="temp" min="${lo}" max="${hi}" step="${a.target_temp_step || 1}" value="${t}" style="--n:${pos(t) / 100}" aria-label="Nhiệt độ đặt">` : ""}<div class="ends"><span>${lo}°</span><span>${hi}°</span></div></div>
            <button data-a="tup" aria-label="Tăng nhiệt độ">${ic("mdi:plus")}</button></div>`, "Nhiệt độ đặt")
        + tabs([
          ["mode", "Chế độ", acts((a.hvac_modes || []).map((m) => act("mode", HVAC[m] || "air-conditioner", MODE[m] || m, m === s, m)).join(""))],
          ["fan", "Tốc độ gió", acts((a.fan_modes || []).map((m) => act("fanmode", "fan", m, m === a.fan_mode, m)).join(""))],
          ["swing", "Đảo gió", acts((a.swing_modes || []).map((m) => act("swing", "arrow-oscillating", m, m === a.swing_mode, m)).join(""))],
        ]);
    }
    if (dom === "cover") {
      const p = a.current_position, closed = p != null ? 100 - p : on ? 0 : 100, move = (a.supported_features || 0) & 4;
      const curtain = this._coverKind(d) === "curtain", style = d.cover_style;
      const side = style === "curtain_left" ? "left" : style === "curtain_right" ? "right" : "both";
      const inp = move ? `<input type="range" data-set="pos" min="0" max="100" value="${p ?? 0}" aria-label="Vị trí">` : "";
      const art = curtain
        ? `<div class="curtain ${side}" style="--closed:${closed}">${side !== "right" ? "<b></b>" : ""}${side !== "left" ? "<b></b>" : ""}${inp}</div>`
        : `<div class="window" style="--closed:${closed}"><i></i>${inp}</div>`;
      const hint = !move ? "" : !curtain ? "Kéo lên hoặc xuống trên hình" : side === "left" ? "Kéo sang trái để mở" : side === "right" ? "Kéo sang phải để mở" : "Kéo ngang trên hình";
      return `<div class="hero h-cover">${read(p != null ? `${p}<small>%</small>` : on ? "Mở" : "Đóng", s === "opening" ? "Đang mở…" : s === "closing" ? "Đang đóng…" : "Độ mở", "pos")}${art}<p>${hint}</p></div>`
        + (move ? box(`<div class="levels">${[25, 50, 75].map((v) => `<button class="${p === v ? "sel" : ""}" data-a="cpos" data-v="${v}">Mở ${v}%</button>`).join("")}</div>`, "Vị trí nhanh") : "")
        + box(acts(act("copen", curtain ? "arrow-expand-horizontal" : "arrow-up", "Mở") + act("cstop", "stop", "Dừng") + act("cclose", curtain ? "arrow-collapse-horizontal" : "arrow-down", "Đóng")));
    }
    const vol = a.volume_level != null ? Math.round(a.volume_level * 100) : null;
    const disc = `<div class="deck"><div class="vinyl${on ? " spin" : ""}">${a.entity_picture ? `<img src="${esc(a.entity_picture)}" alt="">` : `<em>${ic(icon)}</em>`}</div><i class="needle"></i></div>`;
    return `<div class="hero h-media${on ? " on" : ""}">${disc}<div class="eq" aria-hidden="true">${"<i></i>".repeat(13)}</div><div class="track2"><strong>${esc(a.media_title || (on ? "Đang phát" : "Sẵn sàng"))}</strong><span>${esc(a.media_artist || "")}</span></div></div>`
      + box(`<div class="transport"><button data-a="prev" aria-label="Bài trước">${ic("mdi:skip-previous")}</button><button class="main" data-a="play" aria-label="${on ? "Tạm dừng" : "Phát"}">${ic(on ? "mdi:pause" : "mdi:play")}</button><button data-a="next" aria-label="Bài sau">${ic("mdi:skip-next")}</button></div>`)
      + (vol != null ? box(`<div class="vol"><button class="round${a.is_volume_muted ? " sel" : ""}" data-a="mute" aria-label="Tắt tiếng">${ic(a.is_volume_muted ? "mdi:volume-off" : "mdi:volume-high")}</button>${range("vol", vol, 0, 100, "Âm lượng")}</div>`, "Âm lượng", a.is_volume_muted ? "Đã tắt tiếng" : vol + "%") : "");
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
    if (act === "aen") return this._call("automation", st.state === "on" ? "turn_off" : "turn_on", d);
    if (act === "level") return dom === "fan" ? this._call("fan", "set_percentage", { ...d, percentage: +el.dataset.v }) : this._call("light", "turn_on", { ...d, brightness_pct: +el.dataset.v });
    if (act === "tap" || act === "quick") {
      if (dom === "lock") { if (st.state !== "locked") this._call("lock", "lock", d); else if (this._arm(id)) this._call("lock", "unlock", d); return; }
      if (dom === "scene" || dom === "script") { this._call(dom, "turn_on", d); return; }
      if (dom.endsWith("button")) { this._call(dom, "press", d); return; }
      return this._call("homeassistant", "toggle", d);
    }
    if (act === "cpos") return this._call("cover", "set_cover_position", { ...d, position: +v });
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
    else if (el.dataset.set === "temp") this._call("climate", "set_temperature", { entity_id, temperature: +el.value });
    else if (el.dataset.set === "speed") this._call("fan", "set_percentage", { entity_id, percentage: +el.value });
    else this._call("media_player", "volume_set", { entity_id, volume_level: el.value / 100 });
  }
  /* kéo ngang trên ô đèn / quạt để chỉnh mức */
  _down(e) {
    this._swiped = false;
    const c = this.edit && !e.target.closest(".tools") && e.target.closest(".card");
    if (c) {
      this._press();
      const { clientX: x, clientY: y, pointerId } = e;
      const lift = () => {
        this._hold = null;
        if (!c.isConnected) return;
        try { c.setPointerCapture(pointerId); } catch {}
        const top = c.getBoundingClientRect().top;
        c.classList.add("lift");
        navigator.vibrate?.(30);
        this._drag = { card: c, x, y, top, ty: 0 };
      };
      /* chạm vào nút nắm thì kéo ngay; chỗ khác trên thẻ vẫn là nhấn giữ */
      if (e.target.closest(".grip")) { e.preventDefault(); lift(); }
      else this._hold = { x, y, t: setTimeout(lift, 350) };
      return;
    }
    if (e.target.matches("input[type=range]")) { this._drag = { range: true }; return; }
    const el = e.target.closest("[data-dim]");
    if (el) this._drag = { el, x: e.clientX };
  }
  _press() { clearTimeout(this._hold?.t); this._hold = null; }
  _move(e) {
    /* ngón tay di chuyển trước khi đủ lâu nghĩa là đang cuộn trang */
    if (this._hold && Math.hypot(e.clientX - this._hold.x, e.clientY - this._hold.y) > 10) this._press();
    const g = this._drag;
    if (g?.card) {
      /* bù phần trang đã cuộn để thẻ luôn nằm dưới ngón tay */
      g.card.style.transform = "none";
      g.ty = e.clientY - g.y + g.top - g.card.getBoundingClientRect().top;
      g.card.style.cssText = `transform:translate(${e.clientX - g.x}px,${g.ty}px);z-index:6;pointer-events:none;opacity:.85;transition:none`;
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
    this._press();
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
  disconnectedCallback() { clearInterval(this._tick); this._tick = null; removeEventListener("scroll", this._onScroll, true); this._press(); }
  connectedCallback() {
    /* cuộn qua đồng hồ lớn thì thanh trên cùng ghim lại */
    this._onScroll ||= () => {
      const r = this.shadowRoot, bar = r?.querySelector(".top-bar"), clock = r?.querySelector(".clock");
      if (!bar || !clock) return;
      const edge = bar.getBoundingClientRect().bottom;
      this.toggleAttribute("scrolled", r.querySelector(".date").getBoundingClientRect().top < edge - 1);
      this.toggleAttribute("stuck", clock.getBoundingClientRect().bottom <= edge + 8);
    };
    addEventListener("scroll", this._onScroll, { capture: true, passive: true });
    this._key ||= (e) => { if ((e.key === "Enter" || e.key === " ") && e.composedPath()[0].matches?.(".tap")) { e.preventDefault(); e.composedPath()[0].click(); } };
    this.addEventListener("keydown", this._key);
    this._tick ||= setInterval(() => { if (this.shadowRoot && this._h && !this._drag && !this._hold) this._render(); }, 10000);
    if (this.shadowRoot) this._load();
  }
}
Object.assign(ScreenHubHome.prototype, {
  _card(d, ri, di, b) {
    const tools = `<div class="tools">${b("dev", "pencil", "Sửa")}${b("del", "close", "Xóa")}</div>`;
    return this._tile(d, { ri, di, tools: `${tools}<span class="grip" title="Kéo để sắp xếp">${ic("mdi:drag")}</span>` });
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
    /* cảm biến đã gán cho mục khác của inverter này thì không hiện lại */
    const used = new Set(energy ? [] : Object.entries(this.cfg.sensors).filter(([role]) => role !== this.role).map(([, id]) => id));
    const found = Object.values(this._h.states)
      .filter((s) => !used.has(s.entity_id))
      .filter((s) => (energy ? /^sensor\./ : /^(sensor|number|input_number)\./).test(s.entity_id))
      .filter((s) => !energy || s.attributes.device_class === "energy" || ["Wh", "kWh", "MWh", "GWh"].includes(s.attributes.unit_of_measurement))
      .filter((s) => toks.every((t) => fold(`${s.entity_id} ${s.attributes.friendly_name}`).includes(t))).slice(0, 60);
    this.shadowRoot.querySelector(".list").innerHTML = found
      .map((s) => `<button data-a="sensor" data-e="${esc(s.entity_id)}"><b>${esc(s.attributes.friendly_name || s.entity_id)}</b><em>${esc(s.entity_id)} · ${esc(this._val(s.entity_id))}</em></button>`).join("")
      || `<p class="note">Không có cảm biến phù hợp</p>`;
  },
  _list(q = "") {
    if (this.role) return this._sensorList(q);
    if (this.grp?.on) return this._groupList(q);
    q = q.toLowerCase();
    const ok = /^(light|switch|fan|input_boolean|automation|lock|cover|climate|media_player|scene|script|button|input_button|sensor|binary_sensor|weather)\./;
    const used = new Set(this._floors.flatMap((f) => f.rooms.flatMap((r) => r.devices.map((d) => d.entity_id))));
    this.shadowRoot.querySelector(".list").innerHTML = Object.values(this._h.states)
      .filter((s) => ok.test(s.entity_id) && !used.has(s.entity_id) && `${s.entity_id} ${s.attributes.friendly_name}`.toLowerCase().includes(q)).slice(0, 60)
      .map((s) => `<button data-a="pick" data-e="${esc(s.entity_id)}"><b>${esc(s.attributes.friendly_name || s.entity_id)}</b><em>${esc(s.entity_id)}</em></button>`).join("") || `<p class="note">${q ? "Không tìm thấy, hoặc thiết bị đã được thêm" : "Tất cả thiết bị đã được thêm"}</p>`;
  },
  _editor(el) {
    const a = el.dataset.a, rooms = this._floors[this.floor]?.rooms || [];
    const card = el.closest(".card"), ri = +(card || el).dataset.r, room = rooms[ri];
    const done = () => { this._last = ""; this._render(); };
    const acts = {
      more: () => this._open(`${this._h.user?.is_admin ? `<button class="mi" data-a="edit">${ic("mdi:pencil")} Chỉnh sửa</button><button class="mi" data-a="import">${ic("mdi:monitor-arrow-down")} Lấy cấu hình từ màn hình HA</button>` : ""}${this._defRow()}`),
      defdash: () => this._toggleDefault(el),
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
      add: () => { this.role = null; this.target = room; this.grp = { on: false, open: null, sel: new Set() }; this._open(`<h3>Thêm thiết bị</h3><div class="seg grp-seg"><button class="on" data-a="grpmode" data-v="0">Đơn lẻ</button><button data-a="grpmode" data-v="1">Theo thiết bị</button></div><div class="bar"><button data-a="newsolar">+ Inverter (NLMT)</button><button data-a="newenergy">+ Biểu đồ ĐNTT</button></div><input class="f" data-q placeholder="Tìm theo tên hoặc entity"><div class="list"></div><div class="bar end"><button data-a="x">Đóng</button></div>`); this._list(); },
      pick: () => { this.target.devices.push({ entity_id: el.dataset.e }); el.remove(); done(); },
      del: () => { room.devices.splice(+card.dataset.d, 1); done(); },
      dev: async () => {
        const d = room.devices[+card.dataset.d];
        if (/^(solar|energy)\./.test(d.entity_id)) return this._config(d);
        this.icons ||= await this._h.callWS({ type: "screen_hub/icons" });
        this.pick = d.icon || "";
        const list = this.icons.icons || this.icons;
        this.kind = null;
        const cover = d.entity_id.startsWith("cover.");
        const kinds = cover ? `<p class="note">Loại thiết bị</p><div class="kinds">${[["curtain", "curtains", "Rèm"], ["roller", "window-shutter", "Cửa cuốn"]]
          .map(([k, i, label]) => `<button class="${this._coverKind(d) === k ? "on" : ""}" data-a="ckind" data-v="${k}">${ic("mdi:" + i)}${label}</button>`).join("")}</div>
          ${this._styleDrop(d)}` : "";
        this._ask(cover ? "Tên, loại, icon" : "Đổi tên, icon", `${kinds}<input class="f" maxlength="24" placeholder="Tên mặc định" value="${esc(d.name)}"><div class="icons">${list.map((i) => `<button class="${i.name === this.pick ? "on" : ""}" data-a="icon" data-v="${i.name}" aria-label="${i.name}">${ic(i.name)}</button>`).join("")}</div>`,
          () => {
            d.name = this.shadowRoot.querySelector(".f").value.trim(); d.icon = this.pick;
            if (this.kind) d.cover_style = this.kind;
          });
      },
      ckind: () => {
        el.parentNode.querySelector(".on")?.classList.remove("on"); el.classList.add("on");
        const styles = this.shadowRoot.querySelector(".styles");
        styles.hidden = el.dataset.v !== "curtain";
        this.kind = styles.hidden ? "roller" : styles.querySelector(".drop").dataset.v;
      },
      sdrop: () => { const menu = el.nextElementSibling; menu.hidden = !menu.hidden; el.setAttribute("aria-expanded", !menu.hidden); },
      cstyle: () => {
        this.kind = el.dataset.v;
        const menu = el.parentNode, drop = menu.previousElementSibling;
        for (const o of menu.children) o.setAttribute("aria-selected", o === el);
        drop.dataset.v = el.dataset.v; drop.setAttribute("aria-expanded", "false"); menu.hidden = true;
        drop.querySelector(".mini").className = el.querySelector(".mini").className;
        drop.querySelector("span").textContent = el.querySelector("span").textContent;
      },
      icon: () => { this.pick = el.dataset.v; el.parentNode.querySelector(".on")?.classList.remove("on"); el.classList.add("on"); },
    };
    if (!acts[a]) return false;
    acts[a](); return true;
  },
  _addVirtual(dev) { this.target.devices.push(dev); this._last = ""; this._render(); this._config(dev); },
  _drop(g) {
    g.card.style.cssText = "";
    g.card.classList.remove("lift");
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
      this.layout = r.layout; this.edit = false;
    } catch (e) { this._toast("Lỗi: " + (e.message || e.code)); }
    this._last = ""; this._render();
  },
});
let CSS = `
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
/* thẻ tự động hóa */
.arow{display:flex;align-items:center;justify-content:space-between;gap:8px}
.auto .tx b{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.auto.live .ico{background:var(--amber);color:var(--ink)}.auto:not(.live) .tx{opacity:.6}
.sw{position:relative;flex:none;width:60px;height:44px;padding:0;background:transparent}
.sw::before{content:"";position:absolute;left:3px;right:3px;top:7px;height:30px;border-radius:999px;background:#ffffff26;box-shadow:inset 0 0 0 1px var(--edge)}
.sw i{position:absolute;left:7px;top:11px;width:22px;height:22px;border-radius:50%;background:var(--cream);transition:left .2s}
.sw.on::before{background:var(--amber);box-shadow:none}.sw.on i{left:31px;background:#fff}
.card.auto .sw{display:none}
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
.tools .ib{display:inline-grid;place-items:center;min-width:34px;min-height:40px;padding:0}.card{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:grab}.card.lift{transform:scale(1.05);box-shadow:0 14px 30px #0008}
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
.view{position:fixed;inset:0;z-index:5;overflow:auto;display:flex;flex-direction:column;box-sizing:border-box;padding:0 16px calc(16px + env(safe-area-inset-bottom));background:linear-gradient(#3a2030,#1a0e15)}
.view{background:radial-gradient(circle at 50% 38%,color-mix(in srgb,var(--accent) 34%,transparent) 0,transparent 58%),linear-gradient(#3a2030,#1a0e15)}
/* bảng điều khiển gắn sát đáy */
.panel>.card-box:last-child{margin:0 -16px calc(-16px - env(safe-area-inset-bottom));padding:20px 20px calc(22px + env(safe-area-inset-bottom));border-radius:36px 36px 0 0;background:#ffffff12;box-shadow:inset 0 1px 0 #ffffff2e,0 -12px 36px #0003}
.view header{display:grid;grid-template-columns:44px 1fr 44px;gap:10px;width:100%;max-width:520px;margin:0 auto;flex:none}
.ttl{min-width:0;text-align:center}.ttl .title{display:block;font-size:18px}.ttl small{display:block;font-size:12px;color:var(--dim)}
.pwr.on{background:var(--accent);color:var(--ink);box-shadow:none}
.panel{flex:1 0 auto;display:flex;flex-direction:column;gap:12px;width:100%;max-width:520px;margin:0 auto}
.stage{flex:1 0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:12px 0;text-align:center}
.stage>strong{font-size:30px;font-weight:300}.stage>span{font-size:13px;color:var(--dim)}
.card-box{padding:16px;border-radius:30px;background:#ffffff10;box-shadow:inset 0 0 0 1px #ffffff1c}
.card-box section+section{margin-top:16px;padding-top:14px;border-top:1px solid #ffffff17}
.ctrl h3{display:flex;justify-content:space-between;margin:0 4px 10px;font-size:13px;font-weight:400;color:var(--dim)}
.dial{position:relative;width:min(68vw,252px,30vh);min-width:190px;aspect-ratio:1;margin-bottom:4px}.dial>svg{width:100%;height:100%;transform:rotate(135deg)}
.dial>svg{overflow:visible}.dial>svg circle{fill:none;stroke-width:10;stroke-linecap:round}.dial>svg .track{stroke:#ffffff1c;stroke-dasharray:75 100}
.dial>svg .arc{stroke:var(--accent);filter:drop-shadow(0 0 6px var(--accent))}.dial>svg .knob{fill:#fff;stroke:var(--accent);stroke-width:4}
.dial>svg .ticks{stroke:#ffffff45;stroke-width:6;stroke-linecap:butt;stroke-dasharray:1 8.69;stroke-dashoffset:.5;clip-path:polygon(0 0,100% 0,100% 50%,50% 50%,50% 100%,0 100%)}
.core{position:absolute;inset:0;display:grid;place-items:center}
.power{display:grid;place-items:center;width:66%;aspect-ratio:1;border-radius:50%;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.power.on{background:var(--accent);color:var(--ink);box-shadow:0 0 52px var(--accent)}.power ha-icon{transform:scale(2.6)}
.temp-read{display:flex;flex-direction:column;align-items:center}.temp-read small{font-size:13px;color:var(--dim)}.big{font-size:68px;line-height:1.2;font-weight:200}
.temp-set{display:flex;gap:44px;margin-top:-46px;position:relative}.temp-set button{display:grid;place-items:center;width:60px;height:60px;border-radius:50%;box-shadow:inset 0 0 0 1px var(--edge)}
.window{position:relative;width:200px;height:clamp(220px,38vh,310px);overflow:hidden;border-radius:18px;border:8px solid var(--cream);background:linear-gradient(#8ecbe8,#dff1f8)}
.window input[type=range]{position:absolute;left:50%;top:50%;width:clamp(220px,38vh,310px);height:200px;margin:0;opacity:0;transform:translate(-50%,-50%) rotate(-90deg)}
.window input[type=range]::-webkit-slider-thumb{width:24px;height:200px}
.window i{height:calc(var(--closed) * 1%);pointer-events:none;border-bottom:6px solid var(--cream);box-sizing:border-box;position:absolute;left:0;right:0;top:0;background:repeating-linear-gradient(#7a5563 0 14px,#5d3d4b 14px 17px);transition:height .4s}
.art{width:200px;height:200px;object-fit:cover;border-radius:50%;box-shadow:0 0 0 10px #ffffff0f,0 16px 40px #0006;margin-bottom:18px}
.disc{display:grid;place-items:center;background:repeating-radial-gradient(circle,#2a1520 0 3px,#3a2030 3px 6px)}.disc ha-icon{transform:scale(2.6);color:var(--cream)}
.transport{display:flex;align-items:center;justify-content:center;gap:28px}.transport button{display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:var(--glass)}
.transport .main{width:76px;height:76px;background:var(--cream);color:var(--ink)}.transport .main ha-icon{transform:scale(1.5)}
.vol input{--amber:var(--accent)}.vol{display:flex;align-items:center;gap:10px}.vol .sel{background:var(--cream);color:var(--ink)}
input[type=range]{--n:0;-webkit-appearance:none;appearance:none;width:100%;height:52px;margin:0;border-radius:999px;background:linear-gradient(90deg,var(--amber) calc(26px + (100% - 52px) * var(--n)),var(--glass) calc(26px + (100% - 52px) * var(--n)));cursor:pointer;touch-action:none}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;box-sizing:border-box;width:52px;height:52px;border:5px solid var(--amber);border-radius:50%;background:var(--cream);box-shadow:0 2px 8px #0007}
input[type=range]::-moz-range-thumb{box-sizing:border-box;width:52px;height:52px;border:5px solid var(--amber);border-radius:50%;background:var(--cream)}
.stage .read strong{display:block;font-size:56px;line-height:1.15;font-weight:200;font-variant-numeric:tabular-nums}.read small{margin-left:4px;font-size:22px;color:var(--dim)}.read>span{font-size:13px;color:var(--dim)}
.read{margin-bottom:12px}
.vs{--w:148px;--h:clamp(200px,37vh,340px);position:relative;width:var(--w);height:var(--h);flex:none}
.vs input[type=range]{position:absolute;left:50%;top:50%;width:var(--h);height:var(--w);margin:0;border-radius:46px;transform:translate(-50%,-50%) rotate(-90deg);background:linear-gradient(90deg,var(--c) calc(22px + (100% - 44px) * var(--n)),#ffffff17 calc(22px + (100% - 44px) * var(--n)));box-shadow:inset 0 0 0 1px #ffffff2e,0 22px 54px #0006}
.vs input[type=range]::-webkit-slider-thumb{width:44px;height:var(--w);border:0;border-radius:0;box-shadow:none;background:linear-gradient(90deg,transparent 9px,#2a1b2288 9px 15px,transparent 15px) center/100% 34% no-repeat}
.vs input[type=range]::-moz-range-thumb{width:44px;height:var(--w);border:0;border-radius:0;background:linear-gradient(90deg,transparent 9px,#2a1b2288 9px 15px,transparent 15px) center/100% 34% no-repeat}
.vs i{position:absolute;left:0;right:0;bottom:30px;display:flex;justify-content:center;pointer-events:none;color:#fff;filter:drop-shadow(0 1px 3px #000a)}.vs i ha-icon{transform:scale(1.5)}
.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;margin-bottom:14px;padding:4px;border-radius:999px;background:#2a152080}
.seg button{min-width:0;padding:0 6px;background:transparent;font-size:13px;white-space:nowrap;color:var(--dim)}.seg button.on{background:var(--cream);color:var(--ink);font-weight:600}
.levels{display:flex;gap:8px;margin-top:16px}.levels button{min-width:58px;padding:0 6px;font-size:13px;box-shadow:inset 0 0 0 1px var(--edge)}.levels .sel{background:var(--cream);color:var(--ink);font-weight:600;box-shadow:none}
.stage .art{width:min(62vw,250px,34vh);height:min(62vw,250px,34vh);box-shadow:0 0 0 12px #ffffff0d,0 0 70px color-mix(in srgb,var(--accent) 55%,transparent)}
/* rèm vải: thanh treo phía trên, hai tấm (hoặc một tấm) thu về mép khi mở */
.curtain{position:relative;width:min(100%,300px);height:clamp(220px,36vh,300px);flex:none;border-radius:8px 8px 18px 18px;background:linear-gradient(#8ecbe8,#dff1f8);box-shadow:0 22px 50px #0005}
.curtain::before{content:"";position:absolute;left:-10px;right:-10px;top:-8px;height:12px;border-radius:999px;background:var(--cream);z-index:1}
.curtain b{position:absolute;top:0;bottom:0;border-radius:0 0 16px 16px;pointer-events:none;transition:width .3s;background:repeating-linear-gradient(90deg,#8d5f70 0,#b07e8f 9px,#6f4555 20px,#8d5f70 26px)}
.curtain.both b{width:calc(9% + var(--closed) * .41%)}.curtain.left b,.curtain.right b{width:calc(14% + var(--closed) * .86%)}
.curtain b:first-of-type{left:0}.curtain.both b:last-of-type,.curtain.right b{left:auto;right:0}
.curtain input[type=range]{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0}.curtain input[type=range]::-webkit-slider-thumb{width:24px;height:200px}
.curtain.left input{direction:rtl}
/* chọn loại trong hộp chỉnh sửa */
.styles{position:relative;margin:0 0 12px}.styles p{margin:0 0 4px}
.drop,.menu button{display:flex;align-items:center;gap:12px;width:100%;min-height:48px;padding:6px 14px;text-align:left}.drop span,.menu span{flex:1}
.drop{border-radius:16px;box-shadow:inset 0 0 0 1px var(--divider-color)}
.menu{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:2;padding:4px;border-radius:16px;background:#fff;box-shadow:0 8px 24px #0003}.menu[hidden],.styles[hidden]{display:none}
.menu button{border-radius:12px;background:transparent}.menu button[aria-selected=true]{background:var(--ink);color:var(--cream)}
/* hình thu nhỏ của từng kiểu rèm */
.mini{flex:none;width:34px;height:24px;border-radius:4px;border-top:3px solid currentColor;background:linear-gradient(90deg,#b07e8f 30%,#8ecbe8 30% 70%,#b07e8f 70%)}
.mini.left{background:linear-gradient(90deg,#b07e8f 55%,#8ecbe8 55%)}.mini.right{background:linear-gradient(90deg,#8ecbe8 45%,#b07e8f 45%)}
.kinds{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 12px}.kinds button{display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:inset 0 0 0 1px var(--divider-color)}.kinds button.on{background:var(--ink);color:var(--cream)}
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
/* NLMT: sơ đồ dòng năng lượng quanh biến tần */
.sun-panel .stage{padding:4px 0 8px}
.self{margin:0 0 6px;padding:6px 16px;border-radius:999px;background:#ffffff14;font-size:13px;color:var(--dim)}.self b{display:inline;font-size:15px;color:var(--amber)}
.orbit{position:relative;width:min(100%,340px,42vh);min-width:290px;aspect-ratio:328/388;flex:none}
.orbit>svg{position:absolute;inset:0;width:100%;height:100%}.orbit>svg path{fill:none;stroke-linecap:round}
.orbit>svg .base{stroke:#ffffff24;stroke-width:3}.orbit>svg .run{stroke-width:6;stroke-dasharray:.1 12;animation:flow 1s linear infinite}.orbit>svg .run.back{animation-direction:reverse}
@keyframes flow{to{stroke-dashoffset:-12.1}}@media (prefers-reduced-motion:reduce){.orbit>svg .run{animation:none}.window i{transition:none}}
.orb{position:absolute;width:31.7%;aspect-ratio:1;box-sizing:border-box;padding:4px;border-radius:50%;background:#ffffff24}
.orb.live{background:conic-gradient(var(--o) var(--f),#ffffff24 0);box-shadow:0 0 34px -6px var(--o)}
.orb>div{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;width:100%;height:100%;border-radius:50%;background:#321b27}
.orb ha-icon{color:var(--o)}.orb b{font-size:17px;white-space:nowrap}.orb em{font-size:11px;white-space:nowrap}
.sun{--o:#ffc93c;left:34.15%;top:1%}.net{--o:#6fc3ea;left:0;top:37.3%}.house{--o:#f4ecd8;right:0;top:37.3%}.bat{--o:#8bdc9b;left:34.15%;bottom:1%}
.core-inv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:17%;aspect-ratio:1;border-radius:18px;background:var(--cream);color:var(--ink)}
.core-inv small{position:absolute;left:50%;top:calc(100% + 5px);transform:translateX(-50%);padding:2px 7px;border-radius:999px;background:#2a1520;font-size:11px;color:var(--dim);white-space:nowrap}
.sun-panel dl{display:grid;gap:8px;margin:0}
.sun-panel dl div{min-width:0}.sun-panel dt{font-size:11px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sun-panel dd{margin:2px 0 0;font-size:18px;white-space:nowrap}.sun-panel dd small{margin-left:3px;font-size:11px;color:var(--dim)}
.sun-panel .today{grid-template-columns:repeat(3,1fr)}.today div{padding:10px 10px 10px 12px;border-radius:18px;background:#ffffff10;box-shadow:inset 3px 0 0 var(--k)}
.sun-panel .tech{grid-template-columns:1fr 1fr;column-gap:16px}.sun-panel .tech div{display:flex;justify-content:space-between;align-items:baseline;gap:6px;padding-bottom:6px;border-bottom:1px solid #ffffff17}.sun-panel .tech dd{font-size:13px;font-weight:600}
.toast{position:fixed;left:16px;right:16px;top:calc(12px + env(safe-area-inset-top));background:var(--cream);color:var(--ink);padding:12px;border-radius:999px;text-align:center;opacity:0;pointer-events:none;z-index:7}.toast.show{opacity:1}
/* ===== giao diện điều khiển: cùng tông mận, kính mờ, kem và vàng với trang chính ===== */
.view.v2{color:#fff;padding-left:16px;padding-right:16px;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--accent) calc(var(--lv) * 24%),transparent),transparent 55%),radial-gradient(ellipse 120% 60% at 50% 34%,#7a4655 0%,#4a2635 58%,#2a1520 100%)}
.v2 .round{background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.v2 .pwr.on{background:var(--amber);color:var(--ink);box-shadow:none}
.v2 .ttl .title{font-weight:400;font-size:19px}
.v2 .panel{gap:10px}
.hero{position:relative;flex:1 0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:8px 0;text-align:center}
.h-read strong{display:block;font-size:72px;line-height:1;font-weight:200;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.h-read small{font-size:24px;font-weight:300;margin-left:3px;color:var(--dim)}.h-read span{display:block;margin-top:4px;font-size:14px;color:var(--dim)}
.box2{padding:16px;border-radius:26px;background:var(--glass);box-shadow:inset 0 0 0 1px #ffffff1f}
.v2 .box2 h3{display:flex;justify-content:space-between;margin:0 4px 12px;font-size:14px;font-weight:600}.v2 .box2 h3 span{font-weight:400;color:var(--dim)}
.v2 .box2 button{box-shadow:inset 0 0 0 1px #ffffff1f}
.v2 .box2 .sel{background:var(--cream);color:var(--ink);box-shadow:none;font-weight:600}
.v2 .box2 input[type=range]{height:52px;border-radius:999px;background:linear-gradient(90deg,var(--accent) calc(26px + (100% - 52px) * var(--n)),#ffffff17 0)}
.v2 .box2 input[type=range]::-webkit-slider-thumb{width:52px;height:52px;border:6px solid var(--accent);border-radius:50%;background:var(--cream)}
.v2 .box2 input[type=range]::-moz-range-thumb{width:52px;height:52px;border:6px solid var(--accent);border-radius:50%;background:var(--cream)}
.v2 .box2 input.warm{background:linear-gradient(90deg,#ffb257,#fff4e0,#cfe4ff)}
.v2 .box2 input.warm::-webkit-slider-thumb{border-color:#fff}.v2 .box2 input.warm::-moz-range-thumb{border-color:#fff}
.v2 .levels{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}.v2 .levels button{font-size:13px}
.v2 .seg{background:#2a152080}
.v2 .box2 .seg button{background:transparent;box-shadow:none;color:var(--dim)}.v2 .box2 .seg button.on{background:var(--cream);color:var(--ink);font-weight:600}
.v2 .box2 .swatches button{border-radius:50%;box-shadow:inset 0 0 0 3px #ffffff66}.v2 .box2 .swatches .sel{outline:3px solid #fff;outline-offset:2px}
.v2 .box2 .act{border-radius:22px;min-height:72px}
.ends{display:flex;justify-content:space-between;margin-top:8px;font-size:12px;color:var(--dim)}.ends b{font-size:13px;color:#fff}
.h-mid{margin:auto;text-align:center;padding:14px}.orb2{width:88px;height:88px}.v2 .orb2.on{background:var(--accent);color:var(--ink)}
/* đèn thả trần */
.lamp{position:relative;width:260px;height:clamp(150px,24vh,210px)}.lamp u{position:absolute;left:50%;margin-left:-1px;top:0;width:2px;height:34px;background:var(--cream);opacity:.5}
.lamp b{position:absolute;left:calc(50% - 60px);top:30px;width:120px;height:58px;border-radius:70px 70px 10px 10px;background:linear-gradient(#fbf5e6,#d9c8ab)}
.lamp b::after{content:"";position:absolute;left:36px;right:36px;bottom:-14px;height:14px;border-radius:0 0 30px 30px;background:#ffffff40}
.on .lamp b::after{background:var(--accent);box-shadow:0 0 30px 10px var(--accent)}
.lamp i{position:absolute;left:0;right:0;top:96px;bottom:0;opacity:0;clip-path:polygon(36% 0,64% 0,100% 100%,0 100%);background:linear-gradient(var(--accent),transparent)}
.on .lamp i{opacity:calc(.15 + var(--lv) * .5)}
/* quạt */
.fanart{width:min(64vw,240px,29vh);min-width:170px;overflow:visible}.fanart .cage{fill:#ffffff0d;stroke:#ffffff30;stroke-width:1.5}.fanart .blades{fill:var(--cream);opacity:.45;transform-origin:100px 100px}.fanart .hub{fill:var(--cream);stroke:#4a2635;stroke-width:6}
.h-fan.on .blades{fill:var(--accent);opacity:1;animation:turn var(--spin) linear infinite}@keyframes turn{to{transform:rotate(360deg)}}
/* máy lạnh */
.ac{position:relative;flex:none;width:min(78%,290px);height:76px;border-radius:18px 18px 34px 34px;background:linear-gradient(#fbf5e6,#d9c8ab);box-shadow:0 18px 40px #0005}
.ac::after{content:"";position:absolute;left:22px;right:22px;bottom:13px;height:7px;border-radius:8px;background:#4a2635}.ac i{position:absolute;right:22px;top:18px;width:8px;height:8px;border-radius:50%;background:#b39c8a}.on .ac i{background:var(--accent);box-shadow:0 0 10px var(--accent)}
.wind{display:flex;gap:46px;height:42px;opacity:0;margin-top:-4px}.on .wind{opacity:1}.wind i{width:4px;height:30px;border-radius:4px;background:linear-gradient(var(--accent),transparent);animation:blow 1.8s ease-in-out infinite}.wind i:nth-child(2){animation-delay:.3s;height:40px}.wind i:nth-child(3){animation-delay:.6s}
@keyframes blow{0%,100%{opacity:.25;transform:translateY(0)}50%{opacity:1;transform:translateY(8px)}}
.stepper{display:flex;align-items:center;gap:14px}.v2 .stepper button{display:grid;place-items:center;width:56px;height:56px;flex:none}
.ruler{position:relative;flex:1;height:46px}.ruler::before{content:"";position:absolute;left:0;right:0;top:6px;height:18px;background:repeating-linear-gradient(90deg,#ffffff55 0 2px,transparent 2px 9px)}
.ruler i{position:absolute;top:0;width:6px;height:30px;margin-left:-3px;border-radius:4px;background:var(--accent);box-shadow:0 0 12px var(--accent)}.ruler .ends{position:absolute;left:0;right:0;bottom:0;margin:0}
/* rèm, cửa cuốn */
.h-cover .h-read{order:-1}.h-cover p{margin:0;font-size:12px;color:var(--dim)}
.h-cover .window,.h-cover .curtain{height:clamp(220px,36vh,310px);width:min(100%,300px)}
/* đĩa than */
.deck{position:relative}.vinyl{display:grid;place-items:center;width:min(58vw,230px,28vh);min-width:170px;aspect-ratio:1;border-radius:50%;background:repeating-radial-gradient(circle,#1a0e15 0 3px,#35202b 3px 5px);box-shadow:0 0 0 10px #ffffff12,0 24px 50px #0006}
.vinyl img,.vinyl em{width:42%;aspect-ratio:1;border-radius:50%;object-fit:cover}.vinyl em{display:grid;place-items:center;background:var(--cream);color:var(--ink)}.vinyl.spin{animation:turn 6s linear infinite}
.needle{position:absolute;right:-16px;top:-6px;width:6px;height:56%;border-radius:4px;background:var(--cream);box-shadow:0 2px 8px #0006;transform-origin:50% 0;transform:rotate(-4deg);transition:transform .4s}.on .needle{transform:rotate(28deg)}
.track2{margin-top:6px}.track2 strong{display:block;font-size:24px;font-weight:400;line-height:1.3}.track2 span{font-size:14px;color:var(--dim)}
.v2 .transport{gap:28px}.v2 .box2 .transport button{width:56px;height:56px;border-radius:50%}.v2 .box2 .transport .main{width:72px;height:72px;background:var(--cream);color:var(--ink)}
.v2 .vol input{flex:1;min-width:0}
.v2 .box2 .levels:first-child,.v2 .box2 h3+.levels{margin-top:0}
.v2 .box2 .ruler input[type=range]{position:absolute;left:0;right:0;top:0;height:30px;background:none}
.v2 .box2 .ruler input::-webkit-slider-thumb{width:8px;height:30px;border:0;border-radius:4px;background:var(--accent);box-shadow:0 0 12px var(--accent)}
.v2 .box2 .ruler input::-moz-range-thumb{width:8px;height:30px;border:0;border-radius:4px;background:var(--accent)}
.h-fan.on.osc .fanart{animation:sway 4s ease-in-out infinite alternate}@keyframes sway{from{transform:perspective(600px) rotateY(-32deg)}to{transform:perspective(600px) rotateY(32deg)}}
.eq{display:flex;align-items:flex-end;gap:5px;height:28px}.eq i{width:4px;height:5px;border-radius:4px;background:var(--accent)}.on .eq i{animation:eq .9s ease-in-out infinite alternate}@keyframes eq{to{height:28px}}
.eq i:nth-child(1){animation-delay:-0.37s}.eq i:nth-child(2){animation-delay:-0.74s}.eq i:nth-child(3){animation-delay:-0.21s}.eq i:nth-child(4){animation-delay:-0.58s}.eq i:nth-child(5){animation-delay:-0.05s}.eq i:nth-child(6){animation-delay:-0.42s}.eq i:nth-child(7){animation-delay:-0.79s}.eq i:nth-child(8){animation-delay:-0.26s}.eq i:nth-child(9){animation-delay:-0.63s}.eq i:nth-child(10){animation-delay:-0.1s}.eq i:nth-child(11){animation-delay:-0.47s}.eq i:nth-child(12){animation-delay:-0.84s}.eq i:nth-child(13){animation-delay:-0.31s}
.v2 .levels:has([data-a=cpos]){grid-template-columns:repeat(3,1fr)}
.v2 button:active{transform:scale(.95)}
@media (prefers-reduced-motion:reduce){.h-fan.on.osc .fanart,.on .eq i,.h-fan.on .blades,.wind i,.vinyl.spin{animation:none}}
`;
/* ===== Cảnh và tự động hóa: tạo, chạy, bật/tạm dừng, xóa ===== */
const AM_ICONS = ["home-import-outline", "home-export-outline", "movie-open", "sleep", "party-popper", "lightbulb-group"];
const AM_KINDS = { scene: ["Cảnh", "party-popper", "Đổi nhiều thiết bị một chạm"], auto: ["Tự động hóa", "robot", "Tự chạy theo giờ, thiết bị, cảm biến"], input_button: ["Nút nhấn ảo", "gesture-tap-button", "Nhấn để kích hoạt tự động hóa"], input_boolean: ["Công tắc ảo", "toggle-switch", "Giữ trạng thái bật hoặc tắt"] };
const AM_HELPER_ICONS = ["gesture-tap-button", "toggle-switch", "power-plug", "lightbulb", "bell", "water-pump"];
const amHelper = (k) => k === "input_button" || k === "input_boolean";
const AM_DAYS = [["mon", "T2"], ["tue", "T3"], ["wed", "T4"], ["thu", "T5"], ["fri", "T6"], ["sat", "T7"], ["sun", "CN"]];
const AM_TARGET = ["light", "switch", "input_boolean", "fan", "cover", "climate", "media_player"];
const amDom = (id) => id.split(".")[0];
const base_ = { _render: ScreenHubHome.prototype._render, _click: ScreenHubHome.prototype._click, _change: ScreenHubHome.prototype._change, _detail: ScreenHubHome.prototype._detail };
Object.assign(ScreenHubHome.prototype, {
  _amAll(dom) { return Object.keys(this._h.states).filter((i) => i.startsWith(dom + ".")); },
  _amName(id) { return this._devices().find((d) => d.entity_id === id)?.name || this._st(id)?.attributes.friendly_name || id; },
  _detail() { return this.am ? this._amView() : this.view ? base_._detail.call(this) : ""; },
  _render() {
    /* khung chi tiết chỉ được vẽ khi this.view có giá trị */
    const fake = this.am && !this.view;
    if (fake) this.view = "am";
    const bar = () => this.shadowRoot.querySelector(".am-rooms"), x = bar()?.scrollLeft;
    const page = this.am ? (this.am.form?.pick ? "pick" : this.am.form ? "form" : "list") : "";
    base_._render.call(this);
    if (bar() && x != null) bar().scrollLeft = x;
    if (page !== this._amPage) {
      const view = this.shadowRoot.querySelector(".view.am");
      if (view) view.scrollTop = page === "form" ? this._amTop || 0 : 0;
      this._amPage = page;
    }
    const search = this.shadowRoot.querySelector(".am-q");
    if (search && search.value !== this.am.form.q) search.value = this.am.form.q;
    this._amFilter();
    if (fake) this.view = null;
    const f = this.am?.form, el = this.shadowRoot.querySelector(".am-name");
    if (f && el && el.value !== f.name) el.value = f.name;
  },
  _amView() {
    const am = this.am, f = am.form, admin = this._h.user?.is_admin;
    const title = f?.pick ? "Chọn thiết bị" : f ? (f.editId ? "Sửa " + AM_KINDS[f.kind][0].toLowerCase() : AM_KINDS[f.kind][0] + " mới") : "Cảnh, tự động hóa, nút ảo";
    return `<div class="view v2 am" role="dialog" aria-label="${title}" style="--accent:var(--amber);--lv:0"><header><button class="round" data-a="amback" aria-label="Quay lại">${ic("mdi:chevron-left")}</button><div class="ttl"><span class="title">${title}</span></div><span></span></header>
      <div class="panel">${f ? this._amForm(f) : this._amList(am.tab, admin)}</div></div>`;
  },
  _amList(tab, admin) {
    const scene = tab === "scene", virt = tab === "virt";
    const list = virt ? [...this._amAll("input_button"), ...this._amAll("input_boolean")] : this._amAll(scene ? "scene" : "automation");
    const rows = list.map((id) => {
      const st = this._st(id), on = st.state === "on", cfg = virt || st.attributes.id;
      return `<div class="am-item"><span class="ico">${ic(st.attributes.icon || (scene ? "mdi:party-popper" : "mdi:robot"))}</span><b>${esc(this._amName(id))}</b>
        ${scene || virt ? "" : `<button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="Bật hoặc tạm dừng" data-a="amtoggle" data-v="${esc(id)}"><i></i></button>`}
        ${virt ? "" : `<button class="round" data-a="amrun" data-v="${esc(id)}" aria-label="Chạy ngay">${ic("mdi:play")}</button>`}
        ${admin && cfg && !virt ? `<button class="round" data-a="amedit" data-v="${esc(id)}" aria-label="Sửa">${ic("mdi:pencil")}</button>` : ""}
        ${admin && cfg ? `<button class="round${this.armed === id ? " sel" : ""}" data-a="amdel" data-v="${esc(id)}" aria-label="${this.armed === id ? "Chạm lần nữa để xóa" : "Xóa"}">${ic(this.armed === id ? "mdi:check" : "mdi:delete")}</button>` : ""}</div>`;
    }).join("");
    return `<div class="seg">${[["scene", "Cảnh"], ["auto", "Tự động hóa"], ["virt", "Nút ảo"]].map(([k, l]) => `<button class="${k === tab ? "on" : ""}" data-a="amtab" data-v="${k}">${l}</button>`).join("")}</div>
      <div class="am-list">${rows || `<p class="empty">Chưa có mục nào. Tạo mới bằng nút "+ Tạo cảnh, nút ảo…" trong một phòng.</p>`}</div>`;
  },
  _amPicker(f) {
    const ok = (i) => AM_TARGET.includes(amDom(i)) && this._st(i);
    const rooms = this._floors.flatMap((fl, a) => fl.rooms.map((r, b) => ({ key: `${a}.${b}`, name: r.name, ids: r.devices.map((d) => d.entity_id).filter(ok) }))).filter((r) => r.ids.length);
    if (f.kind === "auto" && this._amAll("scene").length) rooms.push({ key: "scene", name: "Cảnh", ids: this._amAll("scene") });
    const all = [...new Set(rooms.flatMap((r) => r.ids))];
    const cur = rooms.find((r) => r.key === f.room);
    const ids = cur ? [...new Set(cur.ids)] : all;
    const tab = (key, name) => `<button class="${(cur?.key || "") === key ? "sel" : ""}" data-a="amroom" data-v="${key}">${esc(name)}</button>`;
    const every = ids.every((i) => f.items[i]);
    return `<input class="am-in am-q" data-k="q" type="search" placeholder="Tìm thiết bị" aria-label="Tìm thiết bị">
      <div class="am-rooms">${tab("", "Tất cả")}${rooms.map((r) => tab(r.key, r.name)).join("")}</div>
      <button class="am-every" data-a="amevery" data-v="${esc(ids.join(","))}">${every ? "Bỏ chọn" : "Chọn"} cả ${ids.length} mục</button>
      <div class="am-grid">${ids.map((i) => `<button class="${f.items[i] ? "sel" : ""}" aria-pressed="${!!f.items[i]}" data-a="ampick" data-v="${esc(i)}">${ic(this._st(i).attributes.icon || "mdi:" + (DEF[amDom(i)] || "toggle-switch"))}<span>${esc(this._amName(i))}</span></button>`).join("")}</div>
      <button class="am-save" data-a="ampdone">Xong · đã chọn ${Object.keys(f.items).length}</button>`;
  },
  _amFilter() {
    const q = (this.am?.form?.q || "").trim().toLowerCase();
    this.shadowRoot.querySelectorAll(".am-grid button").forEach((b) => { b.hidden = !!q && !b.textContent.toLowerCase().includes(q); });
  },
  _amForm(f) {
    if (f.pick) return this._amPicker(f);
    const chip = (a, v, label, sel) => `<button class="${sel ? "sel" : ""}" aria-pressed="${sel}" data-a="${a}" data-v="${esc(v)}">${label}</button>`;
    const box = (title, html) => `<section class="box2"><h3>${title}</h3>${html}</section>`;
    const icons = (list) => `<div class="am-icons">${list.map((i) => chip("amicon", "mdi:" + i, ic("mdi:" + i), f.icon === "mdi:" + i)).join("")}</div>`;
    if (amHelper(f.kind)) return box("Tên", `<input class="am-in am-name" data-k="name" maxlength="40" placeholder="${f.kind === "input_button" ? "Ví dụ: Gọi cả nhà ăn cơm" : "Ví dụ: Chế độ vắng nhà"}" aria-label="Tên">${icons(AM_HELPER_ICONS)}`)
      + `<p class="note center">${AM_KINDS[f.kind][2]}</p><button class="am-save" data-a="amsave">Tạo ${AM_KINDS[f.kind][0].toLowerCase()}</button>`;
    const select = (k, ids, value) => `<select class="am-in" data-k="${k}" aria-label="Chọn thiết bị"><option value="">Chọn thiết bị…</option>${ids.map((i) => `<option value="${esc(i)}"${i === value ? " selected" : ""}>${esc(this._amName(i))}</option>`).join("")}</select>`;
    let when = "";
    if (f.kind === "auto") {
      let body;
      if (f.when === "time") body = `<input class="am-in" type="time" data-k="at" value="${f.at}" aria-label="Giờ chạy"><div class="am-days">${AM_DAYS.map(([k, l]) => chip("amday", k, l, f.days.includes(k))).join("")}</div>`;
      else if (f.when === "state") {
        const ids = [...AM_TARGET.filter((d) => d !== "climate" && d !== "media_player"), "binary_sensor", "lock", "input_button"].flatMap((d) => this._amAll(d));
        const [yes, no] = f.src.startsWith("cover.") ? [["open", "Mở ra"], ["closed", "Đóng lại"]] : f.src.startsWith("lock.") ? [["unlocked", "Mở khóa"], ["locked", "Khóa lại"]] : [["on", "Bật lên"], ["off", "Tắt đi"]];
        body = select("src", ids, f.src) + (f.src.startsWith("input_button.") ? `<p class="note">Chạy mỗi khi nút được nhấn.</p>` : `<div class="chips">${chip("amto", "0", yes[1], f.to === 0)}${chip("amto", "1", no[1], f.to === 1)}</div>`);
      } else body = select("sensor", this._amAll("sensor").filter((i) => Number.isFinite(+this._st(i).state)), f.sensor)
        + `<div class="chips">${chip("amcmp", "above", "Cao hơn", f.cmp === "above")}${chip("amcmp", "below", "Thấp hơn", f.cmp === "below")}</div><input class="am-in" type="number" inputmode="decimal" data-k="num" value="${f.num}" placeholder="Ngưỡng" aria-label="Ngưỡng">`;
      when = box("Khi nào chạy", `<div class="seg">${[["time", "Theo giờ"], ["state", "Thiết bị"], ["sensor", "Cảm biến"]].map(([k, l]) => `<button class="${f.when === k ? "on" : ""}" data-a="amwhen" data-v="${k}">${l}</button>`).join("")}</div>${body}`);
    }
    const devices = Object.entries(f.items).map(([id, x]) => {
      const dom = amDom(id), fixed = dom === "scene" || !AM_TARGET.includes(dom) || !this._st(id), sl = fixed ? null : this._amLevel(id);
      const [yes, no] = dom === "cover" ? ["Mở", "Đóng"] : dom === "media_player" ? ["Phát", "Dừng"] : ["Bật", "Tắt"];
      return `<div class="am-dev"><div class="am-line"><span>${esc(this._amName(id))}</span>
        ${fixed ? "" : `<button class="am-state${x.on ? " sel" : ""}" data-a="amon" data-v="${esc(id)}|${x.on ? 0 : 1}" aria-label="Đổi trạng thái">${x.on ? yes : no}</button>`}
        <button class="am-del" data-a="ampick" data-v="${esc(id)}" aria-label="Bỏ thiết bị">${ic("mdi:close")}</button></div>
        ${sl && x.on ? `<div class="am-lv"><input type="range" data-id2="${esc(id)}" min="${sl.min}" max="${sl.max}" value="${x.level ?? sl.def ?? sl.max}" style="--n:${((x.level ?? sl.def ?? sl.max) - sl.min) / (sl.max - sl.min)}" aria-label="${sl.label}"><b data-lv="${esc(id)}">${x.level == null ? "--" : x.level + sl.unit}</b></div>` : ""}</div>`;
    }).join("") + `<button class="am-more" data-a="ampopen">${ic("mdi:plus")}Chọn thiết bị</button>`;
    return box("Tên", `<input class="am-in am-name" data-k="name" maxlength="40" placeholder="${f.kind === "scene" ? "Ví dụ: Xem phim" : "Ví dụ: Bật đèn cổng buổi tối"}" aria-label="Tên">`
        + (f.kind === "scene" ? `<div class="am-icons">${AM_ICONS.map((i) => chip("amicon", "mdi:" + i, ic("mdi:" + i), f.icon === "mdi:" + i)).join("")}</div>` : ""))
      + when + box(f.kind === "scene" ? "Thiết bị trong cảnh" : "Thì làm gì", devices)
      + `<button class="am-save" data-a="amsave">${f.kind === "scene" ? "Lưu cảnh" : "Lưu tự động hóa"}</button>`;
  },
  _amLevel(id) {
    const dom = amDom(id), a = this._st(id).attributes;
    if (dom === "light" && (a.supported_color_modes || []).some((m) => m !== "onoff")) return { label: "Độ sáng", unit: "%", min: 1, max: 100, def: 80 };
    if (dom === "fan" && a.percentage != null) return { label: "Tốc độ", unit: "%", min: 1, max: 100, def: 60 };
    if (dom === "cover" && (a.supported_features || 0) & 4) return { label: "Độ mở", unit: "%", min: 1, max: 100, def: 100 };
    if (dom === "climate") return { label: "Nhiệt độ", unit: "°C", min: a.min_temp ?? 16, max: a.max_temp ?? 30, def: 26 };
    return null;
  },
  _amCool(id) { const m = this._st(id).attributes.hvac_modes || []; return m.includes("cool") ? "cool" : m.find((x) => x !== "off"); },
  _amSceneState(id, x) {
    /* mục không đụng tới giữ nguyên bản gốc (màu đèn, hiệu ứng…) */
    if (x.raw !== undefined && !x.dirty) return x.raw;
    const old = typeof x.raw === "object" && x.on ? x.raw : {};
    return { ...old, ...this._amNewState(id, x) };
  },
  _amNewState(id, x) {
    const dom = amDom(id), lv = this._amLevel(id) ? x.level : null;
    if (dom === "cover") return { state: x.on ? "open" : "closed", ...(lv != null ? { current_position: x.on ? lv : 0 } : {}) };
    if (dom === "climate") return x.on ? { state: x.mode || this._amCool(id), ...(lv != null ? { temperature: lv } : {}) } : { state: "off" };
    if (dom === "media_player") return { state: x.on ? "playing" : "paused" };
    return { state: x.on ? "on" : "off", ...(x.on && lv != null ? (dom === "light" ? { brightness: Math.round(lv * 2.55) } : { percentage: lv }) : {}) };
  },
  _amActions(id, x) {
    const dom = amDom(id), lv = this._amLevel(id) ? x.level : null;
    const act = (action, data) => ({ action, target: { entity_id: id }, ...(data ? { data } : {}) });
    if (dom === "scene") return [act("scene.turn_on")];
    if (dom === "cover") return [x.on ? (lv != null ? act("cover.set_cover_position", { position: lv }) : act("cover.open_cover")) : act("cover.close_cover")];
    if (dom === "climate") return x.on ? [act("climate.set_hvac_mode", { hvac_mode: x.mode || this._amCool(id) }), ...(lv != null ? [act("climate.set_temperature", { temperature: lv })] : [])] : [act("climate.set_hvac_mode", { hvac_mode: "off" })];
    if (dom === "media_player") return [act(x.on ? "media_player.media_play" : "media_player.media_pause")];
    if (x.on && lv != null) return [act(dom === "light" ? "light.turn_on" : "fan.set_percentage", dom === "light" ? { brightness_pct: lv } : { percentage: lv })];
    return [act(`${dom}.turn_${x.on ? "on" : "off"}`)];
  },
  async _amSave() {
    const f = this.am.form, name = f.name.trim(), items = Object.entries(f.items);
    if (!name) return this._toast("Hãy đặt tên");
    if (!amHelper(f.kind) && !items.length) return this._toast("Hãy chọn ít nhất một thiết bị");
    let cfg;
    if (amHelper(f.kind)) cfg = { name, icon: f.icon };
    else if (f.kind === "scene") cfg = { ...f.orig, name, icon: f.icon, entities: Object.fromEntries(items.map(([id, x]) => [id, this._amSceneState(id, x)])) };
    else {
      let trigger, conditions = [];
      if (f.when === "time") {
        if (!f.at) return this._toast("Hãy chọn giờ");
        if (!f.days.length) return this._toast("Hãy chọn ít nhất một ngày");
        trigger = { trigger: "time", at: f.at + ":00" };
        if (f.days.length < 7) conditions = [{ condition: "time", weekday: f.days }];
      } else if (f.when === "state") {
        if (!f.src) return this._toast("Hãy chọn thiết bị kích hoạt");
        const pair = f.src.startsWith("cover.") ? ["open", "closed"] : f.src.startsWith("lock.") ? ["unlocked", "locked"] : ["on", "off"];
        trigger = { trigger: "state", entity_id: f.src, ...(f.src.startsWith("input_button.") ? {} : { to: pair[f.to] }) };
      } else {
        if (!f.sensor || f.num === "") return this._toast("Hãy chọn cảm biến và nhập ngưỡng");
        trigger = { trigger: "numeric_state", entity_id: f.sensor, [f.cmp]: +f.num };
      }
      const { trigger: _a, condition: _b, action: _c, ...keep } = f.orig || {};
      cfg = { description: "", mode: "single", ...keep, alias: name, triggers: [trigger], conditions, actions: items.flatMap(([id, x]) => this._amActions(id, x)) };
    }
    if (this._amBusy) return;
    this._amBusy = true;
    const at = this.am.at;
    try {
      const key = f.editId || String(Date.now()), dom = f.kind === "auto" ? "automation" : f.kind;
      let find;
      if (amHelper(f.kind)) {
        const made = await this._h.callWS({ type: `${dom}/create`, ...cfg });
        find = () => (this._st(`${dom}.${made.id}`) ? `${dom}.${made.id}` : null);
      } else {
        await this._h.callApi("POST", `config/${dom}/config/${key}`, cfg);
        find = () => this._amAll(dom).find((i) => this._st(i).attributes.id === key);
      }
      if (f.editId) { this.am = { tab: this.am.tab, form: null }; this._render(); return; }
      /* chờ Home Assistant đăng ký thực thể mới */
      let id = find();
      for (let n = 0; !id && n < 25; n++) { await new Promise((r) => setTimeout(r, 200)); id = find(); }
      this.am = null;
      if (id) { this._floors[at.f].rooms[at.r].devices.push({ entity_id: id }); (this.amMade ||= []).push(id); }
      this._render();
      if (!id) this._toast("Đã tạo. Hãy thêm bằng nút Thêm thiết bị.");
    } catch (e) { this._toast("Không tạo được: " + (e.body?.message || e.message || "lỗi không rõ")); }
    finally { this._amBusy = false; }
  },
  async _amRemove(id) {
    const dom = amDom(id);
    try {
      if (amHelper(dom)) {
        const reg = await this._h.callWS({ type: "config/entity_registry/get", entity_id: id });
        await this._h.callWS({ type: `${dom}/delete`, [`${dom}_id`]: reg.unique_id });
      } else await this._h.callApi("DELETE", `config/${dom}/config/${this._st(id).attributes.id}`);
      for (const room of this._floors.flatMap((x) => x.rooms)) room.devices = room.devices.filter((d) => d.entity_id !== id);
      this._render();
    } catch (e) { this._toast("Không xóa được: " + (e.body?.message || e.message || "")); }
  },
  _click(e) {
    const el = e.target.closest("[data-a]"), act = el?.dataset.a;
    if (act === "cancel" && this.edit && this.amMade?.length) return this._amAsk();
    if (!act?.startsWith("am")) return base_._click.call(this, e);
    const v = el.dataset.v, am = this.am, f = am?.form;
    if (act === "amrun") {
      this._call(amDom(v), amDom(v) === "scene" ? "turn_on" : "trigger", { entity_id: v });
      return;
    }
    if (act === "amopen") this.am = { tab: "scene", form: null };
    else if (act === "amedit") return this._amEdit(v);
    else if (act === "amkeep" || act === "amdrop") return this._amCancel(act === "amdrop");
    else if (act === "amadd") {
      if (!this._h.user?.is_admin) return this._toast("Chỉ quản trị viên tạo được");
      return this._open(`<h3>Tạo mới trong phòng</h3>${Object.entries(AM_KINDS).map(([k, [label, icon, hint]]) => `<button class="mi am-kind" data-a="amkind" data-v="${k}" data-r="${el.dataset.r}">${ic("mdi:" + icon)}<span><b>${label}</b><em>${hint}</em></span></button>`).join("")}<div class="bar end"><button data-a="x">Hủy</button></div>`);
    } else if (act === "amkind") {
      this._close();
      this.am = { at: { f: this.floor, r: +el.dataset.r }, form: { kind: v, room: `${this.floor}.${el.dataset.r}`, q: "", name: "", icon: "mdi:" + (amHelper(v) ? (v === "input_button" ? AM_HELPER_ICONS[0] : AM_HELPER_ICONS[1]) : AM_ICONS[0]), items: {}, when: "time", at: "18:00", days: AM_DAYS.map((d) => d[0]), src: "", to: 0, sensor: "", cmp: "above", num: "" } };
    } else if (act === "amback") { if (f?.pick) f.pick = false; else if (f?.editId) am.form = null; else this.am = null; }
    else if (act === "ampopen") { this._amTop = this.shadowRoot.querySelector(".view.am").scrollTop; f.pick = true; f.q = ""; }
    else if (act === "ampdone") f.pick = false;
    else if (act === "amroom") f.room = v;
    else if (act === "amevery") {
      const list = v.split(",").filter(Boolean), every = list.every((i) => f.items[i]);
      for (const i of list) { if (every) delete f.items[i]; else f.items[i] ||= { on: true, level: amDom(i) === "scene" ? null : this._amLevel(i)?.def ?? null }; }
    }
    else if (act === "amtab") am.tab = v;
    else if (act === "amtoggle") return this._call("automation", this._st(v).state === "on" ? "turn_off" : "turn_on", { entity_id: v });
    else if (act === "amdel") { if (this._arm(v)) this._amRemove(v); return; }
    else if (act === "amicon") f.icon = v;
    else if (act === "amwhen") f.when = v;
    else if (act === "amto") f.to = +v;
    else if (act === "amcmp") f.cmp = v;
    else if (act === "amday") f.days = f.days.includes(v) ? f.days.filter((d) => d !== v) : AM_DAYS.map((d) => d[0]).filter((d) => d === v || f.days.includes(d));
    else if (act === "ampick") { if (f.items[v]) delete f.items[v]; else f.items[v] = { on: true, level: amDom(v) === "scene" ? null : this._amLevel(v)?.def ?? null }; }
    else if (act === "amon") { const [id, on] = v.split("|"); Object.assign(f.items[id], { on: on === "1", dirty: true }); }
    else if (act === "amsave") return this._amSave();
    this._render();
  },
  _change(e) {
    if (!e.target.closest(".am")) return base_._change.call(this, e);
    const el = e.target, f = this.am.form;
    this._drag = null;
    if (el.dataset.id2) Object.assign(f.items[el.dataset.id2], { level: +el.value, dirty: true });
    else if (el.dataset.k) f[el.dataset.k] = el.value;
    if (el.dataset.k === "src") f.to = 0;
    this._render();
  },
});
/* giữ chữ đang gõ và số đang kéo */
const amBoot = ScreenHubHome.prototype._boot;
ScreenHubHome.prototype._boot = async function () {
  const done = amBoot.call(this);
  this.shadowRoot.addEventListener("input", (e) => {
    const el = e.target, f = this.am?.form;
    if (!f || !el.closest(".am")) return;
    if (el.dataset.k === "name") f.name = el.value;
    if (el.dataset.k === "q") { f.q = el.value; this._amFilter(); }
    if (el.dataset.id2) this.shadowRoot.querySelector(`[data-lv="${el.dataset.id2}"]`).textContent = el.value + this._amLevel(el.dataset.id2).unit;
  });
  return done;
};
CSS += `
.am-kind b,.am-kind em{display:block}.am-kind{border-radius:18px;min-height:56px}
.v2 .am-save{position:sticky;bottom:0;z-index:2;box-shadow:0 8px 24px #0008}
.am-line{display:flex;align-items:center;gap:8px}.am-line span{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.v2 .box2 .am-state{flex:none;width:72px}.v2 .box2 .am-del{display:grid;place-items:center;flex:none;width:44px;padding:0;background:none;box-shadow:none}
.am-lv{display:flex;align-items:center;gap:10px}.am-lv b{flex:none;width:46px;text-align:right;font-size:13px}
.v2 .box2 .am-lv input[type=range]{flex:1;min-width:0;height:32px}.v2 .box2 .am-lv input::-webkit-slider-thumb{width:32px;height:32px;border-width:4px}.v2 .box2 .am-lv input::-moz-range-thumb{width:32px;height:32px;border-width:4px}
.am-dev{padding-bottom:8px;border-bottom:1px solid #ffffff1f}
.v2 .box2 .am-more,.v2 .am-every{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;background:none;border:1px dashed var(--edge);box-shadow:none}
.am .am-q{margin:0;flex:none}.am-rooms{display:flex;flex:none;gap:8px;overflow-x:auto;scrollbar-width:none}.am-rooms button{flex:none;padding:0 16px}.v2.am .am-rooms .sel,.v2.am .am-grid .sel{background:var(--cream);color:var(--ink);font-weight:600}
.v2 .am-every{margin:0;flex:none}
.am-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.am-grid button{display:flex;align-items:center;gap:8px;min-width:0;min-height:56px;padding:8px 12px;border-radius:18px;text-align:left;line-height:1.25}.am-grid button[hidden]{display:none}.am-grid ha-icon{flex:none}
.am-row{display:flex;gap:8px;overflow-x:auto;margin-top:10px;padding-bottom:2px;scrollbar-width:none}.am-row button{display:flex;flex:none;align-items:center;gap:8px;padding:0 16px;box-shadow:inset 0 0 0 1px var(--edge)}.am-row .am-open{order:-1}
.v2.am{overflow:auto}.am .panel{padding-bottom:4px;flex:none}
.am .seg{margin-bottom:4px;flex:none}.am .seg button{color:var(--dim);background:transparent}.am .seg button.on{background:var(--cream);color:var(--ink);font-weight:600}
.am-list{display:flex;flex-direction:column;gap:8px}
.am-item{display:flex;align-items:center;gap:8px;padding:12px;border-radius:26px;background:var(--glass);box-shadow:inset 0 0 0 1px #ffffff1f}.am-item b{flex:1;min-width:0;line-height:1.3}.am-item .sel{background:var(--amber);color:var(--ink)}
.v2 .am-save{display:flex;flex:none;align-items:center;justify-content:center;gap:8px;min-height:52px;background:var(--amber);color:var(--ink);font-weight:600}
.am-in{width:100%;box-sizing:border-box;min-height:48px;margin-top:8px;padding:0 16px;border:1px solid var(--edge);border-radius:999px;background:#2a152080;color:#fff;font:inherit;color-scheme:dark}
.am .box2 h3+.am-in{margin-top:0}.am .chips{margin-top:8px}.am-days{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:8px}.am-days button{min-width:0;padding:0;font-size:12px}
.am-icons{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-top:10px}.am-icons button{display:grid;place-items:center;min-width:0;padding:0}
.am-dev+.am-dev{margin-top:8px}.v2 .box2 .am-pick{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:48px;padding:0 16px;text-align:left}
.am-dev label{display:flex;justify-content:space-between;margin:10px 6px 6px;font-size:13px;color:var(--dim)}
`;
CSS += `
main>div:first-child{display:contents}
.top-bar{position:sticky;top:0;z-index:5;margin:0 -16px;padding:calc(12px + env(safe-area-inset-top)) 16px 10px;transition:background .2s,box-shadow .2s}
.top-bar .sp{min-width:0}
.top-bar .pill{padding-left:12px;padding-right:12px;white-space:nowrap}
:host([scrolled]) .top-bar{background:#4a2635f5;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 8px 20px #0004}
`;
/* ===== sửa cảnh, tự động hóa đã tạo và dọn mục mới khi bấm Hủy ===== */
const amStable = (v) => Array.isArray(v) ? `[${v.map(amStable).join(",")}]` : v && typeof v === "object"
  ? `{${Object.keys(v).sort().map((k) => `${k}:${amStable(v[k])}`).join(",")}}` : JSON.stringify(v);
const amList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
Object.assign(ScreenHubHome.prototype, {
  /* đọc cấu hình vào form; trả về null nếu có phần form không diễn tả được */
  _amParse(cfg) {
    const triggers = amList(cfg.triggers || cfg.trigger).map(({ platform, ...t }) => (platform ? { trigger: platform, ...t } : t));
    const conditions = amList(cfg.conditions || cfg.condition);
    const actions = amList(cfg.actions || cfg.action).map(({ service, ...a }) => (service ? { action: service, ...a } : a));
    const f = { when: "time", at: "18:00", days: AM_DAYS.map((d) => d[0]), src: "", to: 0, sensor: "", cmp: "above", num: "", items: {} };
    const t = triggers[0];
    if (triggers.length !== 1) return null;
    if (t.trigger === "time" && typeof t.at === "string") {
      f.at = t.at.slice(0, 5);
      if (conditions[0]?.weekday) f.days = amList(conditions[0].weekday);
    } else if (t.trigger === "state" && typeof t.entity_id !== "object") {
      f.when = "state"; f.src = t.entity_id; f.to = ["off", "closed", "locked"].includes(t.to) ? 1 : 0;
    } else if (t.trigger === "numeric_state" && typeof t.entity_id === "string") {
      f.when = "sensor"; f.sensor = t.entity_id; f.cmp = t.below != null ? "below" : "above"; f.num = String(t[f.cmp]);
    } else return null;
    for (const a of actions) {
      const id = a.target?.entity_id;
      if (typeof id !== "string" || !this._st(id) || ![...AM_TARGET, "scene"].includes(amDom(id))) return null;
      const x = (f.items[id] ||= { on: true, level: null }), d = a.data || {};
      if (/turn_off|close_cover|media_pause/.test(a.action)) x.on = false;
      if (d.hvac_mode) { if (d.hvac_mode === "off") x.on = false; else x.mode = d.hvac_mode; }
      const level = d.brightness_pct ?? d.percentage ?? d.position ?? d.temperature;
      if (level != null) x.level = level;
    }
    /* dựng lại từ form và so với bản gốc: khác là không cho sửa, tránh làm mất cấu hình */
    const rebuilt = { triggers: [this._amTrigger(f)], conditions: f.when === "time" && f.days.length < 7 ? [{ condition: "time", weekday: f.days }] : [],
      actions: Object.entries(f.items).flatMap(([id, x]) => this._amActions(id, x)) };
    const same = { triggers: triggers.map((v) => (v.trigger === "time" && v.at?.length === 5 ? { ...v, at: v.at + ":00" } : v)), conditions, actions };
    return amStable(rebuilt) === amStable(same) ? f : null;
  },
  _amTrigger(f) {
    if (f.when === "time") return { trigger: "time", at: f.at + ":00" };
    if (f.when === "sensor") return { trigger: "numeric_state", entity_id: f.sensor, [f.cmp]: +f.num };
    const pair = f.src.startsWith("cover.") ? ["open", "closed"] : f.src.startsWith("lock.") ? ["unlocked", "locked"] : ["on", "off"];
    return { trigger: "state", entity_id: f.src, ...(f.src.startsWith("input_button.") ? {} : { to: pair[f.to] }) };
  },
  async _amEdit(entity) {
    if (this._amBusy) return;
    const dom = amDom(entity), key = this._st(entity).attributes.id;
    this._amBusy = true;
    try {
      const cfg = await this._h.callApi("GET", `config/${dom}/config/${key}`);
      const base = { editId: key, orig: cfg, q: "", room: "", name: cfg.name || cfg.alias || this._amName(entity) };
      let form;
      if (dom === "scene") {
        const items = {};
        for (const [id, raw] of Object.entries(cfg.entities || {})) {
          const st = typeof raw === "object" ? raw : { state: raw };
          const level = st.brightness != null ? Math.round(st.brightness / 2.55) : st.percentage ?? st.current_position ?? st.temperature ?? null;
          items[id] = { on: !["off", "closed", "paused", "idle"].includes(String(st.state)), level, mode: amDom(id) === "climate" && st.state !== "off" ? st.state : undefined, raw };
        }
        form = { ...base, kind: "scene", icon: cfg.icon || "mdi:" + AM_ICONS[0], items };
      } else {
        const parsed = this._amParse(cfg);
        if (!parsed) return this._toast("Tự động hóa này có phần nâng cao, hãy sửa trong Home Assistant");
        form = { ...base, kind: "auto", icon: "mdi:robot", ...parsed };
      }
      this.am = { tab: this.am.tab, form };
      this._render();
    } catch (e) { this._toast("Không mở được: " + (e.body?.message || e.message || "")); }
    finally { this._amBusy = false; }
  },
  _amAsk() {
    this._open(`<h3>Bạn vừa tạo ${this.amMade.length} mục mới</h3><p>Giữ lại trên Home Assistant hay xóa luôn?</p>${this.amMade.map((i) => `<p><b>${esc(this._amName(i))}</b></p>`).join("")}<div class="bar end"><button data-a="x">Quay lại</button><button data-a="amkeep">Giữ lại</button><button class="save" data-a="amdrop">Xóa luôn</button></div>`);
  },
  async _amCancel(drop) {
    const made = this.amMade || [];
    this.amMade = [];
    this._close();
    this.layout = this.bak; this.edit = false; this.am = null;
    this._last = ""; this._render();
    if (drop) for (const id of made) if (this._st(id)) await this._amRemove(id);
  },
});
const amSave_ = ScreenHubHome.prototype._save;
ScreenHubHome.prototype._save = async function () {
  await amSave_.call(this);
  if (!this.edit) this.amMade = [];
};
/* ===== thêm theo thiết bị: gom thực thể của cùng một thiết bị Home Assistant ===== */
Object.assign(ScreenHubHome.prototype, {
  _groups() {
    const ok = /^(light|switch|fan|input_boolean|lock|cover|climate|media_player|scene|script|button|input_button|sensor|binary_sensor)\./;
    const used = new Set(this._floors.flatMap((f) => f.rooms.flatMap((r) => r.devices.map((d) => d.entity_id))));
    const map = new Map();
    /* bỏ thực thể ẩn và thực thể cấu hình / chẩn đoán (cường độ sóng, khởi động lại…) */
    for (const [id, e] of Object.entries(this._h.entities || {})) {
      if (!e.device_id || e.hidden || e.entity_category || !ok.test(id) || !this._st(id)) continue;
      const dev = this._h.devices?.[e.device_id];
      const g = map.get(e.device_id) || { key: e.device_id, name: dev?.name_by_user || dev?.name || e.device_id, all: [], free: [] };
      g.all.push(id);
      if (!used.has(id)) g.free.push(id);
      map.set(e.device_id, g);
    }
    return [...map.values()].filter((g) => g.all.length > 1).sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }))
      .map((g) => (g.free.sort((a, b) => a.localeCompare(b, "vi", { numeric: true })), g));
  },
  _entName(id) { return this._st(id)?.attributes.friendly_name || id; },
  _groupList(q = "") {
    const box = this.shadowRoot.querySelector(".list"), y = box.scrollTop, g = this.grp, key = fold(q.trim());
    const list = this._groups().filter((d) => !key || fold([d.name, ...d.all.map((i) => this._entName(i))].join(" ")).includes(key));
    box.innerHTML = list.map((d) => {
      const open = g.open === d.key, n = d.free.length;
      const head = `<button class="grp-head" data-a="grpopen" data-v="${esc(d.key)}" aria-expanded="${open}"${n ? "" : " disabled"}><b>${esc(d.name)}</b><em>${n ? `${n}/${d.all.length} thực thể chưa thêm` : "Đã thêm đủ"}</em></button>`;
      if (!open || !n) return head;
      const count = d.free.filter((i) => g.sel.has(i)).length;
      return head + `<div class="grp-body">${d.free.map((i) => `<button class="grp-item${g.sel.has(i) ? " sel" : ""}" aria-pressed="${g.sel.has(i)}" data-a="grpsel" data-v="${esc(i)}"><span><b>${esc(this._entName(i))}</b><em>${esc(i)}</em></span>${ic(g.sel.has(i) ? "mdi:check" : "mdi:plus")}</button>`).join("")}
        <button class="grp-add" data-a="grpadd"${count ? "" : " disabled"}>Thêm ${count} thực thể vào phòng</button></div>`;
    }).join("") || `<p class="note">${key ? "Không tìm thấy thiết bị" : "Chưa có thiết bị nào có nhiều thực thể"}</p>`;
    box.scrollTop = y;
  },
});
const grpClick = ScreenHubHome.prototype._click;
ScreenHubHome.prototype._click = function (e) {
  const el = e.target.closest("[data-a]"), act = el?.dataset.a;
  if (!act?.startsWith("grp")) return grpClick.call(this, e);
  const g = this.grp, v = el.dataset.v, root = this.shadowRoot;
  if (act === "grpmode") {
    g.on = v === "1";
    root.querySelectorAll(".grp-seg button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
    root.querySelector("#dlg .bar").hidden = g.on;
  } else if (act === "grpopen") {
    g.open = g.open === v ? null : v;
    /* mở thiết bị nào thì chọn sẵn các thực thể điều khiển được, cảm biến để tự chọn */
    g.sel = new Set((this._groups().find((d) => d.key === g.open)?.free || []).filter((i) => !/^(sensor|binary_sensor)\./.test(i)));
  } else if (act === "grpsel") { if (!g.sel.delete(v)) g.sel.add(v); }
  else if (act === "grpadd") {
    const dev = this._groups().find((d) => d.key === g.open), free = dev?.free || [];
    /* bỏ tên thiết bị lặp ở đầu để thẻ hiện được "Nút 1", "Nút 2"… thay vì bị cắt chữ */
    const picked = free.filter((i) => g.sel.has(i));
    /* giới hạn của máy chủ (layout.py): 40 thiết bị mỗi phòng */
    if (this.target.devices.length + picked.length > 40) return this._toast("Mỗi phòng tối đa 40 thiết bị");
    this.target.devices.push(...picked.map((entity_id) => {
      const full = this._entName(entity_id), short = full.startsWith(dev.name) ? full.slice(dev.name.length).replace(/^[\s\-–:]+/, "") : "";
      /* máy chủ chỉ nhận tên tối đa 24 ký tự; dài hơn thì để tên mặc định */
      return short && short.length <= 24 ? { entity_id, name: short } : { entity_id };
    }));
    g.open = null; g.sel = new Set(); this._last = ""; this._render();
  }
  this._list(root.querySelector("#dlg [data-q]").value);
};
CSS += `
.box .grp-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:999px;background:#2a1b2214}
.box .grp-seg button{background:transparent;color:var(--ink)}.box .grp-seg button.on{background:var(--ink);color:var(--cream)}
.box .bar[hidden]{display:none}
.list .grp-head[aria-expanded=true]{background:var(--ink);color:var(--cream)}.list .grp-head:disabled{opacity:.5}
.grp-body{padding-left:10px}.list .grp-item{display:flex;align-items:center;justify-content:space-between;gap:8px}.grp-item span{min-width:0;overflow-wrap:anywhere}.grp-item b,.grp-item em{display:block}.list .grp-item.sel{background:var(--amber);color:var(--ink)}
.list .grp-add{text-align:center;background:var(--ink);color:var(--cream);font-weight:600;min-height:48px}.list .grp-add:disabled{opacity:.4}
`;
/* ===== Dashboard mặc định: mở app là vào ngay "Điều khiển nhà" ===== */
const HOME_PATH = "screen-hub-home";
const legacyDefault = () => { try { return JSON.parse(localStorage.getItem("defaultPanel")); } catch { return null; } };
Object.assign(ScreenHubHome.prototype, {
  /* HA mới lưu theo tài khoản (user data "core"); HA cũ không có systemData và lưu trên từng máy */
  _isDefault() {
    const h = this._h;
    return (h.userData?.default_panel || h.systemData?.default_panel || legacyDefault()) === HOME_PATH;
  },
  _defRow() {
    const on = this._isDefault();
    return `<button class="mi" role="switch" aria-checked="${on}" data-a="defdash">${ic("mdi:home-lightning-bolt")}<span class="sp">Dashboard mặc định</span><span class="sw${on ? " on" : ""}"><i></i></span></button>`;
  },
  async _toggleDefault(el) {
    if (this._defBusy) return;
    this._defBusy = true;
    const on = el.getAttribute("aria-checked") !== "true";
    try {
      if (this._h.systemData === undefined) {
        if (on) localStorage.setItem("defaultPanel", JSON.stringify(HOME_PATH));
        else localStorage.removeItem("defaultPanel");
      } else {
        /* đọc lại trước khi ghi để không làm mất các tùy chọn khác của tài khoản */
        const { value } = await this._h.callWS({ type: "frontend/get_user_data", key: "core" });
        const next = { ...value };
        if (on) next.default_panel = HOME_PATH;
        else if (this._h.systemData?.default_panel === HOME_PATH) next.default_panel = "home";
        else delete next.default_panel;
        await this._h.callWS({ type: "frontend/set_user_data", key: "core", value: next });
        localStorage.removeItem("defaultPanel");
      }
      el.setAttribute("aria-checked", on);
      el.querySelector(".sw").classList.toggle("on", on);
    } catch (e) { this._toast("Không lưu được: " + (e.message || e.code || "")); }
    finally { this._defBusy = false; }
  },
});
CSS += `
.box .mi .sp{flex:1}.box .mi .sw{display:block;pointer-events:none}.box .mi .sw:not(.on)::before{background:#2a1b2233;box-shadow:none}
`;
/* ===== đầu trang: lời chào, đồng hồ, trạng thái đèn ===== */
CSS += `
.greet{margin:22px 4px 0;font-size:16px;letter-spacing:0;text-transform:none;color:#fffc}
.clock{display:flex;align-items:center;margin:2px 4px 0;font-size:inherit;line-height:normal;letter-spacing:0}
.time{display:flex;align-items:center;margin:0;font-size:clamp(64px,20vw,82px);line-height:1.1;font-weight:500;letter-spacing:-1px;font-variant-numeric:tabular-nums}
.time i{display:flex;flex-direction:column;gap:.22em;margin:0 .08em}.time u{width:.09em;height:.09em;border-radius:50%;background:var(--amber);animation:tick 2s steps(1) infinite}
@keyframes tick{50%{opacity:.35}}
.when{margin-left:18px;padding:4px 0 4px 14px;border-left:2px solid var(--amber);white-space:nowrap}.when b{font-size:17px}.when span{display:block;margin-top:5px;font-size:14px;color:var(--dim)}
.lights{display:flex;align-items:center;gap:6px;margin:14px 0 0 4px}
.sum{flex:1;min-width:0;display:flex;align-items:center;gap:12px}.sum div{min-width:0}.sum b{font-size:15px;line-height:1.35}.sum em{font-size:13px}
.sum>span,.qa>span{display:grid;place-items:center;flex:none;border-radius:50%;background:var(--glass)}
.sum>span{width:26px;height:26px}.sum.lit>span{background:var(--amber);color:var(--ink);box-shadow:0 0 18px var(--amber)}
.sum ha-icon,.qa ha-icon{--mdc-icon-size:20px;transform:scale(.9)}
.qa{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;flex:none;min-width:62px;min-height:52px;padding:4px;border-radius:18px;background:none}
.qa>span{width:28px;height:28px;box-shadow:inset 0 0 0 1px var(--edge)}.qa small{font-size:13px;line-height:1.2;white-space:nowrap}
.qa.hot>span{box-shadow:inset 0 0 0 2px var(--amber)}
.qa.arm>span{background:var(--amber);color:var(--ink);box-shadow:none}
@media (prefers-reduced-motion:reduce){.time u{animation:none}}
@media (max-width:370px){.sum b{font-size:14px}.sum em{font-size:12px;white-space:nowrap}.sum>span{display:none}}
`;
/* ===== thẻ cảm biến và danh sách trong hộp thoại ===== */
CSS += `
.tile.sen{flex-direction:row;justify-content:flex-start;align-items:center;align-self:start;gap:10px;min-height:66px;padding:9px 12px;border-radius:20px}
.sen .ico,.on.sen .ico{width:28px;height:28px;min-width:28px;min-height:28px;border-radius:0;background:none;color:var(--amber);--mdc-icon-size:26px}
.on.sen .ico{color:var(--ink)}
.sen .tx{flex:1}
.sen .tx b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal;overflow-wrap:anywhere;font-size:12px;font-weight:500;line-height:1.25;opacity:.75}
.sen .tx em{font-size:18px;font-weight:600;line-height:1.35;opacity:1;font-variant-numeric:tabular-nums}
.card.sen .ico{display:none}.card.sen .tx{padding-right:64px}.card.sen .tools{top:50%;margin-top:-20px;right:4px}
@media (max-width:370px){.card.sen{padding-left:9px}.card.sen .tx{padding-right:58px}.card.sen .tx em{font-size:14px}.card.sen .tools .ib{min-width:30px}}
.box{overflow-wrap:anywhere}.list{overflow-x:hidden}.list button{box-sizing:border-box;min-width:0;max-width:100%}
`;
/* ===== sắp xếp: khối cảm biến và nút nắm kéo ===== */
CSS += `
.grid.sens+.grid{margin-top:10px}
main{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
main input,main textarea{user-select:text;-webkit-user-select:text}
.card>.grip{pointer-events:auto;touch-action:none;position:absolute;left:14px;top:12px;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;background:var(--amber);color:var(--ink);z-index:1}
.card.sen>.grip{left:0;top:0;bottom:0;height:auto;width:40px;border-radius:0;background:var(--glass2);color:#fff}
.on.card.sen>.grip{color:var(--ink);background:#2a1b2214}
.card.lift>.grip{pointer-events:none}
.tile.card.sen{padding-left:48px}.card.sen .tx em{display:none}.card.sen .tx b{font-size:13px;opacity:1}
@media (max-width:370px){.grid.sens[data-r]{grid-template-columns:1fr}.tile.card.sen{padding-left:40px}.card.sen>.grip{width:32px}}
`;
customElements.define("screen-hub-home", ScreenHubHome);
