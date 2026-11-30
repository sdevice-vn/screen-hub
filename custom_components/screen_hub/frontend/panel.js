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
const SCR = { W: 480, H: 320, BAR: 40 };
const PM = { W: 480, H: 320 - 40, pad: 8, cols: 4, tileH: 72, gap: 6, headerH: 28 };   // = PageMetrics + ui_set_layout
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
function simDev(d, p4) {
  const type = tileType(d.entity_id);
  let full = false;
  if (type === "weather") full = d.weather_style === "full";
  else if (type === "solar") full = d.solar_style === "full";
  else if (type === "energy") full = d.energy_style === "full";
  else if (type === "cover") full = (d.cover_size || "full") !== "compact";
  else if (type === "climate") full = (d.climate_style || "full") !== "compact";
  else if (p4 && d.mini && (type === "fan" || type === "media" || (type === "toggle" && d.entity_id.startsWith("light.")))) full = true;   // P4: thẻ mini cho đèn / quạt / loa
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

/* ================= MÀN HÌNH ESP32-P4 1024x600 (firmware Screen Hub HA / sh_ui.cpp + sh_mini.cpp) ================= */
const P4 = { W: 1024, H: 600, SIDE: 196, BOT: 84, PAD: 16, GAP: 12, COLS: 5, TILE_H: 124, HEADER_H: 40 };
P4.INNER = P4.W - P4.SIDE - 2 * P4.PAD;                              // 796
P4.CW = Math.trunc((P4.INNER - (P4.COLS - 1) * P4.GAP) / P4.COLS);   // 149: bề rộng 1 cột
P4.MINI_W = 2 * P4.CW + P4.GAP; P4.MINI_H = 2 * P4.TILE_H + P4.GAP;  // thẻ mini 2 cột x 2 hàng = 310x260

/* Nhận diện kiểu màn hình theo tên thiết bị khi thêm vào HA: "Screen Hub P4" -> P4 1024x600; "Màn hình HA 4inch" (hoặc tên khác) -> 4 inch 480x320 */
const modelOf = (title, ver) => (/p4/i.test(String(ver || "")) || /(^|[^a-z0-9])p4([^a-z0-9]|$)/i.test(String(title || ""))) ? "p4" : "s3";

/* Bố cục cột cuộn dọc liên tục - chuyển từ sh_ui_set_layout(): mỗi phòng = tiêu đề 40px + lưới 5 cột (ô trống đầu tiên còn vừa), thẻ mini chiếm 2x2 */
function columnLayoutP4(rooms) {
  const items = []; let y = P4.PAD, first = true;
  rooms.forEach((devs, ri) => {
    if (!devs.length) return;
    if (!first) y += P4.GAP;
    first = false;
    items.push({ kind: "header", ri, x: P4.PAD, y, w: P4.INNER, h: P4.HEADER_H });
    y += P4.HEADER_H + P4.GAP;
    const occ = [], cell = (r, c) => { while (occ.length <= r) occ.push(new Array(P4.COLS).fill(0)); return occ[r][c]; };
    let rows = 0;
    devs.forEach((sm, di) => {
      const w = sm.full ? 2 : Math.max(1, Math.min(P4.COLS, Math.trunc(sm.span / 2))), h = sm.full ? 2 : 1;
      let r = 0, c = 0, found = false;
      while (!found) {
        for (c = 0; c + w <= P4.COLS && !found; c++) {
          let ok = true;
          for (let rr = 0; rr < h && ok; rr++) for (let cc = 0; cc < w && ok; cc++) if (cell(r + rr, c + cc)) ok = false;
          if (ok) { found = true; c--; }
        }
        if (!found) r++;
      }
      for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) occ[r + rr][c + cc] = 1;
      rows = Math.max(rows, r + h);
      items.push({ kind: sm.full ? "page" : "tile", ri, di, x: P4.PAD + c * (P4.CW + P4.GAP), y: y + r * (P4.TILE_H + P4.GAP),
                   w: w * P4.CW + (w - 1) * P4.GAP, h: h * P4.TILE_H + (h - 1) * P4.GAP });
    });
    y += Math.max(1, rows * (P4.TILE_H + P4.GAP) - P4.GAP);
  });
  return { items, pages: 1, total: Math.max(P4.H, y + P4.PAD) };
}

