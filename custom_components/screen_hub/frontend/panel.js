/* Panel cấu hình Screen Hub: thao tác trực tiếp trên màn hình mô phỏng. Không cần build, chỉ JS thuần. */
const SUPPORTED = ["switch","light","fan","input_boolean","automation","lock","cover",
                   "scene","script","button","input_button","sensor","binary_sensor","climate","weather","media_player"];
const COVER_STYLES = [["roller", "Cửa cuốn"], ["curtain_both", "Rèm 2 bên"],
                      ["curtain_left", "Rèm 1 bên (đặt bên trái)"], ["curtain_right", "Rèm 1 bên (đặt bên phải)"]];
const HS_ROLES = [["t", "Nhiệt độ", "thermometer"], ["h", "Độ ẩm", "water-percent"], ["p", "Công suất", "flash"]];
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
const SCR = { W: 480, H: 320, BAR: 40 };
const PM = { W: 480, H: 320 - 40, pad: 8, cols: 4, tileH: 72, gap: 6, headerH: 28 };   // = PageMetrics + ui_set_layout
const SC = { bg: "#10151A", bar: "#1A2027", off: "#252D36", on: "#FFB300", sensor: "#1F3B4D", action: "#3A2F5B",
             txt: "#E8EEF4", dim: "#93A1AE", onTxt: "#1B1B1B", accent: "#3D8BFD" };
const DEFAULT_ICON = {
  light: "mdi:lightbulb", switch: "mdi:toggle-switch", fan: "mdi:fan", cover: "mdi:blinds", lock: "mdi:lock", scene: "mdi:play",
  script: "mdi:play", button: "mdi:gesture-tap-button", input_button: "mdi:gesture-tap-button", automation: "mdi:robot", sensor: "mdi:thermometer", binary_sensor: "mdi:eye", climate: "mdi:thermostat",
  media_player: "mdi:speaker", input_boolean: "mdi:toggle-switch", weather: "mdi:weather-cloudy",
  solar: "mdi:solar-power", energy: "mdi:meter-electric" };
const TOGGLE_DOMAINS = ["switch", "light", "fan", "input_boolean", "lock"];
const ACTION_DOMAINS = ["scene", "script", "button", "input_button", "automation"];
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
  let type = tileType(d.entity_id);
  let full = false;
  if (type === "weather") full = d.weather_style === "full";
  else if (type === "solar") full = d.solar_style === "full";
  else if (type === "energy") full = d.energy_style === "full";
  else if (type === "cover") full = (d.cover_size || "full") !== "compact";
  else if (type === "climate") full = (d.climate_style || "full") !== "compact";
  return { d, eid: d.entity_id, type, full, span: type === "sensor" ? Math.round(parseFloat(d.width || 1) * 2) : 2 };
}

/* Bố cục MỘT cột dọc gồm các TRANG nối tiếp, mỗi trang cao PM.H - chuyển nguyên văn từ layout_floor_column() (paginate.cpp, main_2).
   Mỗi phòng bắt đầu ở trang mới; thiết bị "toàn màn hình" thành thẻ mini 2 ô ngang x 3 ô dọc (kind "page"), bên phải là thẻ mini kế tiếp
   hoặc tối đa 3 hàng thẻ nhỏ. y của mọi item là toạ độ trong cả cột. Trả về {items, pages, total}. */
function columnLayout(rooms) {
  const m = PM, items = [], units = m.cols * 2, rowW = m.W - 2 * m.pad + m.gap;
  const tileW = Math.trunc((m.W - 2 * m.pad - m.gap * (m.cols - 1)) / m.cols);
  const miniW = 2 * tileW + m.gap, miniH = 3 * m.tileH + 2 * m.gap, top = 2;
  let base = 0, y = top, pages = 1, started = false;
  const newPage = () => { base += m.H; y = top; pages++; };
  const fits = (h) => y + h <= m.H;
  const header = (ri, cont) => { items.push({ kind: "header", ri, cont, x: m.pad, y: base + y, w: m.W - 2 * m.pad, h: m.headerH }); y += m.headerH; };
  rooms.forEach((devs, ri) => {
    const n = devs.length;
    if (!n) return;
    if (started) newPage();
    started = true;
    header(ri, false);
    let di = 0;
    while (di < n) {
      if (devs[di].full) {
        if (!fits(miniH)) { newPage(); header(ri, true); }
        items.push({ kind: "page", ri, di, x: m.pad, y: base + y, w: miniW, h: miniH });
        di++;
        const rx = m.pad + miniW + m.gap;
        if (di < n && devs[di].full) {
          items.push({ kind: "page", ri, di, x: rx, y: base + y, w: miniW, h: miniH }); di++;
        } else {
          const rrow = miniW + m.gap;
          for (let rows = 0; rows < 3 && di < n && !devs[di].full; rows++) {
            let used = 0;
            while (di < n && !devs[di].full) {
              const span = Math.max(2, Math.min(4, devs[di].span));
              if (used > 0 && used + span > 4) break;
              items.push({ kind: "tile", ri, di, x: rx + Math.trunc(used * rrow / 4), y: base + y + rows * (m.tileH + m.gap),
                           w: Math.trunc(span * rrow / 4) - m.gap, h: m.tileH });
              used += span; di++;
            }
          }
        }
        y += miniH + m.gap;
        continue;
      }
      let e = di;
      while (e < n && !devs[e].full) e++;
      while (di < e) {
        if (!fits(m.tileH)) { newPage(); header(ri, true); }
        let used = 0;
        while (di < e) {
          const span = Math.max(2, Math.min(units, devs[di].span));
          if (used > 0 && used + span > units) break;
          items.push({ kind: "tile", ri, di, x: m.pad + Math.trunc(used * rowW / units), y: base + y,
                       w: Math.trunc(span * rowW / units) - m.gap, h: m.tileH });
          used += span; di++;
        }
        y += m.tileH + m.gap;
      }
    }
  });
  return { items, pages, total: pages * m.H };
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

/* ---------- Thẻ MINI của thiết bị "Toàn màn hình" (228x228) - cùng toạ độ với ui_mini.cpp ---------- */
const fp = (cls, st, inner) => `<div class="${cls}" style="${st}">${inner}</div>`;
const fmtP = (w) => !Number.isFinite(w) ? "--" : Math.abs(w) >= 1000 ? (w / 1000).toFixed(2) + " kW" : Math.round(w) + " W";
const fmtK = (k) => !Number.isFinite(k) ? "--" : (k >= 100 ? k.toFixed(0) : k >= 10 ? k.toFixed(1) : k.toFixed(2)) + " kWh";

function miniHtml(sm, w, h, H) {
  const st = sm.st, a = st?.attributes || {}, s = st ? String(st.state) : "", P = 14, HEAD = 38;
  const unav = !st || s === "unavailable" || s === "unknown", on = !unav && s !== "off" && s !== "";
  const ic = (n, px = 24) => `<ha-icon icon="mdi:${n}" style="--mdc-icon-size:${px}px"></ha-icon>`;
  const L = (cls, x, y, txt, extra = "") => `<span class="${cls}" style="left:${x}px;top:${y}px;${extra}">${txt}</span>`;
  const btn = (i, x, y, bw, bh, bg, fg, r = 14) => fp("mb", `left:${x}px;top:${y}px;width:${bw}px;height:${bh}px;background:${bg};color:${fg};border-radius:${r}px`, ic(i, 24));
  const cell = (label, v, x, y, cw) => fp("mc", `left:${x}px;top:${y}px;width:${cw}px`, `<i>${label}</i><b>${esc(v)}</b>`);
  let body = "";
  const by = h - P - 60, bw3 = Math.trunc((w - 2 * P - 16) / 3), cw = Math.trunc((w - 2 * P - 8) / 2), cy = h - P - 44;
  if (sm.type === "cover") {
    const style = sm.d.cover_style || ((a.device_class && ["curtain", "blind", "shade", "awning"].includes(a.device_class)) ? "curtain_both" : "roller");
    let pos = fnum(a.current_position);
    if (!Number.isFinite(pos)) pos = s === "open" ? 100 : s === "closed" ? 0 : -1;
    const roller = style === "roller";
    const cap = s === "opening" ? "Đang mở" : s === "closing" ? "Đang đóng" : s === "closed" ? "Đã đóng" : (s === "open" && pos === 100) ? "Đã mở" : s === "unavailable" ? "Mất kết nối" : "";
    const moving = s === "opening" || s === "closing", txt = pos < 0 ? "--" : String(Math.round(pos));
    body = fp("mbig", `left:${P}px;top:${HEAD}px`, `${txt}<small>%</small>`) +
      L("mdim", P, HEAD + 66, esc(cap), moving ? "color:#FFB300" : "") +
      fp("mtrack", `left:${P}px;top:${by - 22}px;width:${w - 2 * P}px`, `<i style="width:${pos < 0 ? 0 : pos}%"></i>`) +
      btn(roller ? "arrow-up-bold" : "arrow-expand-horizontal", P, by, bw3, 60, "#252D36", "#3AAEFF") +
      btn("stop", P + bw3 + 8, by, bw3, 60, "#2E2615", "#FFB300") +
      btn(roller ? "arrow-down-bold" : "arrow-collapse-horizontal", P + 2 * (bw3 + 8), by, bw3, 60, "#252D36", "#8A8CF5");
  } else if (sm.type === "climate") {
    const mode = on ? s : "off", tt = fnum(a.temperature), ct = fnum(a.current_temperature);
    const col = { cool: "#38BDF8", heat: "#F97316", dry: "#2DD4BF", fan_only: "#34D399" }[mode] || "#FBBF24";
    const status = !st ? "Đang chờ dữ liệu" : unav ? "Mất kết nối" : !on ? "Đã tắt" : Number.isFinite(ct) ? `${HVAC_VI[mode] || mode}  ·  Phòng ${ct.toFixed(0)}°` : (HVAC_VI[mode] || mode);
    const half = Number.isFinite(tt) && Math.abs(tt - Math.round(tt)) >= 0.05;
    body = L("mdim", P, HEAD + 2, esc(status), `color:${on ? col : "#93A1AE"};width:${w - 2 * P}px`) +
      btn("minus", P, HEAD + 22 + 28, 48, 48, "#252D36", "#E8EEF4", 24) + btn("plus", w - P - 48, HEAD + 22 + 28, 48, 48, "#252D36", "#E8EEF4", 24) +
      fp("mtemp", `left:0;top:${HEAD + 22}px;width:${w}px;color:${on ? "#E8EEF4" : "#5B6773"}`, `${Number.isFinite(tt) ? Math.floor(tt + 0.001) : "--"}<small>${Number.isFinite(tt) ? (half ? ".5°C" : "°C") : "°C"}</small>`) +
      btn("power", P, by, bw3, 60, on ? "#14532D" : "#252D36", on ? "#4ADE80" : "#93A1AE") +
      btn(HVAC_ICON[on ? mode : "cool"] || "autorenew", P + bw3 + 8, by, bw3, 60, "#252D36", on ? col : "#5B6773") +
      btn("fan", P + 2 * (bw3 + 8), by, bw3, 60, "#252D36", on ? "#E8EEF4" : "#5B6773");
  } else if (sm.type === "weather") {
    const known = st && !unav, wx = known ? (WX[s] || WX.cloudy) : null;
    const t = fnum(a.temperature), fc = Array.isArray(a.forecast) && a.forecast[0] ? a.forecast[0] : null;
    const hi = fc ? fnum(fc.temperature) : NaN, lo = fc ? fnum(fc.templow) : NaN;
    const sub = Number.isFinite(hi) && Number.isFinite(lo) ? `Cao ${Math.round(hi)}°  ·  Thấp ${Math.round(lo)}°` : "";
    const num = (v, unit) => Number.isFinite(fnum(v)) ? Math.round(fnum(v)) + unit : "--";
    body = fp("mwx", `left:${P}px;top:${HEAD}px;color:${wx ? wx[1] : "#5B6773"}`, wx ? ic("weather-" + wx[0], 72) : "") +
      fp("mbig", `left:${P + 86}px;top:${HEAD - 4}px`, `${Number.isFinite(t) ? Math.round(t) : "--"}<small>°C</small>`) +
      L("m16", P, HEAD + 80, esc(wx ? wx[2] : "Đang chờ dữ liệu"), `width:${w - 2 * P}px`) + L("mdim", P, HEAD + 104, esc(sub)) +
      cell("Độ ẩm", num(a.humidity, "%"), P, cy, cw) + cell("Gió", num(a.wind_speed, " km/h"), P + cw + 8, cy, cw);
  } else if (sm.type === "solar") {
    const g = (r) => powerW(H, (sm.d.sensors || {})[r]), sv = (r) => fnum(H.states[(sm.d.sensors || {})[r]]?.state);
    const pv = solarTotal(H, sm.d), gi = g("grid_import_power"), ge = g("grid_export_power"), soc = sv("battery_soc");
    const gp = Number.isFinite(gi) || Number.isFinite(ge) ? (ge || 0) - (gi || 0) : NaN;
    const y2 = h - P - 44, y1 = y2 - 52;
    body = fp("mbig solar", `left:${P}px;top:${HEAD - 6}px;width:${w - 2 * P}px`, esc(fmtP(pv))) + L("mdim", P, HEAD + 58, "Công suất điện mặt trời") +
      cell("Hôm nay", fmtK(sv("yield_today")), P, y1, cw) + cell("Pin", Number.isFinite(soc) ? Math.round(soc) + "%" : "--", P + cw + 8, y1, cw) +
      cell("Tải nhà", fmtP(g("load_power")), P, y2, cw) + cell("Lưới điện", Number.isFinite(gp) ? (gp >= 0 ? "Phát " : "Lấy ") + fmtP(Math.abs(gp)) : "--", P + cw + 8, y2, cw);
  } else {
    const gh = 38, gy = HEAD + 84, bw = Math.trunc((w - 2 * P - 36) / 7);
    const bars = Array.from({ length: 7 }, (_, i) => fp("mbar" + (i === 6 ? " last" : ""), `left:${P + i * (bw + 6)}px;top:${gy + gh - Math.round(gh * (0.35 + ((i * 37) % 60) / 100))}px;width:${bw}px;height:${Math.round(gh * (0.35 + ((i * 37) % 60) / 100))}px`, "")).join("");
    body = fp("mbig energy", `left:${P}px;top:${HEAD - 6}px;width:${w - 2 * P}px`, "-- kWh") + L("mdim", P, HEAD + 58, "Điện năng hôm nay") + bars +
      cell("Tháng này", "--", P, cy, cw) + cell("Tháng trước", "--", P + cw + 8, cy, cw);
  }
  const bs = 32;
  return L("mname", P, 12, esc(sm.name), `width:${w - P - bs - 18}px`) +
    fp("mopen", `left:${w - 10 - bs}px;top:6px;width:${bs}px;height:${bs}px`, ic("fullscreen", 24)) + body;
}

const hhmm = () => { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };

/* Nhận diện kiểu màn hình theo tên thiết bị khi thêm vào HA: "Screen Hub P4" -> P4 1024x600; "Màn hình HA 4inch" (hoặc tên khác) -> 4 inch 480x320 */
const modelOf = (title, ver) => (/p4/i.test(String(ver || "")) || /(^|[^a-z0-9])p4([^a-z0-9]|$)/i.test(String(title || ""))) ? "p4" : "s3";

/* ================= MÀN HÌNH ESP32-P4 1024x600 - giao diện "Plum & Cream" (firmware Screen Hub HA: sh_ui.cpp / sh_mini.cpp / sh_detail.cpp) =================
   Bản xem trước chỉ-đọc theo trạng thái thật của HA: Trang chủ (thẻ Tầng khi có >= 2 tầng, thẻ Phòng khi chỉ có 1 tầng) -> bấm phòng mở khay thiết bị (lưới 5 cột)
   -> nút chỉnh (thanh trượt) mở màn hình điều khiển chi tiết. Bấm một ô thiết bị = chọn nó để sửa ở bảng bên phải. */
const P4N = { floorsPerPage: 3, roomsPerPage: 4, cols: 5, sheetH: 470, rowH: 136, gap: 12 };
const WD = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const p4Date = () => { const d = new Date(); return `${WD[d.getDay()]}, ${d.getDate()} tháng ${d.getMonth() + 1}`.toUpperCase(); };
const p4I = (n, px = 24, c = "") => `<ha-icon icon="mdi:${n}" style="--mdc-icon-size:${px}px${c ? ";color:" + c : ""}"></ha-icon>`;
const p4IsLight = (sm) => sm.type === "toggle" && sm.eid.startsWith("light.");
const p4On = (sm) => {
  const s = sm.st ? String(sm.st.state) : "";
  return sm.type === "toggle" ? isOn(s) : sm.type === "fan" ? s === "on" : sm.type === "climate" ? !!s && !["off", "unavailable", "unknown"].includes(s)
    : sm.type === "media" ? s === "playing" || s === "paused" || s === "idle" || s === "on" : sm.type === "cover" ? s === "open" || s === "opening" || s === "closing" || fnum(sm.st?.attributes?.current_position) > 0 : false;
};
const P4_DETAIL = ["toggle", "fan", "media", "climate", "cover", "weather", "solar", "energy"];
const p4Unav = (sm) => !sm.st || ["unavailable", "unknown"].includes(String(sm.st.state));
const p4Pct = (st) => { const b = fnum(st?.attributes?.brightness); return Number.isFinite(b) ? Math.max(1, Math.round(b / 2.55)) : NaN; };
const p4Hvac = { cool: "Làm lạnh", heat: "Sưởi", dry: "Hút ẩm", fan_only: "Quạt", auto: "Tự động", heat_cool: "Tự động", off: "Tắt" };
const p4HvacIc = { cool: "snowflake", heat: "fire", dry: "water-percent", fan_only: "fan", auto: "autorenew", heat_cool: "autorenew", off: "power" };
const p4FanVi = { auto: "Tự động", low: "Thấp", medium: "Vừa", mid: "Vừa", high: "Cao", quiet: "Êm", silent: "Êm", turbo: "Mạnh", strong: "Mạnh", off: "Tắt" };
const p4Num = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d).replace(".", ",") : "--";
const p4W = (w) => !Number.isFinite(w) ? "--" : Math.abs(w) >= 1000 ? p4Num(w / 1000, 2) + " kW" : Math.round(w) + " W";
const p4K = (k) => Number.isFinite(k) ? p4Num(k, 1) + " kWh" : "--";

