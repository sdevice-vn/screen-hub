/* Panel cấu hình Screen Hub: thao tác trực tiếp trên màn hình mô phỏng. Không cần build, chỉ JS thuần. */
const SUPPORTED = ["switch","light","fan","input_boolean","automation","lock","cover",
                   "scene","script","button","sensor","binary_sensor","climate","weather","media_player"];
const COVER_STYLES = [["roller", "Cửa cuốn"], ["curtain_both", "Rèm 2 bên"],
                      ["curtain_left", "Rèm 1 bên (đặt bên trái)"], ["curtain_right", "Rèm 1 bên (đặt bên phải)"]];
const SENSOR_DOMAINS = ["sensor", "binary_sensor"];
const SOLAR_STYLES = [["compact", "Thu nhỏ"], ["full", "Toàn màn hình"]];
const CARD_SIZES = SOLAR_STYLES;     // máy lạnh / rèm: Thu nhỏ (chạm để mở lớp phủ) hoặc Toàn màn hình
/* Cảm biến của Inverter: [role, nhãn, đơn vị gợi ý]. Role phải khớp ROLES trong solar.py. Công suất W/kW, sản lượng Wh/kWh... được tự đổi đơn vị. */
const SOLAR_GROUPS = [
  ["Dàn pin PV1", [["pv1_voltage", "Điện áp PV1", "V"], ["pv1_current", "Dòng điện PV1", "A"], ["pv1_power", "Công suất PV1", "W"]]],
  ["Dàn pin PV2 (nếu có)", [["pv2_voltage", "Điện áp PV2", "V"], ["pv2_current", "Dòng điện PV2", "A"], ["pv2_power", "Công suất PV2", "W"]]],
  ["Dàn pin PV3 (nếu có)", [["pv3_voltage", "Điện áp PV3", "V"], ["pv3_current", "Dòng điện PV3", "A"], ["pv3_power", "Công suất PV3", "W"]]],
  ["Pin lưu trữ", [["battery_voltage", "Điện áp pin", "V"], ["battery_soc", "Phần trăm pin", "%"],
                   ["battery_charge_power", "Công suất sạc", "W"], ["battery_discharge_power", "Công suất xả", "W"],
                   ["battery_charge_today", "Sạc hôm nay", "kWh"], ["battery_discharge_today", "Xả hôm nay", "kWh"]]],
  ["Lưới điện", [["grid_voltage", "Điện áp lưới", "V"], ["grid_import_power", "Công suất lấy lưới", "W"], ["grid_export_power", "Công suất đẩy lưới", "W"],
                    ["grid_import_today", "Lấy lưới hôm nay", "kWh"], ["grid_export_today", "Phát lưới hôm nay (tuỳ chọn)", "kWh"]]],
  ["Tải & cổng Backup", [["load_power", "Công suất tải", "W"], ["load_today", "Tải hôm nay", "kWh"],
                         ["backup_power", "Công suất cổng backup", "W"], ["backup_voltage", "Điện áp cổng backup", "V"]]],
  ["Khác", [["inverter_temp", "Nhiệt độ inverter", "°C"], ["yield_today", "Sản lượng PV hôm nay", "kWh"]]],
];
const ENERGY_STYLES = [["compact", "Thu nhỏ"], ["full", "Toàn màn hình"]];
const ENERGY_UNITS = ["Wh", "kWh", "MWh", "GWh"];
const SOLAR_TOTAL = SOLAR_GROUPS.reduce((n, g) => n + g[1].length, 0);
const WEATHER_STYLES = [["compact", "Thu nhỏ"], ["full", "Toàn màn hình"]];
const CARD_WIDTHS = [[1, "Thẻ ×1"], [1.5, "Thẻ ×1.5"], [2, "Thẻ ×2"]];
const CURTAIN_CLASSES = ["curtain", "blind", "shade", "awning"];
const fold = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
const ic = (n) => `<ha-icon icon="mdi:${n}"></ha-icon>`;
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

/* ====================== MÔ PHỎNG MÀN HÌNH ======================
   Bản vẽ lại (HTML/CSS) màn hình ES3C40P 4.0" 480x320 của firmware: cùng kích thước, màu, cách chia trang
   (main/paginate.cpp) và cách vẽ thẻ (main/ui.cpp). Sửa các file đó trong firmware thì sửa cả ở đây. */
const SCR = { W: 480, H: 320, BAR: 40, FOOT: 14 };
const PM = { W: 480, H: 320 - 40 - 14, pad: 8, cols: 4, tileH: 72, gap: 6, headerH: 28 };   // = PageMetrics + ui_set_layout
const SC = { bg: "#10151A", bar: "#1A2027", off: "#252D36", on: "#FFB300", sensor: "#1F3B4D", action: "#3A2F5B",
             txt: "#E8EEF4", dim: "#93A1AE", onTxt: "#1B1B1B", accent: "#3D8BFD" };
const DEFAULT_ICON = {
  light: "mdi:lightbulb", switch: "mdi:toggle-switch", fan: "mdi:fan", cover: "mdi:blinds", lock: "mdi:lock", scene: "mdi:play",
  script: "mdi:play", button: "mdi:gesture-tap-button", sensor: "mdi:thermometer", binary_sensor: "mdi:eye", climate: "mdi:thermostat",
  media_player: "mdi:speaker", input_boolean: "mdi:toggle-switch", automation: "mdi:cog", weather: "mdi:weather-cloudy",
  solar: "mdi:solar-power", energy: "mdi:meter-electric" };
const TOGGLE_DOMAINS = ["switch", "light", "fan", "input_boolean", "automation", "lock"];
const ACTION_DOMAINS = ["scene", "script", "button"];
const TOGGLE_TXT = { on: "Bật", off: "Tắt", open: "Mở", closed: "Đóng", opening: "Đang mở", closing: "Đang đóng", locked: "Khóa", unlocked: "Mở khóa" };
const HVAC_VI = { off: "Tắt", cool: "Làm lạnh", heat: "Sưởi", dry: "Hút ẩm", fan_only: "Quạt", auto: "Tự động", heat_cool: "Tự động" };
const HVAC_ICON = { off: "power", cool: "snowflake", heat: "fire", dry: "water-percent", fan_only: "fan", auto: "autorenew", heat_cool: "autorenew" };
/* Điều kiện thời tiết: [icon mdi, màu, chữ] - cùng bảng với CONDS trong ui_weather.cpp */
const WX = {
  sunny: ["sunny", "#FBBF24", "Trời quang, nắng đẹp"], "clear-night": ["night", "#A5B4FC", "Trời quang, đêm"],
  partlycloudy: ["partly-cloudy", "#FCD34D", "Nắng nhẹ, ít mây"], cloudy: ["cloudy", "#CBD5E1", "Nhiều mây"],
  rainy: ["rainy", "#38BDF8", "Có mưa"], pouring: ["pouring", "#38BDF8", "Mưa to"], lightning: ["lightning", "#FACC15", "Có dông"],
  "lightning-rainy": ["lightning-rainy", "#FACC15", "Mưa dông"], snowy: ["snowy", "#E2E8F0", "Có tuyết"],
  "snowy-rainy": ["snowy-rainy", "#93C5FD", "Mưa tuyết"], hail: ["hail", "#93C5FD", "Mưa đá"], fog: ["fog", "#94A3B8", "Có sương mù"],
  windy: ["windy", "#5EEAD4", "Có gió"], "windy-variant": ["windy-variant", "#5EEAD4", "Gió, có mây"],
  exceptional: ["sunny-alert", "#FB7185", "Thời tiết bất thường"] };

const _cv = document.createElement("canvas").getContext("2d");
const textW = (t, px) => { _cv.font = `${px}px Roboto, "Segoe UI", system-ui, sans-serif`; return _cv.measureText(String(t)).width; };

function tileType(eid) {
  const dm = eid.split(".")[0];
  const m = { cover: "cover", climate: "climate", fan: "fan", media_player: "media", weather: "weather", solar: "solar", energy: "energy" };
  if (m[dm]) return m[dm];
  if (TOGGLE_DOMAINS.includes(dm)) return "toggle";
  if (ACTION_DOMAINS.includes(dm)) return "action";
  return "sensor";
}

/* Thiết bị -> mô tả để vẽ: loại thẻ, có chiếm cả trang không (wfull), độ rộng tính bằng nửa cột (span) */
function simDev(d) {
  const type = tileType(d.entity_id);
  let full = false;
  if (type === "weather") full = d.weather_style === "full";
  else if (type === "solar") full = d.solar_style === "full";
  else if (type === "energy") full = d.energy_style === "full";
  else if (type === "cover") full = (d.cover_size || "full") !== "compact";
  else if (type === "climate") full = (d.climate_style || "full") !== "compact";
  return { d, eid: d.entity_id, type, full, span: type === "sensor" ? Math.round(parseFloat(d.width || 1) * 2) : 2 };
}

/* Chia thiết bị của một tầng thành các trang - chuyển nguyên văn từ paginate_floor() (paginate.cpp).
   rooms: mảng (theo phòng) các mảng simDev. Trả về mảng trang, mỗi trang là mảng item {kind, ri, di, x, y, w, h, cont}. */
function paginateFloor(rooms) {
  const m = PM, pages = [[]];
  let y = 0;
  const cur = () => pages[pages.length - 1];
  const newPage = () => { pages.push([]); y = 0; };
  rooms.forEach((devs, ri) => {
    const n = devs.length;
    let di = 0, hadTiles = false;
    while (di < n) {
      if (devs[di].full) {
        if (cur().length) newPage();
        cur().push({ kind: "page", ri, di, x: 0, y: 0, w: m.W, h: m.H });
        di++; newPage();
        continue;
      }
      let e = di;
      while (e < n && !devs[e].full) e++;
      let cont = hadTiles;
      while (di < e) {
        if (y > 0 && y + m.headerH + m.tileH > m.H) newPage();
        cur().push({ kind: "header", ri, cont, x: m.pad, y, w: m.W - 2 * m.pad, h: m.headerH });
        y += m.headerH;
        let rows = 0;
        const units = m.cols * 2, rowW = m.W - 2 * m.pad + m.gap;
        while (di < e && (rows === 0 || y + m.tileH <= m.H)) {
          let used = 0;
          while (di < e) {
            const span = Math.max(2, Math.min(units, devs[di].span));
            if (used > 0 && used + span > units) break;
            cur().push({ kind: "tile", ri, di, x: m.pad + Math.trunc(used * rowW / units), y,
                         w: Math.trunc(span * rowW / units) - m.gap, h: m.tileH });
            used += span; di++;
          }
          y += m.tileH + m.gap; rows++;
        }
        hadTiles = true;
        if (di < e) { newPage(); cont = true; }
      }
    }
  });
  while (pages.length > 1 && !pages[pages.length - 1].length) pages.pop();
  return pages;
}

const isOn = (s) => ["on", "open", "opening", "closing", "unlocked"].includes(s);
const fnum = (v) => (v === null || v === undefined || v === "" ? NaN : Number(v));