const P4_TINT = { sensor: "#7DD3FC", action: "#C4B5FD", weather: "#7DD3FC", solar: "#FCD34D", energy: "#5EEAD4", cover: "#93C5FD", media: "#C4B5FD" };
/* Thẻ nhỏ P4 (build_tile + refresh_tile): huy hiệu icon tròn, trạng thái dạng viên thuốc, tên 18px ở đáy */
function p4TileHtml(it, sm, look, icon, sel) {
  const w = it.w, sensor = sm.type === "sensor", togOn = sm.type === "toggle" && look.fg === SC.onTxt;
  const bg = look.bg === SC.off ? "#1E2832" : look.bg;
  const tint = togOn ? look.fg : sm.type === "fan" && bg === "#0F766E" ? "#5EEAD4" : P4_TINT[sm.type] || look.fg;
  const state = sm.type === "action" ? "" : sensor
    ? `<span class="s4v" style="width:${w - 24}px;color:${look.fg}">${esc(look.text)}</span>`
    : `<span class="s4p" style="max-width:${w - 12 - 46 - 24}px;color:${look.fg};background:rgba(0,0,0,${togOn ? .1 : .3})">${esc(look.text)}</span>`;
  return `<div class="dv t t4${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${it.di}" style="left:${it.x}px;top:${it.y}px;width:${w}px;height:${it.h}px;background:${bg};${look.dim ? "opacity:.5;" : ""}">
    <i class="bdg" style="background:${togOn ? "rgba(0,0,0,.2)" : "rgba(255,255,255,.1)"};color:${tint}"><ha-icon icon="${esc(icon)}"></ha-icon></i>${state}
    <span class="n4${sensor ? " sn" : ""}" style="width:${w - 24}px;color:${sensor ? SC.dim : look.fg}">${esc(sm.name)}</span></div>`;
}

const p4Active = (sm) => { const s = sm.st ? String(sm.st.state) : "";
  return sm.type === "toggle" ? isOn(s) : sm.type === "fan" ? s === "on" : sm.type === "climate" ? !!s && !["off", "unavailable", "unknown"].includes(s) : sm.type === "media" ? s === "playing" : false; };

/* Thanh bên trái: danh sách tầng (+ nút thêm tầng của trình soạn) và khu Cài đặt / chấm kết nối ở đáy */
function p4SideHtml(floors, cur, active, link) {
  const ic = (n, px) => `<ha-icon icon="mdi:${n}" style="--mdc-icon-size:${px}px"></ha-icon>`;
  const list = floors.map((f, i) => `<div class="p4f${i === cur ? " on" : ""}" data-pvf="${i}"><i class="fb">${ic("home", 24)}</i>
      <span class="fn">${esc(f.name)}</span><span class="fs">${active[i] ? active[i] + " đang bật" : "Tất cả tắt"}</span></div>`).join("")
    + `<div class="p4f add" data-act="addFloor" title="Thêm tầng">${ic("plus", 22)}<span>Thêm tầng</span></div>`;
  return `<div class="p4side"><div class="p4fl">${list}</div>
    <div class="p4bot"><div class="p4gear">${ic("cog", 28)}<span>Cài đặt</span></div><i class="p4dot" style="background:${link}"></i></div></div>`;
}