/* ô thiết bị đơn giản (cảm biến số được gộp lên đầu khay như viên thuốc) */
const p4Listed = () => true;   // mọi thiết bị (kể cả cảm biến số) đều là thẻ trong khay
const p4Span = (sm) => ["climate", "cover", "media", "weather", "solar", "energy", "clock"].includes(sm.type) ? 2 : 1;

/* Thông tin tóm tắt của thiết bị: dòng phụ cho ô trong khay */
function p4Sub(sm, H) {
  const st = sm.st, a = st?.attributes || {}, s = st ? String(st.state) : "";
  if (!st) return "Chưa có dữ liệu";
  if (p4Unav(sm)) return "Mất kết nối";
  switch (sm.type) {
    case "toggle": { if (!isOn(s)) return "Tắt"; const p = p4Pct(st); return Number.isFinite(p) ? `Bật · ${p}%` : "Bật"; }
    case "fan": { const p = fnum(a.percentage); return s !== "on" ? "Tắt" : p > 0 ? `Bật · ${Math.round(p)}%` : "Bật"; }
    case "climate": { const t = fnum(a.temperature); return s === "off" ? "Tắt" : `${p4Hvac[s] || s}${Number.isFinite(t) ? " · " + p4Num(t, 0) + "°" : ""}`; }
    case "cover": { const p = fnum(a.current_position); return s === "opening" ? "Đang mở" : s === "closing" ? "Đang đóng" : Number.isFinite(p) ? (p === 0 ? "Đóng" : p === 100 ? "Mở" : "Mở " + Math.round(p) + "%") : s === "open" ? "Mở" : "Đóng"; }
    case "media": return a.media_title || (s === "playing" ? "Đang phát" : s === "paused" ? "Tạm dừng" : "Sẵn sàng");
    case "weather": { const w = WX[s] || WX.cloudy; return `${w[2]}`; }
    case "solar": { const t = solarTotal(H, sm.d); return Number.isFinite(t) ? p4W(t) : "--"; }
    case "energy": return "Điện năng";
    case "action": { const e = sm.d?.entity_id || ""; return e.startsWith("scene.") ? "Chạm để kích hoạt" : /^(input_)?button\./.test(e) ? "Chạm để nhấn" : "Chạm để chạy"; }
    default: return sensorText(st);
  }
}
const p4Wx = (st) => { const s = st ? String(st.state) : "", w = WX[s] || WX.cloudy; return { ic: "weather-" + w[0], color: w[1], text: w[2], short: w[2].replace(/^Trời quang, /, "").replace(/ đẹp$/, "") }; };
const p4WxShort = { sunny: "Nắng", "clear-night": "Trời đêm", partlycloudy: "Ít mây", cloudy: "Nhiều mây", rainy: "Mưa", pouring: "Mưa to", lightning: "Dông", "lightning-rainy": "Mưa dông", snowy: "Tuyết", "snowy-rainy": "Mưa tuyết", hail: "Mưa đá", fog: "Sương mù", windy: "Có gió", "windy-variant": "Gió, mây", exceptional: "Bất thường" };

/* ---- trang chủ ---- */
function p4Counts(sims) {
  let lon = 0, ltot = 0, rooms = 0;
  sims.forEach((devs) => { if (devs.length) rooms++; devs.forEach((sm) => { if (p4IsLight(sm)) { ltot++; if (p4On(sm)) lon++; } }); });
  return { lon, ltot, rooms };
}
function p4Head(ctx) {
  const { H, allSims, link } = ctx;
  let lon = 0; allSims.forEach((fs) => { lon += p4Counts(fs).lon; });
  const flat = allSims.flat(2), wx = flat.find((sm) => sm.type === "weather"), so = flat.find((sm) => sm.type === "solar");
  let wxp = "", pwp = "";
  if (wx) { const t = fnum(wx.st?.attributes?.temperature), w = p4Wx(wx.st), nm = p4WxShort[wx.st ? String(wx.st.state) : ""] || w.short;
    wxp = `<div class="pill">${p4I(w.ic, 28, w.color)}<span>${Number.isFinite(t) ? Math.round(t) + "° " + nm : "--"}</span></div>`; }
  if (so) { const t = solarTotal(H, so.d); pwp = `<div class="pill">${p4I("flash", 26)}<span>${p4W(t)}</span></div>`; }
  return `<div class="dt">${p4Date()}</div><div class="ck">${hhmm()}</div>
    <div class="st">${lon ? `<b>${lon} đèn</b> đang bật trong nhà` : "Tất cả đèn đã tắt"}</div>
    <div class="tr">${wxp}${pwp}<div class="rb cog">${p4I("cog", 26)}<i style="background:${link}"></i></div></div>
    <div class="ac"><div class="ch">Bật hết</div><div class="ch on">Tắt hết</div></div>`;
}
const p4Tabs = (sims) => sims.map((d, ri) => (d.length ? ri : -1)).filter((ri) => ri >= 0);
const p4Chunk = (arr, n) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o.length ? o : [[]]; };

function p4FloorCard(fl, fi, fsims) {
  const c = p4Counts(fsims), on = c.lon > 0;
  const names = fl.rooms.filter((r) => r.devices.length).map((r) => r.name), chips = names.slice(0, 2).map((n) => `<span>${esc(n)}</span>`).join("") + (names.length > 2 ? `<span>+${names.length - 2}</span>` : "");
  return `<div class="card f${on ? " on" : ""}" data-n="floor" data-fi="${fi}"><small>${c.rooms} phòng${c.ltot ? ` · ${c.lon} đèn bật` : ""}</small><div class="pw ${on ? "on" : ""}">${p4I("power", 22)}</div>
    <div class="bd"><i>${p4I("layers", 50)}</i></div><b class="nm">${esc(fl.name)}</b><div class="chips">${chips}</div></div>`;
}
function p4RoomCard(room, ri, devs, H, sel) {
  const lights = devs.filter(p4IsLight), lon = lights.filter(p4On).length, on = lon > 0 || (!lights.length && devs.some((d) => p4On(d)));
  const tsen = devs.find((d) => d.type === "sensor" && /°C|°F/.test(d.st?.attributes?.unit_of_measurement || ""));
  const sub = lights.length ? `${lon}/${lights.length} đèn` : `${devs.length} thiết bị`, tt = tsen ? ` · ${Math.round(fnum(tsen.st.state))}°` : "";
  const first = devs[0], ico = lights.length ? "lightbulb" : (first?.icon || "home").replace("mdi:", "");
  const dots = devs.slice(0, 8).map((d) => `<i class="${p4On(d) ? "on" : ""}"></i>`).join("");
  return `<div class="card r${on ? " on" : ""}${sel ? " sel" : ""}" data-n="room" data-ri="${ri}"><small>${sub}${tt}</small><div class="pw ${on ? "on" : ""}">${p4I("power", 22)}</div>
    <div class="bd"><i>${p4I(ico, 46)}</i></div><b class="nm">${esc(room.name)}</b><div class="dts">${dots}</div></div>`;
}

/* ---- khay thiết bị của phòng ---- */
function p4Tile(sm, ri, di, H, sel, big) {
  const on = p4On(sm), un = p4Unav(sm), a = sm.st?.attributes || {}, s = sm.st ? String(sm.st.state) : "";
  const cls = `tile${on ? " on" : ""}${sel ? " sel" : ""}${un ? " un" : ""}`, ic = (sm.icon || "mdi:eye").replace("mdi:", "");
  const tune = sm.type === "toggle" || sm.type === "fan" ? `<span class="tnb" data-n="tune" data-ri="${ri}" data-di="${di}">${p4I("tune-variant", 20)}</span>` : "";
  const head = (sub) => `<span class="bg">${p4I(ic, 26)}</span><b>${esc(sm.name)}</b><em>${esc(sub)}</em>`;
  const wrap = (inner, w2) => `<div class="${cls}${w2 ? " w2" : ""}" data-n="tile" data-ri="${ri}" data-di="${di}">${inner}</div>`;
  switch (sm.type) {
    case "climate": { const t = fnum(a.temperature);
      return wrap(`<span class="bg">${p4I(ic, 26)}</span><b>${esc(sm.name)}</b><em>${esc(p4Sub(sm, H))}</em>
        <div class="st2"><u>${p4I("minus", 22)}</u><span>${Number.isFinite(t) ? Math.round(t) + "°" : "--"}</span><u>${p4I("plus", 22)}</u></div>`, true); }
    case "cover": { const p = fnum(a.current_position);
      return wrap(`<span class="bg">${p4I(ic, 26)}</span><b>${esc(sm.name)}</b><em>${esc(p4Sub(sm, H))}</em>
        <div class="trk"><i style="width:${Number.isFinite(p) ? Math.max(3, p) : (s === "open" ? 100 : 0)}%"></i></div>`, true); }
    case "media": { const pl = s === "playing";
      return wrap(`<span class="bg">${p4I(ic, 26)}</span><b>${esc(sm.name)}</b><em>${esc(p4Sub(sm, H))}</em><div class="pp">${p4I(pl ? "pause" : "play", 28)}</div>`, true); }
    case "weather": { const t = fnum(a.temperature), w = p4Wx(sm.st);
      return wrap(`<span class="bg">${p4I(w.ic, 26, w.color)}</span><b>${esc(sm.name)}</b><em>${esc(p4Sub(sm, H))}</em><div class="big">${Number.isFinite(t) ? Math.round(t) + "°" : "--"}</div>`, true); }
    case "solar": case "energy":
      return wrap(`<span class="bg">${p4I(sm.type === "solar" ? "solar-panel-large" : "chart-bar", 26)}</span><b>${esc(sm.name)}</b><em>${esc(p4Sub(sm, H))}</em>
        <div class="bars">${[3, 5, 8, 11, 14, 12, 9, 6, 4, 3].map((h) => `<i style="height:${h * 2.2}px"></i>`).join("")}</div>`, true);
    case "sensor": return wrap(`<span class="bg">${p4I(ic, 26)}</span><b>${esc(sm.name)}</b><em>${esc(sensorText(sm.st))}</em>`);
    default: return wrap(`${tune}${head(p4Sub(sm, H))}`);
  }
}
function p4Sheet(ctx) {
  const { room, ri, devs, H, v, f } = ctx;
  const listed = [], nums = [];
  devs.forEach((sm, di) => (p4Listed(sm) ? listed : nums).push({ sm, di }));
  const hsKeys = ["t", "h", "p"].filter((k) => room.hs?.[k]), hsSt = hsKeys.map((k) => H.states[room.hs[k]]).filter((st) => st && st.state !== "unavailable" && st.state !== "unknown"), lights = devs.filter(p4IsLight), lon = lights.filter(p4On).length;
  const occ = []; let html = "", maxR = 0;
  const fits = (r, c, w) => c + w <= P4N.cols && [...Array(w).keys()].every((k) => !occ[r * P4N.cols + c + k]);
  listed.forEach(({ sm, di }) => {
    const w = p4Span(sm);
    for (let r = 0; r < 20; r++) { let done = false;
      for (let c = 0; c < P4N.cols; c++) if (fits(r, c, w)) { for (let k = 0; k < w; k++) occ[r * P4N.cols + c + k] = true; maxR = Math.max(maxR, r);
        const cw = (956 - (P4N.cols - 1) * P4N.gap) / P4N.cols;
        html += `<div class="slot" style="left:${c * (cw + P4N.gap)}px;top:${r * (P4N.rowH + P4N.gap)}px;width:${w * cw + (w - 1) * P4N.gap}px;height:${P4N.rowH}px">${p4Tile(sm, ri, di, H, ctx.sel && ctx.sel.ri === ri && ctx.sel.di === di)}</div>`;
        done = true; break; }
      if (done) break; }
  });
  const hsIc = { t: "thermometer", h: "water-percent", p: "flash" }[hsKeys[0]];
  const sp = hsKeys.length ? `<div class="pill sm" data-act="hsOpen" data-ri="${ri}" title="Bấm để chọn cảm biến hiển thị ở đây">${p4I(hsIc, 22)}<span>${hsSt.length ? hsSt.map((st) => esc(sensorText(st))).join(" · ") : "N/A"}</span></div>`
    : `<div class="pill sm add" data-act="hsOpen" data-ri="${ri}" title="Chỉ hiện trong bản xem trước — trên màn hình thật viên này ẩn cho tới khi chọn cảm biến">${p4I("plus", 22)}<span>Cảm biến</span></div>`;
  const pw = lights.length ? `<div class="pill sm btn">${p4I("power", 22)}<span>${lon ? "Tắt đèn phòng" : "Bật đèn phòng"}</span></div>` : "";
  return `<div class="shd" data-n="close"></div><div class="psheet"><b class="ttl">${esc(room.name)}</b><div class="hr">${sp}${pw}<div class="rb sm" data-n="close">${p4I("close", 24)}</div></div>
    <div class="tgrid" style="height:${(maxR + 1) * (P4N.rowH + P4N.gap)}px">${html}</div></div>`;
}