function sensorText(st) {
  if (!st) return "...";
  const s = String(st.state);
  if (s === "unavailable" || s === "unknown") return "N/A";
  const v = s.trim() === "" ? NaN : Number(s);
  if (Number.isFinite(v)) {
    let out = Math.abs(v) >= 100 || Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1);
    const u = st.attributes?.unit_of_measurement || "";
    if (u) { const c = u.charCodeAt(0); out += u[0] === "%" || (c >= 0x80 && c <= 0xBF) ? u : " " + u; }   // %, °C: sát số
    return out;
  }
  if (s === "on" || s === "off") {
    const dc = st.attributes?.device_class || "", on = s === "on";
    if (["door", "window", "opening", "garage_door"].includes(dc)) return on ? "Mở" : "Đóng";
    if (["motion", "occupancy", "presence", "moisture", "smoke"].includes(dc)) return on ? "Có" : "Không";
    return on ? "Bật" : "Tắt";
  }
  return s;
}

/* Công suất (W) của một cảm biến HA; hiểu kW / MW */
function powerW(H, eid) {
  const st = eid && H.states[eid];
  const v = st ? fnum(st.state) : NaN;
  if (!Number.isFinite(v)) return NaN;
  const u = String(st.attributes?.unit_of_measurement || "").toLowerCase();
  return u === "kw" ? v * 1000 : u === "mw" ? v * 1e6 : v;
}
const fmtW = (t) => (t >= 1000 ? (t / 1000).toFixed(2) + "kW" : Math.round(t) + "W");
function solarTotal(H, d) {
  let t = NaN;
  for (const r of ["pv1_power", "pv2_power", "pv3_power"]) {
    const p = powerW(H, (d.sensors || {})[r]);
    if (Number.isFinite(p)) t = (Number.isNaN(t) ? 0 : t) + p;
  }
  return t;
}

/* Màu nền / chữ của thẻ thu nhỏ theo trạng thái - tương ứng refresh_tile() (ui.cpp) */
function tileLook(sm, H) {
  const st = sm.st, a = st?.attributes || {}, s = st ? String(st.state) : "";
  const unav = !!st && (s === "unavailable" || s === "unknown");
  let bg = SC.sensor, fg = SC.txt, text = "", nameC = SC.dim;
  switch (sm.type) {
    case "toggle": { const on = !!st && isOn(s); bg = on ? SC.on : SC.off; if (on) fg = SC.onTxt; nameC = fg;
      text = st ? (TOGGLE_TXT[s] || "N/A") : "..."; break; }
    case "action": bg = SC.action; break;
    case "fan": { const on = !!st && isOn(s), p = fnum(a.percentage); bg = on ? "#0F766E" : SC.off; nameC = fg;
      text = !st ? "..." : unav ? "N/A" : !on ? "Tắt" : p > 0 ? Math.round(p) + "%" : "Bật"; break; }
    case "media": bg = SC.action; nameC = SC.txt;
      text = !st ? "..." : s === "playing" || s === "buffering" ? "Phát" : s === "paused" ? "Dừng" : s === "off" || s === "standby" ? "Tắt" : unav ? "N/A" : "Sẵn"; break;
    case "weather": { bg = "#1F3A5F"; nameC = SC.txt; const t = fnum(a.temperature);
      text = !st ? "..." : unav ? "N/A" : Number.isFinite(t) ? Math.round(t) + "°C" : "--"; break; }
    case "solar": { bg = "#3D3216"; nameC = SC.txt; const t = solarTotal(H, sm.d); text = Number.isFinite(t) ? fmtW(t) : "--"; break; }
    case "energy": bg = "#14352E"; nameC = SC.txt; text = "--"; break;
    case "climate": { nameC = SC.txt;
      if (!st) { bg = SC.off; text = "..."; break; }
      if (unav || s === "off" || s === "") { bg = SC.off; text = unav ? "N/A" : "Tắt"; break; }
      bg = { cool: "#0C4A6E", heat: "#7C2D12", dry: "#134E4A", fan_only: "#065F46" }[s] || "#78350F";
      const t = fnum(a.temperature);
      text = Number.isFinite(t) ? (Math.abs(t - Math.round(t)) < 0.05 ? t.toFixed(0) : t.toFixed(1)) + "°" : "Bật"; break; }
    case "cover": { bg = "#2A3547"; nameC = SC.txt;
      if (!st) { text = "..."; break; }
      if (unav) { text = "N/A"; break; }
      let pos = fnum(a.current_position);
      if (!Number.isFinite(pos)) pos = s === "open" ? 100 : s === "closed" ? 0 : -1;
      text = s === "opening" ? "Đang mở" : s === "closing" ? "Đang đóng" : pos === 0 || s === "closed" ? "Đóng" : pos > 0 && pos < 100 ? Math.round(pos) + "%" : "Mở";
      break; }
    default: text = st ? sensorText(st) : "..."; break;
  }
  return { bg, fg, nameC, text, dim: unav };
}

/* ---------- Trang toàn màn hình (thời tiết / máy lạnh / rèm / inverter / điện năng) - bản vẽ gọn, cùng bố cục chính ---------- */
const fp = (cls, st, inner) => `<div class="${cls}" style="${st}">${inner}</div>`;
const ftitle = (room, name, right = "") =>
  `<div class="ft" style="left:8px;top:4px;width:${SCR.W - 16 - (right ? 90 : 0)}px">${esc(room)} · ${esc(name)}</div>${right ? `<div class="fr">${right}</div>` : ""}`;