/* Thẻ MINI P4 (sh_mini.cpp) 310x260 - toạ độ lấy nguyên từ build_* */
function p4MiniHtml(sm, w, h, H) {
  const st = sm.st, a = st?.attributes || {}, s = st ? String(st.state) : "", num = (v) => fnum(v);
  const unav = !st || s === "unavailable" || s === "unknown";
  const I = (n, px = 28) => `<ha-icon icon="mdi:${n}" style="--mdc-icon-size:${px}px"></ha-icon>`;
  const L = (cls, x, y, txt, extra = "") => `<span class="${cls}" style="left:${x}px;top:${y}px;${extra}">${txt}</span>`;
  const B = (x, y, bw, bh, bg, fg, inner, r) => `<div class="m4b" style="left:${x}px;top:${y}px;width:${bw}px;height:${bh}px;background:${bg};color:${fg};border-radius:${r ?? (Math.min(bw, bh) / 2 >= 24 ? Math.min(bw, bh) / 2 : 14)}px">${inner}</div>`;
  const chip = (x, y, cw, ch, text, active, onBg, extra = "") => `<div class="m4c" style="left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;background:${active ? onBg : "#1E2832"};color:${active ? "#1B1B1B" : "#E8EEF4"}">${extra}<span>${esc(text)}</span></div>`;
  const slider = (x, y, sw, col, pct) => `<div class="m4s" style="left:${x}px;top:${y}px;width:${sw}px"><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${col}"></i><b style="left:calc(${Math.max(0, Math.min(100, pct))}% - 14px)"></b></div>`;
  const cell = (label, v, x, y, cw, ch, fs) => `<div class="m4m" style="left:${x}px;top:${y}px;width:${cw}px;height:${ch}px"><i>${label}</i><b style="font-size:${fs}px;line-height:${Math.round(fs * 1.2)}px">${esc(v)}</b></div>`;
  let col = "#2A343F", active = false, body = "";
  const modes = a.supported_color_modes || ["brightness"];
  if (sm.type === "toggle") {                                       // đèn
    const on = s === "on", br = Math.round(num(a.brightness) / 255 * 100), canBr = modes.some((m) => m !== "onoff"), canCt = modes.includes("color_temp");
    const k = num(a.color_temp_kelvin), cid = Number.isFinite(k) ? (k < 3300 ? 0 : k < 4800 ? 1 : 2) : -1;
    active = on; col = "#FFB300";
    const pct = !st ? "..." : on ? (canBr ? Math.max(1, br || 50) + "%" : "Bật") : "Tắt", cw3 = Math.trunc((w - 28 - 12) / 3);
    body = B(14, 60, 64, 64, on ? "#FFB300" : "#1E2832", on ? "#1B1B1B" : "#E8EEF4", I("power")) + L("m4big", 92, 70, pct, `width:${w - 106}px;font-size:34px;line-height:41px`) +
      (canBr ? slider(18, 142, w - 36, "#FFB300", on ? (br || 50) : 0) : "") +
      (canCt ? [["Ấm", "#FFB84D"], ["Vừa", "#FFF1D6"], ["Lạnh", "#BFDDFF"]].map(([t, c], i) => chip(14 + i * (cw3 + 6), 182, cw3, 54, t, cid === i, "#FFB300", `<u style="background:${c}"></u>`)).join("") : "");
  } else if (sm.type === "climate") {
    const on = !unav && s !== "off" && s !== "", tt = num(a.temperature), ct = num(a.current_temperature);
    col = on ? { cool: "#38BDF8", heat: "#FB923C", dry: "#2DD4BF", fan_only: "#34D399" }[s] || "#FFB300" : "#4B5563"; active = on;
    const modesL = (a.hvac_modes || []).filter((m) => m !== "off").slice(0, 4), fans = (a.fan_modes || []).slice(0, 4);
    const act = a.hvac_action === "cooling" ? "Đang làm lạnh" : a.hvac_action === "heating" ? "Đang sưởi" : a.hvac_action === "drying" ? "Đang hút ẩm" : a.hvac_action === "fan" ? "Đang chạy quạt" : on ? (HVAC_VI[s] || s) : "Đã tắt";
    const MC = { cool: "#38BDF8", heat: "#FB923C", dry: "#2DD4BF", fan_only: "#34D399" }, FV = { auto: "Auto", low: "Thấp", medium: "Vừa", mid: "Vừa", high: "Cao", quiet: "Êm", silent: "Êm", turbo: "Mạnh", strong: "Mạnh" };
    const bs = 42, gap = Math.trunc((w - 28 - 5 * bs) / 4), fn = fans.length, fw = Math.trunc((w - 28 - (fn - 1) * 4) / (fn || 1));
    body = B(14, 58, 54, 54, "#1E2832", "#E8EEF4", I("minus")) + B(w - 68, 58, 54, 54, "#1E2832", "#E8EEF4", I("plus")) +
      L("m4big c", 72, 62, Number.isFinite(tt) ? tt.toFixed(1) + "°" : "--", `width:${w - 144}px;font-size:40px;line-height:48px;color:${on ? "#E8EEF4" : "#E8EEF4"}`) +
      L("m4dim c", 14, 120, esc(Number.isFinite(ct) ? `${act} · ${ct.toFixed(1)}°C` : act), `width:${w - 28}px`) +
      B(14, 148, bs, bs, on ? col : "#1E2832", on ? "#1B1B1B" : "#E8EEF4", I("power", 24)) +
      modesL.map((m, i) => B(14 + (i + 1) * (bs + gap), 148, bs, bs, m === s ? (MC[m] || "#FFB300") : "#1E2832", m === s ? "#1B1B1B" : "#E8EEF4", I(HVAC_ICON[m] || "autorenew", 24))).join("") +
      fans.map((f, i) => chip(14 + i * (fw + 4), 200, fw, 40, FV[f] || f, f === a.fan_mode, "#4C8DFF")).join("");
  } else if (sm.type === "cover") {
    let pos = num(a.current_position);
    if (!Number.isFinite(pos)) pos = s === "open" ? 100 : s === "closed" ? 0 : -1;
    const moving = s === "opening" || s === "closing", bw3 = Math.trunc((w - 28 - 12) / 3);
    col = "#4C8DFF"; active = moving || pos > 0;
    body = L("m4big", 14, 60, !st ? "..." : s === "opening" ? "Đang mở" : s === "closing" ? "Đang đóng" : pos >= 0 ? Math.round(pos) + "%" : esc(s), `width:${w - 28}px;font-size:40px;line-height:48px`) +
      ["arrow-up", "stop", "arrow-down"].map((n, i) => B(14 + i * (bw3 + 6), 116, bw3, 56, "#1E2832", "#E8EEF4", I(n), 14)).join("") +
      (Number.isFinite(num(a.current_position)) ? slider(18, 204, w - 36, "#4C8DFF", Math.max(0, pos)) : "");
  } else if (sm.type === "fan") {
    const on = s === "on", feat = num(a.supported_features) || 0, p = num(a.percentage), cw3 = Math.trunc((w - 28 - 12) / 3);
    const osc = (feat & 2) > 0, presets = (feat & 8) ? (a.preset_modes || []).slice(0, osc ? 2 : 3) : [];
    col = "#2DD4BF"; active = on;
    const chips = [...(osc ? [["Đảo gió", a.oscillating === true]] : []), ...presets.map((x) => [x, x === a.preset_mode])];
    body = B(14, 60, 64, 64, on ? "#2DD4BF" : "#1E2832", on ? "#1B1B1B" : "#E8EEF4", I("power")) +
      L("m4big", 92, 70, !st ? "..." : !on ? "Tắt" : Number.isFinite(p) ? Math.round(p) + "%" : "Bật", `width:${w - 106}px;font-size:34px;line-height:41px`) +
      ((feat & 1) ? slider(18, 142, w - 36, "#2DD4BF", Number.isFinite(p) ? p : 0) : "") +
      chips.map(([t, on2], i) => chip(14 + i * (cw3 + 6), 182, cw3, 54, t, on2, "#2DD4BF")).join("");
  } else if (sm.type === "media") {
    const playing = s === "playing" || s === "buffering", off = s === "off" || s === "standby" || s === "unavailable", feat = num(a.supported_features) || 0;
    const pos = num(a.media_position), dur = num(a.media_duration), vol = num(a.volume_level), sx = Math.trunc((w - 196) / 2);
    col = "#C4B5FD"; active = playing;
    body = L("m4t", 14, 58, esc(a.media_title || (off ? "Loa đang tắt" : playing ? "Đang phát" : "Sẵn sàng")), `width:${w - 28}px`) +
      L("m4dim", 14, 86, esc(a.media_artist || ""), `width:${w - 28}px`) +
      `<div class="m4bar" style="left:14px;top:116px;width:${w - 28}px"><i style="width:${dur > 0 && pos >= 0 ? Math.min(100, pos * 100 / dur) : 0}%"></i></div>` +
      B(sx, 136, 52, 52, "#1E2832", "#E8EEF4", I("skip-previous"), 14).replace("m4b\"", `m4b" data-off="${(feat & 16) ? 0 : 1}"`) +
      B(sx + 66, 130, 64, 64, playing ? "#C4B5FD" : "#1E2832", playing ? "#1B1B1B" : "#E8EEF4", I(playing ? "pause" : "play")) +
      B(sx + 144, 136, 52, 52, "#1E2832", "#E8EEF4", I("skip-next"), 14) + slider(18, 216, w - 36, "#C4B5FD", Number.isFinite(vol) ? vol * 100 : 0);
  } else if (sm.type === "weather") {
    const wx = !unav ? (WX[s] || WX.cloudy) : null, t = num(a.temperature), fc = Array.isArray(a.forecast) && a.forecast[0] ? a.forecast[0] : null;
    const hi = fc ? num(fc.temperature) : NaN, lo = fc ? num(fc.templow) : NaN, f = num(a.apparent_temperature), cw2 = Math.trunc((w - 28 - 8) / 2);
    const n = (v, u) => Number.isFinite(num(v)) ? Math.round(num(v)) + u : "--";
    col = "#38BDF8";
    body = `<span class="m4wx" style="left:14px;top:58px;color:${wx ? wx[1] : "#E8EEF4"}">${wx ? I("weather-" + wx[0], 30) : ""}</span>` +
      L("m4big", 64, 52, Number.isFinite(t) ? Math.round(t) + "°C" : "--", `width:${w - 78}px;font-size:40px;line-height:48px`) + L("m4dim", 14, 100, esc(wx ? wx[2] : s), `width:${w - 28}px`) +
      [["Độ ẩm", n(a.humidity, "%")], ["Gió", n(a.wind_speed, " km/h")], ["Cao / Thấp", Number.isFinite(hi) && Number.isFinite(lo) ? `${Math.round(hi)}° / ${Math.round(lo)}°` : "--"], ["Cảm giác", Number.isFinite(f) ? Math.round(f) + "°C" : "--"]]
        .map(([l, v], i) => cell(l, v, 14 + (i % 2) * (cw2 + 8), 126 + Math.trunc(i / 2) * 64, cw2, 58, 20)).join("");
  } else if (sm.type === "solar") {
    const g = (r) => powerW(H, (sm.d.sensors || {})[r]), sv = (r) => num(H.states[(sm.d.sensors || {})[r]]?.state), pv = solarTotal(H, sm.d), soc = sv("battery_soc");
    const gp = Number.isFinite(g("grid_import_power")) || Number.isFinite(g("grid_export_power")) ? Math.abs((g("grid_export_power") || 0) - (g("grid_import_power") || 0)) : NaN, cw2 = Math.trunc((w - 28 - 8) / 2);
    col = "#FBBF24"; active = Number.isFinite(pv) && pv > 50;
    body = [["Tấm pin", fmtP(pv)], ["Pin lưu trữ", Number.isFinite(soc) ? Math.round(soc) + "%" : "--"], ["Lưới điện", fmtP(gp)], ["Tải nhà", fmtP(g("load_power"))]]
      .map(([l, v], i) => cell(l, v, 14 + (i % 2) * (cw2 + 8), 58 + Math.trunc(i / 2) * 98, cw2, 90, 26)).join("");
  } else {
    const cw2 = Math.trunc((w - 28 - 8) / 2); col = "#2DD4BF";
    body = cell("Hôm nay", "-- kWh", 14, 58, w - 28, 88, 34) + cell("Tháng này", "-- kWh", 14, 154, cw2, 82, 22) + cell("Tháng trước", "-- kWh", 14 + cw2 + 8, 154, cw2, 82, 22);
  }
  const icon = sm.icon, ok = (c) => c;
  return `<div class="m4card" style="box-shadow:inset 0 0 0 ${active ? 2 : 1}px ${active ? col : "#2A343F"}">
    <i class="bdg4" style="color:${active ? col : SC.dim}"><ha-icon icon="${esc(icon)}"></ha-icon></i>
    <span class="m4n" style="width:${w - 52 - 66}px">${esc(sm.name)}</span>
    <div class="m4x">${I("fullscreen", 24)}</div>${body}</div>`;
}