/* ---- màn hình chi tiết ---- */
const p4Slider = (pct, h = 56, col = "#FFC93C") => `<div class="pl" style="height:${h}px"><i style="width:calc(${Math.max(0, Math.min(100, pct))}% - 0px);background:${col}"></i><b style="left:calc(${Math.max(0, Math.min(100, pct))}% - ${Math.max(0, Math.min(100, pct)) * 0.44}px - 22px)"></b></div>`;
const p4Chip = (t, on, ic) => `<span class="chp${on ? " on" : ""}">${ic ? p4I(ic, 22) : ""}${esc(t)}</span>`;
function p4Detail(ctx) {
  const { sm, H } = ctx, st = sm.st, a = st?.attributes || {}, s = st ? String(st.state) : "", on = p4On(sm), ic = (sm.icon || "mdi:eye").replace("mdi:", "");
  let left = "", right = "", pwr = "";
  const two = (l, r) => `<div class="l">${l}</div><div class="r"><div class="rc2">${r}</div></div>`;
  if (sm.type === "toggle") {
    const p = p4Pct(st), modes = a.supported_color_modes || [], rgb = modes.some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m)), ct = modes.includes("color_temp"), br = !!modes.some((m) => m !== "onoff");
    const hue = Array.isArray(a.hs_color) ? a.hs_color[0] : NaN, col = on && Number.isFinite(hue) ? `hsl(${hue},62%,70%)` : "#FFD27A";
    left = `<div class="orb" style="background:${on ? col : "rgba(255,255,255,.18)"};opacity:${on ? 0.45 + (Number.isFinite(p) ? p : 100) / 180 : 1};box-shadow:${on ? `0 0 ${20 + (Number.isFinite(p) ? p : 100) * 0.5}px ${col}` : "none"}">${p4I(ic === "lightbulb" || !sm.icon ? "lightbulb" : ic, 120, on ? "rgba(42,27,34,.7)" : "#C9B3BB")}</div>
      <div class="bigp">${!st ? "--" : !on ? "Tắt" : br && Number.isFinite(p) ? p + "%" : "Bật"}</div>`;
    right = (br ? `<small>Độ sáng</small>${p4Slider(on && Number.isFinite(p) ? p : 0, 56, on ? "#FFC93C" : "#9A8A90")}` : "")
      + (rgb ? `<small>Màu sắc</small><div class="hue"><b style="left:${Number.isFinite(hue) ? Math.min(452, hue / 360 * 496 - 22) : -100}px"></b></div>
        <div class="sw">${[0, 28, 50, 140, 200, 270, 320].map((h) => `<i style="background:hsl(${h},65%,62%)"></i>`).join("")}</div>` : "")
      + (ct ? `<small>Nhiệt độ màu trắng</small><div class="row3">${p4Chip("Trắng ấm")}${p4Chip("Trung tính")}${p4Chip("Trắng lạnh")}</div>` : "")
      + (br || rgb ? `<small>Cảnh chiếu sáng</small><div class="row4">${p4Chip("Hiệu ứng", 0, "palette")}${p4Chip("Đọc sách", 0, "book-open-page-variant")}${p4Chip("Thư giãn", 0, "sofa")}${p4Chip("Đèn ngủ", 0, "weather-night")}</div>` : "");
    pwr = 1;
  } else if (sm.type === "fan") {
    const pc = fnum(a.percentage), step = fnum(a.percentage_step) || 33.3, n = Math.max(1, Math.min(6, Math.round(100 / step))), cur = on && pc > 0 ? Math.max(1, Math.min(n, Math.round(pc / step))) : 0;
    left = `<div class="ripl${on ? " go" : ""}"><i></i><i></i></div><div class="fanic" style="color:${on ? "#FFC93C" : "#9A8A90"}">${p4I("fan", 150)}</div><div class="bigp">${!st ? "--" : !on ? "Đã tắt" : cur ? "Tốc độ " + cur : "Đang bật"}</div>`;
    right = `<small>Tốc độ</small><div class="rowN">${[...Array(n + 1).keys()].map((i) => p4Chip(i ? String(i) : "Tắt", on ? i === cur : i === 0)).join("")}</div>`
      + (a.oscillating !== undefined || (a.preset_modes || []).length ? `<small>Chế độ</small><div class="rowN">${a.oscillating !== undefined ? p4Chip("Đảo gió", a.oscillating === true, "rotate-right") : ""}${(a.preset_modes || []).map((m) => p4Chip(({ normal: "Thường", nature: "Gió tự nhiên", sleep: "Ngủ", smart: "Tự động", auto: "Tự động", eco: "Tiết kiệm", turbo: "Mạnh" })[m] || m, a.preset_mode === m)).join("")}</div>` : "");
    pwr = 1;
  } else if (sm.type === "media") {
    const pl = s === "playing", vol = fnum(a.volume_level), srcs = a.source_list || [];
    left = `<div class="ripl${pl ? " go" : ""}" style="top:57px"><i></i><i></i></div><div class="disc">${p4I("album", 150, "#E9D8C0")}</div>`;
    right = `<b class="mt">${esc(a.media_title || (pl ? "Đang phát" : on ? "Sẵn sàng" : "Đã tắt"))}</b><span class="ma">${esc(a.media_artist || ctx.room)}</span>
      <div class="mprog"><i style="width:${Number.isFinite(fnum(a.media_position)) && fnum(a.media_duration) > 0 ? Math.round(100 * fnum(a.media_position) / fnum(a.media_duration)) : 0}%"></i></div>
      <div class="tp"><u>${p4I("skip-previous", 28)}</u><u class="pri">${p4I(pl ? "pause" : "play", 38)}</u><u>${p4I("skip-next", 28)}</u></div>
      <div class="vr">${p4I(a.is_volume_muted ? "volume-off" : "volume-high", 26)}${p4Slider(Number.isFinite(vol) ? vol * 100 : 0, 48)}</div>
      ${srcs.length ? `<small>Nguồn phát</small><div class="rowN">${srcs.slice(0, 6).map((x) => p4Chip(x, a.source === x)).join("")}</div>` : ""}`;
    pwr = 1;
  } else if (sm.type === "climate") {
    const t = fnum(a.temperature), ct = fnum(a.current_temperature), modes = (a.hvac_modes || []).filter((m) => m !== "off").concat("off"), fans = a.fan_modes || [];
    const col = on ? { cool: "#7CC6E8", heat: "#FB923C", dry: "#5EEAD4", fan_only: "#86EFAC" }[s] || "#FFC93C" : "#9A8A90";
    const act = a.hvac_action === "cooling" ? "Đang làm lạnh" : a.hvac_action === "heating" ? "Đang sưởi" : a.hvac_action === "drying" ? "Đang hút ẩm" : on ? "Đang chờ" : "Đã tắt";
    left = `<div class="act">${act}</div><div class="temp">${Number.isFinite(t) ? Math.round(t) : "--"}<sup>°C</sup></div><div class="tcur">${Number.isFinite(ct) ? "Phòng: " + p4Num(ct, 1) + "°C" : ""}</div>
      <div class="tp"><u>${p4I("minus", 28)}</u><u class="pri" style="background:${col}">${p4I("power", 36)}</u><u>${p4I("plus", 28)}</u></div>`;
    right = `<small>Chế độ hoạt động</small><div class="row3 w">${modes.map((m) => p4Chip(p4Hvac[m] || m, m === s, p4HvacIc[m] || "autorenew")).join("")}</div>`
      + (fans.length ? `<small>Tốc độ quạt</small><div class="row4">${fans.slice(0, 8).map((m) => p4Chip(p4FanVi[m] || m, a.fan_mode === m)).join("")}</div>` : "");
    pwr = 1;
  } else if (sm.type === "cover") {
    const p = fnum(a.current_position), pos = Number.isFinite(p) ? p : s === "open" ? 100 : s === "closed" ? 0 : NaN, closed = Number.isFinite(pos) ? 100 - pos : 0;
    const style = sm.cs || "roller", roller = style === "roller", both = style === "curtain_both", left_ = style === "curtain_left";
    const stack = 40 / 300 * 100, cw = roller ? 100 : both ? (stack / 2 + (50 - stack / 2) * closed / 100) : (stack + (100 - stack) * closed / 100);
    const panel = roller ? `<div class="pn rl" style="left:0;top:0;width:100%;height:${closed}%"></div>`
      : both ? `<div class="pn cu" style="left:0;top:0;height:100%;width:${cw}%"></div><div class="pn cu" style="right:0;top:0;height:100%;width:${cw}%"></div>`
      : `<div class="pn cu" style="${left_ ? "left" : "right"}:0;top:0;height:100%;width:${cw}%"></div>`;
    left = `<div class="win"><div class="gl"><i class="sun"></i><i class="h1"></i><i class="h2"></i>${panel}</div></div>`;
    const stat = s === "opening" ? "Đang mở..." : s === "closing" ? "Đang đóng..." : pos === 0 ? "Đã đóng hoàn toàn" : pos === 100 ? "Đã mở hoàn toàn" : Number.isFinite(pos) ? "Mở một phần" : s;
    right = `<div class="bigp lft">${Number.isFinite(pos) ? Math.round(pos) + "%" : "--"}</div><span class="ma">${stat}</span>
      <div class="row3 tall">${p4Chip("Mở", s === "opening", "arrow-up")}${p4Chip("Dừng", 0, "stop")}${p4Chip("Đóng", s === "closing", "arrow-down")}</div>
      <small>Kéo để đặt vị trí</small>${p4Slider(Number.isFinite(pos) ? pos : 0, 56)}<div class="row5">${[0, 25, 50, 75, 100].map((v) => p4Chip(v + "%", pos === v)).join("")}</div>`;
  } else if (sm.type === "weather") {
    const w = p4Wx(st), t = fnum(a.temperature), fc = Array.isArray(a.forecast) ? a.forecast : [];
    const M = [["Cảm giác như", fnum(a.apparent_temperature), "°"], ["Độ ẩm", fnum(a.humidity), "%"], ["Gió", fnum(a.wind_speed), " km/h"], ["UV", fnum(a.uv_index), ""], ["Áp suất", fnum(a.pressure), " hPa"], ["Lượng mưa", fnum(a.precipitation), " mm"]];
    left = `<div class="wxi">${p4I(w.ic, 96, w.color)}</div><div class="temp">${Number.isFinite(t) ? Math.round(t) : "--"}<sup>°C</sup></div><div class="wxt">${esc(w.text)}</div>`;
    right = `<div class="kg">${M.map(([l, v, u]) => `<div class="kpi"><small>${l}</small><b>${Number.isFinite(v) ? p4Num(v, v % 1 ? 1 : 0) + u : "--"}</b></div>`).join("")}</div>
      <div class="row2">${p4Chip("Theo giờ", true)}${p4Chip("Theo ngày")}</div>
      <div class="fcs">${fc.slice(0, 6).map((x) => { const d = new Date(x.datetime), ww = p4Wx({ state: x.condition }); return `<div class="fc"><small>${isNaN(d) ? "" : String(d.getHours()).padStart(2, "0") + ":00"}</small>${p4I(ww.ic, 28, ww.color)}<b>${Number.isFinite(fnum(x.temperature)) ? Math.round(x.temperature) + "°" : "--"}</b></div>`; }).join("")}</div>`;
  } else if (sm.type === "solar") {
    const sen = sm.d.sensors || {}, g = (r) => powerW(H, sen[r]), sv = (r) => fnum(H.states[sen[r]]?.state), pv = solarTotal(H, sm.d), soc = sv("battery_soc");
    const imp = g("grid_import_power"), exp = g("grid_export_power"), gp = Number.isFinite(imp) || Number.isFinite(exp) ? (exp || 0) - (imp || 0) : NaN;
    const bc = g("battery_charge_power"), bd = g("battery_discharge_power"), bp = Number.isFinite(bc) || Number.isFinite(bd) ? (bc || 0) - (bd || 0) : NaN, lp = g("load_power");
    const nd = (x, y, bg, ico, val, lab) => `<div class="nd" style="left:${x - 120}px;top:${y - 42}px"><i style="background:${bg}">${p4I(ico, 44, "#2A1B22")}</i><b>${val}</b><small>${lab}</small></div>`;
    const act = [Number.isFinite(pv) && pv > 5, Number.isFinite(lp) && lp > 5, Number.isFinite(gp) && Math.abs(gp) > 5, Number.isFinite(bp) && Math.abs(bp) > 5];
    const ln = (d, k) => `<path d="${d}" class="${act[k] ? "act" : ""}"/>`;
    left = `<svg class="flow" viewBox="0 0 956 320"><g>${ln("M162 44C300 44 330 112 436 120", 0)}${ln("M524 120C630 112 660 44 798 44", 1)}${ln("M524 134C630 142 660 210 798 210", 2)}${ln("M162 210C300 210 330 146 436 134", 3)}</g></svg>
      ${nd(120, 44, "#FFC93C", "white-balance-sunny", p4W(pv), "Tấm pin mặt trời")}${nd(840, 44, "#F4ECD8", "home", p4W(lp), "Tải nhà")}${nd(840, 210, "#7CC6E8", "transmission-tower", Number.isFinite(gp) ? (gp >= 0 ? "Phát " : "Lấy ") + p4W(Math.abs(gp)) : "--", "Lưới điện")}${nd(120, 210, "#8BDB9C", "battery", Number.isFinite(soc) ? Math.round(soc) + "% · " + (Number.isFinite(bp) && Math.abs(bp) > 5 ? (bp > 0 ? "Sạc" : "Xả") : "Nghỉ") : "--", "Pin")}
      <div class="ctr">${p4I("flash", 56, "#2A1B22")}</div>`;
    const K = [["Sản lượng", sv("yield_today")], ["Lấy lưới", sv("grid_import_today")], ["Phát lưới", sv("grid_export_today")], ["Pin sạc / xả", NaN], ["Tải hôm nay", sv("load_today")]];
    right = `<div class="kg5">${K.map(([l, v], i) => `<div class="kpi"><small>${l}</small><b>${i === 3 ? `${p4Num(sv("battery_charge_today"), 1)} / ${p4Num(sv("battery_discharge_today"), 1)} kWh` : p4K(v)}</b></div>`).join("")}</div>`;
  } else if (sm.type === "energy") {
    const bars = [14, 19, 17, 10, 9, 15, 20, 16, 11, 11, 16, 19];
    left = ""; right = `<div class="row2">${p4Chip("Tháng này", true)}${p4Chip("Tháng trước")}</div>
      <div class="kg3"><div class="kpi"><small>Hôm nay</small><b>--</b></div><div class="kpi"><small>Tổng tháng</small><b>--</b></div><div class="kpi"><small>Trung bình mỗi ngày</small><b>--</b></div></div>
      <div class="chart">${bars.map((h, i) => `<i class="${i === bars.length - 1 ? "t" : ""}" style="height:${h * 11}px"></i>`).join("")}</div>
      <span class="ma">Số liệu thật hiển thị trên màn hình (bản xem trước chỉ minh hoạ khung biểu đồ)</span>`;
  }
  const full = sm.type === "solar" || sm.type === "energy";
  return `<div class="dtlv"><div class="rb back" data-n="dback">${p4I("chevron-left", 28)}</div><b class="dn">${esc(sm.name)}</b>
    ${pwr ? `<div class="pill btn pwr${on ? " on" : ""}">${p4I("power", 24)}<span>${on ? "Tắt" : "Bật"}</span></div>` : ""}
    <div class="body${full ? " full" : ""}">${full && sm.type === "solar" ? left + right : full ? right : two(left, right)}</div></div>`;
}