function dialSvg(frac, color) {
  const R = 64, c = 80, pt = (deg) => [c + R * Math.cos(deg * Math.PI / 180), c + R * Math.sin(deg * Math.PI / 180)];
  const arc = (a, b) => { const [x1, y1] = pt(a), [x2, y2] = pt(b);
    return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`; };
  const f = Math.max(0, Math.min(1, frac)), [kx, ky] = pt(135 + 270 * f);
  return `<svg viewBox="0 0 160 160" width="190" height="190"><path d="${arc(135, 405)}" fill="none" stroke="#1E2733" stroke-width="12" stroke-linecap="round"/>
    ${f > 0 ? `<path d="${arc(135, 135 + 270 * f)}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round"/>` : ""}
    <circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="8" fill="#0F172A" stroke="${color}" stroke-width="3"/></svg>`;
}

function fullHtml(sm, room, name, H) {
  const st = sm.st, a = st?.attributes || {}, s = st ? String(st.state) : "", ic = (n, px = 20) => `<ha-icon icon="mdi:${n}" style="--mdc-icon-size:${px}px"></ha-icon>`;
  const unav = !st || s === "unavailable" || s === "unknown";
  if (sm.type === "weather") {
    const [icon, col, vi] = WX[s] || ["cloudy", "#CBD5E1", unav ? "Chưa có dữ liệu" : s];
    const t = fnum(a.temperature), u = a.temperature_unit || "°C";
    const metric = (i, label, v, unit) => `<div class="wm">${ic(i, 18)}<span class="wl">${label}</span><b>${Number.isFinite(fnum(v)) ? Math.round(fnum(v) * 10) / 10 + " " + unit : "--"}</b></div>`;
    const fc = Array.isArray(a.forecast) ? a.forecast.slice(0, 5) : [];
    const cards = Array.from({ length: 5 }, (_, i) => {
      const f = fc[i]; if (!f) return `<div class="wc"><span>--</span>${ic("weather-cloudy", 22)}<b>--</b></div>`;
      const w = WX[f.condition] || WX.cloudy, d = new Date(f.datetime);
      return `<div class="wc"><span>${isNaN(d) ? "" : d.getDate() + "/" + (d.getMonth() + 1)}</span><span style="color:${w[1]}">${ic("weather-" + w[0], 22)}</span><b>${Number.isFinite(fnum(f.temperature)) ? Math.round(f.temperature) + "°" : "--"}</b></div>`;
    }).join("");
    return ftitle(room, name) + fp("wxhero", "left:8px;top:30px;width:200px;height:168px",
        `<span style="color:${col}">${ic("weather-" + icon, 72)}</span><div class="wv">${esc(vi)}</div>`) +
      fp("wxtemp", "left:216px;top:30px;width:256px;height:70px", `<b>${Number.isFinite(t) ? Math.round(t) : "--"}</b><span>${esc(u)}</span>`) +
      fp("wxm", "left:216px;top:106px;width:256px;height:92px",
        metric("water-percent", "Độ ẩm", a.humidity, "%") + metric("weather-windy", "Gió", a.wind_speed, a.wind_speed_unit || "km/h") + metric("gauge", "Áp suất", a.pressure, a.pressure_unit || "hPa")) +
      fp("wxs", "left:8px;top:206px;width:464px;height:52px", cards);
  }
  if (sm.type === "climate") {
    const mode = unav ? "off" : s, tt = fnum(a.temperature), ct = fnum(a.current_temperature), mn = fnum(a.min_temp) || 16, mx = fnum(a.max_temp) || 30;
    const col = { cool: "#38BDF8", heat: "#FB923C", dry: "#2DD4BF", fan_only: "#34D399" }[mode] || "#FBBF24";
    const modes = (Array.isArray(a.hvac_modes) && a.hvac_modes.length ? a.hvac_modes : ["off", "cool", "heat"]).slice(0, 6);
    return ftitle(room, name, Number.isFinite(ct) ? `Phòng ${ct.toFixed(1)}°` : "") +
      fp("cldial", "left:20px;top:36px;width:190px;height:190px", dialSvg((tt - mn) / (mx - mn), col) +
        `<div class="clc"><small>${HVAC_VI[mode] || mode}</small><b>${Number.isFinite(tt) ? tt.toFixed(tt % 1 ? 1 : 0) + "°" : "--"}</b></div>`) +
      fp("clpm", "left:28px;top:226px;width:174px", `<span>${ic("minus", 26)}</span><span>${ic("plus", 26)}</span>`) +
      fp("clmodes", "left:240px;top:44px;width:232px", modes.map((m) =>
        `<div class="cm ${m === mode ? "on" : ""}" style="${m === mode ? `border-color:${col};color:${col}` : ""}">${ic(HVAC_ICON[m] || "thermostat", 18)}<span>${HVAC_VI[m] || m}</span></div>`).join(""));
  }
  if (sm.type === "cover") {
    const style = sm.d.cover_style || ((a.device_class && ["curtain", "blind", "shade", "awning"].includes(a.device_class)) ? "curtain_both" : "roller");
    let pos = fnum(a.current_position);
    if (!Number.isFinite(pos)) pos = s === "open" ? 100 : s === "closed" ? 0 : NaN;
    const closed = Number.isFinite(pos) ? 100 - pos : 0, FW = 360, FH = PM.H - 34 - 8;
    let body;
    if (style === "roller") body = `<div class="roll" style="height:${closed}%"></div>`;
    else {
      const l = style === "curtain_right" ? 0 : style === "curtain_both" ? closed / 2 : closed;
      const r = style === "curtain_left" ? 0 : style === "curtain_both" ? closed / 2 : closed;
      body = `<div class="cur" style="left:0;width:${l}%"></div><div class="cur" style="right:0;width:${r}%"></div>`;
    }
    const btn = (i, t, y, c) => `<div class="cb" style="top:${y}px;color:${c}">${ic(i, 24)}<span>${t}</span></div>`;
    return ftitle(room, name, Number.isFinite(pos) ? Math.round(pos) + "%" : "--%") +
      fp("cvf", `left:8px;top:34px;width:${FW}px;height:${FH}px`, `<div class="rail"></div>${body}`) +
      btn("chevron-up", "MỞ", 34, "#3AAEFF") + btn("stop", "DỪNG", 34 + 72, "#FCD34D") + btn("chevron-down", "ĐÓNG", 34 + 144, "#8A8CF5");
  }
  if (sm.type === "solar") {
    const g = (r) => powerW(H, (sm.d.sensors || {})[r]);
    const gi = g("grid_import_power"), ge = g("grid_export_power"), soc = fnum(H.states[(sm.d.sensors || {}).battery_soc]?.state), ld = g("load_power"), pv = solarTotal(H, sm.d);
    const card = (i, col, label, v, x, y) => fp("sc", `left:${x}px;top:${y}px;width:228px;height:104px`,
      `<span style="color:${col}">${ic(i, 30)}</span><small>${label}</small><b>${v}</b>`);
    const grid = Number.isFinite(gi) || Number.isFinite(ge) ? fmtW((gi || 0) - (ge || 0)) : "--";
    return ftitle(room, name) + card("solar-power", "#FBBF24", "Dàn pin PV", Number.isFinite(pv) ? fmtW(pv) : "--", 8, 32) +
      card("battery", "#34D399", "Pin lưu trữ", Number.isFinite(soc) ? Math.round(soc) + "%" : "--", 244, 32) +
      card("transmission-tower", "#60A5FA", "Lưới điện", grid, 8, 144) + card("home-lightning-bolt", "#A78BFA", "Tải nhà", Number.isFinite(ld) ? fmtW(ld) : "--", 244, 144);
  }
  /* energy */
  const bars = Array.from({ length: 30 }, (_, i) => `<i style="height:${18 + ((i * 37) % 64)}%"></i>`).join("");
  return ftitle(room, name) + fp("eb", "left:8px;top:34px;width:464px;height:200px", bars) +
    `<div class="fcap" style="left:8px;top:242px;width:464px">Điện năng từng ngày trong tháng - số liệu thật hiện trên màn hình</div>`;
}

const hhmm = () => { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };

class ScreenHubPanel extends HTMLElement {
  set hass(h) { this._hass = h; if (!this._init) { this._init = true; this._boot(); } else this._schedPv(); }
  disconnectedCallback() {
    clearInterval(this._clk); clearTimeout(this._pvT); this._ro?.disconnect();
    window.removeEventListener("resize", this._onResize);
  }
  set narrow(v) { if (this._narrow !== v) { this._narrow = v; if (this.s) this._render(); } }
  set route(_) {} set panel(_) {}

  async _boot() {
    const root = this.attachShadow({ mode: "open" });
    this.s = { entries: [], entry: null, layout: { floors: [] }, floor: 0, icons: [], dirty: false,
               picker: null, solarCfg: null, energyCfg: null, energyAll: false, msg: "",
               addTo: null, addQ: "", pvIdx: 0, pvFloor: -1, pvDir: 0, pvJump: false, sel: null, selRoom: null };
    this._iconSet = new Set();
    /* Sự kiện uỷ quyền: nút có data-act, ô nhập có data-f; giữ nguyên sau mỗi lần dựng lại giao diện */
    root.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) this._act(b.dataset.act); });
    root.addEventListener("input", (e) => this._onField(e, false));
    root.addEventListener("change", (e) => this._onField(e, true));
    root.addEventListener("keydown", (e) => {
      const s = this.s;
      if (e.key === "Escape" && (s.picker || s.solarCfg || s.energyCfg || s.addTo)) { s.picker = s.solarCfg = s.energyCfg = s.addTo = null; this._render(); }
    });
    this.s.icons = await this._hass.callWS({ type: "screen_hub/icons" });
    this._iconSet = new Set(this.s.icons.map((i) => i.name));
    this.s.entries = await this._hass.callWS({ type: "screen_hub/list" });
    if (this.s.entries.length) await this._load(this.s.entries[0].entry_id);
    this._render();
    this._clk = setInterval(() => { const c = root.querySelector(".clk"); if (c) c.textContent = hhmm(); }, 15000);
    this._ro = new ResizeObserver(() => { clearTimeout(this._rt); this._rt = setTimeout(() => this._fitPv(), 60); });
    this._ro.observe(this);
    this._onResize = () => { clearTimeout(this._rt); this._rt = setTimeout(() => this._fitPv(), 60); };
    window.addEventListener("resize", this._onResize);
  }

  async _load(entry_id) {
    const r = await this._hass.callWS({ type: "screen_hub/get", entry_id });
    this.s.entry = entry_id; this.s.layout = r.layout; this.s.floor = 0; this.s.dirty = false; this.s.sel = this.s.selRoom = null;
    this.s.layout.floors.forEach((f) => { f.rooms ||= []; f.rooms.forEach((r2) => r2.devices ||= []); });
  }

  async _save() {
    try {
      await this._hass.callWS({ type: "screen_hub/set", entry_id: this.s.entry, layout: this.s.layout });
      this.s.dirty = false; this.s.msg = "Đã lưu và gửi xuống màn hình ✔";
    } catch (e) { this.s.msg = "Lỗi: " + (e.message || e.code); }
    this._render();
  }

  _touch() { this.s.dirty = true; this.s.msg = ""; this._render(); }
  /* Gõ chữ: chỉ đánh dấu "chưa lưu" và vẽ lại màn hình, không dựng lại bảng thuộc tính (để khỏi mất con trỏ) */
  _dirty() { this.s.dirty = true; this.s.msg = ""; this.shadowRoot.querySelector("#save")?.removeAttribute("disabled"); }
  get _floor() { return this.s.layout.floors[this.s.floor]; }

  _defaultCover(eid) {
    const dc = this._hass.states[eid]?.attributes?.device_class;
    return CURTAIN_CLASSES.includes(dc) ? "curtain_both" : "roller";
  }

  _stateName(eid) { const st = this._hass.states[eid]; return st?.attributes?.friendly_name || eid; }

  /* Danh sách thực thể để gợi ý; "key" là chuỗi đã bỏ dấu để lọc không phân biệt dấu/hoa thường */
  _entityIndex() {
    return Object.keys(this._hass.states).filter((e) => SUPPORTED.includes(e.split(".")[0]))
      .map((e) => { const name = this._stateName(e); return { eid: e, name, key: fold(name + " " + e) }; })
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }

  _iconCell(name) {
    return `<ha-icon icon="${esc(name)}" style="--mdc-icon-size:26px"></ha-icon>`;
  }

  /* Vị trí mục đang chọn trong tầng hiện tại: {ri, di}; di = -1 nghĩa là chọn cả phòng; null = chọn tầng */
  _loc() {
    const s = this.s, f = this._floor;
    if (!f) return null;
    if (s.sel) for (let ri = 0; ri < f.rooms.length; ri++) { const di = f.rooms[ri].devices.indexOf(s.sel); if (di >= 0) return { ri, di }; }
    if (s.selRoom) { const ri = f.rooms.indexOf(s.selRoom); if (ri >= 0) return { ri, di: -1 }; }
    return null;
  }

  _render() {
    const s = this.s;
    const html = `
    <style>
      :host{display:block;box-sizing:border-box;max-width:1400px;margin:0 auto;padding:16px 16px 56px;overflow-x:hidden;
            color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif);
            --ctl:38px;--accent:var(--primary-color);--line:var(--divider-color);--bad:var(--error-color,#db4437)}
      *,*::before,*::after{box-sizing:border-box}
      [hidden]{display:none!important}
      ha-icon{--mdc-icon-size:20px;display:inline-flex}
      .hdr{display:flex;align-items:center;gap:6px;margin:-8px 0 2px -8px;font-size:20px;font-weight:500}
      .top{position:sticky;top:0;z-index:3;margin:0 -16px;padding:8px 16px;background:var(--primary-background-color)}
      .tb{display:flex;gap:10px;align-items:center}
      .tb select{flex:1 1 auto;max-width:340px;font-weight:500}
      .tb .sp{flex:1}
      button,input,select{font:inherit;font-size:14px;color:inherit}
      button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:var(--ctl);padding:0 14px;
             border:1px solid var(--line);border-radius:10px;background:var(--card-background-color);cursor:pointer;
             transition:background .15s,border-color .15s,color .15s,transform .1s;-webkit-tap-highlight-color:transparent}
      button:hover:not(:disabled){background:var(--secondary-background-color)}
      button:active:not(:disabled){transform:scale(.96)}
      button:disabled{opacity:.35;cursor:default}
      button.save{min-width:72px;font-weight:500;background:var(--accent);border-color:var(--accent);
                  color:var(--text-primary-color,#fff);box-shadow:0 1px 3px #0003}
      button.save:hover:not(:disabled){background:var(--accent);filter:brightness(1.1)}
      button.save:disabled{background:var(--secondary-background-color);border-color:var(--line);
                           color:var(--secondary-text-color);box-shadow:none;opacity:1}
      input,select{height:var(--ctl);min-width:0;max-width:100%;padding:0 12px;border:1px solid var(--line);border-radius:10px;
                   background:var(--card-background-color);outline:none;transition:border-color .15s,box-shadow .15s}
      input:focus,select:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 22%,transparent)}
      input::placeholder{color:var(--secondary-text-color);opacity:.8}
      .ib{width:var(--ctl);padding:0}
      .del:hover:not(:disabled){color:var(--bad);border-color:var(--bad);background:transparent}
      .sp-dash{border-style:dashed;color:var(--secondary-text-color)}
      h3{margin:14px 0 6px;font-size:12px;font-weight:500;letter-spacing:.05em;text-transform:uppercase;color:var(--secondary-text-color)}
      .srow{display:grid;grid-template-columns:minmax(120px,170px) 1fr;gap:8px;align-items:center;padding:4px 0}
      .srow label{font-size:13px}
      .srow label small{display:block;opacity:.55;font-size:11px}
      .srow input{width:100%}
      .shint{margin:10px 0 2px;font-size:12px;color:var(--secondary-text-color);line-height:1.5}
      .addRow{display:flex;gap:8px;flex-wrap:wrap}
      .sugg{margin-top:8px;max-height:min(46vh,380px);overflow:auto;overscroll-behavior:contain;border:1px solid var(--line);
            border-radius:12px;background:var(--card-background-color)}
      .opt{display:flex;flex-direction:column;gap:2px;justify-content:center;min-height:46px;padding:8px 14px;cursor:pointer;border-top:1px solid var(--line)}
      .opt:first-child{border-top:0}
      .opt:hover,.opt:active{background:var(--secondary-background-color)}
      .oname{font-size:14px}
      .oeid{font-size:12px;opacity:.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .none{padding:12px 14px;font-size:13px;opacity:.6}
      .modal{position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;background:#0008;backdrop-filter:blur(2px)}
      .sheet{width:min(760px,94vw);max-height:85vh;overflow:auto;overscroll-behavior:contain;border-radius:16px;
             background:var(--card-background-color);box-shadow:0 12px 40px #0006}
      .shead{position:sticky;top:0;z-index:1;display:flex;gap:8px;align-items:center;padding:12px 16px;
             background:var(--card-background-color);border-bottom:1px solid var(--line)}
      .shead b{flex:0 0 auto;font-size:16px}
      .shead input{flex:1 1 120px}
      .sbody{padding:4px 16px 16px}
      .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:6px}
      .grid button{height:48px;padding:0}
      .toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10;max-width:90vw;padding:10px 18px;
             border-radius:12px;font-size:14px;background:var(--primary-text-color);color:var(--card-background-color);
             box-shadow:0 4px 16px #0005;animation:up .2s}
      .toast.err{background:var(--bad);color:#fff}
      @keyframes up{from{opacity:0;transform:translate(-50%,8px)}}

      /* ===== Bố cục: màn hình mô phỏng (trái) + bảng thuộc tính (phải) ===== */
      .cq{container-type:inline-size}
      .studio{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:start;margin-top:6px}
      @container (min-width:940px){
        .studio{grid-template-columns:minmax(0,1fr) 340px;gap:20px}
        .insp{position:sticky;top:60px}
      }
      .pvcol,.insp{min-width:0;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--card-background-color);box-shadow:0 1px 3px #0000000f}
      .pvh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
      .pvh b{margin-right:auto;font-size:15px;font-weight:500}
      .chip{padding:3px 9px;border-radius:999px;font-size:11px;white-space:nowrap;background:var(--secondary-background-color);color:var(--secondary-text-color)}
      .chip.warn{background:color-mix(in srgb,var(--warning-color,#ff9800) 22%,transparent);color:var(--warning-color,#e65100)}
      .chip.ok{background:color-mix(in srgb,var(--success-color,#43a047) 20%,transparent);color:var(--success-color,#2e7d32)}
      .pvbody{--k:1;display:flex;justify-content:center}
      .bezel{padding:12px;border-radius:20px;background:linear-gradient(145deg,#2d333b,#14171b);box-shadow:0 8px 24px #0005,inset 0 0 0 1px #ffffff14}
      .scrbox{width:calc(480px * var(--k));height:calc(320px * var(--k));overflow:hidden;border-radius:4px;background:#000;box-shadow:0 0 0 2px #000}
      .scr{position:relative;width:480px;height:320px;transform:scale(var(--k));transform-origin:0 0;overflow:hidden;
           background:#10151A;color:#E8EEF4;font-family:Roboto,"Segoe UI",system-ui,sans-serif;user-select:none;-webkit-user-select:none}
      .sbar{position:absolute;left:0;top:0;width:480px;height:40px;background:#1A2027}
      .ptabs{position:absolute;left:0;top:0;width:330px;height:40px;display:flex;align-items:center;gap:6px;padding:0 6px;overflow-x:auto;scrollbar-width:none}
      .ptabs::-webkit-scrollbar{display:none}
      .pt{flex:0 0 auto;height:30px;padding:0 14px;border-radius:15px;background:#252D36;font-size:16px;line-height:30px;white-space:nowrap;cursor:pointer}
      .pt.on{background:#3D8BFD}
      .pt.add{padding:0 11px;background:transparent;box-shadow:inset 0 0 0 1.5px #4A5663;color:#93A1AE;font-size:18px}
      .pt.add:hover,.ebtn:hover{background:#252D36}
      .scr .mic{position:absolute;left:336px;top:5px;display:flex}
      .scr .mic ha-icon{--mdc-icon-size:30px;color:#E8EEF4}
      .scr .clk{position:absolute;right:46px;top:0;line-height:40px;font-size:20px}
      .scr .wifi{position:absolute;right:6px;top:4px;display:flex}
      .scr .wifi ha-icon{--mdc-icon-size:32px}
      .tv{position:absolute;left:0;top:40px;width:480px;height:266px;overflow:hidden}
      .pg{position:absolute;inset:0}
      .pg.nx{animation:pgN .2s ease-out}
      .pg.pv{animation:pgP .2s ease-out}
      @keyframes pgN{from{transform:translateX(48px);opacity:.15}}
      @keyframes pgP{from{transform:translateX(-48px);opacity:.15}}
      .dv{position:absolute}
      .t{border-radius:12px;overflow:hidden;cursor:grab;transition:filter .12s}
      .t:hover{filter:brightness(1.15)}
      .t.sel{box-shadow:0 0 0 2px #10151A,0 0 0 4px #fff}
      .fp.sel{outline:2px solid #fff;outline-offset:-3px}
      .dv.dragging{opacity:.28}
      .ghost{position:fixed!important;z-index:30;pointer-events:none;opacity:.9;transform-origin:0 0;box-shadow:0 12px 26px #000a;
             font-family:Roboto,"Segoe UI",system-ui,sans-serif;color:#E8EEF4}
      .ti{position:absolute;display:flex}
      .ti ha-icon{--mdc-icon-size:32px}
      .ts{position:absolute;font-size:14px;line-height:17px;white-space:nowrap;overflow:hidden}
      .ts.big{font-size:20px;line-height:24px}
      .tn{position:absolute;left:8px;width:calc(100% - 16px);font-size:14px;line-height:17px;max-height:17px;overflow:hidden;
          display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;word-break:break-word}
      .tn.two{max-height:34px;-webkit-line-clamp:2}
      .h{position:absolute;font-size:16px;line-height:19px;color:#3D8BFD;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
      .h:hover{text-decoration:underline;text-underline-offset:3px}
      .h.sel{color:#fff;font-weight:500;text-decoration:underline;text-underline-offset:3px}
      .foot{position:absolute;left:0;right:0;bottom:5px;height:6px;display:flex;justify-content:center;gap:8px}
      .pd{position:relative;width:6px;height:6px;border-radius:3px;background:#3A4553;cursor:pointer}
      .pd.on{width:18px;background:#3D8BFD}
      .pd::after{content:"";position:absolute;inset:-8px -4px}
      .ins{position:absolute;z-index:5;border-radius:2px;background:#3D8BFD;box-shadow:0 0 8px #3D8BFD;pointer-events:none}
      .emp{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:0 24px;text-align:center;
           font-size:16px;line-height:21px;color:#93A1AE}
      .emp.hint{font-size:14px}
      .ebtn{padding:0 16px;height:32px;line-height:30px;border-radius:16px;font-size:14px;color:#3D8BFD;cursor:pointer;box-shadow:inset 0 0 0 1.5px #3D8BFD}
      .rooms{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px;margin-top:12px}
      .rooms>span{font-size:12px;color:var(--secondary-text-color);margin-right:2px}
      .rc{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border:1px solid var(--line);border-radius:999px;font-size:13px;cursor:pointer;
          background:var(--card-background-color);transition:background .12s}
      .rc:hover{background:var(--secondary-background-color)}
      .rc small{opacity:.6;font-size:11px}
      .rc.has{border-color:var(--accent);color:var(--accent)}
      .rc.on{background:var(--accent);border-color:var(--accent);color:var(--text-primary-color,#fff)}
      .rc.on:hover{background:var(--accent)}
      .rc.add{border-style:dashed;color:var(--secondary-text-color)}
      .pvnav{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:10px;font-size:13px;color:var(--secondary-text-color)}
      .pvnav .ib{height:32px;width:32px}
      .pvhint{margin-top:6px;text-align:center;font-size:12px;line-height:1.5;color:var(--secondary-text-color)}

      /* trang toàn màn hình */
      .fp{background:#10151A}
      .fp>div{position:absolute}
      .ft{font-size:16px;line-height:19px;color:#3D8BFD;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .fr{right:8px;top:5px;font-size:16px;line-height:19px;color:#E8EEF4}
      .fcap{font-size:12px;color:#93A1AE;text-align:center}
      .wxhero,.wxm .wm,.wc,.sc,.eb,.cm,.cvf,.cb{background:#141922;border:1px solid #1E2733}
      .wxhero{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border-radius:12px}
      .wxhero ha-icon{--mdc-icon-size:72px}
      .wv{font-size:16px;color:#F8FAFC}
      .wxtemp{display:flex;align-items:baseline;gap:6px;padding:0 8px}
      .wxtemp b{font-size:56px;line-height:70px;font-weight:600;color:#F8FAFC}
      .wxtemp span{font-size:20px;color:#94A3B8}
      .wxm{display:flex;flex-direction:column;gap:4px}
      .wm{display:flex;align-items:center;gap:8px;height:28px;padding:0 10px;border-radius:10px;font-size:14px;color:#F8FAFC}
      .wm .wl{flex:1;color:#94A3B8}
      .wm ha-icon{color:#38BDF8}
      .wxs{display:flex;gap:8px}
      .wc{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:10px;font-size:12px;line-height:1.15;color:#94A3B8}
      .wc b{font-size:14px;font-weight:500;color:#F8FAFC}
      .cldial{display:flex;align-items:center;justify-content:center}
      .clc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
      .clc small{font-size:14px;color:#94A3B8}
      .clc b{font-size:42px;line-height:48px;font-weight:500;color:#F8FAFC}
      .clpm{display:flex;justify-content:space-between;color:#E8EEF4}
      .clmodes{display:flex;flex-wrap:wrap;gap:8px}
      .cm{display:flex;align-items:center;justify-content:center;gap:6px;width:112px;height:40px;border-radius:10px;font-size:14px;color:#E8EEF4}
      .cvf{border-radius:12px;overflow:hidden}
      .cvf>div{position:absolute}
      .rail{left:0;right:0;top:0;height:10px;background:#3A4553}
      .roll{left:0;right:0;top:0;background:repeating-linear-gradient(#556070 0 10px,#3A4553 10px 12px)}
      .cur{top:10px;bottom:0;background:linear-gradient(90deg,#6D5BD0,#4C3FA8)}
      .cb{left:380px;width:92px;height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:12px;font-size:13px;font-weight:500}
      .sc{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:12px}
      .sc small{font-size:13px;color:#94A3B8}
      .sc b{font-size:28px;line-height:32px;font-weight:500;color:#F8FAFC}
      .eb{display:flex;align-items:flex-end;gap:3px;padding:10px;border-radius:12px}
      .eb i{flex:1;border-radius:2px 2px 0 0;background:#14B8A6;opacity:.4}
      /* ===== Bảng thuộc tính ===== */
      .insp{display:flex;flex-direction:column;gap:12px}
      .crumb{font-size:12px;color:var(--secondary-text-color);display:flex;flex-wrap:wrap;gap:4px;align-items:center;min-height:18px}
      .crumb a{cursor:pointer;color:var(--accent)}
      .crumb a:hover{text-decoration:underline}
      .crumb b{font-weight:500;color:var(--primary-text-color)}
      .itag{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--secondary-text-color)}
      .ih{display:flex;gap:8px;align-items:center}
      .ih input{flex:1 1 auto;font-size:15px;font-weight:500}
      .iconbtn{width:46px;height:46px;flex:0 0 auto;padding:0;border-radius:12px;background:var(--secondary-background-color)}
      .eid{margin-top:-6px;font-size:12px;color:var(--secondary-text-color);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .fld{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--secondary-text-color)}
      .fld select{font-size:14px;color:var(--primary-text-color)}
      .fld .cfg{height:var(--ctl);justify-content:flex-start}
      .btns{display:flex;gap:8px}
      .btns button{flex:1 1 0;min-width:0;padding:0 8px}
      .wide{width:100%}
      .ihint{margin:0;font-size:12.5px;line-height:1.55;color:var(--secondary-text-color)}
      .ihint b{color:var(--primary-text-color);font-weight:500}
      .sep{height:1px;background:var(--line);margin:2px 0}
      .addlist{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
      .addlist button{flex:1 1 auto}
      @media (max-width:600px){
        :host{padding:8px 10px 56px;--ctl:42px}
        .top{margin:0 -10px;padding:6px 10px}
        input,select{font-size:16px}            /* tránh trình duyệt di động tự phóng to khi chạm vào ô nhập */
        .tb select{max-width:none}
        .pvcol,.insp{padding:10px}
        .bezel{padding:8px}
        .sheet{width:100vw;height:100vh;max-height:100vh;border-radius:0}
        .toast{bottom:16px}
      }
    </style>
    ${s.entries.length ? "" : "<p>Chưa có màn hình nào. Vào Cài đặt → Thiết bị &amp; dịch vụ để thêm Screen Hub.</p>"}
    ${this._narrow ? `<div class="hdr"><ha-menu-button></ha-menu-button><b>Màn hình HA</b></div>` : ""}
    <div class="top">
      <div class="tb">
        <select id="entry">${s.entries.map((e) => `<option value="${e.entry_id}" ${e.entry_id === s.entry ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select>
        <span class="sp"></span>
        <button class="save" id="save" title="Lưu &amp; gửi xuống màn hình" ${s.dirty ? "" : "disabled"}>Lưu</button>
      </div>
    </div>
    ${s.entries.length ? `<div class="cq"><div class="studio">
      <section class="pvcol" id="pvcol">${this._pvHtml()}</section>
      <aside class="insp" id="insp">${this._inspHtml()}</aside>
    </div></div>` : ""}
    ${s.msg ? `<div class="toast ${/^(Lỗi|Chọn)/.test(s.msg) ? "err" : ""}">${esc(s.msg)}</div>` : ""}
    ${s.addTo ? this._addHtml() : ""}
    ${s.picker ? this._pickerHtml() : ""}
    ${s.solarCfg ? this._solarHtml() : ""}
    ${s.energyCfg ? this._energyHtml() : ""}`;
    const root = this.shadowRoot;
    root.innerHTML = html;
    clearTimeout(this._tm);
    if (s.msg) this._tm = setTimeout(() => { s.msg = ""; root.querySelector(".toast")?.remove(); }, 3500);
    const menu = root.querySelector("ha-menu-button");
    if (menu) { menu.hass = this._hass; menu.narrow = this._narrow; }    // mở thanh bên của HA trên điện thoại
    this._bind();
    this._fitPv(); this._bindPreview();
    this._pvSigLast = this._pvSig();
    if (s.addTo) { const a = root.querySelector("#addQ"); if (a) { a.focus(); a.setSelectionRange(a.value.length, a.value.length); } }
  }

  /* ================= MÀN HÌNH MÔ PHỎNG ================= */
  /* Thiết bị trong layout -> mô tả để vẽ (tên, icon, trạng thái HA hiện tại) */
  _sim(d) {
    const sm = simDev(d), st = this._hass.states[d.entity_id], dm = d.entity_id.split(".")[0];
    sm.st = st;
    sm.name = d.name || st?.attributes?.friendly_name || d.entity_id.slice(d.entity_id.indexOf(".") + 1);
    const icon = d.icon || DEFAULT_ICON[dm] || "mdi:eye";
    sm.icon = this._iconSet.has(icon) ? icon : "mdi:eye";      // icon ngoài bộ font của màn hình -> màn hình hiện mdi:eye
    return sm;
  }

  _tileHtml(it, sm, sel) {
    const L = tileLook(sm, this._hass), w = it.w, sensor = sm.type === "sensor";
    const two = textW(sm.name, 14) > w - 16;                    // tên dài hơn thẻ -> 2 dòng, như firmware
    const icon = `<span class="ti" style="${sensor ? "right" : "left"}:8px;top:${two ? -2 : 6}px;color:${L.fg}"><ha-icon icon="${esc(sm.icon)}"></ha-icon></span>`;
    const state = sm.type === "action" ? "" : sensor
      ? `<span class="ts big" style="left:8px;top:${two ? 0 : 8}px;width:${w - 52}px;color:${L.fg}">${esc(L.text)}</span>`
      : `<span class="ts" style="right:8px;top:${two ? 4 : 8}px;color:${L.fg}">${esc(L.text)}</span>`;
    return `<div class="dv t${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${it.di}" style="left:${it.x}px;top:${it.y}px;width:${w}px;height:${it.h}px;background:${L.bg};${L.dim ? "opacity:.5;" : ""}">
      ${icon}${state}<span class="tn${two ? " two" : ""}" style="color:${L.nameC};bottom:${two ? 4 : 6}px">${esc(sm.name)}</span></div>`;
  }

  _pvHtml() {
    if (!this._iconSet || !this._iconSet.size) return "";
    const s = this.s, floors = s.layout.floors, f = this._floor;
    if (s.pvFloor !== s.floor) { s.pvFloor = s.floor; s.pvIdx = 0; }
    const sims = f ? f.rooms.map((r) => r.devices.map((d) => this._sim(d))) : [];
    const pages = f ? paginateFloor(sims) : [[]];
    const loc = this._loc();
    if (s.pvJump && loc) {                                      // vừa thêm / di chuyển / chọn từ bảng: nhảy tới trang chứa mục đó
      const i = pages.findIndex((pg) => pg.some((it) => it.ri === loc.ri && (loc.di < 0 ? it.kind === "header" : it.kind !== "header" && it.di === loc.di)));
      if (i >= 0) s.pvIdx = i;
    }
    s.pvJump = false;
    s.pvIdx = Math.max(0, Math.min(pages.length - 1, s.pvIdx || 0));
    this._pv = { pages, sims, f };
    const pg = pages[s.pvIdx] || [], total = pages.length, dir = s.pvDir; s.pvDir = 0;
    const body = pg.map((it) => {
      if (it.kind === "header")
        return `<div class="h${loc && loc.di < 0 && loc.ri === it.ri ? " sel" : ""}" data-ri="${it.ri}" title="Bấm để sửa phòng" style="left:${it.x + 2}px;top:${it.y + 1}px;width:${it.w}px">${esc(f.rooms[it.ri].name)}${it.cont ? " (tiếp)" : ""}</div>`;
      const sm = sims[it.ri][it.di], sel = !!loc && loc.di >= 0 && loc.ri === it.ri && loc.di === it.di;
      if (it.kind === "page")
        return `<div class="dv fp${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${it.di}" style="left:0;top:0;width:${it.w}px;height:${it.h}px">${fullHtml(sm, f.rooms[it.ri].name, sm.name, this._hass)}</div>`;
      return this._tileHtml(it, sm, sel);
    }).join("");
    const nDev = f ? f.rooms.reduce((n, r) => n + r.devices.length, 0) : 0;
    const empty = !floors.length
      ? `<div class="emp"><div>Chưa có thiết bị nào.<br>Mở ứng dụng Home Assistant &gt; "Màn hình HA"<br>để tạo tầng, phòng và chọn thiết bị.</div><div class="ebtn" data-act="addFloor">+ Thêm tầng</div></div>`
      : f && !nDev ? `<div class="emp hint"><div>${f.rooms.length ? "Tầng này chưa có thiết bị." : "Tầng này chưa có phòng."}</div>
          <div class="ebtn" data-act="${f.rooms.length ? "addDev" : "addRoom"}">${f.rooms.length ? "+ Thêm thiết bị" : "+ Thêm phòng"}</div></div>` : "";
    const ent = s.entries.find((e) => e.entry_id === s.entry), link = ent?.connected ? "#35C759" : "#FFB300";
    const n = Math.min(total, 24), cur = Math.min(s.pvIdx, n - 1);
    const dots = total > 1 ? Array.from({ length: n }, (_, i) => `<i class="pd${i === cur ? " on" : ""}" data-pvp="${i}"></i>`).join("") : "";
    const tabs = floors.map((fl, i) => `<div class="pt${i === s.floor ? " on" : ""}" data-pvf="${i}">${esc(fl.name)}</div>`).join("")
      + `<div class="pt add" data-act="addFloor" title="Thêm tầng">+</div>`;
    const chips = f ? `<div class="rooms"><span>Phòng:</span>${f.rooms.map((r, ri) =>
      `<div class="rc${loc && loc.ri === ri ? (loc.di < 0 ? " on" : " has") : ""}" data-rc="${ri}">${esc(r.name)}<small>${r.devices.length}</small></div>`).join("")}
      <div class="rc add" data-act="addRoom">+ Phòng</div></div>` : "";
    const nobtn = (dis) => (dis ? "disabled" : "");
    return `
      <div class="pvh"><b>Màn hình mô phỏng</b><span class="chip">ES3C40P · 4.0″ · 480×320</span>
        ${s.dirty ? `<span class="chip warn" title="Màn hình thật chỉ đổi sau khi bấm Lưu">Chưa lưu</span>` : `<span class="chip ok">Đã đồng bộ</span>`}</div>
      <div class="pvbody" id="pvbody"><div class="bezel"><div class="scrbox"><div class="scr" id="scr">
        <div class="sbar"><div class="ptabs" id="ptabs">${tabs}</div>
          <span class="mic"><ha-icon icon="mdi:microphone"></ha-icon></span><span class="clk">${hhmm()}</span>
          <span class="wifi" style="color:${link}"><ha-icon icon="mdi:wifi"></ha-icon></span></div>
        <div class="tv"><div class="pg ${dir > 0 ? "nx" : dir < 0 ? "pv" : ""}" id="pg">${body}${empty}<div class="ins" id="ins" hidden></div></div></div>
        <div class="foot">${dots}</div>
      </div></div></div></div>
      <div class="pvnav"><button class="ib" id="pvPrev" title="Trang trước" ${nobtn(s.pvIdx <= 0)}>${ic("chevron-left")}</button>
        <span>${floors.length ? `Trang ${s.pvIdx + 1}/${total}` : "—"}</span>
        <button class="ib" id="pvNext" title="Trang sau" ${nobtn(s.pvIdx >= total - 1)}>${ic("chevron-right")}</button></div>
      ${chips}
      <div class="pvhint">Bấm tab tầng, tên phòng hoặc thẻ để sửa · kéo thẻ để đổi vị trí (kéo sát mép trái / phải để sang trang) · nhấp đúp thẻ để đổi icon</div>`;
  }

  /* Phóng / thu khung 480x320 cho vừa bề ngang cột màn hình và chiều cao cửa sổ */
  _fitPv() {
    const body = this.shadowRoot.querySelector("#pvbody");
    if (!body) return;
    const byW = ((body.clientWidth || 504) - 26) / SCR.W, byH = (window.innerHeight - 330) / SCR.H;
    this._k = Math.max(0.45, Math.min(1.6, byW, Math.max(1, byH)));
    body.style.setProperty("--k", this._k.toFixed(3));
    const tabs = this.shadowRoot.querySelector("#ptabs"), on = tabs?.querySelector(".pt.on");
    if (on) tabs.scrollLeft = Math.max(0, on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2);   // tab tầng đang chọn nằm giữa thanh
  }

  /* Dựng lại riêng khung màn hình (không đụng tới bảng thuộc tính) */
  _renderPreview() {
    const box = this.shadowRoot?.querySelector("#pvcol");
    if (!box || this._drag) return;
    box.innerHTML = this._pvHtml();
    this._fitPv(); this._bindPreview();
    this._pvSigLast = this._pvSig();
  }

  _renderInsp() {
    const box = this.shadowRoot?.querySelector("#insp");
    if (box) box.innerHTML = this._inspHtml();
  }

  /* Chữ ký trạng thái các thiết bị của tầng đang xem: đổi thì mới cần vẽ lại */
  _pvSig() {
    const f = this._floor;
    if (!f || !this._hass) return "";
    const ids = [];
    f.rooms.forEach((r) => r.devices.forEach((d) => { ids.push(d.entity_id); Object.values(d.sensors || {}).forEach((e) => ids.push(e)); }));
    return ids.map((e) => this._hass.states[e]?.last_updated || "").join("|");
  }

  _schedPv() {
    if (this._pvT || !this.s?.entries.length) return;
    this._pvT = setTimeout(() => {
      this._pvT = null;
      if (this._drag || this._pd) return this._schedPv();       // đang chạm / kéo: chờ
      if (this._pvSig() !== this._pvSigLast) this._renderPreview();
    }, 500);
  }

  /* Đổi mục đang chọn (tầng / phòng / thiết bị): vẽ lại màn hình + bảng thuộc tính. jump = nhảy tới trang chứa mục đó */
  _select(sel, selRoom, jump) {
    this.s.sel = sel; this.s.selRoom = selRoom; this.s.pvJump = !!jump;
    this._renderPreview(); this._renderInsp();
  }

  /* Bấm thẻ trên màn hình: không dựng lại màn hình (để nhấp đúp vẫn hoạt động), chỉ chuyển viền chọn */
  _pick(ri, di, fromPv) {
    const root = this.shadowRoot, d = this._pv?.f?.rooms[ri]?.devices[di];
    if (!d) return;
    this.s.sel = d; this.s.selRoom = null;
    root.querySelectorAll(".dv.sel,.h.sel").forEach((e) => e.classList.remove("sel"));
    root.querySelectorAll(".rc").forEach((e) => e.classList.remove("on", "has"));
    root.querySelector(`.dv[data-ri="${ri}"][data-di="${di}"]`)?.classList.add("sel");
    root.querySelector(`.rc[data-rc="${ri}"]`)?.classList.add("has");
    this._renderInsp();
    if (fromPv) this._revealInsp();
  }

  /* Bố cục một cột (điện thoại): cuộn tới bảng thuộc tính sau khi chọn */
  _revealInsp() {
    const insp = this.shadowRoot.querySelector("#insp"), pv = this.shadowRoot.querySelector("#pvcol");
    if (insp && pv && insp.getBoundingClientRect().left <= pv.getBoundingClientRect().left + 2) insp.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  _goPage(i, dir) {
    const s = this.s, n = this._pv.pages.length;
    i = Math.max(0, Math.min(n - 1, i));
    if (i === s.pvIdx) return;
    s.pvDir = dir || Math.sign(i - s.pvIdx); s.pvIdx = i;
    this._renderPreview();
  }

  _bindPreview() {
    const root = this.shadowRoot, q = (x) => root.querySelector(x), s = this.s, scr = q("#scr");
    if (!scr) return;
    q("#pvPrev")?.addEventListener("click", () => this._goPage(s.pvIdx - 1));
    q("#pvNext")?.addEventListener("click", () => this._goPage(s.pvIdx + 1));
    root.querySelectorAll("[data-pvp]").forEach((d) => d.addEventListener("click", () => this._goPage(+d.dataset.pvp)));
    root.querySelectorAll("[data-pvf]").forEach((b) => b.addEventListener("click", () => {
      s.floor = +b.dataset.pvf; s.pvIdx = 0; s.sel = s.selRoom = null; this._render(); }));
    root.querySelectorAll("[data-rc]").forEach((c) => c.addEventListener("click", () => {
      const r = this._floor?.rooms[+c.dataset.rc]; if (r) { this._select(null, r, true); this._revealInsp(); } }));
    scr.addEventListener("dblclick", (e) => {
      const el = e.target.closest(".dv"), d = el && this._pv.f.rooms[+el.dataset.ri]?.devices[+el.dataset.di];
      if (d) { s.picker = d; this._render(); }
    });
    scr.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest(".sbar,.foot,.emp")) return;
      const el = e.target.closest(".dv"), hd = e.target.closest(".h"), x0 = e.clientX, y0 = e.clientY;
      let drag = null;
      this._pd = true;
      const end = () => { this._pd = false; window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
      const mv = (ev) => {
        if (!drag && el && ev.pointerType !== "touch" && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) drag = this._dragStart(el, ev);
        if (drag) this._dragMove(drag, ev);
      };
      const up = (ev) => {
        end();
        const dx = ev.clientX - x0, dy = ev.clientY - y0, ok = ev.type === "pointerup";
        if (drag) return this._dragEnd(drag, ok);
        if (!ok) return;
        if (Math.abs(dx) > 40 && Math.abs(dx) > 2 * Math.abs(dy)) return this._goPage(s.pvIdx + (dx < 0 ? 1 : -1));   // vuốt ngang đổi trang
        if (Math.hypot(dx, dy) >= 6) return;
        if (el) this._pick(+el.dataset.ri, +el.dataset.di, true);
        else if (hd) { const r = this._floor?.rooms[+hd.dataset.ri]; if (r) { this._select(null, r, false); this._revealInsp(); } }
        else if (s.sel || s.selRoom) this._select(null, null, false);                    // bấm nền trống = chọn lại cả tầng
      };
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    });
  }

  /* ---- kéo thả thẻ để đổi vị trí / chuyển phòng ---- */
  _dragStart(el, ev) {
    const r = el.getBoundingClientRect(), g = el.cloneNode(true);
    g.classList.add("ghost"); g.classList.remove("sel", "dragging");
    g.style.left = "0"; g.style.top = "0"; g.style.width = el.offsetWidth + "px"; g.style.height = el.offsetHeight + "px";
    this.shadowRoot.appendChild(g);
    el.classList.add("dragging");
    this._drag = true;
    return { g, ri: +el.dataset.ri, di: +el.dataset.di, ox: ev.clientX - r.left, oy: ev.clientY - r.top, tgt: null, edge: 0, et: 0 };
  }

  _dragMove(dr, ev) {
    const root = this.shadowRoot, k = this._k || 1, ins = root.querySelector("#ins"), scr = root.querySelector("#scr");
    dr.g.style.transform = `translate(${ev.clientX - dr.ox}px,${ev.clientY - dr.oy}px) scale(${k})`;
    /* giữ sát mép trái / phải 0,7 giây -> sang trang bên cạnh */
    const sr = scr.getBoundingClientRect(), edge = ev.clientX < sr.left + 28 * k ? -1 : ev.clientX > sr.right - 28 * k ? 1 : 0;
    if (edge !== dr.edge) {
      dr.edge = edge; clearTimeout(dr.et);
      if (edge && this._pv && this.s.pvIdx + edge >= 0 && this.s.pvIdx + edge < this._pv.pages.length)
        dr.et = setTimeout(() => {
          this._drag = false; this._goPage(this.s.pvIdx + edge); this._drag = true; dr.edge = 0;
          root.querySelector(`.dv[data-ri="${dr.ri}"][data-di="${dr.di}"]`)?.classList.add("dragging");
        }, 700);
    }
    dr.tgt = null;
    const hit = root.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".dv,.h");
    if (!hit || (hit.classList.contains("dv") && +hit.dataset.ri === dr.ri && +hit.dataset.di === dr.di)) { ins.hidden = true; return; }
    if (hit.classList.contains("h")) {                          // thả lên tiêu đề phòng = đưa lên đầu phòng đó
      dr.tgt = { ri: +hit.dataset.ri, idx: 0 };
      Object.assign(ins.style, { left: hit.offsetLeft + "px", top: hit.offsetTop + hit.offsetHeight - 3 + "px", width: "80px", height: "3px" });
    } else {
      const rect = hit.getBoundingClientRect(), after = ev.clientX > rect.left + rect.width / 2, di = +hit.dataset.di;
      dr.tgt = { ri: +hit.dataset.ri, idx: di + (after ? 1 : 0) };
      Object.assign(ins.style, { left: hit.offsetLeft + (after ? hit.offsetWidth + 1 : -4) + "px", top: hit.offsetTop + "px", width: "3px", height: hit.offsetHeight + "px" });
    }
    ins.hidden = false;
  }

  _dragEnd(dr, commit) {
    clearTimeout(dr.et);
    dr.g.remove();
    this.shadowRoot.querySelectorAll(".dragging").forEach((e) => e.classList.remove("dragging"));
    this.shadowRoot.querySelector("#ins")?.setAttribute("hidden", "");
    this._drag = false;
    const t = dr.tgt, f = this._pv?.f;
    if (!commit || !t || !f) return;
    let idx = t.idx;
    if (t.ri === dr.ri && dr.di < idx) idx--;
    if (t.ri === dr.ri && idx === dr.di) return;                // thả về đúng chỗ cũ
    const [dev] = f.rooms[dr.ri].devices.splice(dr.di, 1);
    f.rooms[t.ri].devices.splice(idx, 0, dev);
    this.s.sel = dev; this.s.selRoom = null; this.s.pvJump = true; this._touch();
  }

  /* ================= BẢNG THUỘC TÍNH ================= */
  _inspHtml() {
    const s = this.s, f = this._floor;
    if (!s.entries.length) return "";
    if (!f) return `<div class="itag">Chưa có tầng nào</div>
      <p class="ihint">Hãy tạo tầng đầu tiên. Sau đó thêm phòng và thiết bị ngay trên màn hình mô phỏng bên cạnh.</p>
      <button class="save wide" data-act="addFloor">${ic("plus")}<span>Thêm tầng</span></button>`;
    const loc = this._loc(), L = s.layout.floors;
    const room = loc ? f.rooms[loc.ri] : null, dev = loc && loc.di >= 0 ? room.devices[loc.di] : null;
    const sel = (field, opts, cur) => `<select data-f="${field}">${opts.map(([v, t]) => `<option value="${v}" ${String(cur) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    const fld = (label, inner) => `<label class="fld"><span>${label}</span>${inner}</label>`;
    const crumb = `<div class="crumb"><a data-act="toFloor">${esc(f.name)}</a>${room ? ` › ${dev ? `<a data-act="toRoom">${esc(room.name)}</a> › <b>${esc(dev.name || this._sim(dev).name)}</b>` : `<b>${esc(room.name)}</b>`}` : ""}</div>`;

    if (dev) {
      const eid = dev.entity_id, dm = eid.split(".")[0], virtual = dm === "solar" || dm === "energy";
      let opts = "";
      if (dm === "cover") opts += fld("Kiểu hiển thị", sel("coverStyle", COVER_STYLES, dev.cover_style || this._defaultCover(eid)))
        + fld("Kích thước thẻ", sel("coverSize", CARD_SIZES, dev.cover_size || "full"));
      if (dm === "climate") opts += fld("Kích thước thẻ", sel("climateStyle", CARD_SIZES, dev.climate_style || "full"));
      if (dm === "weather") opts += fld("Kích thước thẻ", sel("weatherStyle", WEATHER_STYLES, dev.weather_style || "compact"));
      if (dm === "solar") opts += fld("Kích thước thẻ", sel("solarStyle", SOLAR_STYLES, dev.solar_style || "compact"))
        + fld("Cảm biến Inverter", `<button class="cfg" data-act="solarCfg">${ic("cog-outline")}<span>Chọn cảm biến (${Object.values(dev.sensors || {}).filter(Boolean).length}/${SOLAR_TOTAL})</span></button>`);
      if (dm === "energy") opts += fld("Kích thước thẻ", sel("energyStyle", ENERGY_STYLES, dev.energy_style || "compact"))
        + fld("Cảm biến điện năng", `<button class="cfg" data-act="energyCfg">${ic("cog-outline")}<span>${dev.energy_sensor ? "✔ " + esc(this._stateName(dev.energy_sensor)) : "Chưa chọn"}</span></button>`);
      if (SENSOR_DOMAINS.includes(dm)) opts += fld("Độ rộng thẻ", sel("width", CARD_WIDTHS, dev.width || 1));
      return `${crumb}
        <div class="itag">Thiết bị</div>
        <div class="ih"><button class="iconbtn" data-act="pickIcon" title="Chọn icon">${this._iconCell(dev.icon || "mdi:help-circle-outline")}</button>
          <input data-f="devName" value="${esc(dev.name)}" maxlength="24" placeholder="${esc(dm === "solar" ? "Hệ thống NLMT" : dm === "energy" ? "Biểu đồ ĐNTT" : this._stateName(eid))}"></div>
        <div class="eid" title="${esc(eid)}">${virtual ? "Thiết bị ảo (không có thực thể HA)" : esc(eid)}</div>
        ${opts}
        ${fld("Thuộc phòng", sel("moveRoom", f.rooms.map((r, i) => [i, r.name]), loc.ri))}
        <div class="btns"><button data-act="dPrev" ${loc.di === 0 ? "disabled" : ""}>${ic("chevron-left")}<span>Trước</span></button>
          <button data-act="dNext" ${loc.di === room.devices.length - 1 ? "disabled" : ""}><span>Sau</span>${ic("chevron-right")}</button>
          <button class="del" data-act="delDev">${ic("delete-outline")}<span>Xóa</span></button></div>
        <div class="sep"></div>
        <button class="wide sp-dash" data-act="addDev">${ic("plus")}<span>Thêm thiết bị vào “${esc(room.name)}”</span></button>`;
    }
    if (room) return `${crumb}
        <div class="itag">Phòng</div>
        <div class="ih"><input data-f="roomName" value="${esc(room.name)}" maxlength="24" placeholder="Tên phòng"></div>
        <p class="ihint">${room.devices.length ? `Phòng có <b>${room.devices.length}</b> thiết bị. Bấm một thẻ trên màn hình để sửa thiết bị đó.` : "Phòng chưa có thiết bị."}</p>
        <button class="save wide" data-act="addDev">${ic("plus")}<span>Thêm thiết bị</span></button>
        <div class="btns"><button data-act="rUp" ${loc.ri === 0 ? "disabled" : ""}>${ic("arrow-up")}<span>Lên</span></button>
          <button data-act="rDown" ${loc.ri === f.rooms.length - 1 ? "disabled" : ""}>${ic("arrow-down")}<span>Xuống</span></button>
          <button class="del" data-act="delRoom">${ic("delete-outline")}<span>Xóa</span></button></div>`;
    return `${crumb}
        <div class="itag">Tầng</div>
        <div class="ih"><input data-f="floorName" value="${esc(f.name)}" maxlength="24" placeholder="Tên tầng"></div>
        <p class="ihint">${f.rooms.length ? `Tầng có <b>${f.rooms.length}</b> phòng.` : "Tầng chưa có phòng."} Bấm <b>tên phòng</b> hoặc chip phòng dưới màn hình để sửa phòng, bấm <b>thẻ</b> để sửa thiết bị.</p>
        <button class="save wide" data-act="addRoom">${ic("plus")}<span>Thêm phòng</span></button>
        <div class="btns"><button data-act="fUp" ${s.floor === 0 ? "disabled" : ""}>${ic("chevron-left")}<span>Trái</span></button>
          <button data-act="fDown" ${s.floor === L.length - 1 ? "disabled" : ""}><span>Phải</span>${ic("chevron-right")}</button>
          <button class="del" data-act="delFloor">${ic("delete-outline")}<span>Xóa</span></button></div>
        <div class="sep"></div>
        <button class="wide sp-dash" data-act="addFloor">${ic("plus")}<span>Thêm tầng mới</span></button>`;
  }

  /* Hành động từ các nút có data-act (màn hình + bảng thuộc tính) */
  _act(a) {
    const s = this.s, L = s.layout, f = this._floor, loc = this._loc();
    const room = loc ? f.rooms[loc.ri] : null, dev = loc && loc.di >= 0 ? room.devices[loc.di] : null;
    const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
    switch (a) {
      case "addFloor": L.floors.push({ id: uid(), name: `Tầng ${L.floors.length + 1}`, rooms: [] }); s.floor = L.floors.length - 1; s.sel = s.selRoom = null; return this._touch();
      case "addRoom": { if (!f) return;
        const r = { id: uid(), name: `Phòng ${f.rooms.length + 1}`, devices: [] }; f.rooms.push(r); s.selRoom = r; s.sel = null; s.pvJump = true; return this._touch(); }
      case "addDev": { const r = room || f?.rooms[0]; if (!r) return; s.addTo = r; s.addQ = ""; return this._render(); }
      case "toFloor": return this._select(null, null, false);
      case "toRoom": return this._select(null, room, true);
      case "delFloor": if (f && confirm(`Xóa "${f.name}" và toàn bộ phòng/thiết bị trong tầng?`)) {
        L.floors.splice(s.floor, 1); s.floor = Math.max(0, s.floor - 1); s.sel = s.selRoom = null; this._touch(); } return;
      case "fUp": if (mv(L.floors, s.floor, -1)) { s.floor--; this._touch(); } return;
      case "fDown": if (mv(L.floors, s.floor, 1)) { s.floor++; this._touch(); } return;
      case "delRoom": if (room && confirm(`Xóa phòng "${room.name}"?`)) { f.rooms.splice(loc.ri, 1); s.sel = s.selRoom = null; this._touch(); } return;
      case "rUp": if (room && mv(f.rooms, loc.ri, -1)) { s.pvJump = true; this._touch(); } return;
      case "rDown": if (room && mv(f.rooms, loc.ri, 1)) { s.pvJump = true; this._touch(); } return;
      case "dPrev": if (dev && mv(room.devices, loc.di, -1)) { s.pvJump = true; this._touch(); } return;
      case "dNext": if (dev && mv(room.devices, loc.di, 1)) { s.pvJump = true; this._touch(); } return;
      case "delDev": if (dev) { room.devices.splice(loc.di, 1); s.sel = null; s.selRoom = room; this._touch(); } return;
      case "pickIcon": if (dev) { s.picker = dev; this._render(); } return;
      case "solarCfg": if (dev) { s.solarCfg = dev; this._render(); } return;
      case "energyCfg": if (dev) { s.energyAll = false; s.energyCfg = dev; this._render(); } return;
      case "closeAdd": s.addTo = null; return this._render();
      case "addSolar": if (s.addTo) {                            // thiết bị ảo: không có entity trong HA, cảm biến chọn ở thẻ riêng
        const d = { entity_id: "solar." + uid(), name: "Hệ thống NLMT", icon: "mdi:solar-power", solar_style: "compact", sensors: {} };
        s.addTo.devices.push(d); s.solarCfg = d; s.sel = d; s.selRoom = null; s.addTo = null; s.pvJump = true; this._touch(); } return;
      case "addEnergy": if (s.addTo) {
        const d = { entity_id: "energy." + uid(), name: "Biểu đồ ĐNTT", icon: "mdi:meter-electric", energy_style: "compact", energy_sensor: "" };
        s.addTo.devices.push(d); s.energyAll = false; s.energyCfg = d; s.sel = d; s.selRoom = null; s.addTo = null; s.pvJump = true; this._touch(); } return;
    }
  }

  /* Ô nhập / ô chọn trong bảng thuộc tính. Chữ gõ cập nhật màn hình ngay; ô chọn áp dụng khi đổi */
  _onField(e, commit) {
    const t = e.target, k = t.dataset?.f;
    if (!k) return;
    const s = this.s, f = this._floor, loc = this._loc();
    if (!f) return;
    const room = loc ? f.rooms[loc.ri] : null, dev = loc && loc.di >= 0 ? room.devices[loc.di] : null;
    const text = (obj, field, keepOld) => {
      const v = t.value.trim();
      if (v || !keepOld) obj[field] = v;
      else if (commit) t.value = obj[field];                  // tên tầng / phòng không được để trống
      this._dirty(); if (!commit) this._renderPreview();
    };
    if (k === "floorName") return text(f, "name", true);
    if (k === "roomName" && room) return text(room, "name", true);
    if (k === "devName" && dev) return text(dev, "name", false);
    if (!commit || !dev) return;                              // các ô chọn chỉ xử lý khi đã chọn xong
    const v = t.value;
    if (k === "width") dev.width = parseFloat(v);
    else if (k === "coverStyle") dev.cover_style = v;
    else if (k === "coverSize") dev.cover_size = v;
    else if (k === "climateStyle") dev.climate_style = v;
    else if (k === "weatherStyle") dev.weather_style = v;
    else if (k === "solarStyle") dev.solar_style = v;
    else if (k === "energyStyle") dev.energy_style = v;
    else if (k === "moveRoom") {
      const to = f.rooms[+v];
      if (!to || to === room) return;
      room.devices.splice(loc.di, 1); to.devices.push(dev); s.pvJump = true;
    } else return;
    this._touch();
  }

  /* ================= HỘP THOẠI ================= */
  /* Thêm thiết bị vào phòng s.addTo: tìm theo tên / entity_id, thêm được nhiều thiết bị liên tiếp */
  _addListHtml() {
    const s = this.s, used = new Set(s.addTo.devices.map((d) => d.entity_id)), toks = fold(s.addQ).split(/\s+/).filter(Boolean);
    const list = this._entityIndex().filter((o) => !used.has(o.eid) && toks.every((t) => o.key.includes(t)));
    return list.length
      ? list.slice(0, 60).map((o) => `<div class="opt" data-eid="${esc(o.eid)}"><span class="oname">${esc(o.name)}</span><span class="oeid">${esc(o.eid)}</span></div>`).join("")
      : `<div class="none">Không có thiết bị phù hợp</div>`;
  }

  _addHtml() {
    const s = this.s;
    return `<div class="modal" id="addModal"><div class="sheet">
      <div class="shead"><b>Thêm vào “${esc(s.addTo.name)}”</b><input id="addQ" value="${esc(s.addQ)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Gõ tên thiết bị…">
        <button class="save" data-act="closeAdd">Xong</button></div>
      <div class="sbody">
        <div class="addlist">
          <button data-act="addSolar" title="Thẻ giám sát hệ thống năng lượng mặt trời (Inverter)">${ic("solar-power")}<span>Inverter (NLMT)</span></button>
          <button data-act="addEnergy" title="Biểu đồ điện năng tiêu thụ từng ngày trong tháng">${ic("meter-electric")}<span>Biểu đồ điện năng</span></button>
        </div>
        <div class="sugg" id="addList">${this._addListHtml()}</div>
      </div></div></div>`;
  }

  _addEid(eid) {
    const s = this.s, room = s.addTo;
    if (!room || !this._hass.states[eid] || !SUPPORTED.includes(eid.split(".")[0])) { s.msg = "Chọn thiết bị trong danh sách gợi ý"; return this._render(); }
    const dev = { entity_id: eid, name: "", icon: "" };
    if (eid.startsWith("cover.")) { dev.cover_style = this._defaultCover(eid); dev.cover_size = "compact"; }
    if (eid.startsWith("weather.")) dev.weather_style = "compact";
    if (eid.startsWith("climate.")) dev.climate_style = "compact";
    room.devices.push(dev); s.sel = dev; s.selRoom = null; s.pvJump = true; this._touch();     // hộp thoại giữ nguyên để thêm tiếp
  }

  _solarHtml() {
    const d = this.s.solarCfg, m = d.sensors || {};
    const opts = Object.keys(this._hass.states).filter((e) => /^(sensor|input_number|number)\./.test(e))
      .map((e) => `<option value="${esc(e)}">${esc(this._stateName(e))}</option>`).join("");
    return `<div class="modal" id="solarModal"><div class="sheet">
      <div class="shead"><b>Cảm biến Inverter</b><span style="flex:1"></span><button class="ib" id="closeSolar" title="Đóng">${ic("close")}</button></div>
      <div class="sbody">
        <datalist id="sensorList">${opts}</datalist>
        <div class="shint">Chọn cảm biến HA cho từng thông số (gõ tên hoặc entity_id). Ô nào không có thì để trống. Đơn vị W/kW, Wh/kWh, mV/V… được tự quy đổi.
          Hệ thống có tối đa 3 string PV; string nào không khai báo cảm biến sẽ không hiển thị.</div>
        ${SOLAR_GROUPS.map(([title, rows]) => `<h3>${esc(title)}</h3>${rows.map(([role, label, unit]) => `
          <div class="srow"><label>${esc(label)}<small>${esc(unit)}</small></label>
            <input data-role="${role}" list="sensorList" value="${esc(m[role] || "")}" autocomplete="off" autocapitalize="off" spellcheck="false"
              placeholder="sensor.…"></div>`).join("")}`).join("")}
      </div></div></div>`;
  }

  /* Cảm biến điện năng cộng dồn: ưu tiên device_class "energy" hoặc đơn vị Wh/kWh/MWh; có nút "Hiện tất cả cảm biến" */
  _energyCandidates(q) {
    const toks = fold(q || "").split(/\s+/).filter(Boolean), all = this.s.energyAll;
    return Object.keys(this._hass.states).filter((e) => e.startsWith("sensor."))
      .filter((e) => { const a = this._hass.states[e].attributes || {};
        return all || a.device_class === "energy" || ENERGY_UNITS.includes(a.unit_of_measurement); })
      .map((e) => { const name = this._stateName(e); return { eid: e, name, key: fold(name + " " + e) }; })
      .filter((o) => toks.every((t) => o.key.includes(t)))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }

  _energySuggHtml(q) {
    const list = this._energyCandidates(q);
    return list.length ? list.slice(0, 40).map((o) => { const st = this._hass.states[o.eid];
      return `<div class="opt" data-eid="${esc(o.eid)}"><span class="oname">${esc(o.name)}</span><span class="oeid">${esc(o.eid)} · ${esc(st.state)} ${esc(st.attributes.unit_of_measurement || "")}</span></div>`; }).join("")
      : `<div class="none">Không có cảm biến phù hợp${this.s.energyAll ? "" : " (nhấn \"Hiện tất cả cảm biến\")"}</div>`;
  }

  _energyHtml() {
    const d = this.s.energyCfg, cur = d.energy_sensor, st = cur && this._hass.states[cur];
    return `<div class="modal" id="energyModal"><div class="sheet">
      <div class="shead"><b>Cảm biến điện năng</b><span style="flex:1"></span><button class="ib" id="closeEnergy" title="Đóng">${ic("close")}</button></div>
      <div class="sbody">
        <div class="shint">Chọn <b>một</b> cảm biến điện năng <b>cộng dồn</b> (kWh, Wh, MWh…). Hệ thống tự tính mức tiêu thụ từng ngày bằng hiệu giữa các lần đọc rồi lưu lại,
          nên biểu đồ chỉ có số liệu từ lúc chọn cảm biến. Đơn vị Wh/kWh/MWh được tự quy đổi; cảm biến bị reset về 0 cũng được xử lý.</div>
        <h3>Đang chọn</h3>
        <div class="srow" style="grid-template-columns:1fr auto">
          <div>${cur ? `<b>${esc(this._stateName(cur))}</b><small style="display:block;opacity:.6">${esc(cur)}${st ? " · " + esc(st.state) + " " + esc(st.attributes.unit_of_measurement || "") : " · không tìm thấy trong HA"}</small>` : `<span style="opacity:.6">Chưa chọn cảm biến</span>`}</div>
          ${cur ? `<button class="ib del" id="energyClear" title="Bỏ chọn">${ic("close")}</button>` : ""}
        </div>
        <h3>Tìm cảm biến</h3>
        <div class="addRow"><input id="energyQ" style="flex:1 1 200px" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Gõ tên hoặc entity_id…">
          <button id="energyAll">${this.s.energyAll ? "Chỉ cảm biến điện năng" : "Hiện tất cả cảm biến"}</button></div>
        <div class="sugg" id="energySugg">${this._energySuggHtml("")}</div>
      </div></div></div>`;
  }

  _pickerHtml() {
    const cats = {};
    this.s.icons.forEach((i) => (cats[i.cat] ||= []).push(i));
    return `<div class="modal" id="modal"><div class="sheet">
      <div class="shead"><b>Chọn icon</b><input id="iconQ" placeholder="Tìm icon…" autocomplete="off" autocapitalize="off" spellcheck="false">
        <button id="noIcon">Mặc định</button><button class="ib" id="closePick" title="Đóng">${ic("close")}</button></div>
      <div class="sbody">${Object.entries(cats).map(([c, list]) => `<div class="cat"><h3>${esc(c)}</h3><div class="grid">
        ${list.map((i) => `<button data-icon="${i.name}" title="${i.name.slice(4)}">${this._iconCell(i.name)}</button>`).join("")}
      </div></div>`).join("")}</div></div></div>`;
  }

  _bind() {
    const q = (sel) => this.shadowRoot.querySelector(sel);
    const all = (sel) => [...this.shadowRoot.querySelectorAll(sel)];

    q("#entry")?.addEventListener("change", async (e) => { await this._load(e.target.value); this._render(); });
    q("#save")?.addEventListener("click", () => this._save());

    /* hộp thoại thêm thiết bị */
    const aq = q("#addQ"), al = q("#addList");
    if (aq) {
      aq.addEventListener("input", () => { this.s.addQ = aq.value; al.innerHTML = this._addListHtml(); });
      aq.addEventListener("keydown", (e) => { if (e.key === "Enter") { const o = al.querySelector(".opt"); if (o) this._addEid(o.dataset.eid); } });
      al.addEventListener("click", (e) => { const o = e.target.closest(".opt"); if (o) this._addEid(o.dataset.eid); });
      q("#addModal").addEventListener("click", (e) => { if (e.target.id === "addModal") { this.s.addTo = null; this._render(); } });
    }

    const closeSolar = () => { this.s.solarCfg = null; this._render(); };
    q("#closeSolar")?.addEventListener("click", closeSolar);
    q("#solarModal")?.addEventListener("click", (e) => { if (e.target.id === "solarModal") closeSolar(); });
    all("[data-role]").forEach((inp) => inp.addEventListener("change", () => {
      const d = this.s.solarCfg; d.sensors ||= {};
      const v = inp.value.trim().toLowerCase();
      if (v) d.sensors[inp.dataset.role] = v; else delete d.sensors[inp.dataset.role];
      this._dirty();                                          // không dựng lại giao diện để khỏi mất tiêu điểm ô nhập
    }));
    const closeEnergy = () => { this.s.energyCfg = null; this._render(); };
    q("#closeEnergy")?.addEventListener("click", closeEnergy);
    q("#energyModal")?.addEventListener("click", (e) => { if (e.target.id === "energyModal") closeEnergy(); });
    q("#energyClear")?.addEventListener("click", () => { this.s.energyCfg.energy_sensor = ""; this._touch(); });
    const eq = q("#energyQ"), esg = q("#energySugg");
    if (eq) {
      eq.addEventListener("input", () => { esg.innerHTML = this._energySuggHtml(eq.value); });
      q("#energyAll").addEventListener("click", () => { this.s.energyAll = !this.s.energyAll; this._render(); });
      esg.addEventListener("click", (e) => { const o = e.target.closest(".opt"); if (!o) return;
        this.s.energyCfg.energy_sensor = o.dataset.eid; this.s.energyCfg = null; this._touch(); });
    }
    const closePick = () => { this.s.picker = null; this._render(); };
    q("#closePick")?.addEventListener("click", closePick);
    q("#modal")?.addEventListener("click", (e) => { if (e.target.id === "modal") closePick(); });
    const iq = q("#iconQ");
    iq?.addEventListener("input", () => {      // lọc icon theo tên, ẩn nhóm không còn icon nào
      const t = fold(iq.value).trim();
      all("[data-icon]").forEach((b) => { b.hidden = !!t && !fold(b.title).includes(t); });
      all(".cat").forEach((c) => { c.hidden = !c.querySelector("[data-icon]:not([hidden])"); });
    });
    q("#noIcon")?.addEventListener("click", () => { this.s.picker.icon = ""; this.s.picker = null; this._touch(); });
    all("[data-icon]").forEach((b) => b.addEventListener("click", () => {
      this.s.picker.icon = b.dataset.icon; this.s.picker = null; this._touch(); }));
  }
}
customElements.define("screen-hub-panel", ScreenHubPanel);