/* Màu thẻ nhỏ P4: giống S3 nhưng nền "tắt" là #1E2832 (xử lý trong p4TileHtml) */
const p4Look = (sm, H) => tileLook(sm, H);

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
               addTo: null, addQ: "", pvScroll: 0, pvFloor: -1, pvJump: false, sel: null, selRoom: null };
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
    this.s.entry = entry_id; this.s.layout = r.layout; this.s.modelOv = "";
    try { this.s.modelOv = localStorage.getItem("screen_hub_model_" + entry_id) || ""; } catch (e) { /* bỏ qua */ }
    this.s.pvFloor = -1; this.s.floor = 0; this.s.dirty = false; this.s.sel = this.s.selRoom = null;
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
      /* ===== Màn hình P4 1024x600 ===== */
      .scr.p4{background:#0B1015}
      .p4side{position:absolute;left:0;top:0;width:196px;height:600px;background:#0E141A;box-shadow:inset -1px 0 0 #1D2630}
      .p4fl{position:absolute;left:0;top:0;width:195px;height:516px;padding:10px;display:flex;flex-direction:column;gap:10px;overflow-y:auto;scrollbar-width:none}
      .p4fl::-webkit-scrollbar{display:none}
      .p4f{position:relative;flex:0 0 72px;width:175px;height:72px;border-radius:18px;background:#161D26;box-shadow:inset 0 0 0 1px #2A3541;cursor:pointer}
      .p4f:hover{filter:brightness(1.15)}
      .p4f.on{background:#4C8DFF;box-shadow:inset 0 0 0 1px #7FAEFF}
      .p4f .fb{position:absolute;left:8px;top:18px;width:36px;height:36px;border-radius:18px;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;color:#E8EEF4}
      .p4f.on .fb{background:rgba(255,255,255,.2);color:#fff}
      .p4f .fn,.p4f .fs{position:absolute;left:52px;width:119px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .p4f .fn{top:13px;font-size:20px;line-height:24px;color:#E8EEF4}
      .p4f .fs{top:41px;font-size:16px;line-height:19px;color:#93A1AE}
      .p4f.on .fn{color:#fff}.p4f.on .fs{color:#DCE8FF}
      .p4f.add{display:flex;align-items:center;justify-content:center;gap:8px;background:transparent;box-shadow:inset 0 0 0 1.5px #3A4553;color:#93A1AE;font-size:16px}
      .p4bot{position:absolute;left:0;bottom:0;width:195px;height:84px;box-shadow:inset 0 1px 0 #1D2630}
      .p4gear{position:absolute;left:10px;top:16px;width:175px;height:52px;border-radius:16px;background:#1E2832;display:flex;align-items:center;justify-content:center;gap:10px;font-size:20px;color:#E8EEF4}
      .p4dot{position:absolute;left:167px;top:36px;width:12px;height:12px;border-radius:6px}
      .tvw.p4c{left:196px;top:0;width:828px;height:600px}
      .tv.p4{scroll-snap-type:none}
      .bezel.p4b{border-radius:26px}
      .t4{border-radius:20px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
      .t4.sel{box-shadow:inset 0 0 0 1px rgba(255,255,255,.1),0 0 0 2px #0B1015,0 0 0 4px #fff}
      .t4 .bdg{position:absolute;left:12px;top:12px;width:46px;height:46px;border-radius:23px;display:flex;align-items:center;justify-content:center}
      .t4 .bdg ha-icon{--mdc-icon-size:32px}
      .s4p{position:absolute;right:12px;top:18px;padding:3px 9px;border-radius:11px;font-size:16px;line-height:19px;white-space:nowrap;overflow:hidden}
      .s4v{position:absolute;left:14px;top:52px;font-size:28px;line-height:34px;white-space:nowrap;overflow:hidden}
      .n4{position:absolute;left:14px;bottom:12px;height:44px;font-size:18px;line-height:21px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
      .n4.sn{height:auto;bottom:8px;font-size:16px;line-height:19px;white-space:nowrap;display:block;text-overflow:ellipsis}
      .h.p4h{display:flex;align-items:center;gap:16px;height:40px;font-size:22px;line-height:26px;color:#E8EEF4;overflow:visible;text-overflow:clip;padding:0 4px;box-sizing:border-box}
      .h.p4h:hover{text-decoration:none}
      .h.p4h b{font-weight:400;white-space:nowrap}
      .h.p4h.sel b{text-decoration:underline;text-underline-offset:4px}
      .h.p4h .ln{flex:1;height:1px;background:#253039}
      .h.p4h span{font-size:16px;color:#93A1AE;white-space:nowrap}
      .fp.mini4{background:#161D26;border-radius:20px;overflow:hidden;cursor:grab}
      .fp.mini4.sel{box-shadow:0 0 0 2px #0B1015,0 0 0 4px #fff}
      .m4card{position:absolute;inset:0;border-radius:20px}
      .m4card>*{position:absolute}
      .bdg4{left:12px;top:7px;width:38px;height:38px;border-radius:19px;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center}
      .bdg4 ha-icon{--mdc-icon-size:32px}
      .m4n{left:60px;top:12px;font-size:20px;line-height:24px;color:#E8EEF4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4x{right:8px;top:7px;width:36px;height:36px;display:flex;align-items:center;justify-content:center;color:#E8EEF4}
      .m4big,.m4t,.m4dim{color:#E8EEF4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4big.c,.m4dim.c{text-align:center}
      .m4t{font-size:20px;line-height:24px}
      .m4dim{font-size:16px;line-height:19px;color:#93A1AE}
      .m4b{position:absolute;display:flex;align-items:center;justify-content:center}
      .m4b[data-off="1"]{opacity:.4}
      .m4c{position:absolute;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:16px;overflow:hidden}
      .m4c u{position:absolute;top:8px;left:50%;margin-left:-5px;width:10px;height:10px;border-radius:5px}
      .m4c span{position:relative;max-width:calc(100% - 6px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:var(--cy,0)}
      .m4c u+span{margin-top:8px}
      .m4s{position:absolute;height:16px;border-radius:8px;background:#2A343F}
      .m4s i{position:absolute;left:0;top:0;bottom:0;border-radius:8px}
      .m4s b{position:absolute;top:-6px;width:28px;height:28px;border-radius:14px;background:#E8EEF4}
      .m4bar{position:absolute;height:5px;border-radius:3px;background:#2A343F;overflow:hidden}
      .m4bar i{display:block;height:100%;background:#C4B5FD}
      .m4wx{position:absolute;display:flex}
      .m4m{position:absolute;border-radius:12px;background:#232C36;overflow:hidden}
      .m4m i{position:absolute;left:10px;top:6px;right:6px;font-style:normal;font-size:16px;line-height:19px;color:#93A1AE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4m b{position:absolute;left:10px;right:6px;bottom:6px;font-weight:400;color:#E8EEF4;white-space:nowrap;overflow:hidden}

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
      .onlyfree{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px;color:var(--secondary-text-color);cursor:pointer}
      .onlyfree input{height:auto;width:16px;margin:0}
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
    const sm = simDev(d, this._model() === "p4"), st = this._hass.states[d.entity_id], dm = d.entity_id.split(".")[0];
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

  /* Kiểu màn hình đang mô phỏng: "p4" (1024x600) hoặc "s3" (4 inch 480x320). Ưu tiên lựa chọn thủ công, sau đó tên thiết bị trên HA */
  _model() {
    const s = this.s, e = s.entries.find((x) => x.entry_id === s.entry);
    if (s.modelOv === "p4" || s.modelOv === "s3") return s.modelOv;
    return e ? modelOf(e.title, e.ver) : "s3";
  }

  _pvHtml() {
    if (!this._iconSet || !this._iconSet.size) return "";
    const s = this.s, floors = s.layout.floors, f = this._floor, p4 = this._model() === "p4";
    if (s.pvFloor !== s.floor) { s.pvFloor = s.floor; s.pvScroll = 0; }
    const sims = f ? f.rooms.map((r) => r.devices.map((d) => this._sim(d))) : [];
    const col = f ? (p4 ? columnLayoutP4(sims) : columnLayout(sims)) : { items: [], pages: 1, total: p4 ? P4.H : PM.H };
    const loc = this._loc();
    this._jump = s.pvJump; s.pvJump = false;                   // vừa thêm / di chuyển / chọn từ bảng: cuộn tới mục đó
    this._pv = { col, sims, f };
    const body = col.items.map((it) => {
      if (it.kind === "header")
        return p4
          ? `<div class="h p4h${loc && loc.di < 0 && loc.ri === it.ri ? " sel" : ""}" data-ri="${it.ri}" title="Bấm để sửa phòng" style="left:${it.x}px;top:${it.y}px;width:${it.w}px"><b>${esc(f.rooms[it.ri].name)}</b><i class="ln"></i><span>${f.rooms[it.ri].devices.length} thiết bị</span></div>`
          : `<div class="h${loc && loc.di < 0 && loc.ri === it.ri ? " sel" : ""}" data-ri="${it.ri}" title="Bấm để sửa phòng" style="left:${it.x + 2}px;top:${it.y + 1}px;width:${it.w}px">${esc(f.rooms[it.ri].name)}${it.cont ? " (tiếp)" : ""}</div>`;
      const sm = sims[it.ri][it.di], sel = !!loc && loc.di >= 0 && loc.ri === it.ri && loc.di === it.di;
      if (it.kind === "page")
        return `<div class="dv fp ${p4 ? "mini4" : "mini"}${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${it.di}" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px">${p4 ? p4MiniHtml(sm, it.w, it.h, this._hass) : miniHtml(sm, it.w, it.h, this._hass)}</div>`;
      if (p4) return p4TileHtml(it, sm, p4Look(sm, this._hass), sm.icon, sel);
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
    const dims = p4 ? [P4.W, P4.H] : [SCR.W, SCR.H];
    const screen = p4
      ? `<div class="scr p4" id="scr">${p4SideHtml(floors, s.floor, floors.map((fl) => fl.rooms.reduce((n, r) => n + r.devices.filter((d) => p4Active(this._sim(d))).length, 0)), link)}
          <div class="tvw p4c"><div class="tv p4" id="tv"><div class="pg" id="pg" style="width:${P4.W - P4.SIDE}px;height:${col.total}px">${body}<div class="ins" id="ins" hidden></div></div></div>${empty}</div></div>`
      : `<div class="scr" id="scr">
        <div class="sbar"><div class="ptabs" id="ptabs">${tabs}</div>
          <span class="mic"><ha-icon icon="mdi:microphone"></ha-icon></span><span class="clk">${hhmm()}</span>
          <span class="wifi" style="color:${link}"><ha-icon icon="mdi:wifi"></ha-icon></span></div>
        <div class="tvw"><div class="tv" id="tv"><div class="pg" id="pg" style="height:${col.total}px">${Array.from({ length: col.pages }, (_, i) => `<b class="snap" style="top:${i * PM.H}px"></b>`).join("")}${body}<div class="ins" id="ins" hidden></div></div></div>
          ${empty}<div class="dots" id="dots"></div></div>
      </div>`;
    return `
      <div class="pvh"><b>Màn hình mô phỏng</b><span class="chip">${p4 ? "ESP32-P4 · 1024×600" : "ES3C40P · 4.0″ · 480×320"}</span>
        ${s.dirty ? `<span class="chip warn" title="Màn hình thật chỉ đổi sau khi bấm Lưu">Chưa lưu</span>` : `<span class="chip ok">Đã đồng bộ</span>`}</div>
      <div class="pvbody" id="pvbody" style="--sw:${dims[0]};--sh:${dims[1]}"><div class="bezel${p4 ? " p4b" : ""}"><div class="scrbox">${screen}</div></div></div>
      <div class="pvnav"><button class="ib" id="pvPrev" title="Tầng trước" ${s.floor <= 0 ? "disabled" : ""}>${ic("chevron-left")}</button>
        <span>${floors.length ? `${esc(floors[s.floor]?.name || "")} · ${s.floor + 1}/${floors.length}` : "—"}</span>
        <button class="ib" id="pvNext" title="Tầng sau" ${s.floor >= floors.length - 1 ? "disabled" : ""}>${ic("chevron-right")}</button></div>
      ${chips}
      <div class="pvhint">${p4
        ? "Chọn tầng ở thanh bên trái · cuộn dọc để xem hết các phòng · bấm tên phòng hoặc thẻ để sửa · kéo thẻ để đổi vị trí (kéo sát mép trên / dưới để cuộn) · nhấp đúp thẻ để đổi icon"
        : "Mỗi phòng một trang, cuộn dọc (cuộn chuột / vuốt) để xem trang kế · vuốt ngang để đổi tầng · bấm tab tầng, tên phòng hoặc thẻ để sửa · kéo thẻ để đổi vị trí (kéo sát mép trên / dưới để sang trang) · nhấp đúp thẻ để đổi icon"}</div>`;
  }

  /* Phóng / thu khung 480x320 cho vừa bề ngang cột màn hình và chiều cao cửa sổ */
  _fitPv() {
    const body = this.shadowRoot.querySelector("#pvbody");
    if (!body) return;
    const W = this._model() === "p4" ? P4.W : SCR.W, H = this._model() === "p4" ? P4.H : SCR.H;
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
    tv.scrollTop = s.pvScroll || 0;
    if (this._jump) {                                          // cuộn tới mục đang chọn nếu nằm ngoài vùng nhìn
      const el = q(".dv.sel,.h.sel");
      if (el && this._model() === "p4") { if (el.offsetTop < tv.scrollTop + 8 || el.offsetTop + el.offsetHeight > tv.scrollTop + tv.clientHeight) tv.scrollTop = Math.max(0, el.offsetTop - 16); }
      else if (el) tv.scrollTop = Math.floor(el.offsetTop / PM.H) * PM.H;      // mỗi trang cao đúng PM.H, tiêu đề phòng nằm đầu trang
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
      if (e.button !== 0 || e.target.closest(".sbar,.p4side,.emp")) return;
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

  /* ---- kéo thả thẻ để đổi vị trí / chuyển phòng ---- */
  _dragStart(el, ev) {
    const r = el.getBoundingClientRect(), g = el.cloneNode(true);
    g.classList.add("ghost"); g.classList.remove("sel", "dragging");
    g.style.left = "0"; g.style.top = "0"; g.style.width = el.offsetWidth + "px"; g.style.height = el.offsetHeight + "px";
    this.shadowRoot.appendChild(g);
    el.classList.add("dragging");
    this.shadowRoot.querySelector("#tv")?.classList.add("free");
    this._drag = true;
    return { g, ri: +el.dataset.ri, di: +el.dataset.di, ox: ev.clientX - r.left, oy: ev.clientY - r.top, tgt: null, vy: 0, st: 0, last: ev };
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
    } else if (hit.classList.contains("fp") && !hit.classList.contains("mini4")) {                  // thả lên card toàn màn hình: chèn trước / sau card theo nửa trên / dưới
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
      const p4 = this._model() === "p4", SZ = p4 ? [["compact", "Thẻ nhỏ"], ["full", "Thẻ mini (2×2)"]] : CARD_SIZES;   // P4: "Toàn màn hình" hiện thành thẻ mini 2x2 ngay trong lưới
      if (p4 && (dm === "light" || dm === "fan" || dm === "media_player")) opts += fld("Kích thước thẻ", sel("miniSize", [[0, "Thẻ nhỏ"], [1, "Thẻ mini (2×2)"]], dev.mini ? 1 : 0));
      if (dm === "cover") opts += fld("Kiểu hiển thị", sel("coverStyle", COVER_STYLES, dev.cover_style || this._defaultCover(eid)))
        + fld("Kích thước thẻ", sel("coverSize", SZ, dev.cover_size || "full"));
      if (dm === "climate") opts += fld("Kích thước thẻ", sel("climateStyle", SZ, dev.climate_style || "full"));
      if (dm === "weather") opts += fld("Kích thước thẻ", sel("weatherStyle", p4 ? SZ : WEATHER_STYLES, dev.weather_style || "compact"));
      if (dm === "solar") opts += fld("Kích thước thẻ", sel("solarStyle", p4 ? SZ : SOLAR_STYLES, dev.solar_style || "compact"))
        + fld("Cảm biến Inverter", `<button class="cfg" data-act="solarCfg">${ic("cog-outline")}<span>Chọn cảm biến (${Object.values(dev.sensors || {}).filter(Boolean).length}/${SOLAR_TOTAL})</span></button>`);
      if (dm === "energy") opts += fld("Kích thước thẻ", sel("energyStyle", p4 ? SZ : ENERGY_STYLES, dev.energy_style || "compact"))
        + fld("Cảm biến điện năng", `<button class="cfg" data-act="energyCfg">${ic("cog-outline")}<span>${dev.energy_sensor ? "✔ " + esc(this._stateName(dev.energy_sensor)) : "Chưa chọn"}</span></button>`);
      if (SENSOR_DOMAINS.includes(dm)) opts += fld("Độ rộng thẻ", sel("width", p4 ? [[1, "Thẻ ×1 (1 cột)"], [1.5, "Thẻ ×1.5 (1 cột)"], [2, "Thẻ ×2 (2 cột)"]] : CARD_WIDTHS, dev.width || 1));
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
      case "addDev": { const r = room || f?.rooms[0]; if (!r) return; s.addTo = r; s.addQ = ""; s.addAll = false; return this._render(); }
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
    else if (k === "miniSize") dev.mini = v === "1";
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