/* ---- toàn bộ màn hình ---- */
function p4Screen(ctx) {
  const { floors, fi, sims, allSims, H, v, link, sel } = ctx, multiFloor = floors.length >= 2, home = multiFloor && v.home;
  const f = floors[fi];
  let rail = "", dotsN = 1, nav = "";
  if (!floors.length) rail = `<div class="empty">Chưa có thiết bị nào.<br>Mở ứng dụng Home Assistant &gt; "Màn hình HA" để tạo tầng, phòng và chọn thiết bị.</div>`;
  else if (home) {
    const pages = p4Chunk(floors.map((fl, i) => p4FloorCard(fl, i, allSims[i])), P4N.floorsPerPage);
    dotsN = pages.length; rail = pages.map((p) => `<div class="ppg f">${p.join("")}</div>`).join("");
  } else if (f) {
    const idx = p4Tabs(sims), cards = idx.map((ri) => p4RoomCard(f.rooms[ri], ri, sims[ri], H, v.ri === ri));
    const pages = p4Chunk(cards, P4N.roomsPerPage); dotsN = pages.length;
    rail = idx.length ? pages.map((p) => `<div class="ppg">${p.join("")}</div>`).join("") : `<div class="empty">${f.rooms.length ? "Tầng này chưa có thiết bị." : "Tầng này chưa có phòng."}</div>`;
  }
  if (multiFloor) nav = `<div class="nav"><span class="np${home ? " on" : ""}" data-n="home">${p4I("home", 24)}Nhà</span>${floors.map((fl, i) => `<span class="np${!home && i === fi ? " on" : ""}" data-n="navfloor" data-fi="${i}">${p4I("layers", 22)}${esc(fl.name)}</span>`).join("")}</div>`;
  const rooms = p4Tabs(sims), sheetRoom = v.ri >= 0 && f && f.rooms[v.ri] && sims[v.ri]?.length ? v.ri : -1;
  const sheet = sheetRoom >= 0 && !home ? p4Sheet({ room: f.rooms[sheetRoom], ri: sheetRoom, devs: sims[sheetRoom], H, v, f, sel }) : "";
  const dsm = sheetRoom >= 0 && v.di >= 0 ? sims[sheetRoom][v.di] : null;
  const detail = dsm ? p4Detail({ sm: dsm, H, room: f.rooms[sheetRoom].name }) : "";
  void rooms;
  return `<div class="p4bg"></div>${p4Head({ H, allSims, link })}
    <div class="prail" id="p4rail" data-pages="${dotsN}">${rail}</div>
    ${dotsN > 1 ? `<div class="pdots" id="p4dots">${Array.from({ length: dotsN }, (_, i) => `<i class="${i === 0 ? "on" : ""}"></i>`).join("")}</div>` : ""}
    ${nav}<div class="rb bk" data-n="back" title="Quay lại">${p4I("chevron-left", 28)}</div>${sheet}${detail}`;
}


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
               picker: null, hsCfg: null, solarCfg: null, energyCfg: null, energyAll: false, msg: "",
               addTo: null, addQ: "", pvScroll: 0, pvFloor: -1, pvJump: false, sel: null, selRoom: null };
    this._iconSet = new Set();
    /* Sự kiện uỷ quyền: nút có data-act, ô nhập có data-f; giữ nguyên sau mỗi lần dựng lại giao diện */
    root.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) this._act(b.dataset.act, b); });
    root.addEventListener("input", (e) => this._onField(e, false));
    root.addEventListener("change", (e) => this._onField(e, true));
    root.addEventListener("keydown", (e) => {
      const s = this.s;
      if (e.key === "Escape" && (s.picker || s.hsCfg || s.solarCfg || s.energyCfg || s.addTo)) { s.picker = s.hsCfg = s.solarCfg = s.energyCfg = s.addTo = null; this._render(); }
    });
    this.s.icons = await this._hass.callWS({ type: "screen_hub/icons" });
    this._iconSet = new Set(this.s.icons.map((i) => i.name));
    this.s.entries = await this._hass.callWS({ type: "screen_hub/list" });
    if (this.s.entries.length) await this._load(this.s.entries[0].entry_id);
    this._render();
    this._clk = setInterval(() => { const c = root.querySelector(".clk"); if (c) c.textContent = hhmm(); const k = root.querySelector(".scr.p4 .ck"); if (k) k.textContent = hhmm(); }, 15000);
    this._ro = new ResizeObserver(() => { clearTimeout(this._rt); this._rt = setTimeout(() => this._fitPv(), 60); });
    this._ro.observe(this);
    this._onResize = () => { clearTimeout(this._rt); this._rt = setTimeout(() => this._fitPv(), 60); };
    window.addEventListener("resize", this._onResize);
  }

  async _load(entry_id) {
    const r = await this._hass.callWS({ type: "screen_hub/get", entry_id });
    this.s.entry = entry_id; this.s.layout = r.layout; this.s.modelOv = "";
    try { this.s.modelOv = localStorage.getItem("screen_hub_model_" + entry_id) || ""; } catch (e) { /* bỏ qua */ }
    this.s.pvFloor = -1; this.s.pvFloor0 = undefined; this.s.p4v = null; this.s.floor = 0; this.s.dirty = false; this.s.sel = this.s.selRoom = null;
    this.s.layout.floors.forEach((f) => { f.rooms ||= []; f.rooms.forEach((r2) => r2.devices ||= []); });
  }

  async _save() {
    try {
      await this._hass.callWS({ type: "screen_hub/set", entry_id: this.s.entry, layout: this.s.layout });
      this.s.dirty = false; this.s.msg = "Đã lưu và gửi xuống màn hình ✔";
    } catch (e) { this.s.msg = "Lỗi: " + (e.message || e.code); }
    this._render();
  }

  /* Đồng bộ: chép bố cục của màn hình đang mở sang mọi màn hình khác. Chỉ chạy khi người dùng bấm nút. */
  async _sync() {
    const s = this.s, others = s.entries.filter((e) => e.entry_id !== s.entry);
    if (!others.length) return;
    const src = s.entries.find((e) => e.entry_id === s.entry);
    const names = others.map((e) => "• " + e.title).join("\n");
    if (!confirm(`Đồng bộ bố cục của "${src ? src.title : ""}" sang ${others.length} màn hình khác?\n\n${names}\n\nBố cục hiện có của các màn hình này sẽ bị thay thế.`)) return;
    s.syncing = true; this._render();
    try {
      const r = await this._hass.callWS({ type: "screen_hub/sync", entry_id: s.entry, layout: s.layout });
      s.dirty = false;
      s.msg = r.failed && r.failed.length ? `Lỗi: đồng bộ được ${r.synced.length}, thất bại ${r.failed.length} màn hình`
        : `Đã đồng bộ ${r.synced.length} màn hình ✔`;
    } catch (e) { s.msg = "Lỗi: " + (e.message || e.code); }
    s.syncing = false; this._render();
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
      .tb select#model{flex:0 1 auto;max-width:300px;font-weight:400}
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
      .scrbox{width:calc(var(--sw,480) * 1px * var(--k));height:calc(var(--sh,320) * 1px * var(--k));overflow:hidden;border-radius:4px;background:#000;box-shadow:0 0 0 2px #000}
      .scr{position:relative;width:calc(var(--sw,480) * 1px);height:calc(var(--sh,320) * 1px);transform:scale(var(--k));transform-origin:0 0;overflow:hidden;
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
      .tvw{position:absolute;left:0;top:40px;width:480px;height:280px;overflow:hidden}
      .tv{position:absolute;inset:0;overflow-x:hidden;overflow-y:scroll;scrollbar-width:none;overscroll-behavior:contain;touch-action:pan-y;scroll-snap-type:y mandatory}
      .tv.free{scroll-snap-type:none}
      .tv::-webkit-scrollbar{display:none}
      .pg{position:relative;width:480px}
      .snap{position:absolute;left:0;width:1px;height:280px;scroll-snap-align:start;pointer-events:none}
      .dots{position:absolute;right:2px;top:0;bottom:0;width:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;pointer-events:none}
      .dots i{width:4px;height:4px;border-radius:2px;background:#E8EEF4;opacity:.5}
      .dots i.on{height:16px;opacity:1}
      .dv{position:absolute}
      .t{border-radius:12px;overflow:hidden;cursor:grab;transition:filter .12s}
      .t:hover{filter:brightness(1.15)}
      .t.sel{box-shadow:0 0 0 2px #10151A,0 0 0 4px #fff}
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
      .fp.mini{background:#1A2027;border-radius:16px;overflow:hidden;box-shadow:inset 0 0 0 1px #2A333D;cursor:grab}
      .fp.mini.sel{box-shadow:inset 0 0 0 1px #2A333D,0 0 0 2px #fff}
      .fp.mini>*{position:absolute}
      .mname{font-size:16px;line-height:19px;color:#E8EEF4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .mopen{display:flex;align-items:center;justify-content:center;border-radius:16px;background:#252D36;color:#E8EEF4}
      .mdim{font-size:14px;line-height:17px;color:#93A1AE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m16{font-size:16px;line-height:19px;color:#E8EEF4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .mbig,.mtemp{font-size:48px;line-height:58px;font-weight:500;color:#E8EEF4;white-space:nowrap}
      .mbig small,.mtemp small{font-size:20px;font-weight:400;color:#93A1AE;margin-left:3px}
      .mtemp{text-align:center}
      .mbig.solar{color:#FBBF24}.mbig.energy{color:#34D399}
      .mb{display:flex;align-items:center;justify-content:center}
      .mtrack{height:8px;border-radius:4px;background:#2B3440;overflow:hidden}
      .mtrack i{display:block;height:100%;border-radius:4px;background:#3AAEFF}
      .mc{height:44px;border-radius:12px;background:#252D36;padding:4px 10px;overflow:hidden}
      .mc i{display:block;font-style:normal;font-size:14px;line-height:17px;color:#93A1AE}
      .mc b{display:block;font-weight:400;font-size:16px;line-height:19px;margin-top:1px;color:#E8EEF4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .mbar{border-radius:2px;background:#2F5F54}.mbar.last{background:#34D399}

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
      .clf{border-radius:12px;background:#141922;border:1px solid #1E2733}
      .cpm{position:absolute;display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:20px;background:#252D36;color:#E8EEF4}
      .cb2{display:flex;align-items:center;justify-content:center;border-radius:12px;background:#252D36;color:#E8EEF4}
      .fr small{font-size:12px;color:#93A1AE}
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
            .sc{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:12px}
      .sc small{font-size:13px;color:#94A3B8}
      .sc b{font-size:28px;line-height:32px;font-weight:500;color:#F8FAFC}
      .eb{display:flex;align-items:flex-end;gap:3px;padding:10px;border-radius:12px}
      .eb i{flex:1;border-radius:2px 2px 0 0;background:#14B8A6;opacity:.4}
      /* ===== Màn hình P4 1024x600 - Plum & Cream ===== */
      .scr.p4{background:#2a1520;color:#F4ECD8;font-family:"Plus Jakarta Sans","Segoe UI",Roboto,system-ui,sans-serif;--cream:#F4ECD8;--ink:#2A1B22;--amber:#FFC93C;--dim:#C9B3BB;--glass:rgba(255,255,255,.09);--glass2:rgba(255,255,255,.16)}
      .scr.p4 *{box-sizing:border-box}
      .scr.p4 ha-icon{display:flex}
      .p4bg,.dtlv::before{position:absolute;inset:0;background:radial-gradient(ellipse 70% 62% at 50% 36%,#7a4655 0%,#4a2635 58%,#2a1520 100%)}
      .dtlv::before{content:"";z-index:0}
      .scr.p4 .dt{position:absolute;left:34px;top:20px;font-size:16px;letter-spacing:.12em;color:var(--dim)}
      .scr.p4 .ck{position:absolute;left:32px;top:42px;font-size:64px;line-height:80px;font-weight:300;color:#fff;letter-spacing:-1px}
      .scr.p4 .st{position:absolute;left:34px;top:146px;font-size:30px;line-height:40px;color:#fff;white-space:nowrap}
      .scr.p4 .st b{font-weight:400;color:var(--amber)}
      .scr.p4 .tr{position:absolute;right:34px;top:30px;height:50px;display:flex;align-items:center;gap:12px}
      .scr.p4 .pill{height:50px;padding:0 20px;border-radius:25px;background:var(--glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);display:flex;align-items:center;gap:10px;font-size:20px;color:#fff;white-space:nowrap}
      .scr.p4 .pill.sm{height:46px;font-size:18px;padding:0 18px;border-radius:23px}
      .scr.p4 .pill.btn{cursor:pointer}
      .scr.p4 .pill.pwr.on{background:var(--amber);color:var(--ink);box-shadow:none}
      .scr.p4 .rb{width:50px;height:50px;border-radius:25px;background:var(--glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;color:#fff;cursor:pointer;position:relative;flex:0 0 auto}
      .scr.p4 .rb.sm{width:46px;height:46px;border-radius:23px}
      .scr.p4 .rb:hover,.scr.p4 .pill.btn:hover,.scr.p4 .ch:hover{filter:brightness(1.25)}
      .scr.p4 .cog i{position:absolute;right:2px;top:2px;width:12px;height:12px;border-radius:6px;border:2px solid #5A3345}
      .scr.p4 .ac{position:absolute;right:34px;top:108px;display:flex;gap:10px}
      .scr.p4 .ch{height:46px;padding:0 24px;border-radius:23px;background:var(--glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);display:flex;align-items:center;font-size:18px;color:#fff;cursor:pointer}
      .scr.p4 .ch.on{background:var(--cream);color:var(--ink);box-shadow:none}
      .scr.p4 .prail{position:absolute;left:34px;top:204px;width:956px;height:282px;overflow-x:scroll;overflow-y:hidden;display:flex;scroll-snap-type:x mandatory;scrollbar-width:none;gap:14px}
      .scr.p4 .prail::-webkit-scrollbar{display:none}
      .scr.p4 .ppg{flex:0 0 956px;display:flex;gap:14px;scroll-snap-align:start}
      .scr.p4 .card{position:relative;height:282px;border-radius:34px;background:var(--glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);color:#fff;cursor:pointer;flex:0 0 228px;overflow:hidden}
      .scr.p4 .card.f{flex-basis:309px}
      .scr.p4 .card.on{background:var(--cream);color:var(--ink);box-shadow:none}
      .scr.p4 .card.sel{box-shadow:0 0 0 3px #fff}
      .scr.p4 .card small{position:absolute;left:21px;top:30px;font-size:16px;opacity:.65;white-space:nowrap}
      .scr.p4 .card .pw{position:absolute;right:17px;top:19px;width:44px;height:44px;border-radius:22px;background:var(--glass2);display:flex;align-items:center;justify-content:center}
      .scr.p4 .card .pw.on{background:var(--amber);color:var(--ink)}
      .scr.p4 .card .bd{position:absolute;left:50%;top:70px;width:118px;height:118px;margin-left:-59px;border-radius:59px;background:rgba(255,255,255,.07);display:flex;align-items:center;justify-content:center}
      .scr.p4 .card.on .bd{background:rgba(255,201,60,.28)}
      .scr.p4 .card .bd i{width:96px;height:96px;border-radius:48px;background:var(--glass2);display:flex;align-items:center;justify-content:center;font-style:normal}
      .scr.p4 .card.on .bd i{background:var(--amber);color:var(--ink)}
      .scr.p4 .card .nm{position:absolute;left:0;right:0;top:188px;text-align:center;font-size:22px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 12px}
      .scr.p4 .card.f .nm{font-size:30px;top:186px}
      .scr.p4 .card .dts{position:absolute;left:0;right:0;bottom:22px;display:flex;justify-content:center;gap:6px}
      .scr.p4 .card .dts i{width:10px;height:10px;border-radius:5px;background:rgba(255,255,255,.3)}
      .scr.p4 .card.on .dts i{background:rgba(42,27,34,.25)}.scr.p4 .card .dts i.on{background:var(--amber)!important}
      .scr.p4 .card .chips{position:absolute;left:0;right:0;bottom:20px;display:flex;justify-content:center;gap:8px;padding:0 14px}
      .scr.p4 .card .chips span{height:30px;padding:0 12px;border-radius:15px;background:rgba(42,27,34,.08);font-size:16px;line-height:30px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px;opacity:.75}
      .scr.p4 .card:not(.on) .chips span{background:rgba(255,255,255,.1)}
      .scr.p4 .empty{width:956px;height:282px;border-radius:34px;background:var(--glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;text-align:center;font-size:20px;line-height:30px;color:var(--dim);flex:0 0 956px}
      .scr.p4 .pdots{position:absolute;left:0;right:0;top:493px;display:flex;justify-content:center;gap:8px}
      .scr.p4 .pdots i{width:8px;height:8px;border-radius:4px;background:rgba(255,255,255,.3)}
      .scr.p4 .pdots i.on{width:28px;background:#fff}
      .scr.p4 .nav{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);height:68px;padding:8px;border-radius:34px;background:rgba(42,21,32,.7);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);display:flex;gap:6px;max-width:760px;overflow:hidden}
      .scr.p4 .np{height:52px;padding:0 26px;border-radius:26px;display:flex;align-items:center;gap:10px;font-size:20px;color:var(--dim);cursor:pointer;white-space:nowrap}
      .scr.p4 .np.on{background:var(--cream);color:var(--ink)}
      .scr.p4 .bk{position:absolute;right:34px;bottom:20px;width:70px;height:70px;border-radius:35px}
      .scr.p4 .shd{position:absolute;left:0;top:0;width:1024px;height:130px;background:rgba(20,8,14,.5);z-index:5}
      .scr.p4 .psheet{position:absolute;left:0;top:130px;width:1024px;height:470px;border-radius:40px 40px 0 0;background:#3a2030;box-shadow:0 -8px 30px rgba(0,0,0,.35);z-index:6;overflow:hidden}
      .scr.p4 .psheet .ttl{position:absolute;left:34px;top:26px;font-size:36px;font-weight:400;line-height:50px;color:#fff}
      .scr.p4 .psheet .hr{position:absolute;right:34px;top:26px;display:flex;gap:12px;align-items:center}
      .scr.p4 .tgrid{position:absolute;left:34px;top:90px;width:956px;max-height:380px;overflow-y:auto;scrollbar-width:none}
      .scr.p4 .slot{position:absolute;touch-action:none}
      .scr.p4 .slot.dragging{z-index:20}.scr.p4 .slot.dragging .tile{pointer-events:none;box-shadow:0 14px 34px rgba(0,0,0,.45),inset 0 0 0 2px #FFC93C;opacity:.92}
      .scr.p4 .slot.drop::after{content:"";position:absolute;inset:0;border-radius:30px;border:3px dashed #FFC93C;background:rgba(255,201,60,.12);pointer-events:none}
      .scr.p4 .tile{position:absolute;inset:0;border-radius:30px;background:var(--glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);color:#fff;cursor:pointer;overflow:hidden}
      .scr.p4 .tile.on{background:var(--cream);color:var(--ink);box-shadow:none}
      .scr.p4 .tile.sel{box-shadow:0 0 0 3px #fff}
      .scr.p4 .tile.un{opacity:.5}
      .scr.p4 .tile .bg{position:absolute;left:17px;top:17px;width:46px;height:46px;border-radius:23px;background:var(--glass2);display:flex;align-items:center;justify-content:center}
      .scr.p4 .tile.on .bg{background:var(--amber);color:var(--ink)}
      .scr.p4 .tile b{position:absolute;left:17px;right:12px;bottom:36px;font-size:18px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .scr.p4 .tile em{position:absolute;left:17px;right:12px;bottom:14px;font-size:16px;font-style:normal;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .scr.p4 .tile.w2 b{left:73px;top:16px;bottom:auto}.scr.p4 .tile.w2 em{left:73px;top:42px;bottom:auto}
      .scr.p4 .tile .tnb{position:absolute;right:12px;top:12px;width:34px;height:34px;border-radius:17px;background:rgba(0,0,0,.14);display:flex;align-items:center;justify-content:center;z-index:2}
      .scr.p4 .tile:not(.on) .tnb{background:rgba(255,255,255,.12)}
      .scr.p4 .tile .st2{position:absolute;right:16px;top:30px;display:flex;align-items:center;gap:10px;font-size:30px}
      .scr.p4 .tile .st2 u{width:46px;height:46px;border-radius:23px;background:rgba(42,27,34,.1);display:flex;align-items:center;justify-content:center;text-decoration:none}
      .scr.p4 .tile:not(.on) .st2 u{background:rgba(255,255,255,.12)}
      .scr.p4 .tile .trk{position:absolute;left:17px;right:17px;bottom:20px;height:14px;border-radius:7px;background:rgba(42,27,34,.12);overflow:hidden}
      .scr.p4 .tile .trk i{display:block;height:100%;background:var(--amber);border-radius:7px}
      .scr.p4 .tile .pp{position:absolute;right:18px;top:38px;width:60px;height:60px;border-radius:30px;background:rgba(42,27,34,.12);display:flex;align-items:center;justify-content:center}
      .scr.p4 .tile.on .pp{background:var(--amber)}
      .scr.p4 .tile .big{position:absolute;right:20px;top:36px;font-size:44px;font-weight:300}
      .scr.p4 .tile .bars{position:absolute;right:18px;bottom:16px;display:flex;align-items:flex-end;gap:5px;height:40px}
      .scr.p4 .tile .bars i{width:7px;border-radius:4px;background:var(--amber)}
      /* chi tiết */
      .scr.p4 .dtlv{position:absolute;inset:0;z-index:10;overflow:hidden}
      .scr.p4 .dtlv>*{z-index:1}
      .scr.p4 .dtlv .back{position:absolute;left:34px;top:30px}
      .scr.p4 .dtlv .dn{position:absolute;left:100px;top:30px;line-height:50px;font-size:34px;font-weight:400;color:#fff;max-width:600px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .scr.p4 .dtlv .pwr{position:absolute;right:34px;top:30px}
      .scr.p4 .dtlv .body{position:absolute;left:34px;top:104px;width:956px;height:470px;display:grid;grid-template-columns:412px 496px;column-gap:48px}
      .scr.p4 .dtlv .body.full{display:block}
      .scr.p4 .dtlv .l{position:relative;height:470px}
      .scr.p4 .dtlv .r{height:470px;display:flex;align-items:center}
      .scr.p4 .dtlv .rc2{width:496px;display:flex;flex-direction:column;gap:14px}
      .scr.p4 small{font-size:16px;color:var(--dim)}
      .scr.p4 .pl{position:relative;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden}
      .scr.p4 .pl i{position:absolute;left:0;top:0;bottom:0;border-radius:999px}
      .scr.p4 .pl b{position:absolute;top:6px;bottom:6px;aspect-ratio:1;border-radius:50%;background:var(--cream);box-shadow:0 2px 8px rgba(0,0,0,.35)}
      .scr.p4 .chp{height:52px;padding:0 20px;border-radius:26px;background:var(--glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);display:inline-flex;align-items:center;justify-content:center;gap:8px;font-size:18px;color:#fff;white-space:nowrap;flex:1 1 0;min-width:0}
      .scr.p4 .chp.on{background:var(--cream);color:var(--ink);box-shadow:none}
      .scr.p4 .row3,.scr.p4 .row4,.scr.p4 .row5,.scr.p4 .rowN,.scr.p4 .row2{display:flex;gap:10px;flex-wrap:wrap}
      .scr.p4 .row3 .chp{flex:0 0 calc((100% - 20px)/3)}.scr.p4 .row4 .chp{flex:0 0 calc((100% - 30px)/4);padding:0 8px}.scr.p4 .row5 .chp{flex:0 0 calc((100% - 40px)/5);height:48px}
      .scr.p4 .row2 .chp{flex:0 0 130px}.scr.p4 .row3.w .chp{height:60px}.scr.p4 .row3.tall .chp{height:78px;border-radius:28px}
      .scr.p4 .orb{position:absolute;left:96px;top:70px;width:220px;height:220px;border-radius:110px;display:flex;align-items:center;justify-content:center}
      .scr.p4 .bigp{position:absolute;left:0;right:0;top:316px;text-align:center;font-size:48px;line-height:60px;color:#fff;font-weight:400}
      .scr.p4 .bigp.lft{position:static;text-align:left}
      .scr.p4 .hue{position:relative;height:56px;border-radius:28px;background:linear-gradient(90deg,hsl(0,70%,70%),hsl(60,70%,70%),hsl(120,70%,70%),hsl(180,70%,70%),hsl(240,70%,70%),hsl(300,70%,70%),hsl(360,70%,70%))}
      .scr.p4 .hue b{position:absolute;top:6px;width:44px;height:44px;border-radius:22px;background:var(--cream);box-shadow:0 2px 8px rgba(0,0,0,.35)}
      .scr.p4 .sw{display:flex;justify-content:space-between}.scr.p4 .sw i{width:46px;height:46px;border-radius:23px;border:3px solid rgba(255,255,255,.7)}
      .scr.p4 .ripl{position:absolute;left:0;top:0;width:412px;height:316px}
      .scr.p4 .ripl i{position:absolute;left:50%;top:50%;width:190px;height:190px;margin:-95px 0 0 -95px;border-radius:50%;border:4px solid var(--amber);opacity:0}
      .scr.p4 .ripl.go i{animation:p4rip 2.4s ease-out infinite}.scr.p4 .ripl.go i+i{animation-delay:1.2s}
      @keyframes p4rip{0%{transform:scale(1);opacity:.6}100%{transform:scale(1.65);opacity:0}}
      .scr.p4 .fanic{position:absolute;left:0;right:0;top:86px;display:flex;justify-content:center}
      .scr.p4 .disc{position:absolute;left:91px;top:100px;width:230px;height:230px;border-radius:115px;background:#6A3A4A;border:8px solid var(--cream);display:flex;align-items:center;justify-content:center}
      .scr.p4 .mt{font-size:30px;line-height:40px;color:#fff;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .scr.p4 .ma{font-size:18px;color:var(--dim)}
      .scr.p4 .mprog{height:12px;border-radius:6px;background:rgba(255,255,255,.14);overflow:hidden}.scr.p4 .mprog i{display:block;height:100%;background:var(--amber)}
      .scr.p4 .tp{display:flex;justify-content:center;align-items:center;gap:22px}
      .scr.p4 .tp u{width:64px;height:64px;border-radius:32px;background:var(--glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;text-decoration:none;color:#fff}
      .scr.p4 .tp u.pri{width:88px;height:88px;border-radius:44px;background:var(--amber);color:var(--ink);box-shadow:none}
      .scr.p4 .l>.tp{position:absolute;left:0;right:0;top:290px}
      .scr.p4 .vr{display:flex;align-items:center;gap:14px}.scr.p4 .vr .pl{flex:1}
      .scr.p4 .act{position:absolute;left:0;right:0;top:66px;text-align:center;font-size:20px;color:var(--dim)}
      .scr.p4 .temp{position:absolute;left:0;right:0;top:112px;text-align:center;font-size:96px;line-height:110px;font-weight:300;color:#fff}
      .scr.p4 .temp sup{font-size:40px;vertical-align:top;position:relative;top:14px;margin-left:4px}
      .scr.p4 .tcur{position:absolute;left:0;right:0;top:230px;text-align:center;font-size:20px;color:var(--dim)}
      .scr.p4 .wxi + .temp{top:168px}
      .scr.p4 .wxi{position:absolute;left:0;right:0;top:36px;display:flex;justify-content:center}
      .scr.p4 .wxt{position:absolute;left:0;right:0;top:300px;text-align:center;font-size:26px;color:#fff}
      .scr.p4 .win{position:absolute;left:36px;top:64px;width:340px;height:340px;border-radius:30px;background:var(--cream);padding:20px}
      .scr.p4 .gl{position:relative;width:300px;height:300px;border-radius:18px;background:#7CC6E8;overflow:hidden}
      .scr.p4 .gl .sun{position:absolute;right:46px;top:40px;width:64px;height:64px;border-radius:32px;background:#FFF1A8}
      .scr.p4 .gl .h1{position:absolute;left:-90px;bottom:-80px;width:360px;height:200px;border-radius:100px;background:#58A56B}
      .scr.p4 .gl .h2{position:absolute;right:-70px;bottom:-90px;width:300px;height:180px;border-radius:90px;background:#3F8554}
      .scr.p4 .pn{position:absolute}.scr.p4 .pn.rl{background:repeating-linear-gradient(#C9D0D9 0 12px,#AEB6C2 12px 14px);border-bottom:4px solid #6F7A88}.scr.p4 .pn.cu{background:#C9A27E;border-left:3px solid #8C6A4B;border-right:3px solid #8C6A4B}
      .scr.p4 .kg{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.scr.p4 .kg3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:14px}
      .scr.p4 .kg5{position:absolute;left:0;right:0;bottom:20px;display:grid;grid-template-columns:repeat(5,1fr);gap:12px}
      .scr.p4 .kpi{background:var(--cream);color:var(--ink);border-radius:24px;padding:14px 18px;display:flex;flex-direction:column;gap:6px;min-height:78px}
      .scr.p4 .kpi small{color:var(--ink);opacity:.65}.scr.p4 .kpi b{font-size:22px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .scr.p4 .kg5 .kpi{min-height:90px;justify-content:space-between}.scr.p4 .kg5 .kpi b{font-size:20px}
      .scr.p4 .fcs{display:flex;gap:8px}.scr.p4 .fc{width:74px;height:132px;border-radius:24px;background:var(--glass);display:flex;flex-direction:column;align-items:center;justify-content:space-around;padding:10px 0;font-size:20px;color:#fff}.scr.p4 .fc b{font-weight:400}
      .scr.p4 .flow{position:absolute;left:0;top:0;width:956px;height:320px}
      .scr.p4 .flow path{fill:none;stroke:rgba(255,255,255,.2);stroke-width:4;stroke-linecap:round}
      .scr.p4 .flow path.act{stroke:rgba(255,255,255,.5);stroke-dasharray:2 14;animation:p4dash 1s linear infinite}
      @keyframes p4dash{to{stroke-dashoffset:-16}}
      .scr.p4 .nd{position:absolute;width:240px;display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center}
      .scr.p4 .nd i{width:84px;height:84px;border-radius:42px;display:flex;align-items:center;justify-content:center}
      .scr.p4 .nd b{font-size:22px;font-weight:400;color:#fff;margin-top:8px}
      .scr.p4 .ctr{position:absolute;left:428px;top:75px;width:104px;height:104px;border-radius:52px;background:var(--cream);display:flex;align-items:center;justify-content:center}
      .scr.p4 .chart{height:240px;margin-bottom:10px;display:flex;align-items:flex-end;gap:8px;margin-top:14px;border-bottom:1px solid rgba(255,255,255,.2)}
      .scr.p4 .chart i{flex:1;border-radius:5px;background:rgba(244,236,216,.55)}.scr.p4 .chart i.t{background:var(--amber)}
      .scr.p4 .body.full>.rc2{position:static}
      
      .bezel.p4b{border-radius:26px}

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
      .hsrow{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center}.hsrow .cfg{height:auto;min-height:var(--ctl);padding:8px 12px;text-align:left;justify-content:flex-start;gap:12px}.hsrow .cfg small{display:block;opacity:.6}.hsrow:not(:has(.del)) .cfg{grid-column:1/-1}
      .scr.p4 .pill.add{border:2px dashed rgba(255,255,255,.35);background:transparent;color:rgba(255,255,255,.6);cursor:pointer}
      .btns{display:flex;gap:8px}
      .btns button{flex:1 1 0;min-width:0;padding:0 8px}
      .wide{width:100%}
      .ihint{margin:0;font-size:12.5px;line-height:1.55;color:var(--secondary-text-color)}
      .ihint b{color:var(--primary-text-color);font-weight:500}
      .sep{height:1px;background:var(--line);margin:2px 0}
      .onlyfree{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px;color:var(--secondary-text-color);cursor:pointer}
      .onlyfree input{height:auto;width:16px;margin:0}
      .addlist{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
      .addlist button{flex:1 1 0;min-width:0;padding-left:8px;padding-right:8px}
      .addlist button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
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
        <select id="model" title="Kiểu màn hình mô phỏng (mặc định tự nhận theo tên thiết bị)">
          <option value="auto" ${!s.modelOv ? "selected" : ""}>Tự nhận diện (${this._model() === "p4" ? "P4 1024×600" : "4 inch 480×320"})</option>
          <option value="s3" ${s.modelOv === "s3" ? "selected" : ""}>Màn hình HA 4inch · 480×320</option>
          <option value="p4" ${s.modelOv === "p4" ? "selected" : ""}>Screen Hub P4 · 1024×600</option></select>
        <span class="sp"></span>
        ${s.entries.length > 1 ? `<button id="sync" ${s.syncing ? "disabled" : ""} title="Chép bố cục màn hình này sang tất cả màn hình khác. Không bấm thì mỗi màn hình dùng bố cục riêng.">⇄ Đồng bộ</button>` : ""}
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
    ${s.hsCfg ? this._hsHtml() : ""}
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
    if (sm.type === "cover") sm.cs = d.cover_style || this._defaultCover(d.entity_id);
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

  /* Kiểu màn hình đang mô phỏng: "p4" (1024x600) hoặc "s3" (4 inch 480x320). Ưu tiên lựa chọn thủ công, sau đó tên thiết bị trên HA */
  _model() {
    const s = this.s, e = s.entries.find((x) => x.entry_id === s.entry);
    if (s.modelOv === "p4" || s.modelOv === "s3") return s.modelOv;
    return e ? modelOf(e.title, e.ver) : "s3";
  }

  _pvHtml() {
    if (!this._iconSet || !this._iconSet.size) return "";
    const s = this.s, floors = s.layout.floors, f = this._floor, p4 = this._model() === "p4";
    if (s.pvFloor !== s.floor && !p4) { s.pvFloor = s.floor; s.pvScroll = 0; }
    const sims = f ? f.rooms.map((r) => r.devices.map((d) => this._sim(d))) : [];
    const loc = this._loc();
    if (p4) return this._pvHtmlP4(floors, f, sims, loc);
    const col = f ? columnLayout(sims) : { items: [], pages: 1, total: PM.H };
    this._jump = s.pvJump; s.pvJump = false;                   // vừa thêm / di chuyển / chọn từ bảng: cuộn tới mục đó
    this._pv = { col, sims, f };
    const body = col.items.map((it) => {
      if (it.kind === "header")
        return `<div class="h${loc && loc.di < 0 && loc.ri === it.ri ? " sel" : ""}" data-ri="${it.ri}" title="Bấm để sửa phòng" style="left:${it.x + 2}px;top:${it.y + 1}px;width:${it.w}px">${esc(f.rooms[it.ri].name)}${it.cont ? " (tiếp)" : ""}</div>`;
      const sm = sims[it.ri][it.di], sel = !!loc && loc.di >= 0 && loc.ri === it.ri && loc.di === it.di;
      if (it.kind === "page")
        return `<div class="dv fp mini${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${it.di}" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px">${miniHtml(sm, it.w, it.h, this._hass)}</div>`;
      return this._tileHtml(it, sm, sel);
    }).join("");
    const nDev = f ? f.rooms.reduce((n, r) => n + r.devices.length, 0) : 0;
    const empty = !floors.length
      ? `<div class="emp"><div>Chưa có thiết bị nào.<br>Mở ứng dụng Home Assistant &gt; "Màn hình HA"<br>để tạo tầng, phòng và chọn thiết bị.</div><div class="ebtn" data-act="addFloor">+ Thêm tầng</div></div>`
      : f && !nDev ? `<div class="emp hint"><div>${f.rooms.length ? "Tầng này chưa có thiết bị." : "Tầng này chưa có phòng."}</div>
          <div class="ebtn" data-act="${f.rooms.length ? "addDev" : "addRoom"}">${f.rooms.length ? "+ Thêm thiết bị" : "+ Thêm phòng"}</div></div>` : "";
    const ent = s.entries.find((e) => e.entry_id === s.entry), link = ent?.connected ? "#35C759" : "#FFB300";
    const tabs = floors.map((fl, i) => `<div class="pt${i === s.floor ? " on" : ""}" data-pvf="${i}">${esc(fl.name)}</div>`).join("")
      + `<div class="pt add" data-act="addFloor" title="Thêm tầng">+</div>`;
    const chips = f ? `<div class="rooms"><span>Phòng:</span>${f.rooms.map((r, ri) =>
      `<div class="rc${loc && loc.ri === ri ? (loc.di < 0 ? " on" : " has") : ""}" data-rc="${ri}">${esc(r.name)}<small>${r.devices.length}</small></div>`).join("")}
      <div class="rc add" data-act="addRoom">+ Phòng</div></div>` : "";
    const screen = `<div class="scr" id="scr">
        <div class="sbar"><div class="ptabs" id="ptabs">${tabs}</div>
          <span class="mic"><ha-icon icon="mdi:microphone"></ha-icon></span><span class="clk">${hhmm()}</span>
          <span class="wifi" style="color:${link}"><ha-icon icon="mdi:wifi"></ha-icon></span></div>
        <div class="tvw"><div class="tv" id="tv"><div class="pg" id="pg" style="height:${col.total}px">${Array.from({ length: col.pages }, (_, i) => `<b class="snap" style="top:${i * PM.H}px"></b>`).join("")}${body}<div class="ins" id="ins" hidden></div></div></div>
          ${empty}<div class="dots" id="dots"></div></div>
      </div>`;
    return `
      <div class="pvh"><b>Màn hình mô phỏng</b><span class="chip">ES3C40P · 4.0″ · 480×320</span>
        ${s.dirty ? `<span class="chip warn" title="Màn hình thật chỉ đổi sau khi bấm Lưu">Chưa lưu</span>` : `<span class="chip ok">Đã đồng bộ</span>`}</div>
      <div class="pvbody" id="pvbody" style="--sw:${SCR.W};--sh:${SCR.H}"><div class="bezel"><div class="scrbox">${screen}</div></div></div>
      <div class="pvnav"><button class="ib" id="pvPrev" title="Tầng trước" ${s.floor <= 0 ? "disabled" : ""}>${ic("chevron-left")}</button>
        <span>${floors.length ? `${esc(floors[s.floor]?.name || "")} · ${s.floor + 1}/${floors.length}` : "—"}</span>
        <button class="ib" id="pvNext" title="Tầng sau" ${s.floor >= floors.length - 1 ? "disabled" : ""}>${ic("chevron-right")}</button></div>
      ${chips}
      <div class="pvhint">Mỗi phòng một trang, cuộn dọc (cuộn chuột / vuốt) để xem trang kế · vuốt ngang để đổi tầng · bấm tab tầng, tên phòng hoặc thẻ để sửa · kéo thẻ để đổi vị trí (kéo sát mép trên / dưới để sang trang) · nhấp đúp thẻ để đổi icon</div>`;
  }

  /* Màn hình P4 (giao diện Plum & Cream): xem trước theo trạng thái thật của HA. Trạng thái xem (trang chủ / phòng / thiết bị) nhớ trong s.p4v */
  _pvHtmlP4(floors, f, sims, loc) {
    const s = this.s, H = this._hass, fi = Math.max(0, s.floor);
    const v = (s.p4v ||= { home: floors.length >= 2, ri: -1, di: -1 });
    if (s.pvFloor !== s.floor) { s.pvFloor = s.floor; if (s.pvFloor0 !== undefined) { v.ri = -1; v.di = -1; if (floors.length >= 2) v.home = false; } s.pvFloor0 = s.floor; }
    if (floors.length < 2) v.home = false;
    if (s.pvJump && loc && loc.ri >= 0 && f?.rooms[loc.ri]?.devices.length) { v.ri = loc.ri; v.home = false; v.di = -1; }
    s.pvJump = false;
    const allSims = floors.map((fl, i) => (i === fi ? sims : fl.rooms.map((r) => r.devices.map((d) => this._sim(d)))));
    this._pv = { sims, f };
    const ent = s.entries.find((e) => e.entry_id === s.entry), link = ent?.connected ? "#35C759" : "#FFB300";
    const sel = loc && loc.di >= 0 ? { ri: loc.ri, di: loc.di } : null;
    const nDev = f ? f.rooms.reduce((n, r) => n + r.devices.length, 0) : 0;
    const chips = f ? `<div class="rooms"><span>Phòng:</span>${f.rooms.map((r, ri) =>
      `<div class="rc${loc && loc.ri === ri ? (loc.di < 0 ? " on" : " has") : ""}" data-rc="${ri}">${esc(r.name)}<small>${r.devices.length}</small></div>`).join("")}
      <div class="rc add" data-act="addRoom">+ Phòng</div></div>` : "";
    void nDev;
    const screen = `<div class="scr p4" id="scr">${p4Screen({ floors, fi, sims, allSims, H, v, link, sel })}</div>`;
    return `
      <div class="pvh"><b>Màn hình mô phỏng</b><span class="chip">ESP32-P4 · 1024×600</span>
        ${s.dirty ? `<span class="chip warn" title="Màn hình thật chỉ đổi sau khi bấm Lưu">Chưa lưu</span>` : `<span class="chip ok">Đã đồng bộ</span>`}</div>
      <div class="pvbody" id="pvbody" style="--sw:${1024};--sh:${600}"><div class="bezel p4b"><div class="scrbox">${screen}</div></div></div>
      <div class="pvnav"><button class="ib" id="pvPrev" title="Tầng trước" ${s.floor <= 0 ? "disabled" : ""}>${ic("chevron-left")}</button>
        <span>${floors.length ? `${esc(floors[s.floor]?.name || "")} · ${s.floor + 1}/${floors.length}` : "—"}</span>
        <button class="ib" id="pvNext" title="Tầng sau" ${s.floor >= floors.length - 1 ? "disabled" : ""}>${ic("chevron-right")}</button></div>
      ${chips}
      <div class="pvhint">Bản xem trước giao diện thật của màn hình P4: <b>Nhà</b> (các tầng) → bấm một <b>tầng</b> → bấm một <b>phòng</b> để mở khay thiết bị → nút chỉnh <b>⚙</b> trên ô đèn / quạt hoặc <b>nhấp đúp</b> ô điều hoà, rèm, loa, thời tiết… để xem màn hình chi tiết. Bấm một ô để chọn và sửa ở bảng bên phải. <b>Kéo thả</b> một ô trong khay để đổi vị trí — thứ tự thiết bị trong phòng = thứ tự xếp ô trên màn hình thật.</div>`;
  }

  /* Phóng / thu khung 480x320 cho vừa bề ngang cột màn hình và chiều cao cửa sổ */
  _fitPv() {
    const body = this.shadowRoot.querySelector("#pvbody");
    if (!body) return;
    const p4 = this._model() === "p4", W = p4 ? 1024 : SCR.W, H = p4 ? 600 : SCR.H;
    const byW = ((body.clientWidth || 504) - 26) / W, byH = (window.innerHeight - 330) / H;
    this._k = Math.max(0.25, Math.min(1.6, byW, Math.max(1, byH)));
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

  _goFloor(d) {
    const s = this.s, i = s.floor + d;
    if (i < 0 || i >= s.layout.floors.length) return;
    s.floor = i; s.sel = s.selRoom = null; this._render();
  }

  /* Tương tác của bản xem trước P4: bấm tầng / phòng / ô / nút chỉnh, nút Quay lại; vuốt ngang các trang thẻ */
  _bindP4(scr) {
    const root = this.shadowRoot, q = (x) => root.querySelector(x), s = this.s, v = s.p4v, PG = 970;
    q("#pvPrev")?.addEventListener("click", () => { v.pg = 0; this._goFloor(-1); });
    q("#pvNext")?.addEventListener("click", () => { v.pg = 0; this._goFloor(1); });
    root.querySelectorAll("[data-rc]").forEach((c) => c.addEventListener("click", () => {
      const r = this._floor?.rooms[+c.dataset.rc]; if (r) { this._select(null, r, true); this._revealInsp(); } }));
    const rail = q("#p4rail"), dots = q("#p4dots");
    if (rail) {
      rail.scrollLeft = (v.pg || 0) * PG;
      rail.addEventListener("scroll", () => {
        const n = Math.round(rail.scrollLeft / PG); v.pg = n;
        dots?.querySelectorAll("i").forEach((d, i) => d.classList.toggle("on", i === n));
      });
      let lock = 0;
      rail.addEventListener("wheel", (e) => {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!d || +rail.dataset.pages < 2) return;
        e.preventDefault();
        const now = Date.now(); if (now < lock) return;
        const cur = Math.round(rail.scrollLeft / PG), to = Math.max(0, Math.min(+rail.dataset.pages - 1, cur + (d > 0 ? 1 : -1)));
        if (to === cur) return;
        lock = now + 350; rail.scrollTo({ left: to * PG, behavior: "smooth" });
      }, { passive: false });
    }
    const floors = s.layout.floors, redraw = () => this._renderPreview();
    const back = () => {
      if (v.di >= 0) v.di = -1; else if (v.ri >= 0) v.ri = -1; else if (floors.length >= 2 && !v.home) { v.home = true; v.pg = 0; } else return;
      redraw();
    };
    scr.addEventListener("click", (e) => {
      const t = e.target.closest("[data-n]"); if (!t) return;
      const n = t.dataset.n, ri = +t.dataset.ri, di = +t.dataset.di, fi = +t.dataset.fi;
      if (n === "floor" || n === "navfloor") { v.home = false; v.ri = v.di = -1; v.pg = 0; s.floor = fi; s.sel = s.selRoom = null; this._render(); }
      else if (n === "home") { v.home = true; v.ri = v.di = -1; v.pg = 0; s.sel = s.selRoom = null; this._renderPreview(); this._renderInsp(); }
      else if (n === "room") { const r = this._floor?.rooms[ri]; v.ri = ri; v.di = -1; if (r) { this._select(null, r, false); this._revealInsp(); } }
      else if (n === "tile") { const d = this._floor?.rooms[ri]?.devices[di]; if (d) { s.sel = d; s.selRoom = null; this._renderPreview(); this._renderInsp(); this._revealInsp(); } }
      else if (n === "tune") { v.ri = ri; v.di = di; const d = this._floor?.rooms[ri]?.devices[di]; if (d) { s.sel = d; s.selRoom = null; this._renderInsp(); } redraw(); }
      else if (n === "close") { v.ri = v.di = -1; redraw(); }
      else if (n === "dback") { v.di = -1; redraw(); }
      else if (n === "back") back();
    });
    /* kéo thả ô thiết bị trong khay phòng để đổi thứ tự (= thứ tự xếp ô trên màn hình thật) */
    let drag = null;
    const slotAt = (x, y) => {
      let best = null, bd = 1e9;
      scr.querySelectorAll(".psheet .slot").forEach((sl) => {
        const r = sl.getBoundingClientRect(), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
        const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom, d = inside ? -1 : Math.hypot(x - cx, y - cy);
        if (d < bd) { bd = d; best = sl; }
      });
      return best;
    };
    scr.addEventListener("pointerdown", (e) => {
      if (e.button || e.target.closest('[data-n="tune"]')) return;
      const t = e.target.closest('.psheet [data-n="tile"]'); if (!t) return;
      drag = { t, ri: +t.dataset.ri, di: +t.dataset.di, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, to: null };
    });
    if (this._p4mv) { window.removeEventListener("pointermove", this._p4mv); window.removeEventListener("pointerup", this._p4up); window.removeEventListener("pointercancel", this._p4up); }
    window.addEventListener("pointermove", this._p4mv = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        drag.on = true; drag.sl = drag.t.closest(".slot"); drag.sl.classList.add("dragging");
        drag.k = drag.t.getBoundingClientRect().width / (drag.t.offsetWidth || 1) || 1;
      }
      drag.t.style.transform = `translate(${(e.clientX - drag.x) / drag.k}px,${(e.clientY - drag.y) / drag.k}px) scale(1.04)`;
      const grid = scr.querySelector(".tgrid");
      if (grid) { const gr = grid.getBoundingClientRect(); if (e.clientY < gr.top + 30) grid.scrollTop -= 14; else if (e.clientY > gr.bottom - 30) grid.scrollTop += 14; }
      const sl = slotAt(e.clientX, e.clientY);
      scr.querySelectorAll(".slot.drop").forEach((x) => x.classList.remove("drop"));
      const tt = sl?.querySelector('[data-n="tile"]');
      drag.to = tt && +tt.dataset.di !== drag.di ? +tt.dataset.di : null;
      if (drag.to != null) sl.classList.add("drop");
    });
    const end = this._p4up = (e) => {
      if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
      const d = drag; drag = null;
      if (!d.on) return;
      this._p4moved = Date.now();
      const devs = this._floor?.rooms[d.ri]?.devices;
      if (devs && d.to != null && devs[d.di]) {
        const [m] = devs.splice(d.di, 1); devs.splice(d.to, 0, m);
        s.sel = m; s.selRoom = null; this._touch();
      } else this._renderPreview();
    };
    window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
    scr.addEventListener("click", (e) => { if (Date.now() - (this._p4moved || 0) < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
    scr.addEventListener("dblclick", (e) => {                  // nhấp đúp một ô = mở màn hình chi tiết của nó
      const t = e.target.closest('[data-n="tile"]'); if (!t) return;
      const sm = this._pv?.sims[+t.dataset.ri]?.[+t.dataset.di]; if (!sm || !P4_DETAIL.includes(sm.type)) return;
      v.ri = +t.dataset.ri; v.di = +t.dataset.di; redraw();
    });
  }

  /* Dải chấm báo trang ở mép phải (ui.cpp update_dots): chấm dài = trang đang xem */
  _dots() {
    const tv = this.shadowRoot.querySelector("#tv"), dt = this.shadowRoot.querySelector("#dots"), n = this._pv?.col.pages || 1;
    if (!tv || !dt) return;
    if (n <= 1) { dt.innerHTML = ""; return; }
    const idx = Math.max(0, Math.min(n - 1, Math.floor((tv.scrollTop + PM.H / 2) / PM.H)));
    if (dt.dataset.k === n + ":" + idx) return;
    dt.dataset.k = n + ":" + idx;
    dt.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i === idx ? "on" : ""}"></i>`).join("");
  }

  _bindPreview() {
    const root = this.shadowRoot, q = (x) => root.querySelector(x), s = this.s, scr = q("#scr"), tv = q("#tv");
    if (!scr) return;
    if (this._model() === "p4") return this._bindP4(scr);
    tv.scrollTop = s.pvScroll || 0;
    if (this._jump) {                                          // cuộn tới mục đang chọn nếu nằm ngoài vùng nhìn
      const el = q(".dv.sel,.h.sel");
      if (el) tv.scrollTop = Math.floor(el.offsetTop / PM.H) * PM.H;      // mỗi trang cao đúng PM.H, tiêu đề phòng nằm đầu trang
      s.pvScroll = tv.scrollTop; this._jump = false;
    }
    tv.addEventListener("scroll", () => { s.pvScroll = tv.scrollTop; this._dots(); });
    q("#pvPrev")?.addEventListener("click", () => this._goFloor(-1));
    q("#pvNext")?.addEventListener("click", () => this._goFloor(1));
    root.querySelectorAll("[data-pvf]").forEach((b) => b.addEventListener("click", () => {
      s.floor = +b.dataset.pvf; s.sel = s.selRoom = null; this._render(); }));
    root.querySelectorAll("[data-rc]").forEach((c) => c.addEventListener("click", () => {
      const r = this._floor?.rooms[+c.dataset.rc]; if (r) { this._select(null, r, true); this._revealInsp(); } }));
    scr.addEventListener("dblclick", (e) => {
      const el = e.target.closest(".dv"), d = el && this._pv.f.rooms[+el.dataset.ri]?.devices[+el.dataset.di];
      if (d) { s.picker = d; this._render(); }
    });
    scr.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest(".sbar,.emp")) return;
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
        if (Math.abs(dx) > 40 && Math.abs(dx) > 2 * Math.abs(dy)) return this._goFloor(dx < 0 ? 1 : -1);   // vuốt ngang đổi tầng
        if (Math.hypot(dx, dy) >= 6) return;
        if (el) this._pick(+el.dataset.ri, +el.dataset.di, true);
        else if (hd) { const r = this._floor?.rooms[+hd.dataset.ri]; if (r) { this._select(null, r, false); this._revealInsp(); } }
        else if (s.sel || s.selRoom) this._select(null, null, false);                    // bấm nền trống = chọn lại cả tầng
      };
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    });
    this._dots();
  }


  _edgeScroll(dr, ev, again) {      // kéo sát mép trái / phải khung xem thì tự cuộn ngang
    const k = this._k || 1, tv = this.shadowRoot.querySelector("#tv"), tr = tv.getBoundingClientRect();
    const vy = ev.clientX < tr.left + 26 * k ? -1 : ev.clientX > tr.right - 26 * k ? 1 : 0;
    if (vy !== dr.vy) { dr.vy = vy; clearInterval(dr.st); dr.st = 0; if (vy) dr.st = setInterval(() => { tv.scrollLeft += dr.vy * 16; again(dr, dr.last, true); }, 30); }
  }











  /* ---- kéo thả thẻ để đổi vị trí / chuyển phòng ---- */
  _dragStart(el, ev) {
    const r = el.getBoundingClientRect(), g = el.cloneNode(true);
    g.classList.add("ghost"); g.classList.remove("sel", "dragging");
    g.style.left = "0"; g.style.top = "0"; g.style.width = el.offsetWidth + "px"; g.style.height = el.offsetHeight + "px";
    this.shadowRoot.appendChild(g);
    el.classList.add("dragging");
    this.shadowRoot.querySelector("#tv")?.classList.add("free");
    this._drag = true;
    const dr = { g, ri: +el.dataset.ri, di: +el.dataset.di, ox: ev.clientX - r.left, oy: ev.clientY - r.top, tgt: null, vy: 0, st: 0, last: ev };
    return dr;
  }





  _dragMove(dr, ev, fromTimer) {
    const root = this.shadowRoot, k = this._k || 1, ins = root.querySelector("#ins"), tv = root.querySelector("#tv");
    dr.last = ev;
    dr.g.style.transform = `translate(${ev.clientX - dr.ox}px,${ev.clientY - dr.oy}px) scale(${k})`;
    /* kéo sát mép trên / dưới màn hình -> tự cuộn cột */
    if (!fromTimer) {
      const tr = tv.getBoundingClientRect(), vy = ev.clientY < tr.top + 26 * k ? -1 : ev.clientY > tr.bottom - 26 * k ? 1 : 0;
      if (vy !== dr.vy) {
        dr.vy = vy; clearInterval(dr.st); dr.st = 0;
        if (vy) dr.st = setInterval(() => { tv.scrollTop += dr.vy * 10; this._dragMove(dr, dr.last, true); }, 30);
      }
    }
    dr.tgt = null;
    const hit = root.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".dv,.h");
    if (!hit || (hit.classList.contains("dv") && +hit.dataset.ri === dr.ri && +hit.dataset.di === dr.di)) { ins.hidden = true; return; }
    if (hit.classList.contains("h")) {                          // thả lên tiêu đề phòng = đưa lên đầu phòng đó
      dr.tgt = { ri: +hit.dataset.ri, idx: 0 };
      Object.assign(ins.style, { left: hit.offsetLeft + "px", top: hit.offsetTop + hit.offsetHeight - 3 + "px", width: "80px", height: "3px" });
    } else if (hit.classList.contains("fp")) {                  // thả lên card toàn màn hình: chèn trước / sau card theo nửa trên / dưới
      const rect = hit.getBoundingClientRect(), after = ev.clientY > rect.top + rect.height / 2, di = +hit.dataset.di;
      dr.tgt = { ri: +hit.dataset.ri, idx: di + (after ? 1 : 0) };
      Object.assign(ins.style, { left: hit.offsetLeft + "px", top: hit.offsetTop + (after ? hit.offsetHeight + 1 : -4) + "px", width: hit.offsetWidth + "px", height: "3px" });
    } else {
      const rect = hit.getBoundingClientRect(), after = ev.clientX > rect.left + rect.width / 2, di = +hit.dataset.di;
      dr.tgt = { ri: +hit.dataset.ri, idx: di + (after ? 1 : 0) };
      Object.assign(ins.style, { left: hit.offsetLeft + (after ? hit.offsetWidth + 1 : -4) + "px", top: hit.offsetTop + "px", width: "3px", height: hit.offsetHeight + "px" });
    }
    ins.hidden = false;
  }

  _dragEnd(dr, commit) {
    clearInterval(dr.st);
    dr.g.remove();
    this.shadowRoot.querySelectorAll(".dragging").forEach((e) => e.classList.remove("dragging"));
    this.shadowRoot.querySelector("#tv")?.classList.remove("free");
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
      const p4 = this._model() === "p4", SZ = CARD_SIZES;
      if (dm === "cover") opts += fld("Kiểu hiển thị", sel("coverStyle", COVER_STYLES, dev.cover_style || this._defaultCover(eid)))
        + (p4 ? "" : fld("Kích thước thẻ", sel("coverSize", SZ, dev.cover_size || "full")));
      if (dm === "climate" && !p4) opts += fld("Kích thước thẻ", sel("climateStyle", SZ, dev.climate_style || "full"));
      if (dm === "weather" && !p4) opts += fld("Kích thước thẻ", sel("weatherStyle", WEATHER_STYLES, dev.weather_style || "compact"));
      if (dm === "solar") opts += (p4 ? "" : fld("Kích thước thẻ", sel("solarStyle", SOLAR_STYLES, dev.solar_style || "compact")))
        + fld("Cảm biến Inverter", `<button class="cfg" data-act="solarCfg">${ic("cog-outline")}<span>Chọn cảm biến (${Object.values(dev.sensors || {}).filter(Boolean).length}/${SOLAR_TOTAL})</span></button>`);
      if (dm === "energy") opts += (p4 ? "" : fld("Kích thước thẻ", sel("energyStyle", ENERGY_STYLES, dev.energy_style || "compact")))
        + fld("Cảm biến điện năng", `<button class="cfg" data-act="energyCfg">${ic("cog-outline")}<span>${dev.energy_sensor ? "✔ " + esc(this._stateName(dev.energy_sensor)) : "Chưa chọn"}</span></button>`);
      if (SENSOR_DOMAINS.includes(dm) && !p4) opts += fld("Độ rộng thẻ", sel("width", CARD_WIDTHS, dev.width || 1));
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
        ${this._model() === "p4" ? `<div class="fld"><span>Cảm biến ở tiêu đề khay</span><button class="cfg" data-act="hsOpen" data-ri="${loc.ri}">${ic("cog-outline")}<span>${["t", "h", "p"].filter((k) => room.hs?.[k]).length ? "Đã chọn " + ["t", "h", "p"].filter((k) => room.hs?.[k]).length + "/3" : "Chưa chọn"}</span></button></div>` : ""}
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
  _act(a, el) {
    const s = this.s, L = s.layout, f = this._floor, loc = this._loc();
    const room = loc ? f.rooms[loc.ri] : null, dev = loc && loc.di >= 0 ? room.devices[loc.di] : null;
    const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
    switch (a) {
      case "addFloor": L.floors.push({ id: uid(), name: `Tầng ${L.floors.length + 1}`, rooms: [] }); s.floor = L.floors.length - 1; s.sel = s.selRoom = null; return this._touch();
      case "addRoom": { if (!f) return;
        const r = { id: uid(), name: `Phòng ${f.rooms.length + 1}`, devices: [] }; f.rooms.push(r); s.selRoom = r; s.sel = null; s.pvJump = true; return this._touch(); }
      case "addDev": { const r = room || f?.rooms[0]; if (!r) return; s.addTo = r; s.addQ = ""; s.addAll = false; return this._render(); }
      case "toFloor": return this._select(null, null, false);
      case "toRoom": return this._select(null, room, true);
      case "delFloor": if (f && confirm(`Xóa "${f.name}" và toàn bộ phòng/thiết bị trong tầng?`)) {
        L.floors.splice(s.floor, 1); s.floor = Math.max(0, s.floor - 1); s.sel = s.selRoom = null; this._touch(); } return;
      case "fUp": if (mv(L.floors, s.floor, -1)) { s.floor--; this._touch(); } return;
      case "fDown": if (mv(L.floors, s.floor, 1)) { s.floor++; this._touch(); } return;
      case "delRoom": if (room && confirm(`Xóa phòng "${room.name}"?`)) { const keep = room.devices.filter((d) => Array.isArray(d.fr)); f.rooms.splice(loc.ri, 1); if (keep.length && f.rooms.length) f.rooms[0].devices.push(...keep);   // đồng hồ tự do không thuộc về phòng nào: chuyển sang phòng khác chứ không xoá
        s.sel = s.selRoom = null; this._touch(); } return;
      case "rUp": if (room && mv(f.rooms, loc.ri, -1)) { s.pvJump = true; this._touch(); } return;
      case "rDown": if (room && mv(f.rooms, loc.ri, 1)) { s.pvJump = true; this._touch(); } return;
      case "hsOpen": { const r = f?.rooms[+el.dataset.ri]; if (r) { s.hsCfg = { room: r, role: null, all: false }; this._render(); } return; }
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
    const s = this.s, used = new Set();     // thực thể đã dùng ở BẤT KỲ phòng / tầng nào (mặc định được ẩn khỏi danh sách)
    if (!s.addAll) s.layout.floors.forEach((f) => f.rooms.forEach((r) => r.devices.forEach((d) => used.add(d.entity_id))));
    else s.addTo.devices.forEach((d) => used.add(d.entity_id));
    const toks = fold(s.addQ).split(/\s+/).filter(Boolean);
    const list = this._entityIndex().filter((o) => !used.has(o.eid) && toks.every((t) => o.key.includes(t)));
    return list.length
      ? list.slice(0, 60).map((o) => `<div class="opt" data-eid="${esc(o.eid)}"><span class="oname">${esc(o.name)}</span><span class="oeid">${esc(o.eid)}</span></div>`).join("")
      : `<div class="none">${s.addAll ? "Không có thiết bị phù hợp" : "Không còn thiết bị nào chưa dùng phù hợp"}</div>`;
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
        <label class="onlyfree"><input type="checkbox" id="addAll" ${s.addAll ? "checked" : ""}> Hiện cả thiết bị đã dùng ở phòng / tầng khác</label>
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
    room.devices.push(dev); s.sel = dev; s.selRoom = null; s.pvJump = true; this._touch();     // hộp thoại giữ nguyên để thêm tiếp (chỉ thiết bị đầu tiên vào đúng ô đã bấm)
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

  /* P4: 3 ô cảm biến ở tiêu đề khay phòng (nhiệt độ / độ ẩm / công suất). Bước 1: chọn ô; bước 2: chọn thực thể */
  _hsHtml() {
    const c = this.s.hsCfg, r = c.room, hs = r.hs || {}, role = c.role;
    const head = (t, back) => `<div class="shead">${back ? `<button class="ib" id="hsBack" title="Quay lại">${ic("arrow-left")}</button>` : ""}<b>${t}</b><span style="flex:1"></span><button class="ib" id="hsClose" title="Đóng">${ic("close")}</button></div>`;
    if (!role) return `<div class="modal" id="hsModal"><div class="sheet" style="max-width:460px">${head(`Cảm biến — ${esc(r.name)}`)}
      <div class="sbody"><div class="shint">Chọn cảm biến hiển thị ở góc phải tiêu đề khay phòng. Ô nào để trống thì không hiện; cả 3 ô trống thì viên này ẩn trên màn hình thật.</div>
        ${HS_ROLES.map(([k, label, icn]) => { const e = hs[k], st = e && this._hass.states[e];
          return `<div class="hsrow"><button class="cfg" data-hsrole="${k}">${ic(icn)}<span><b>${label}</b><small>${e ? esc(this._stateName(e)) + (st ? " · " + esc(sensorText(st)) : " · không tìm thấy") : "Chưa chọn"}</small></span></button>
            ${e ? `<button class="ib del" data-hsclear="${k}" title="Bỏ chọn">${ic("close")}</button>` : ""}</div>`; }).join("")}
      </div></div></div>`;
    const lab = HS_ROLES.find((x) => x[0] === role)[1];
    return `<div class="modal" id="hsModal"><div class="sheet">${head(`Chọn thực thể — ${lab}`, true)}
      <div class="sbody"><div class="addRow"><input id="hsQ" style="flex:1 1 200px" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Gõ tên hoặc entity_id…">
        <button id="hsAll">${c.all ? "Chỉ gợi ý phù hợp" : "Hiện tất cả cảm biến"}</button></div>
        <div class="sugg" id="hsSugg">${this._hsSuggHtml("")}</div></div></div></div>`;
  }

  _hsSuggHtml(q) {
    const c = this.s.hsCfg, toks = fold(q || "").split(/\s+/).filter(Boolean), dcs = { t: ["temperature"], h: ["humidity"], p: ["power", "apparent_power", "energy"] }[c.role];
    const us = { t: ["°C", "°F", "K"], h: ["%"], p: ["W", "kW", "mW", "VA", "kVA"] }[c.role];
    const list = Object.keys(this._hass.states).filter((e) => /^(sensor|input_number|number)\./.test(e))
      .filter((e) => { const a = this._hass.states[e].attributes || {}; return c.all || dcs.includes(a.device_class) || us.includes(a.unit_of_measurement); })
      .map((e) => { const name = this._stateName(e); return { eid: e, name, key: fold(name + " " + e) }; })
      .filter((o) => toks.every((t) => o.key.includes(t))).sort((a, b) => a.name.localeCompare(b.name, "vi"));
    return list.length ? list.slice(0, 40).map((o) => { const st = this._hass.states[o.eid];
      return `<div class="opt" data-eid="${esc(o.eid)}"><span class="oname">${esc(o.name)}</span><span class="oeid">${esc(o.eid)} · ${esc(st.state)} ${esc(st.attributes.unit_of_measurement || "")}</span></div>`; }).join("")
      : `<div class="none">Không có cảm biến phù hợp${c.all ? "" : " (nhấn \"Hiện tất cả cảm biến\")"}</div>`;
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
    q("#model")?.addEventListener("change", (e) => {
      const v = e.target.value, s = this.s;
      s.modelOv = v === "auto" ? "" : v; s.pvFloor = -1; s.sel = s.selRoom = null;
      try { localStorage.setItem("screen_hub_model_" + s.entry, s.modelOv); } catch (err) { /* trình duyệt chặn lưu trữ: chỉ áp dụng trong phiên này */ }
      this._render(); });
    q("#save")?.addEventListener("click", () => this._save());
    q("#sync")?.addEventListener("click", () => this._sync());

    /* hộp thoại thêm thiết bị */
    const aq = q("#addQ"), al = q("#addList");
    if (aq) {
      q("#addAll").addEventListener("change", (e) => { this.s.addAll = e.target.checked; al.innerHTML = this._addListHtml(); });
      aq.addEventListener("input", () => { this.s.addQ = aq.value; al.innerHTML = this._addListHtml(); });
      aq.addEventListener("keydown", (e) => { if (e.key === "Enter") { const o = al.querySelector(".opt"); if (o) this._addEid(o.dataset.eid); } });
      al.addEventListener("click", (e) => { const o = e.target.closest(".opt"); if (o) this._addEid(o.dataset.eid); });
      q("#addModal").addEventListener("click", (e) => { if (e.target.id === "addModal") { this.s.addTo = null; this._render(); } });
    }

    const closeHs = () => { this.s.hsCfg = null; this._render(); };
    q("#hsClose")?.addEventListener("click", closeHs);
    q("#hsModal")?.addEventListener("click", (e) => { if (e.target.id === "hsModal") closeHs(); });
    q("#hsBack")?.addEventListener("click", () => { this.s.hsCfg.role = null; this._render(); });
    all("[data-hsrole]").forEach((b) => b.addEventListener("click", () => { this.s.hsCfg.role = b.dataset.hsrole; this.s.hsCfg.all = false; this._render(); }));
    all("[data-hsclear]").forEach((b) => b.addEventListener("click", () => { const r = this.s.hsCfg.room; delete r.hs[b.dataset.hsclear]; if (!Object.keys(r.hs).length) delete r.hs; this._touch(); }));
    const hq = q("#hsQ"), hsg = q("#hsSugg");
    if (hq) {
      hq.addEventListener("input", () => { hsg.innerHTML = this._hsSuggHtml(hq.value); });
      q("#hsAll").addEventListener("click", () => { this.s.hsCfg.all = !this.s.hsCfg.all; this._render(); });
      hsg.addEventListener("click", (e) => { const o = e.target.closest(".opt"); if (!o) return; const c = this.s.hsCfg;
        (c.room.hs ||= {})[c.role] = o.dataset.eid; c.role = null; this._touch(); });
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
