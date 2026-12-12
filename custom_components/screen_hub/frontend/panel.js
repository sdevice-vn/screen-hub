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
/* Màn hình P4: chỉ có 3 cỡ thẻ trên lưới 6x4 (cột x hàng): Thẻ 1x1, Thẻ 2x1 (cảm biến), Thẻ 2x2 (thẻ mini / toàn màn hình) */
const P4_SIZES = [["compact", "Thẻ 1x1"], ["full", "Thẻ 2x2"]];
const P4_WIDTHS = [[1, "Thẻ 1x1"], [2, "Thẻ 2x1"]];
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
  solar: "mdi:solar-power", energy: "mdi:meter-electric", clock: "mdi:clock-outline" };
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
  const m = { cover: "cover", climate: "climate", fan: "fan", media_player: "media", weather: "weather", solar: "solar", energy: "energy", clock: "clock" };
  if (m[dm]) return m[dm];
  if (TOGGLE_DOMAINS.includes(dm)) return "toggle";
  if (ACTION_DOMAINS.includes(dm)) return "action";
  return "sensor";
}

/* Thiết bị -> mô tả để vẽ: loại thẻ, có chiếm cả trang không (wfull), độ rộng tính bằng nửa cột (span) */
function simDev(d, p4) {
  let type = tileType(d.entity_id);
  if (type === "clock" && !p4) type = "sensor";                  // thẻ Đồng hồ chỉ có ở màn hình P4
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
/* Màn hình 1024x600 (firmware ESP32-P4 mới): app phủ TOÀN màn hình, không còn thanh trạng thái hệ thống / thanh bên.
   Thanh trên cùng 68px: [Quay lại] [Chọn tầng v] | tab các phòng ... [Cài đặt]; bên dưới là lưới 6 cột x 4 hàng (vuốt ngang để sang trang), chấm phân trang sát đáy */
const P4 = { W: 1024, FULL_H: 600, H: 600, PAD: 16, GAP: 10, COLS: 6, ROWS: 4, TOP_H: 68, BODY_Y: 70, BTN: 46, FL_W: 190, DOTS_H: 20 };
P4.CW = Math.trunc((P4.W - 2 * 16 - (P4.COLS - 1) * P4.GAP) / P4.COLS);   // 157: bề rộng 1 cột
P4.INNER = P4.COLS * P4.CW + (P4.COLS - 1) * P4.GAP;                       // 992
P4.GX = Math.trunc((P4.W - P4.INNER) / 2);                                  // 16
P4.PAGES_H = P4.H - P4.BODY_Y - P4.DOTS_H - 4;                              // 506: khung các trang
P4.RH = Math.trunc((P4.PAGES_H - (P4.ROWS - 1) * P4.GAP) / P4.ROWS);       // 119: chiều cao 1 hàng (thẻ mini 2x2 = 324x248)

/* Nhận diện kiểu màn hình theo tên thiết bị khi thêm vào HA: "Screen Hub P4" -> P4 1024x600; "Màn hình HA 4inch" (hoặc tên khác) -> 4 inch 480x320 */
const modelOf = (title, ver) => (/p4/i.test(String(ver || "")) || /(^|[^a-z0-9])p4([^a-z0-9]|$)/i.test(String(title || ""))) ? "p4" : "s3";

/* Kích thước thẻ trên lưới [cột, hàng]: Thẻ 2x2 (mini / toàn màn hình), Thẻ 2x1 (cảm biến rộng), còn lại Thẻ 1x1. Cảm biến cũ ×1.5 coi như 1x1 (span/2 làm tròn xuống) */
const ckSize = (d) => { const z = Array.isArray(d.cz) ? d.cz : [1, 1]; return [Math.max(1, Math.min(6, Math.trunc(+z[0]) || 1)), Math.max(1, Math.min(4, Math.trunc(+z[1]) || 1))]; };   // mặc định 1x1
const p4Dim = (sm) => sm.type === "clock" ? ckSize(sm.d) : sm.full ? [2, 2] : [Math.max(1, Math.min(P4.COLS, Math.trunc(sm.span / 2))), 1];

const p4Fit = (sm, C, R) => { const d = p4Dim(sm); return [sm.full && sm.type !== "clock" ? d[0] : Math.min(d[0], C), sm.type === "clock" ? Math.min(d[1], R) : d[1]]; };   // khung nhỏ (thẻ phòng): chỉ đồng hồ tự co cho vừa, thẻ 2x2 không bao giờ co: phòng có thẻ 2x2 tối thiểu 2 cột x 2 hàng, không thu nhỏ hơn được
/* pack_devices(): (1) thẻ có vị trí tự chọn gp=[trang,hàng,cột] vào đúng ô nếu còn trống và nằm trong lưới 6x4,
   (2) các thẻ còn lại (chưa đặt / ô bị trùng) tự xếp vào ô trống đầu tiên theo thứ tự, hết chỗ thì sang trang mới, (3) bỏ các trang trống.
   Phải giống hệt pack_devices() trong sh_ui.cpp */
function p4Pack(devs, rowsLimit, colsLimit, noGp) {
  const R = rowsLimit > 0 ? rowsLimit : 1000, C = colsLimit > 0 ? colsLimit : P4.COLS, pages = [], occ = [];
  const page = (k) => { while (pages.length <= k) { pages.push([]); occ.push([]); } };
  const cell = (k, r, c) => { const o = occ[k]; while (o.length <= r) o.push(new Array(C).fill(0)); return o[r][c]; };
  const fits = (k, r, c, w, h) => {
    if (r < 0 || c < 0 || c + w > C || r + h > R) return false;
    for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) if (cell(k, r + rr, c + cc)) return false;
    return true;
  };
  const put = (k, r, c, w, h, di, mini) => {
    for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) { cell(k, r + rr, c + cc); occ[k][r + rr][c + cc] = 1; }
    pages[k].push({ di, r, c, w, h, mini });
  };
  const done = new Array(devs.length).fill(false);
  devs.forEach((sm, di) => {
    const g = noGp ? (sm.d && Array.isArray(sm.d.mp) && sm.d.mp.length === 2 ? [0, sm.d.mp[0], sm.d.mp[1]] : null) : sm.d && sm.d.gp;   // noGp = chế độ nhiều phòng: vị trí ô lấy từ mp [hàng, cột]
    if (!Array.isArray(g) || g.length < 3 || !g.every((n) => Number.isInteger(n))) return;
    const [k, r, c] = g, [w, h] = p4Fit(sm, C, R);
    if (k < 0 || k >= 32) return;
    page(k);
    if (fits(k, r, c, w, h)) { put(k, r, c, w, h, di, !!sm.full); done[di] = true; }
  });
  devs.forEach((sm, di) => {
    if (done[di]) return;
    const [w, h] = p4Fit(sm, C, R);
    for (let k = 0; k < pages.length; k++)
      for (let r = 0; r + h <= R; r++) for (let c = 0; c + w <= C; c++)
        if (!done[di] && fits(k, r, c, w, h)) { put(k, r, c, w, h, di, !!sm.full); done[di] = true; }
    if (!done[di]) { page(pages.length); put(pages.length - 1, 0, 0, w, h, di, !!sm.full); done[di] = true; }
  });
  const out = pages.filter((pg) => pg.length);
  return out.length ? out : [[]];
}
/* ---------- Thẻ ĐỒNG HỒ (P4): giờ + ngày + lịch tháng / dải tuần, bố cục tự đổi theo số cột x hàng; port 1-1 sang sh_clock.cpp ---------- */
const CK_WD = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"], CK_WDL = ["Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy", "Chủ nhật"];
const ckClamp = (v, a, b) => Math.max(a, Math.min(b, v)), ck2 = (n) => String(n).padStart(2, "0");
const ckIsoWeek = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y) / 864e5 + 1) / 7); };
const ckMonthRows = (d) => { const f = (new Date(d.getFullYear(), d.getMonth(), 1).getDay() + 6) % 7; return Math.ceil((f + new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()) / 7); };
function ckMonth(d, cw, ch, tfs) {
  const y = d.getFullYear(), m = d.getMonth(), f = (new Date(y, m, 1).getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate(), pd = new Date(y, m, 0).getDate(), rows = Math.ceil((f + dim) / 7);
  const fs = ckClamp(Math.min(ch * .5, cw * .5), 12, 26), sz = Math.min(cw, ch) * .9;
  let g = `<div class="kmg" style="grid-template-columns:repeat(7,${cw}px);grid-auto-rows:${ch}px;font-size:${fs}px">`;
  CK_WD.forEach((w, i) => g += `<i class="kh${i == 6 ? " ksu" : ""}" style="font-size:${fs * .8}px">${w}</i>`);
  for (let i = 0; i < rows * 7; i++) {
    const n = i - f + 1; let c = "", t = n, td = false;
    if (n < 1) { t = pd + n; c = "ko"; } else if (n > dim) { t = n - dim; c = "ko"; } else if (n == d.getDate()) td = true;
    if (i % 7 == 6) c += " ksu";
    g += `<i class="${c}"><b${td ? ' class="ktd"' : ""} style="width:${sz}px;height:${sz}px">${t}</b></i>`;
  }
  return (tfs ? `<div class="kmt" style="font-size:${tfs}px">Tháng ${m + 1}, ${y}</div>` : "") + g + "</div>";
}
function ckWeek(d, cw, h, fs) {
  const wd = (d.getDay() + 6) % 7; let s = `<div class="kwk" style="height:${h}px">`;
  for (let i = 0; i < 7; i++) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - wd + i);
    s += `<div class="${i == wd ? "kt " : ""}${i == 6 ? "ksu" : ""}" style="width:${cw}px;font-size:${fs}px"><small style="font-size:${fs * .72}px">${CK_WD[i]}</small>${x.getDate()}</div>`; }
  return s + "</div>";
}
function ckBuild(w, h, d, blink) {
  const pad = ckClamp(Math.round(Math.min(w, h) * .085), 10, 24), iw = w - 2 * pad, ih = h - 2 * pad;
  const wd = (d.getDay() + 6) % 7, day = d.getDate(), mon = d.getMonth() + 1, yr = d.getFullYear();
  const T = (f) => `<div class="ktm" style="font-size:${f}px;display:flex;align-items:center"><span>${ck2(d.getHours())}</span><i class="kcd" style="width:${f * .34}px;gap:${f * .23}px"><b style="width:${Math.max(3, f * .11)}px;height:${Math.max(3, f * .11)}px;opacity:${blink ? 1 : .3}"></b><b style="width:${Math.max(3, f * .11)}px;height:${Math.max(3, f * .11)}px;opacity:${blink ? 1 : .3}"></b></i><span>${ck2(d.getMinutes())}</span></div>`;
  const DB = (a, b, al) => `<div style="text-align:${al}"><div style="font-size:${a}px;font-weight:500">${CK_WDL[wd]}</div><div class="kdim" style="font-size:${b}px">${ck2(day)} tháng ${mon}, ${yr}</div></div>`;
  let html;
  if (h < 150) {
    if (w < 250) { const f = Math.min(iw / 2.85, ih * .58);
      html = `<div class="kin kcol kc" style="gap:${f * .1}px">${T(f)}<div class="kdim" style="font-size:${ckClamp(f * .3, 14, 20)}px">${CK_WD[wd]}, ${ck2(day)}/${ck2(mon)}</div></div>`;
    } else if (w < 420) { const f = Math.min(ih * .6, iw * .5 / 2.85);
      html = `<div class="kin" style="align-items:center;justify-content:space-between">${T(f)}<div style="text-align:right"><div style="font-size:${ckClamp(ih * .22, 15, 26)}px;font-weight:500">${CK_WDL[wd]}</div><div class="kdim" style="font-size:${ckClamp(ih * .17, 14, 20)}px">${ck2(day)}/${ck2(mon)}/${yr}</div></div></div>`;
    } else { const f = Math.min(ih * .5, iw * .34 / 2.85), sw = iw - f * 2.85 - 20, cw = Math.min(88, sw / 7), sh = ih * .86;
      html = `<div class="kin" style="align-items:center;justify-content:space-between"><div>${T(f)}<div class="kdim" style="font-size:${ckClamp(f * .32, 14, 20)}px;margin-top:${f * .12}px">${CK_WDL[wd]}, ${ck2(day)}/${ck2(mon)}</div></div>${ckWeek(d, cw, sh, ckClamp(Math.min(cw * .4, sh * .28), 13, 26))}</div>`;
    }
  } else if (w < 200) {
    const f = Math.min(iw / 2.85, ih * .2, 60), dfs = ckClamp(f * .3, 14, 18), rem = ih - f - dfs * 1.4 - 14; let low;
    if (rem >= 7 * 30) { const rh = Math.min(52, rem / 7); low = '<div style="display:flex;flex-direction:column;gap:2px">';
      for (let i = 0; i < 7; i++) { const x = new Date(yr, d.getMonth(), day - wd + i); low += `<div class="kvr${i == wd ? " kt" : ""}${i == 6 ? " ksu" : ""}" style="height:${rh - 2}px;font-size:${ckClamp(rh * .45, 13, 20)}px"><span class="kdim">${CK_WD[i]}</span><b>${x.getDate()}</b></div>`; }
      low += "</div>";
    } else low = `<div class="kcol kc" style="flex:1"><div class="kdim" style="font-size:${ckClamp(iw * .12, 14, 18)}px">Tháng ${mon}</div><div class="ktm" style="font-size:${Math.min(iw * .62, rem * .62)}px;color:#6aa0ff">${ck2(day)}</div></div>`;
    html = `<div class="kin kcol" style="gap:8px"><div>${T(f)}<div class="kdim" style="font-size:${dfs}px;margin-top:4px">${CK_WDL[wd]}</div></div>${low}</div>`;
  } else {
    const side = iw / ih >= 1.5 && w >= 440;
    if (!side) {
      const f = Math.min(iw / 2.85, ih * .22, 96), beside = iw >= f * 2.85 + 120, dfs = ckClamp(f * .28, 14, 22), topH = beside ? f * 1.05 : f * 1.05 + dfs * 1.6, R_ = ckMonthRows(d);
      let tfs = ckClamp(ih * .045, 14, 20), avail = ih - topH - 12 - tfs * 1.5 - 4, ch = avail / (R_ + 1);
      if (ch < 24) { tfs = 0; avail = ih - topH - 12; ch = avail / (R_ + 1); }
      ch = ckClamp(ch, 18, 58);
      const top = beside ? `<div style="display:flex;justify-content:space-between;align-items:center">${T(f)}${DB(ckClamp(f * .3, 15, 24), ckClamp(f * .22, 13, 17), "right")}</div>`
        : `<div>${T(f)}<div class="kdim" style="font-size:${dfs}px;margin-top:6px">${CK_WDL[wd]}, ${ck2(day)} tháng ${mon}</div></div>`;
      html = `<div class="kin kcol" style="justify-content:space-between">${top}<div style="margin-top:auto;padding-top:12px">${ckMonth(d, iw / 7, ch, tfs)}</div></div>`;
    } else {
      const mW = ckClamp(iw * .56, 7 * 34, 7 * 64), lW = iw - mW - 24, R_ = ckMonthRows(d), tfs = ckClamp(ih * .05, 15, 22), ch = ckClamp((ih - tfs * 1.6) / (R_ + 1), 20, 62);
      const GMIN = 10, stripMin = 56, progH = 14 * 1.4 + 6 + 5;       // giống hệt sh_clock.cpp: khối tuỳ chọn chỉ thêm khi còn chỗ, khe giữa các khối chia đều (tối đa 36px)
      let f = Math.min(lW / 2.85, ih * .36, 120), wfs = ckClamp(f * .3, 15, 26), dfs = ckClamp(f * .2, 13, 18), dateH = wfs * 1.3 + dfs * 1.4;
      if (f + dateH + GMIN > ih) { f = Math.max(24, ih - dateH - GMIN); wfs = ckClamp(f * .3, 15, 26); dfs = ckClamp(f * .2, 13, 18); dateH = wfs * 1.3 + dfs * 1.4; }
      let used = f + GMIN + dateH, sh = 0, wk = false, prog = false;
      if (lW >= 260 && ih - used - GMIN >= stripMin) { wk = true; sh = Math.min(72, ih - used - GMIN - (ih - used - GMIN - stripMin >= progH + GMIN ? progH + GMIN : 0)); used += GMIN + sh; }
      if (ih - used - GMIN >= progH) { prog = true; used += GMIN + progH; }
      const n = 2 + (wk ? 1 : 0) + (prog ? 1 : 0), gap = ckClamp((ih - (used - GMIN * (n - 1))) / (n - 1), GMIN, 36);
      let left = `<div style="height:${f}px">${T(f)}</div><div style="height:${dateH}px">${DB(wfs, dfs, "left")}</div>`;
      if (wk) left += `<div style="height:${sh}px">${ckWeek(d, Math.min(84, (lW - 24) / 7), sh, ckClamp(sh * .32, 13, 24))}</div>`;
      if (prog) {
        const doy = Math.floor((d - new Date(yr, 0, 0)) / 864e5), dy = (yr % 4 == 0 && yr % 100 != 0) || yr % 400 == 0 ? 366 : 365;
        left += `<div style="height:${progH}px"><div class="kdim" style="font-size:14px;margin-bottom:6px;line-height:1.4">Tuần ${ckIsoWeek(d)} · ngày ${doy}/${dy}</div><div class="kpb"><i style="width:${doy / dy * 100}%"></i></div></div>`;
      }
      html = `<div class="kin" style="gap:24px;align-items:center"><div class="kcol" style="width:${lW}px;height:${ih}px;gap:${gap}px;justify-content:center">${left}</div><div style="width:${mW}px">${ckMonth(d, mW / 7, ch, tfs)}</div></div>`;
    }
  }
  return { html, pad };
}
function ckTileHtml(it, sel) {
  const d = new Date(), r = ckBuild(it.w, it.h, d, d.getSeconds() % 2 == 0);
  return `<div class="dv kclk${it.free ? " kfree" : ""}${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${it.di}"${it.free ? ' data-free="1"' : ""} data-w="${it.w}" data-h="${it.h}" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px;--pad:${r.pad}px"><div class="kbody">${r.html}</div>`
    + (sel ? `<div class="kgrip" data-ri="${it.ri}" data-di="${it.di}" title="Kéo để đổi số ô"><svg width="22" height="22" viewBox="0 0 22 22"><path d="M20 6 L6 20 M20 13 L13 20" stroke="#93A1AE" stroke-width="2.5" stroke-linecap="round" fill="none"/></svg></div>` : "") + "</div>";
}

/* Danh sách phòng có thiết bị = các tab phòng (phòng trống không có tab, giống firmware) */
const p4Tabs = (sims) => sims.map((d, ri) => (d.length ? ri : -1)).filter((ri) => ri >= 0);

/* Tab một phòng: lưới vừa khít khung (ROWS hàng), hết chỗ thì chia trang ngang. Trang k nằm ở x = k * INNER */
function p4Room(devs, ri) {
  const pk = p4Pack(devs, P4.ROWS), items = [];
  pk.forEach((pg, k) => pg.forEach((p) => items.push({ kind: devs[p.di].type === "clock" ? "clock" : p.mini ? "page" : "tile", ri, di: p.di, x: k * P4.INNER + p.c * (P4.CW + P4.GAP), y: p.r * (P4.RH + P4.GAP),
    w: p.w * P4.CW + (p.w - 1) * P4.GAP, h: p.h * P4.RH + (p.h - 1) * P4.GAP })));
  return { items, pages: 1, hpages: pk.length, total: P4.PAGES_H, mode: "room" };
}

/* ---------- Chế độ "Nhiều phòng 1 màn hình" (P4): mỗi phòng là một thẻ gồm tiêu đề + lưới thiết bị c x k ô; các thẻ phòng nằm tự do trên trang 992x506.
   Kéo tiêu đề = dời cả phòng cùng thiết bị, kéo góc dưới phải = đổi cỡ. Phải giống hệt pack_rooms() / room_size() trong sh_ui.cpp ---------- */
const RM = { HDR: 48, HG: 6, VG: 14, HS: 10, Y: 8, CMIN: 1, KMAX: 3 };   // VG / HS: khoảng cách tối thiểu dọc / ngang giữa 2 thẻ phòng; thẻ phòng đặt tự do theo bước 8px
const rmW = (c) => c * P4.CW + (c - 1) * P4.GAP, rmH = (k) => RM.HDR + RM.HG + k * P4.RH + (k - 1) * P4.GAP;
const rmFit = (sims, c, k) => { const pk = p4Pack(sims, k, c, true); return pk.length === 1 && pk[0].length === sims.length && pk[0].every((q) => q.r + q.h <= k && q.c + q.w <= c); };   // (thẻ đầu tiên của trang mới luôn được đặt, nên phải kiểm tra thật sự nằm trong khung)
function rmSize(sims, rc) {
  let c0 = RM.CMIN, k0 = 1;
  if (Array.isArray(rc) && rc.length === 2 && rc.every(Number.isInteger)) { c0 = Math.max(RM.CMIN, Math.min(P4.COLS, rc[0])); k0 = Math.max(1, Math.min(RM.KMAX, rc[1])); if (rmFit(sims, c0, k0)) return { c: c0, k: k0 }; }
  let best = null;                                           // cỡ nhỏ nhất (>= cỡ đã chọn) chứa đủ thiết bị; không có thì 6x3
  for (let c = c0; c <= P4.COLS; c++) for (let k = k0; k <= RM.KMAX; k++) { if (best && c * k >= best.c * best.k) continue; if (rmFit(sims, c, k)) best = { c, k }; }
  return best || { c: P4.COLS, k: RM.KMAX };
}
const rmHit = (a, b) => a.x < b.x + b.w + RM.HS && b.x < a.x + a.w + RM.HS && a.y < b.y + b.h + RM.VG && b.y < a.y + a.h + RM.VG;
const rmOk = (r, others) => r.x >= 0 && r.x + r.w <= P4.INNER && r.y >= 0 && r.y + r.h <= P4.PAGES_H && !others.some((o) => rmHit(o, r));
/* its = [{c,k,rp}] -> các trang [[{i,c,k,w,h,x,y}]] (x, y tính bằng px trong trang): (1) phòng có vị trí rp=[trang,x/8,y/8] đặt đúng chỗ nếu không đè phòng khác,
   (2) còn lại vào chỗ trống đầu tiên (x trước, y sau, bước 8px), hết chỗ thì sang trang mới */
/* Đồng hồ TỰ DO (chế độ nhiều phòng): thẻ đồng hồ có khoá fr nằm ngoài thẻ phòng, đặt tự do trên trang như một thẻ phòng (bước 8px, không đè thẻ khác).
   fr = [trang, x/8px, y/8px]; fr = [] nghĩa là tự xếp. Thiết bị vẫn lưu trong một phòng (phòng "chứa") nhưng không chiếm ô nào của phòng đó. Phải giống hệt firmware (pack_rooms). */
const rmFH = (k) => k * P4.RH + (k - 1) * P4.GAP;
const rmFree = (sm) => sm.type === "clock" && Array.isArray(sm.d.fr);
const OVW = 150, OVH = 34;                                  // khay "chưa vừa" (chỉ có trên trình soạn): chip 150x34
/* its = [{c,k,rp,free}] -> các trang [[{i,c,k,w,h,x,y}]] (x, y tính bằng px trong trang): (1) thẻ có vị trí rp=[trang,x/8,y/8] đặt đúng chỗ nếu không đè thẻ khác,
   (2) còn lại vào chỗ trống đầu tiên (x trước, y sau, bước 8px), hết chỗ thì sang trang mới. Thẻ phòng cao rmH(k) (có tiêu đề), thẻ tự do cao rmFH(k) */
function rmPack(its) {
  const pages = [], done = new Array(its.length).fill(false), page = (k) => { while (pages.length <= k) pages.push([]); };
  const wh = (it) => [rmW(it.c), it.free ? rmFH(it.k) : rmH(it.k)];
  its.forEach((it, i) => {
    const g = it.rp;
    if (!Array.isArray(g) || g.length < 3 || !g.every(Number.isInteger)) return;
    const [k, x8, y8] = g; if (k < 0 || k >= 32 || x8 < 0 || y8 < 0) return;
    const [w, h] = wh(it);
    page(k); const r = { i, c: it.c, k: it.k, w, h, x: x8 * RM.Y, y: y8 * RM.Y };
    if (rmOk(r, pages[k])) { pages[k].push(r); done[i] = true; }
  });
  its.forEach((it, i) => {
    if (done[i]) return;
    const [w, h] = wh(it);
    for (let k = 0; k < pages.length && !done[i]; k++)
      for (let x = 0; x + w <= P4.INNER && !done[i]; x += RM.Y)
        for (let y = 0; y + h <= P4.PAGES_H && !done[i]; y += RM.Y) { const r = { i, c: it.c, k: it.k, w, h, x, y }; if (rmOk(r, pages[k])) { pages[k].push(r); done[i] = true; } }
    if (!done[i]) { page(pages.length); pages[pages.length - 1].push({ i, c: it.c, k: it.k, w, h, x: 0, y: 0 }); done[i] = true; }
  });
  const out = pages.filter((pg) => pg.length);
  return out.length ? out : [[]];
}
function p4Multi(f, sims) {
  const own = sims.map((d) => d.map((sm, di) => di).filter((di) => !rmFree(d[di]))), sub = sims.map((d, ri) => own[ri].map((di) => d[di]));   // thiết bị "của phòng" (không kể đồng hồ tự do); di trong sub -> di thật qua own
  const its = sub.map((d, ri) => ({ ri, ...rmSize(d, f.rooms[ri].rc), rp: f.rooms[ri].rp }));
  sims.forEach((d, ri) => d.forEach((sm, di) => { if (rmFree(sm)) { const z = ckSize(sm.d); its.push({ ri, di, c: z[0], k: z[1], free: true, rp: sm.d.fr.length === 3 ? sm.d.fr : null }); } }));   // thẻ phòng xếp trước, đồng hồ tự do sau
  const items = [], rooms = [], frees = [], pk = rmPack(its);
  pk.forEach((pg, kp) => pg.forEach((r) => {
    const it = its[r.i], x0 = kp * P4.INNER + r.x;
    if (it.free) {
      const fr = { kind: "clock", free: true, ri: it.ri, di: it.di, x: x0, xp: r.x, y: r.y, w: r.w, h: r.h, page: kp, x8: r.x / RM.Y, y8: r.y / RM.Y };
      frees.push(fr); items.push(fr); return;
    }
    const dp = (p4Pack(sub[it.ri], it.k, it.c, true)[0] || []).map((p) => ({ ...p, di: own[it.ri][p.di] })), by = r.y + RM.HDR + RM.HG;
    const ovList = own[it.ri].filter((di) => !dp.some((p) => p.di === di));          // thiết bị chưa vừa trong thẻ phòng (không hiện trên màn hình thật)
    const room = { kind: "room", ri: it.ri, x: x0, xp: r.x, y: r.y, w: r.w, h: r.h, c: it.c, k: it.k, page: kp, x8: r.x / RM.Y, y8: r.y / RM.Y, over: ovList.length, ovList, dp };
    rooms.push(room); items.push(room);
    const occ = new Array(it.c * it.k).fill(0);
    dp.forEach((p) => { for (let rr = 0; rr < p.h; rr++) for (let cc = 0; cc < p.w; cc++) occ[(p.r + rr) * it.c + p.c + cc] = 1; });
    for (let rr = 0; rr < it.k; rr++) for (let cc = 0; cc < it.c; cc++) if (!occ[rr * it.c + cc]) items.push({ kind: "slot", ri: it.ri, r: rr, c: cc, x: x0 + cc * (P4.CW + P4.GAP), y: by + rr * (P4.RH + P4.GAP), w: P4.CW, h: P4.RH });
    dp.forEach((p) => items.push({ kind: sims[it.ri][p.di].type === "clock" ? "clock" : p.mini ? "page" : "tile", ri: it.ri, di: p.di,
      x: x0 + p.c * (P4.CW + P4.GAP), y: by + p.r * (P4.RH + P4.GAP), w: p.w * P4.CW + (p.w - 1) * P4.GAP, h: p.h * P4.RH + (p.h - 1) * P4.GAP }));
    if (ovList.length) {                                          // khay "chưa vừa": mỗi thiết bị là một chip chọn / kéo được, nằm ngay dưới thẻ phòng (hết chỗ thì phía trên)
      const tw = Math.min(Math.max(r.w, 320), P4.INNER - r.x), per = Math.max(1, Math.floor((tw + 6) / (OVW + 6))), th = 22 + Math.ceil(ovList.length / per) * (OVH + 6);
      let ty = r.y + r.h + 4; if (ty + th > P4.PAGES_H) ty = Math.max(0, r.y - th - 4);
      items.push({ kind: "ovtray", ri: it.ri, list: ovList, x: x0, y: ty, w: tw, h: th, per });
    }
  }));
  return { items, rooms, frees, pages: 1, hpages: pk.length, total: P4.PAGES_H, mode: "multi" };
}
const rmLights = (sims) => sims.filter((sm) => sm.type === "toggle" && String(sm.d.entity_id).startsWith("light."));

const P4_TINT = { sensor: "#7DD3FC", action: "#C4B5FD", weather: "#7DD3FC", solar: "#FCD34D", energy: "#5EEAD4", cover: "#93C5FD", media: "#C4B5FD" };
/* Thẻ nhỏ P4 (build_tile): ô 157x119 - huy hiệu icon 40px + viên trạng thái ở hàng trên, tên (tối đa 2 dòng, 1 dòng với cảm biến) ở đáy thẻ */
function p4TileHtml(it, sm, look, icon, sel) {
  const w = it.w, sensor = sm.type === "sensor", togOn = sm.type === "toggle" && look.fg === SC.onTxt, pd = 10, bs = 40;
  const bg = look.bg === SC.off ? "#1E2832" : look.bg;
  const tint = togOn ? look.fg : sm.type === "fan" && bg === "#0F766E" ? "#5EEAD4" : P4_TINT[sm.type] || look.fg;
  const state = sm.type === "action" ? "" : sensor
    ? `<span class="s4v" style="width:${w - 2 * pd - 4}px;color:${look.fg}">${esc(look.text)}</span>`
    : `<span class="s4p" style="max-width:${w - pd - bs - 6 - pd}px;color:${look.fg};background:rgba(0,0,0,${togOn ? .1 : .3})">${esc(look.text)}</span>`;
  return `<div class="dv t t4${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${it.di}" style="left:${it.x}px;top:${it.y}px;width:${w}px;height:${it.h}px;background:${bg};${look.dim ? "opacity:.5;" : ""}">
    <i class="bdg" style="background:${togOn ? "rgba(0,0,0,.2)" : "rgba(255,255,255,.1)"};color:${tint}"><ha-icon icon="${esc(icon)}"></ha-icon></i>${state}
    <span class="n4${sensor ? " sn" : ""}" style="width:${w - 2 * pd - 2}px;color:${sensor ? SC.dim : look.fg}">${esc(sm.name)}</span></div>`;
}

const p4Active = (sm) => { const s = sm.st ? String(sm.st.state) : "";
  return sm.type === "toggle" ? isOn(s) : sm.type === "fan" ? s === "on" : sm.type === "climate" ? !!s && !["off", "unavailable", "unknown"].includes(s) : sm.type === "media" ? s === "playing" : false; };

/* Thanh trên cùng P4: [Quay lại] [Chọn tầng v] | tab các phòng | [Cài đặt + chấm kết nối]; menu thả xuống chọn tầng (+ nút thêm tầng của trình soạn) */
function p4TopHtml(floors, cur, active, link, tabsHtml, pop) {
  const ic = (n, px) => `<ha-icon icon="mdi:${n}" style="--mdc-icon-size:${px}px"></ha-icon>`, f = floors[cur], n = active[cur] || 0;
  const items = floors.map((fl, i) => `<div class="p4pi${i === cur ? " on" : ""}" data-pvf="${i}"><span>${esc(fl.name)}</span><i>${active[i] ? active[i] + " bật" : "Tắt"}</i></div>`).join("")
    + `<div class="p4pi add" data-act="addFloor">${ic("plus", 22)}<span>Thêm tầng</span></div>`;
  return `<div class="p4top"><div class="p4btn" style="left:16px" title="Quay lại (thoát app trên màn hình thật)">${ic("chevron-left", 28)}</div>
      <div class="p4fb${pop ? " open" : ""}" id="p4fb">${ic("home", 28)}<span class="n">${esc(f ? f.name : "Tầng")}</span>${n ? `<b class="bd">${n}</b>` : ""}${ic("chevron-down", 28)}</div>
      <i class="p4dv"></i><div class="p4tabs" id="p4tabs">${tabsHtml}</div>
      <div class="p4btn" style="left:962px">${ic("cog", 28)}<b class="p4dot" style="background:${link}"></b></div></div>
    ${pop ? `<div class="p4dim" id="p4dim"></div><div class="p4pop"><div class="ph">CHỌN KHU VỰC / TẦNG</div>${items}</div>` : ""}`;
}

/* Thẻ MINI P4 (sh_mini.cpp mới) - rộng 310, cao 260 (tab Tất cả) hoặc 246 (trang phòng); toạ độ tính theo h như firmware */
function p4MiniHtml(sm, w, h, H) {
  const st = sm.st, a = st?.attributes || {}, s = st ? String(st.state) : "", num = (v) => fnum(v);
  const unav = !st || s === "unavailable" || s === "unknown";
  const TXT = "#E8EEF4", DIM = "#93A1AE", OFF = "#1E2832", ONT = "#1B1B1B", CARD = [0x16, 0x1D, 0x26];
  const I = (n, px = 28) => `<ha-icon icon="mdi:${n}" style="--mdc-icon-size:${px}px"></ha-icon>`;
  const L = (cls, x, y, txt, extra = "") => `<span class="${cls}" style="left:${x}px;top:${y}px;${extra}">${txt}</span>`;
  const clamp = (v) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));
  const mix = (c, m) => { const n = parseInt(c.slice(1), 16), ch = [n >> 16 & 255, n >> 8 & 255, n & 255]; return "#" + ch.map((v, i) => Math.round((v * m + CARD[i] * (255 - m)) / 255).toString(16).padStart(2, "0")).join(""); };
  const B = (x, y, bw, bh, bg, fg, inner, r, extra = "") => `<div class="m4b" style="left:${x}px;top:${y}px;width:${bw}px;height:${bh}px;background:${bg};color:${fg};border-radius:${r ?? (Math.trunc(Math.min(bw, bh) / 2) >= 22 ? Math.trunc(Math.min(bw, bh) / 2) : 14)}px;${extra}">${inner}</div>`;
  const chip = (x, y, cw, ch, text, act, onBg, extra = "") => `<div class="m4c" style="left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;background:${act ? onBg : OFF};color:${act ? ONT : TXT}">${extra}<span>${esc(text)}</span></div>`;
  /* thanh trượt "viên thuốc" (sh_pill_create) */
  const pill = (x, y, pw, ph, col, pct) => {
    const kmin = Math.trunc(ph * 7 / 10), kin = Math.trunc(ph * 27 / 100) + 1, kw = ph >= 40 ? 6 : 4, fw = kmin + Math.trunc((pw - kmin) * clamp(pct) / 100);
    return `<div class="m4p" style="left:${x}px;top:${y}px;width:${pw}px;height:${ph}px"><i style="width:${fw}px;background:${col}"></i><b style="left:${fw - kin - kw}px;top:${Math.trunc(ph / 4)}px;width:${kw}px;height:${Math.trunc(ph / 2)}px"></b></div>`;
  };
  const cellBox = (x, y, cw, ch, inner) => `<div class="m4m" style="left:${x}px;top:${y}px;width:${cw}px;height:${ch}px">${inner}</div>`;
  const lh = (px) => Math.round(px * 1.2);
  let col = "#2A343F", active = false, body = "", sub = unav ? "Chưa có dữ liệu" : "", subC = DIM;
  const modes = a.supported_color_modes || ["brightness"];
  if (sm.type === "toggle") {                                       // ĐÈN
    const on = s === "on", br = Math.round(num(a.brightness) / 255 * 100), canBr = modes.some((m) => m !== "onoff"), canCt = modes.includes("color_temp");
    const k = num(a.color_temp_kelvin), cid = Number.isFinite(k) ? (k < 3300 ? 0 : k < 4800 ? 1 : 2) : -1;
    active = on; col = "#FFB300";
    const chipsY = h - 14 - 52, slH = 32, slY = Math.trunc((60 + 62 + chipsY) / 2 - slH / 2), cw3 = Math.trunc((w - 28 - 12) / 3);
    const pct = !st ? "..." : on ? (canBr ? Math.max(1, br || 50) + "%" : "Bật") : "Tắt";
    body = L("m4big", 14, 60, pct, `width:${w - 100}px;font-size:48px;line-height:${lh(48)}px;color:${on ? TXT : DIM}`) +
      B(w - 14 - 58, 62, 58, 58, on ? col : OFF, on ? ONT : TXT, I("power")) +
      (canBr ? pill(14, slY, w - 28, slH, col, on ? (br || 50) : 0) : "") +
      (canCt ? [["Ấm", "#FFB84D"], ["Vừa", "#FFF1D6"], ["Lạnh", "#BFDDFF"]].map(([t, c], i) => chip(14 + i * (cw3 + 6), chipsY, cw3, 52, t, cid === i, col, `<u style="background:${c}"></u>`)).join("") : "");
    if (st) { sub = on ? (canBr ? "Đang bật · độ sáng" : "Đang bật") : "Đã tắt"; subC = on ? col : DIM; }
  } else if (sm.type === "climate") {                               // MÁY LẠNH
    const on = !unav && s !== "off" && s !== "", tt = num(a.temperature), ct = num(a.current_temperature);
    const MC = { cool: "#38BDF8", heat: "#FB923C", dry: "#2DD4BF", fan_only: "#34D399" };
    col = on ? MC[s] || "#FFB300" : "#4B5563"; active = on;
    const modesL = (a.hvac_modes || []).filter((m) => m !== "off").slice(0, 4), fans = (a.fan_modes || []).slice(0, 4);
    const FV = { auto: "Auto", low: "Thấp", medium: "Vừa", mid: "Vừa", high: "Cao", quiet: "Êm", silent: "Êm", turbo: "Mạnh", strong: "Mạnh" };
    const bs = 52, avail = h - 60 - 12, g = Math.max(6, Math.trunc((avail - 80 - 42 - 38) / 3)), ty = 60 + Math.trunc(g / 2);
    let modeY = ty + 80 + g, fanY = modeY + 42 + g;
    if (fanY + 38 > h - 10) { fanY = h - 10 - 38; modeY = fanY - 6 - 42; }
    const gap = Math.trunc((w - 28 - 5 * 42) / 4), fn = fans.length, fw = Math.trunc((w - 28 - (fn - 1) * 6) / (fn || 1));
    const tmid = ((num(a.min_temp) || 16) + (num(a.max_temp) || 30)) / 2;
    body = B(14, ty, bs, bs, OFF, TXT, I("minus")) + B(w - 14 - bs, ty, bs, bs, OFF, TXT, I("plus")) +
      L("m4big c", 14 + bs + 6, ty + Math.trunc((bs - lh(48)) / 2), (Number.isFinite(tt) ? tt : tmid).toFixed(1) + "°", `width:${w - 28 - 2 * bs - 12}px;font-size:48px;line-height:${lh(48)}px;color:${on ? TXT : DIM}`) +
      L("m4dim c", 14, ty + bs + 6, Number.isFinite(ct) ? `Phòng ${ct.toFixed(1)}°C` : "", `width:${w - 28}px`) +
      B(14, modeY, 42, 42, on ? col : OFF, on ? ONT : TXT, I("power", 24), 14) +
      modesL.map((m, i) => B(14 + (i + 1) * (42 + gap), modeY, 42, 42, m === s ? (MC[m] || "#FFB300") : OFF, m === s ? ONT : TXT, I(HVAC_ICON[m] || "autorenew", 24), 14)).join("") +
      fans.map((f, i) => chip(14 + i * (fw + 6), fanY, fw, 38, FV[f] || f, f === a.fan_mode, col)).join("");
    if (st) { sub = a.hvac_action === "cooling" ? "Đang làm lạnh" : a.hvac_action === "heating" ? "Đang sưởi" : a.hvac_action === "drying" ? "Đang hút ẩm" : a.hvac_action === "fan" ? "Đang chạy quạt" : on ? (HVAC_VI[s] || s) : "Đã tắt"; subC = on ? col : DIM; }
  } else if (sm.type === "cover") {                                 // RÈM / CỬA CUỐN
    let pos = num(a.current_position);
    if (!Number.isFinite(pos)) pos = s === "open" ? 100 : s === "closed" ? 0 : -1;
    const opening = s === "opening", closing = s === "closing", moving = opening || closing, cs = sm.cs || "roller", roller = cs === "roller";
    col = "#4C8DFF"; active = moving || pos > 0;
    const FW = 120, FH = 84, GW = 108, GH = 72, availH = h - 60 - 12;
    const bh = Math.max(52, Math.min(72, availH - FH - 12 - 6)), g = Math.max(8, Math.trunc((availH - FH - bh) / 2)), sy = 60 + Math.max(0, Math.trunc((availH - FH - bh - g) / 2));
    const closed = 100 - (pos >= 0 ? pos : 100), fab = roller ? "#C3CBD5" : "#C9A27E";
    const panel = (px, pw, ph, side) => `<i class="m4cv" style="left:${px}px;top:0;width:${pw}px;height:${ph}px;background:${fab};border-radius:${roller ? 0 : 3}px;${roller ? "border-bottom:3px solid #7E8895" : `border-${side}:2px solid #8C6A4B`}"></i>`;
    let panels = "";
    if (roller) { const hh = Math.trunc(GH * closed / 100); if (hh > 0) panels = panel(0, GW, Math.max(1, hh), "bottom"); }
    else if (cs === "curtain_both") { const ww = 12 + Math.trunc((GW / 2 - 12) * closed / 100); panels = panel(0, ww, GH, "right") + panel(GW - ww, ww, GH, "left"); }
    else { const ww = 12 + Math.trunc((GW - 12) * closed / 100); panels = panel(cs === "curtain_left" ? 0 : GW - ww, ww, GH, cs === "curtain_right" ? "left" : "right"); }
    const tx = 14 + FW + 14, tw = w - tx - 14, ty0 = sy + Math.trunc((FH - (19 + 2 + lh(40))) / 2), by = sy + FH + g, bw = Math.trunc((w - 28 - 16) / 3);
    body = `<div class="m4win" style="left:14px;top:${sy}px"><div class="m4gl"><u class="sun"></u><u class="hill"></u>${panels}</div></div>` +
      L("m4dim", tx, ty0, moving ? "Đang di chuyển" : "Độ mở", `width:${tw}px`) +
      L("m4big", tx, ty0 + 21, !st ? "..." : pos >= 0 ? Math.round(pos) + "%" : "--", `width:${tw}px;font-size:40px;line-height:${lh(40)}px`) +
      ["arrow-up", "stop", "arrow-down"].map((n, i) => B(14 + i * (bw + 8), by, bw, bh, (i === 0 && opening) || (i === 2 && closing) ? col : OFF, (i === 0 && opening) || (i === 2 && closing) ? ONT : TXT, I(n), 20)).join("");
    if (st) { sub = opening ? "Đang mở..." : closing ? "Đang đóng..." : pos === 0 ? "Đã đóng" : pos === 100 ? "Mở hoàn toàn" : pos > 0 ? "Mở một phần" : s; subC = moving ? col : pos > 0 ? "#35C759" : DIM; }
  } else if (sm.type === "fan") {                                   // QUẠT
    const on = s === "on", feat = num(a.supported_features) || 0, p = num(a.percentage), cw3 = Math.trunc((w - 28 - 12) / 3);
    const osc = (feat & 2) > 0, presets = (feat & 8) ? (a.preset_modes || []).slice(0, osc ? 2 : 3) : [];
    col = "#2DD4BF"; active = on;
    const chips = [...(osc ? [["Đảo gió", a.oscillating === true]] : []), ...presets.map((x) => [x, x === a.preset_mode])];
    const chipsY = h - 14 - 52, slH = 32, slY = Math.trunc((60 + 62 + chipsY) / 2 - slH / 2);
    body = L("m4big", 14, 60, !st ? "..." : !on ? "Tắt" : Number.isFinite(p) ? Math.round(p) + "%" : "Bật", `width:${w - 100}px;font-size:48px;line-height:${lh(48)}px;color:${on ? TXT : DIM}`) +
      B(w - 14 - 58, 62, 58, 58, on ? col : OFF, on ? ONT : TXT, I("power")) +
      ((feat & 1) ? pill(14, slY, w - 28, slH, col, Number.isFinite(p) ? p : 0) : "") +
      chips.map(([t, on2], i) => chip(14 + i * (cw3 + 6), chipsY, cw3, 52, t, on2, col)).join("");
    if (st) { sub = on ? (Number.isFinite(p) ? "Đang chạy · tốc độ" : "Đang chạy") : "Đã tắt"; subC = on ? col : DIM; }
  } else if (sm.type === "media") {                                 // LOA
    const playing = s === "playing" || s === "buffering", off = s === "off" || s === "standby" || s === "unavailable", feat = num(a.supported_features) || 0;
    const pos = num(a.media_position), dur = num(a.media_duration), vol = num(a.volume_level);
    col = "#C4B5FD"; active = playing;
    const AS = 72, th = Math.min(64, 48 + Math.trunc(Math.max(0, h - 246) / 3)), avail = h - 60 - 12, g = Math.max(6, Math.trunc((avail - AS - 6 - th - 28) / 3));
    const by = 60 + AS + g, ty = by + 6 + g, vy = ty + th + g, sb = th - 8, cx = Math.trunc(w / 2), tx = 14 + AS + 12, tw = w - tx - 14, l1 = lh(22), t0 = 60 + Math.trunc((AS - (l1 + 19 * 2 + 4)) / 2);
    const hasT = dur > 0 && pos >= 0, mmss = (v) => Math.trunc(v / 60) + ":" + String(Math.trunc(v % 60)).padStart(2, "0");
    body = `<div class="m4art" style="left:14px;top:60px;width:${AS}px;height:${AS}px;color:${playing ? col : DIM}">${I((sm.icon || "mdi:speaker").replace(/^mdi:/, ""), 48)}</div>` +
      L("m4t", tx, t0, esc(a.media_title || (off ? "Loa đang tắt" : playing ? "Đang phát" : "Sẵn sàng")), `width:${tw}px;font-size:22px;line-height:${l1}px`) +
      L("m4dim", tx, t0 + l1 + 2, esc(a.media_artist || ""), `width:${tw}px`) +
      L("m4dim", tx, t0 + l1 + 19 + 4, hasT ? mmss(pos) + " / " + mmss(dur) : "", `width:${tw}px`) +
      `<div class="m4bar" style="left:14px;top:${by}px;width:${w - 28}px;height:6px"><i style="width:${hasT ? Math.min(100, pos * 100 / dur) : 0}%"></i></div>` +
      B(cx - Math.trunc(th / 2) - 24 - sb, ty + Math.trunc((th - sb) / 2), sb, sb, OFF, TXT, I("skip-previous"), undefined, (feat & 16) ? "" : "opacity:.3") +
      B(cx - Math.trunc(th / 2), ty, th, th, playing ? col : OFF, playing ? ONT : TXT, I(playing ? "pause" : "play")) +
      B(cx + Math.trunc(th / 2) + 24, ty + Math.trunc((th - sb) / 2), sb, sb, OFF, TXT, I("skip-next"), undefined, (feat & 32) ? "" : "opacity:.3") +
      `<span class="m4vi" style="left:14px;top:${vy}px">${I("volume-high", 28)}</span>` + pill(14 + 40, vy + 2, w - 28 - 40, 24, col, Number.isFinite(vol) ? vol * 100 : 0);
    if (st) { sub = playing ? "Đang phát" : s === "paused" ? "Tạm dừng" : off ? "Đã tắt" : "Sẵn sàng"; subC = playing ? col : DIM; }
  } else if (sm.type === "weather") {                               // THỜI TIẾT
    const wx = !unav ? (WX[s] || WX.cloudy) : null, t = num(a.temperature), fc = Array.isArray(a.forecast) && a.forecast[0] ? a.forecast[0] : null;
    const hi = fc ? num(fc.temperature) : NaN, lo = fc ? num(fc.templow) : NaN, f = num(a.apparent_temperature);
    const n = (v, u) => Number.isFinite(num(v)) ? Math.round(num(v)) + u : "--", wc = wx ? wx[1] : DIM;
    const hl = Number.isFinite(hi) && Number.isFinite(lo) && hi > lo, tw = w - 28 - 100, fr = hl && Number.isFinite(t) ? Math.max(0, Math.min(1, (Math.round(t) - Math.round(lo)) / (Math.round(hi) - Math.round(lo)))) : .5;
    const ch = 58, cy = h - 14 - ch, cw = Math.trunc((w - 28 - 16) / 3);
    col = "#38BDF8";
    body = `<span class="m4wx" style="left:14px;top:60px;color:${wc}">${wx ? I("weather-" + wx[0], 72) : ""}</span>` +
      L("m4big", 100, 54, Number.isFinite(t) ? Math.round(t) + "°C" : "--", `width:${w - 114}px;font-size:48px;line-height:${lh(48)}px`) +
      L("m4dim", 100, 114, Number.isFinite(f) ? `Cảm giác như ${Math.round(f)}°C` : "", `width:${w - 114}px`) +
      L("m4dim", 14, 144, Number.isFinite(lo) ? Math.round(lo) + "°" : "--", "color:#7DD3FC") + L("m4dim", w - 14 - 50, 144, Number.isFinite(hi) ? Math.round(hi) + "°" : "--", "width:50px;text-align:right;color:#FDBA74") +
      `<div class="m4tr" style="left:62px;top:150px;width:${tw}px"></div>` +
      (hl ? `<div class="m4tr f" style="left:62px;top:150px;width:${Math.max(8, Math.trunc(tw * fr))}px"></div><i class="m4kn" style="left:${62 + Math.trunc(tw * fr) - 7}px;top:147px"></i>` : "") +
      [["Độ ẩm", n(a.humidity, "%"), "#38BDF8"], ["Gió", n(a.wind_speed, " km/h"), "#5EEAD4"], ["Cảm giác", Number.isFinite(f) ? Math.round(f) + "°C" : "--", "#FB923C"]]
        .map(([l, v, c], i) => cellBox(14 + i * (cw + 8), cy, cw, ch, `<i style="color:${c}">${l}</i><b style="font-size:20px;line-height:${lh(20)}px">${esc(v)}</b>`)).join("");
    if (st) { sub = wx ? wx[2] : s; subC = wc; }
  } else if (sm.type === "solar") {                                 // ĐIỆN MẶT TRỜI
    const sen = sm.d.sensors || {}, g = (r) => powerW(H, sen[r]), sv = (r) => num(H.states[sen[r]]?.state), pv = solarTotal(H, sm.d), soc = sv("battery_soc");
    const imp = g("grid_import_power"), exp = g("grid_export_power"), gp = Number.isFinite(imp) || Number.isFinite(exp) ? (exp || 0) - (imp || 0) : NaN;
    const bc = g("battery_charge_power"), bd = g("battery_discharge_power"), bp = Number.isFinite(bc) || Number.isFinite(bd) ? (bc || 0) - (bd || 0) : NaN;
    const yd = sv("yield_today"), ldd = sv("load_today"), lp = g("load_power");
    const expo = Number.isFinite(gp) && gp > 15, buy = Number.isFinite(gp) && gp < -15, GE = "#38BDF8", GB = "#FF5A4F";
    const cw = Math.trunc((w - 28 - 8) / 2), ch = Math.trunc((h - 60 - 14 - 8) / 2);
    const nk = (v) => Number.isFinite(v) ? `Nay: ${v.toFixed(1)} kWh` : "";
    const cells = [
      ["Tấm pin", "white-balance-sunny", "#FFB300", fmtP(pv), nk(yd)],
      ["Pin lưu trữ", "battery", "#22C55E", Number.isFinite(soc) ? Math.round(soc) + "%" : "--", Number.isFinite(bp) ? bp > 15 ? "Sạc " + fmtP(bp) : bp < -15 ? "Xả " + fmtP(bp) : "Chờ" : "", Number.isFinite(soc) && soc < 20 ? "#EF4444" : "#22C55E"],
      ["Lưới điện", "transmission-tower", expo ? GE : GB, fmtP(Math.abs(gp)), expo ? "Phát lên lưới" : buy ? "Mua từ lưới" : "Không trao đổi"],
      ["Tải nhà", "home", "#D4FF00", fmtP(lp), nk(ldd)]];
    body = cells.map(([lab, ico, c, val, sb, vc], i) => cellBox(14 + (i % 2) * (cw + 8), 60 + Math.trunc(i / 2) * (ch + 8), cw, ch,
      `<u class="bar" style="height:${ch - 20}px;background:${c}"></u><span class="ci" style="color:${c}">${I(ico, 28)}</span><span class="cl" style="width:${cw - 60}px">${lab}</span>` +
      `<span class="cv" style="color:${vc || c};width:${cw - 26}px;top:34px">${esc(val)}</span><span class="cs" style="top:${ch - 24}px;width:${cw - 26}px">${esc(sb)}</span>`)).join("");
    col = "#FFB300"; active = Number.isFinite(pv) && pv > 50;
    if (st || Number.isFinite(pv) || Number.isFinite(soc)) {
      sub = "Chờ nắng"; subC = DIM;
      if (Number.isFinite(pv) && pv > 50) { sub = expo ? "Phát lên lưới" : buy ? "Hòa lưới, mua thêm" : "Hòa lưới bám tải"; subC = expo ? GE : buy ? GB : "#22C55E"; }
      else if (Number.isFinite(bp) && bp < -50) { sub = "Chạy bằng pin"; subC = "#22C55E"; }
      else if (buy) { sub = "Dùng điện lưới"; subC = GB; }
    } else sub = "Chưa có dữ liệu";
  } else {                                                          // BIỂU ĐỒ ĐIỆN NĂNG (panel không có lịch sử: số liệu hiện "--")
    const NB = 14, bw = Math.trunc((w - 28 - (NB - 1) * 4) / NB), now = new Date(), em = now.getMonth() + 1, pm = em === 1 ? 12 : em - 1;
    col = "#2DD4BF";
    body = L("m4dim", 16, 60, "Hôm nay", "width:100px") + L("m4big", 14, 80, "-- kWh", `width:${w - 28 - 110}px;font-size:40px;line-height:${lh(40)}px`) +
      Array.from({ length: NB }, (_, i) => `<i class="m4bx" style="left:${14 + i * (bw + 4)}px;top:${h - 14 - 22 - 8 - 4}px;width:${bw}px;height:4px;background:${i === NB - 1 ? "#FBBF24" : "#1FA899"}"></i>`).join("") +
      L("m4dim", 16, h - 14 - 20, `Tháng ${em}: -- kWh`, "width:150px") + L("m4dim", w - 14 - 152, h - 14 - 20, `Tháng ${pm}: -- kWh`, "width:150px;text-align:right");
    sub = "14 ngày gần nhất"; subC = "#2DD4BF";
  }
  const icon = sm.icon;
  return `<div class="m4card" style="background:${active ? mix(col, 34) : "#161D26"};box-shadow:inset 0 0 0 ${active ? 2 : 1}px ${active ? col : "#2A343F"}">
    <i class="bdg4" style="color:${active ? col : DIM};background:${active ? col + "33" : "rgba(255,255,255,.1)"}"><ha-icon icon="${esc(icon)}"></ha-icon></i>
    <span class="m4n" style="width:${w - 122}px">${esc(sm.name)}</span>
    <span class="m4sub" style="width:${w - 122}px;color:${subC}">${esc(sub)}</span>
    <div class="m4x">${I("fullscreen", 28)}</div>${body}</div>`;
}

/* Màu thẻ nhỏ P4: giống S3 nhưng nền "tắt" là #1E2832 (xử lý trong p4TileHtml) */
const p4Look = (sm, H) => tileLook(sm, H);

class ScreenHubPanel extends HTMLElement {
  set hass(h) { this._hass = h; if (!this._init) { this._init = true; this._boot(); } else this._schedPv(); }
  disconnectedCallback() {
    clearInterval(this._clk); clearInterval(this._ckT); clearTimeout(this._pvT); this._ro?.disconnect();
    window.removeEventListener("resize", this._onResize);
  }
  set narrow(v) { if (this._narrow !== v) { this._narrow = v; if (this.s) this._render(); } }
  set route(_) {} set panel(_) {}

  async _boot() {
    const root = this.attachShadow({ mode: "open" });
    this.s = { entries: [], entry: null, layout: { floors: [] }, floor: 0, icons: [], dirty: false,
               picker: null, solarCfg: null, energyCfg: null, energyAll: false, msg: "",
               addTo: null, addCell: null, addQ: "", pvScroll: 0, pvFloor: -1, pvJump: false, sel: null, selRoom: null };
    this._iconSet = new Set();
    /* Sự kiện uỷ quyền: nút có data-act, ô nhập có data-f; giữ nguyên sau mỗi lần dựng lại giao diện */
    root.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) this._act(b.dataset.act, b); });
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
    this._ckT = setInterval(() => {                           // thẻ Đồng hồ P4: vẽ lại mỗi giây (nháy dấu ":" và đổi phút / ngày)
      if (this._drag || this._ckBusy) return;
      root.querySelectorAll(".kclk").forEach((e) => { const dd = new Date(), r = ckBuild(+e.dataset.w, +e.dataset.h, dd, dd.getSeconds() % 2 == 0), b = e.querySelector(".kbody"); if (b && b.dataset.s !== r.html) { b.innerHTML = r.html; b.dataset.s = r.html; } e.style.setProperty("--pad", r.pad + "px"); });
    }, 1000);
    this._ro = new ResizeObserver(() => { clearTimeout(this._rt); this._rt = setTimeout(() => this._fitPv(), 60); });
    this._ro.observe(this);
    this._onResize = () => { clearTimeout(this._rt); this._rt = setTimeout(() => this._fitPv(), 60); };
    window.addEventListener("resize", this._onResize);
  }

  async _load(entry_id) {
    const r = await this._hass.callWS({ type: "screen_hub/get", entry_id });
    this.s.entry = entry_id; this.s.layout = r.layout; this.s.modelOv = "";
    try { this.s.modelOv = localStorage.getItem("screen_hub_model_" + entry_id) || ""; } catch (e) { /* bỏ qua */ }
    this.s.pvFloor = -1; this.s.floor = 0; this.s.p4tab = {}; this.s.pvX = 0; this.s.dirty = false; this.s.sel = this.s.selRoom = null;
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
      .ins.cell{border-radius:14px;box-sizing:border-box;background:rgba(61,139,253,.22);border:2px solid #3D8BFD;box-shadow:none}
      .ins.cell.bad{background:rgba(255,69,58,.16);border-color:#FF453A}
      .ins.cell.swap{border-style:dashed}
      .kclk{border-radius:20px;background:#161D26;box-shadow:inset 0 0 0 2px rgba(76,141,255,.6);overflow:hidden;cursor:grab;color:#E8EEF4}
      .kclk.sel{box-shadow:inset 0 0 0 2px rgba(76,141,255,.6),0 0 0 2px #10151A,0 0 0 4px #fff}
      .kbody{position:absolute;inset:0}
      .kin{position:absolute;inset:0;box-sizing:border-box;display:flex;padding:var(--pad,12px)}
      .kcol{flex-direction:column}.kc{align-items:center;justify-content:center}
      .ktm{font-weight:500;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;white-space:nowrap}
      .kdim{color:#93A1AE}
      .kcd{display:flex;flex-direction:column;align-items:center;justify-content:center;font-style:normal}.kcd b{border-radius:50%;background:currentColor;display:block}
      .kmg{display:grid}.kmg i{font-style:normal;display:grid;place-items:center}
      .kmg i.kh{color:#93A1AE}.kmg i.ko b{color:#46525F}.kmg i.ksu{color:#FF8A80}
      .kmg b{font-weight:400;display:grid;place-items:center;border-radius:50%}
      .kmg b.ktd{background:#4C8DFF;color:#fff;font-weight:500}
      .kmt{font-weight:500;margin-bottom:4px}
      .kwk{display:flex;gap:4px}
      .kwk div{display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:14px;background:rgba(255,255,255,.05);font-weight:500}
      .kwk div small{color:#93A1AE;font-weight:400}
      .kwk div.kt{background:#4C8DFF;color:#fff}.kwk div.kt small{color:#dbe8ff}
      .kwk div.ksu:not(.kt){color:#FF8A80}
      .kvr{display:flex;justify-content:space-between;align-items:center;padding:0 12px;border-radius:12px}
      .kvr.kt{background:#4C8DFF;color:#fff}.kvr.kt span{color:#dbe8ff}
      .kvr.ksu:not(.kt) b{color:#FF8A80}.kvr b{font-weight:500}
      .kpb{height:5px;border-radius:3px;background:#2A343F;overflow:hidden}.kpb i{display:block;height:100%;background:#4C8DFF}
      .kgrip{position:absolute;right:0;bottom:0;width:44px;height:44px;cursor:nwse-resize;touch-action:none;z-index:5}
      .kgrip svg{position:absolute;right:8px;bottom:8px}
      .ghost .kgrip{display:none}
      .rmh4{position:absolute;display:flex;align-items:center;gap:8px;box-sizing:border-box;padding:0 2px;cursor:grab;color:#E8EEF4;touch-action:none}
      .rmh4 .rtx{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}
      .rslot{position:absolute;box-sizing:border-box;border:2px dashed rgba(147,161,174,.30);border-radius:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;color:transparent;transition:background .12s,border-color .12s,color .12s}
      .rslot:hover{background:rgba(61,139,253,.14);border-color:rgba(61,139,253,.75);color:#7DB0FF}
      .kfree{box-shadow:inset 0 0 0 2px rgba(76,141,255,.6),0 0 0 2px rgba(76,141,255,.25)}
      .ovt{position:absolute;box-sizing:border-box;z-index:7;border:2px dashed #FF8A80;border-radius:12px;background:rgba(20,10,10,.82);padding:2px 8px;font-size:12.5px;line-height:18px;color:#FF8A80;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ovc{position:absolute;z-index:8;box-sizing:border-box;display:flex;align-items:center;gap:6px;padding:0 8px;border-radius:10px;background:#2A1A1A;border:1.5px solid #FF8A80;color:#FFD4D0;font-size:13px;cursor:grab;touch-action:none;overflow:hidden}
      .ovc span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ovc i{font-style:normal;font-size:11px;color:#FF8A80;flex:none}
      .ovc.sel{box-shadow:0 0 0 2px #10151A,0 0 0 4px #fff}
      .ihint.warn{color:#FF8A80}
      .ovl{display:flex;flex-direction:column;gap:6px}
      .rmh4 .rtx b{font-size:20px;line-height:24px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .rmh4 .rtx span{font-size:16px;line-height:19px;color:#93A1AE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .rmh4 .rtx u{text-decoration:none;color:#FF8A80}
      .rmh4.sel .rtx b{text-decoration:underline;text-underline-offset:4px}
      .rmh4 .rpl{font-style:normal;font-size:16px;height:26px;line-height:26px;padding:0 10px;border-radius:13px;background:#1E2832;color:#93A1AE;white-space:nowrap}
      .rmh4 .rpl.on{background:rgba(255,179,0,.18);color:#FFB300}
      .rmh4 .rbt{width:40px;height:40px;border-radius:20px;background:#1E2832;color:#93A1AE;display:flex;align-items:center;justify-content:center;flex:none}
      .rmh4 .rbt.on{background:#FFB300;color:#1B1B1B}
      .rgrip{position:absolute;width:30px;height:30px;cursor:nwse-resize;touch-action:none;z-index:6;opacity:.75}
      .rgrip:hover{opacity:1}
      .ghost.rmghost .rgrip{display:none}
      .p4sum{font-size:18px;color:#93A1AE;white-space:nowrap;padding:0 6px}
      .gc{position:absolute;box-sizing:border-box;border:1px dashed #33414F;border-radius:12px;pointer-events:none}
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
      .p4top{position:absolute;left:0;top:0;width:1024px;height:68px;background:#0B1015}
      .p4btn{position:absolute;top:11px;width:46px;height:46px;box-sizing:border-box;border-radius:16px;background:#161D26;box-shadow:inset 0 0 0 1px #2A3541;display:flex;align-items:center;justify-content:center;color:#E8EEF4;cursor:pointer}
      .p4btn:hover,.p4fb:hover{filter:brightness(1.2)}
      .p4dot{position:absolute;right:4px;top:4px;width:12px;height:12px;box-sizing:border-box;border-radius:6px;border:2px solid #161D26}
      .p4fb{position:absolute;left:72px;top:11px;width:190px;height:46px;box-sizing:border-box;padding:0 12px;border-radius:16px;background:#161D26;box-shadow:inset 0 0 0 2px #2A3541;display:flex;align-items:center;gap:8px;color:#E8EEF4;cursor:pointer}
      .p4fb.open{box-shadow:inset 0 0 0 2px #E8EEF4}
      .p4fb>ha-icon:first-child{color:#4C8DFF}.p4fb>ha-icon:last-child{color:#93A1AE}
      .p4fb .n{flex:1;font-size:20px;line-height:24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .p4fb .bd{font-weight:400;height:22px;padding:0 8px;border-radius:11px;background:#1E2832;color:#4C8DFF;font-size:16px;display:flex;align-items:center}
      .p4dv{position:absolute;left:271px;top:22px;width:1px;height:24px;background:#253039}
      .p4dim{position:absolute;left:0;top:0;width:1024px;height:600px}
      .p4pop{position:absolute;left:72px;top:62px;width:260px;max-height:522px;box-sizing:border-box;padding:10px;border-radius:20px;background:#161D26;box-shadow:inset 0 0 0 1px #2A3541;display:flex;flex-direction:column;gap:4px;overflow-y:auto;scrollbar-width:none}
      .p4pop .ph{font-size:16px;line-height:19px;color:#93A1AE;padding:0 6px 4px}
      .p4pi{flex:0 0 42px;height:42px;border-radius:14px;display:flex;align-items:center;padding:0 8px 0 12px;font-size:20px;color:#E8EEF4;cursor:pointer}
      .p4pi:hover{background:#1E2832}
      .p4pi.on{background:#4C8DFF;color:#fff}
      .p4pi span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .p4pi i{font-style:normal;height:24px;padding:0 9px;border-radius:12px;background:#1E2832;color:#93A1AE;font-size:16px;display:flex;align-items:center}
      .p4pi.on i{background:rgba(255,255,255,.3);color:#fff}
      .p4pi.add{flex-basis:38px;height:38px;justify-content:center;gap:8px;color:#93A1AE;font-size:16px;box-shadow:inset 0 0 0 1.5px #3A4553;margin-top:4px}
      .p4tabs{position:absolute;left:282px;top:12px;width:668px;height:44px;display:flex;align-items:center;gap:8px;overflow-x:auto;scrollbar-width:none}
      .p4tabs::-webkit-scrollbar{display:none}
      .p4t{flex:0 0 auto;height:40px;box-sizing:border-box;padding:0 18px;border-radius:20px;display:flex;align-items:center;background:#161D26;box-shadow:inset 0 0 0 1px #2A3541;color:#E8EEF4;font-size:18px;white-space:nowrap;cursor:pointer}
      .p4t:hover{background:#1E2832}
      .p4t.on{background:#4C8DFF;box-shadow:inset 0 0 0 1px #4C8DFF;color:#fff}
      .tvw.p4c{left:16px;top:70px;width:992px;height:506px}
      .tv.p4{scroll-snap-type:none}
      .tv.p4.hx{overflow-x:scroll;overflow-y:hidden;touch-action:pan-x;scroll-snap-type:x mandatory}
      .tv.p4.hx.free{scroll-snap-type:none}
      .p4dots{position:absolute;left:0;top:580px;width:1024px;height:20px;display:flex;align-items:center;justify-content:center;gap:8px}
      .p4dots i{width:8px;height:8px;border-radius:4px;background:#3A4450}
      .p4dots i.on{width:28px;background:#4C8DFF}
      .bezel.p4b{border-radius:26px}
      .t4{border-radius:20px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
      .t4.sel{box-shadow:inset 0 0 0 1px rgba(255,255,255,.1),0 0 0 2px #0B1015,0 0 0 4px #fff}
      .t4 .bdg{position:absolute;left:10px;top:10px;width:40px;height:40px;border-radius:20px;display:flex;align-items:center;justify-content:center}
      .t4 .bdg ha-icon{--mdc-icon-size:32px}
      .s4p{position:absolute;right:10px;top:17px;padding:2px 8px;border-radius:11px;font-size:16px;line-height:19px;white-space:nowrap;overflow:hidden}
      .s4v{position:absolute;left:13px;top:51px;font-size:26px;line-height:31px;white-space:nowrap;overflow:hidden}
      .n4{position:absolute;left:13px;bottom:10px;height:38px;font-size:16px;line-height:19px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
      .n4.sn{height:auto;bottom:8px;white-space:nowrap;display:block;text-overflow:ellipsis}
      .h.p4h{display:flex;align-items:center;gap:16px;height:40px;font-size:22px;line-height:26px;color:#E8EEF4;overflow:visible;text-overflow:clip;padding:0 4px;box-sizing:border-box}
      .h.p4h:hover{text-decoration:none}
      .h.p4h b{font-weight:400;white-space:nowrap}
      .h.p4h.sel b{text-decoration:underline;text-underline-offset:4px}
      .h.p4h .ln{flex:1;height:1px;background:#253039}
      .h.p4h span{font-size:16px;color:#93A1AE;white-space:nowrap}
      .fp.mini4{background:#161D26;border-radius:20px;overflow:hidden;cursor:grab}
      .fp.mini4.sel{box-shadow:0 0 0 2px #0B1015,0 0 0 4px #fff}
      .m4card{position:absolute;inset:0;border-radius:22px;overflow:hidden}
      .m4card>*{position:absolute}
      .bdg4{left:12px;top:8px;width:40px;height:40px;border-radius:20px;display:flex;align-items:center;justify-content:center}
      .bdg4 ha-icon{--mdc-icon-size:32px}
      .m4n{left:62px;top:6px;font-size:20px;line-height:24px;color:#E8EEF4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4sub{left:62px;top:30px;font-size:16px;line-height:19px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4x{right:8px;top:9px;width:36px;height:36px;display:flex;align-items:center;justify-content:center;color:#E8EEF4}
      .m4big,.m4t,.m4dim{color:#E8EEF4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4big.c,.m4dim.c{text-align:center}
      .m4t{font-size:20px;line-height:24px}
      .m4dim{font-size:16px;line-height:19px;color:#93A1AE}
      .m4b{position:absolute;display:flex;align-items:center;justify-content:center}
      .m4c{position:absolute;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:16px;overflow:hidden}
      .m4c span{position:relative;max-width:calc(100% - 6px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4c u{position:absolute;top:8px;left:50%;margin-left:-6px;width:12px;height:12px;border-radius:6px}
      .m4c u+span{margin-top:18px}
      .m4p{position:absolute;border-radius:999px;background:#2A343F;overflow:hidden}
      .m4p i{position:absolute;left:0;top:0;bottom:0;border-radius:999px}
      .m4p b{position:absolute;background:#fff;border-radius:3px}
      .m4bar{position:absolute;border-radius:3px;background:#2A343F;overflow:hidden}
      .m4bar i{display:block;height:100%;background:#C4B5FD}
      .m4art{position:absolute;border-radius:16px;background:#3A2F5B;display:flex;align-items:center;justify-content:center}
      .m4vi{position:absolute;display:flex;color:#93A1AE}
      .m4wx{position:absolute;display:flex}
      .m4win{position:absolute;width:120px;height:84px;border-radius:14px;background:#59626F}
      .m4gl{position:absolute;left:6px;top:6px;width:108px;height:72px;border-radius:7px;background:#6FB7EC;overflow:hidden}
      .m4gl .sun{position:absolute;left:76px;top:9px;width:20px;height:20px;border-radius:10px;background:#FFF1A8}
      .m4gl .hill{position:absolute;left:-16px;top:44px;width:84px;height:46px;border-radius:23px;background:#4F9F66}
      .m4cv{position:absolute;box-sizing:border-box}
      .m4tr{position:absolute;height:8px;border-radius:4px;background:#2A343F}
      .m4tr.f{background:#FBBF24}
      .m4kn{position:absolute;width:14px;height:14px;box-sizing:border-box;border-radius:7px;background:#E8EEF4;border:2px solid #161D26}
      .m4m{position:absolute;border-radius:14px;background:#232C36;overflow:hidden}
      .m4m>i{position:absolute;left:8px;top:6px;right:6px;font-style:normal;font-size:16px;line-height:19px;color:#93A1AE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4m>b{position:absolute;left:8px;right:6px;bottom:6px;font-weight:400;color:#E8EEF4;white-space:nowrap;overflow:hidden}
      .m4m .bar{position:absolute;left:8px;top:10px;width:4px;border-radius:2px}
      .m4m .ci{position:absolute;left:20px;top:4px;display:flex}
      .m4m .cl{position:absolute;left:54px;top:8px;font-size:16px;line-height:19px;color:#93A1AE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .m4m .cv{position:absolute;left:20px;font-size:22px;line-height:26px;white-space:nowrap;overflow:hidden}
      .m4m .cs{position:absolute;left:20px;font-size:16px;line-height:19px;color:#93A1AE;white-space:nowrap;overflow:hidden}
      .m4bx{position:absolute;border-radius:3px}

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
    if (s.pvFloor !== s.floor) { s.pvFloor = s.floor; s.pvScroll = 0; s.pvX = 0; }
    const sims = f ? f.rooms.map((r) => r.devices.map((d) => this._sim(d))) : [];
    const loc = this._loc();
    /* P4: mỗi phòng có thiết bị là một tab (không còn tab "Tất cả"); tab đang chọn nhớ theo từng tầng */
    s.p4tab ||= {};
    const roomIdx = p4 && f ? p4Tabs(sims) : [];
    let tab = p4 && f && roomIdx.length ? Math.min(s.p4tab[f.id] || 0, roomIdx.length - 1) : -1;
    if (p4 && f && s.pvJump && loc && tab >= 0 && roomIdx[tab] !== loc.ri) { const k = roomIdx.indexOf(loc.ri); if (k >= 0) { tab = k; s.pvX = 0; } }
    if (p4 && f) s.p4tab[f.id] = Math.max(tab, 0);
    const multi = !!(p4 && f && f.mode === "multi");
    const col = multi ? p4Multi(f, sims) : f ? (p4 ? (tab >= 0 ? p4Room(sims[roomIdx[tab]], roomIdx[tab]) : { items: [], pages: 1, hpages: 1, total: P4.PAGES_H, mode: "room" }) : columnLayout(sims)) : { items: [], pages: 1, hpages: 1, total: p4 ? P4.PAGES_H : PM.H, mode: "room" };
    this._jump = s.pvJump; s.pvJump = false;                   // vừa thêm / di chuyển / chọn từ bảng: cuộn tới mục đó
    this._pv = { col, sims, f, roomIdx, multi, cur: !multi && p4 && f && tab >= 0 ? roomIdx[tab] : -1 };
    const body = col.items.map((it) => {
      if (it.kind === "room") return this._rmHtml(it, sims[it.ri], f.rooms[it.ri], loc);
      if (it.kind === "slot") return `<i class="rslot" data-ri="${it.ri}" data-r="${it.r}" data-c="${it.c}" title="Bấm để thêm thiết bị vào ô này" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px"><ha-icon icon="mdi:plus" style="--mdc-icon-size:30px"></ha-icon></i>`;
      if (it.kind === "ovtray") return this._ovHtml(it, sims, loc);
      if (it.kind === "header")
        return p4
          ? `<div class="h p4h${loc && loc.di < 0 && loc.ri === it.ri ? " sel" : ""}" data-ri="${it.ri}" title="Bấm để sửa phòng" style="left:${it.x}px;top:${it.y}px;width:${it.w}px"><b>${esc(f.rooms[it.ri].name)}</b><i class="ln"></i><span>${f.rooms[it.ri].devices.length} thiết bị</span></div>`
          : `<div class="h${loc && loc.di < 0 && loc.ri === it.ri ? " sel" : ""}" data-ri="${it.ri}" title="Bấm để sửa phòng" style="left:${it.x + 2}px;top:${it.y + 1}px;width:${it.w}px">${esc(f.rooms[it.ri].name)}${it.cont ? " (tiếp)" : ""}</div>`;
      const sm = sims[it.ri][it.di], sel = !!loc && loc.di >= 0 && loc.ri === it.ri && loc.di === it.di;
      if (it.kind === "page")
        return `<div class="dv fp ${p4 ? "mini4" : "mini"}${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${it.di}" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px">${p4 ? p4MiniHtml(sm, it.w, it.h, this._hass) : miniHtml(sm, it.w, it.h, this._hass)}</div>`;
      if (it.kind === "clock") return ckTileHtml(it, sel);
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
    const dims = p4 ? [P4.W, P4.FULL_H] : [SCR.W, SCR.H];
    const p4tabs = multi ? `<div class="p4sum">${col.rooms.length} phòng · ${nDev} thiết bị</div>` : p4 && f ? roomIdx.map((ri, i) => `<div class="p4t${i === tab ? " on" : ""}" data-p4t="${i}"><span>${esc(f.rooms[ri].name)}</span></div>`).join("") : "";
    const p4act = floors.map((fl) => fl.rooms.reduce((n, r) => n + r.devices.filter((d) => p4Active(this._sim(d))).length, 0));
    const screen = p4
      ? `<div class="scr p4" id="scr">
          <div class="tvw p4c"><div class="tv p4 hx" id="tv"><div class="pg" id="pg" style="width:${Math.max(1, col.hpages) * P4.INNER}px;height:${P4.PAGES_H}px">${body}<div class="ins" id="ins" hidden></div></div></div>${empty}</div>
          ${col.hpages > 1 ? `<div class="p4dots" id="p4dots" data-n="${col.hpages}"></div>` : ""}
          ${p4TopHtml(floors, s.floor, p4act, link, p4tabs, !!s.p4pop)}</div>`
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
      <div class="pvhint">${multi
        ? "Chế độ nhiều phòng 1 màn hình · kéo <b>tên phòng</b> để dời cả phòng cùng thiết bị tới chỗ trống bất kỳ (kéo sát mép trái / phải để sang trang) · kéo <b>góc dưới phải</b> của thẻ phòng để đổi cỡ · bấm <b>ô trống</b> (nét đứt) để thêm thiết bị vào đúng ô · kéo thẻ thiết bị sang ô trống trong phòng hoặc sang phòng khác · <b>đồng hồ</b> kéo ra ngoài thẻ phòng thành thẻ tự do · thiết bị <b>chưa vừa</b> hiện ở khay chip đỏ dưới thẻ phòng"
        : p4
        ? "Chọn tầng ở nút phía trên bên trái · mỗi tab là một phòng, hết chỗ thì chia trang ngang (vuốt / lăn chuột / kéo sát mép) · bấm thẻ để sửa · kéo thẻ tới ô bất kỳ trong lưới 6x4 (thả lên thẻ cùng cỡ = đổi chỗ; rê lên tab phòng để chuyển phòng) · nhấp đúp thẻ để đổi icon"
        : "Mỗi phòng một trang, cuộn dọc (cuộn chuột / vuốt) để xem trang kế · vuốt ngang để đổi tầng · bấm tab tầng, tên phòng hoặc thẻ để sửa · kéo thẻ để đổi vị trí (kéo sát mép trên / dưới để sang trang) · nhấp đúp thẻ để đổi icon"}</div>`;
  }

  /* Phóng / thu khung 480x320 cho vừa bề ngang cột màn hình và chiều cao cửa sổ */
  _fitPv() {
    const body = this.shadowRoot.querySelector("#pvbody");
    if (!body) return;
    const W = this._model() === "p4" ? P4.W : SCR.W, H = this._model() === "p4" ? P4.FULL_H : SCR.H;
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
    const hx = tv.classList.contains("hx");
    if (hx) tv.scrollLeft = s.pvX || 0; else tv.scrollTop = s.pvScroll || 0;
    if (this._jump) {                                          // cuộn tới mục đang chọn nếu nằm ngoài vùng nhìn
      const el = q(".dv.sel,.h.sel");
      if (el && hx) { tv.scrollLeft = Math.floor(el.offsetLeft / P4.INNER) * P4.INNER; s.pvX = tv.scrollLeft; this._jump = false; }
      else if (el && this._model() === "p4") { if (el.offsetTop < tv.scrollTop + 8 || el.offsetTop + el.offsetHeight > tv.scrollTop + tv.clientHeight) tv.scrollTop = Math.max(0, el.offsetTop - 16); }
      else if (el) tv.scrollTop = Math.floor(el.offsetTop / PM.H) * PM.H;      // mỗi trang cao đúng PM.H, tiêu đề phòng nằm đầu trang
      s.pvScroll = tv.scrollTop; this._jump = false;
    }
    tv.addEventListener("scroll", () => { if (hx) { s.pvX = tv.scrollLeft; this._p4dots(); } else { s.pvScroll = tv.scrollTop; this._dots(); } });
    if (hx) {                                                  // tab phòng chia trang ngang: lăn chuột (dọc) = sang trang kế / trước
      let lock = 0;
      tv.addEventListener("wheel", (e) => {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!d) return;
        e.preventDefault();
        const now = Date.now(); if (now < lock) return;
        const n = this._pv?.col.hpages || 1, cur = Math.round(tv.scrollLeft / P4.INNER), to = Math.max(0, Math.min(n - 1, cur + (d > 0 ? 1 : -1)));
        if (to === cur) return;
        lock = now + 350;
        tv.scrollTo({ left: to * P4.INNER, behavior: "smooth" });
      }, { passive: false });
    }
    root.querySelectorAll(".kgrip").forEach((g) => g.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); this._ckResize(g); }));
    root.querySelectorAll(".rgrip").forEach((g) => g.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); this._rmResize(g); }));
    root.querySelectorAll("[data-p4t]").forEach((b) => b.addEventListener("click", () => {
      const f = this._floor; if (!f) return;
      const ri = this._pv?.roomIdx?.[+b.dataset.p4t];
      s.p4tab[f.id] = +b.dataset.p4t; s.pvX = 0;
      if (ri != null) this._select(null, f.rooms[ri], false); else this._renderPreview(); }));
    q("#p4fb")?.addEventListener("click", () => { s.p4pop = !s.p4pop; this._renderPreview(); });
    q("#p4dim")?.addEventListener("click", () => { s.p4pop = false; this._renderPreview(); });
    q("#pvPrev")?.addEventListener("click", () => this._goFloor(-1));
    q("#pvNext")?.addEventListener("click", () => this._goFloor(1));
    root.querySelectorAll("[data-pvf]").forEach((b) => b.addEventListener("click", () => {
      s.floor = +b.dataset.pvf; s.sel = s.selRoom = null; s.p4pop = false; this._render(); }));
    root.querySelectorAll("[data-rc]").forEach((c) => c.addEventListener("click", () => {
      const r = this._floor?.rooms[+c.dataset.rc]; if (r) { this._select(null, r, true); this._revealInsp(); } }));
    scr.addEventListener("dblclick", (e) => {
      const el = e.target.closest(".dv"), d = el && this._pv.f.rooms[+el.dataset.ri]?.devices[+el.dataset.di];
      if (d) { s.picker = d; this._render(); }
    });
    scr.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest(".sbar,.p4top,.p4dim,.p4pop,.emp,.kgrip,.rgrip")) return;
      const el = e.target.closest(".dv"), hd = e.target.closest(".h"), rmh = e.target.closest(".rmh4"), slot = e.target.closest(".rslot"), x0 = e.clientX, y0 = e.clientY;
      let drag = null;
      this._pd = true;
      const end = () => { this._pd = false; window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
      const mv = (ev) => {
        if (!drag && (rmh || el) && ev.pointerType !== "touch" && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) drag = rmh ? this._rmDragStart(rmh, ev) : this._pv?.multi ? this._mdStart(el, ev) : this._dragStart(el, ev);
        if (drag) drag.rm ? this._rmDragMove(drag, ev) : drag.md ? this._mdMove(drag, ev) : this._dragMove(drag, ev);
      };
      const up = (ev) => {
        end();
        const dx = ev.clientX - x0, dy = ev.clientY - y0, ok = ev.type === "pointerup";
        if (drag) return drag.rm ? this._rmDragEnd(drag, ok) : drag.md ? this._mdEnd(drag, ok) : this._dragEnd(drag, ok);
        if (!ok) return;
        if (this._model() !== "p4" && Math.abs(dx) > 40 && Math.abs(dx) > 2 * Math.abs(dy)) return this._goFloor(dx < 0 ? 1 : -1);   // vuốt ngang đổi tầng (P4: đổi tầng ở thanh bên, vuốt ngang = đổi trang phòng)
        if (Math.hypot(dx, dy) >= 6) return;
        if (el) this._pick(+el.dataset.ri, +el.dataset.di, true);
        else if (rmh) { const r = this._floor?.rooms[+rmh.dataset.ri]; if (r) { this._select(null, r, false); this._revealInsp(); } }
        else if (hd) { const r = this._floor?.rooms[+hd.dataset.ri]; if (r) { this._select(null, r, false); this._revealInsp(); } }
        else if (slot) this._openAddAt(+slot.dataset.ri, +slot.dataset.r, +slot.dataset.c);   // bấm ô trống trong thẻ phòng = mở hộp thoại thêm thiết bị vào đúng ô đó
        else if (s.sel || s.selRoom) this._select(null, null, false);                    // bấm nền trống = chọn lại cả tầng
      };
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    });
    this._dots(); this._p4dots();
  }

  /* Thẻ phòng (chế độ nhiều phòng): tiêu đề [tên] [x/y đèn] [nút tắt/bật đèn] + tay nắm đổi cỡ ở góc dưới phải; các ô thiết bị và thiết bị vẽ riêng bên trên */
  _rmHtml(it, sims, room, loc) {
    const lights = rmLights(sims), on = lights.filter((sm) => isOn(sm.st ? String(sm.st.state) : "")).length, sel = !!loc && loc.di < 0 && loc.ri === it.ri;
    const hasDev = !!loc && loc.di >= 0 && loc.ri === it.ri, pill = it.w >= 260;
    return `<div class="rmh4${sel ? " sel" : ""}" data-ri="${it.ri}" title="Kéo để dời cả phòng" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${RM.HDR}px">
      <div class="rtx"><b>${esc(room.name)}</b>${it.over ? `<span><u>${it.over} thiết bị chưa vừa</u></span>` : ""}</div>
      ${lights.length ? `${pill ? `<i class="rpl${on ? " on" : ""}">${on}/${lights.length} đèn</i>` : ""}<i class="rbt${on ? " on" : ""}"><ha-icon icon="mdi:power" style="--mdc-icon-size:24px"></ha-icon></i>` : ""}</div>`
      + (hasDev ? "" : `<div class="rgrip" data-ri="${it.ri}" title="Kéo để đổi cỡ thẻ phòng (${it.c}x${it.k})" style="left:${it.x + it.w - 30}px;top:${it.y + it.h - 30}px"><svg width="30" height="30" viewBox="0 0 30 30"><path d="M26 10 L10 26 M26 18 L18 26" stroke="#93A1AE" stroke-width="2.5" stroke-linecap="round" fill="none"/></svg></div>`);
  }

  _edgeScroll(dr, ev, again) {      // kéo sát mép trái / phải khung xem thì tự cuộn ngang
    const k = this._k || 1, tv = this.shadowRoot.querySelector("#tv"), tr = tv.getBoundingClientRect();
    const vy = ev.clientX < tr.left + 26 * k ? -1 : ev.clientX > tr.right - 26 * k ? 1 : 0;
    if (vy !== dr.vy) { dr.vy = vy; clearInterval(dr.st); dr.st = 0; if (vy) dr.st = setInterval(() => { tv.scrollLeft += dr.vy * 16; again(dr, dr.last, true); }, 30); }
  }
  _showIns(left, top, w, h, ok) {
    const ins = this.shadowRoot.querySelector("#ins"); if (!ins) return;
    ins.className = "ins cell" + (ok ? "" : " bad");
    Object.assign(ins.style, { left: left + "px", top: top + "px", width: w + "px", height: h + "px" }); ins.hidden = false;
  }
  _mEnd(dr) {
    clearInterval(dr.st); dr.g.remove();
    const root = this.shadowRoot;
    root.querySelectorAll(".dragging").forEach((e) => e.classList.remove("dragging"));
    root.querySelector("#ins")?.setAttribute("hidden", "");
    root.querySelector("#tv")?.classList.remove("free");
    this._drag = false;
    const pgEl = root.querySelector("#pg");
    if (pgEl) { pgEl.querySelectorAll(".gc").forEach((e) => e.remove()); if (this._pv?.col?.hpages) pgEl.style.width = this._pv.col.hpages * P4.INNER + "px"; }
  }

  /* Kéo thẻ phòng: bóng mờ gồm tiêu đề + mọi thiết bị của phòng; vị trí tự do theo bước 8px cả hai chiều; ô xanh/đỏ báo chỗ thả (đè phòng khác = đỏ) */
  _rmDragStart(hd, ev) {
    const root = this.shadowRoot, ri = +hd.dataset.ri, pv = this._pv, item = pv.col.rooms.find((r) => r.ri === ri);
    if (!item) return null;
    const pg = root.querySelector("#pg"), g = document.createElement("div"), els = [...pg.querySelectorAll(".rmh4,.dv,.rslot")].filter((e) => !e.classList.contains("rslot") && !e.dataset.free && !e.dataset.ov && +e.dataset.ri === ri);
    g.className = "ghost rmghost"; g.style.cssText = `left:0;top:0;width:${item.w}px;height:${item.h}px`;
    els.forEach((e) => { const c = e.cloneNode(true); c.classList.remove("sel"); c.style.left = e.offsetLeft - item.x + "px"; c.style.top = e.offsetTop - item.y + "px"; g.appendChild(c); e.classList.add("dragging"); });
    root.appendChild(g);
    this._drag = true;
    const r = hd.getBoundingClientRect();
    this._p4Guides(true);
    return { rm: true, g, ri, item, ox: ev.clientX - r.left, oy: ev.clientY - r.top, vy: 0, st: 0, last: ev, t: null };
  }
  _rmTarget(dr, ev) {
    const pv = this._pv, pg = this.shadowRoot.querySelector("#pg"), k = this._k || 1, it = dr.item;
    if (!pv || !pg) return null;
    const rc = pg.getBoundingClientRect(), px = (ev.clientX - dr.ox - rc.left) / k, py = (ev.clientY - dr.oy - rc.top) / k;
    const pgI = Math.max(0, Math.min(pv.col.hpages, Math.floor((px + it.w / 2) / P4.INNER)));
    const x8 = Math.max(0, Math.min(Math.floor((P4.INNER - it.w) / RM.Y), Math.round((px - pgI * P4.INNER) / RM.Y)));
    const y8 = Math.max(0, Math.min(Math.floor((P4.PAGES_H - it.h) / RM.Y), Math.round(py / RM.Y)));
    const ok = rmOk({ w: it.w, h: it.h, x: x8 * RM.Y, y: y8 * RM.Y }, [...pv.col.rooms.filter((r) => r.ri !== it.ri), ...pv.col.frees].filter((r) => r.page === pgI).map((r) => ({ w: r.w, h: r.h, x: r.xp, y: r.y })));
    return { page: pgI, x8, y8, ok, w: it.w, h: it.h };
  }
  _rmDragMove(dr, ev, fromTimer) {
    const k = this._k || 1;
    dr.last = ev;
    dr.g.style.transform = `translate(${ev.clientX - dr.ox}px,${ev.clientY - dr.oy}px) scale(${k})`;
    if (!fromTimer) this._edgeScroll(dr, ev, (d, e, t) => this._rmDragMove(d, e, t));
    const t = dr.t = this._rmTarget(dr, ev);
    if (t) this._showIns(t.page * P4.INNER + t.x8 * RM.Y, t.y8 * RM.Y, t.w, t.h, t.ok);
  }
  _rmDragEnd(dr, commit) {
    this._mEnd(dr);
    const t = dr.t, f = this._pv?.f;
    if (!commit || !t || !t.ok || !f) return;
    this._freezeCards();     // cố định vị trí mọi phòng để các phòng khác không bị xô lệch
    f.rooms[dr.ri].rp = [t.page, t.x8, t.y8];
    this.s.selRoom = f.rooms[dr.ri]; this.s.sel = null; this._touch();
  }

  /* Kéo thẻ thiết bị trong chế độ nhiều phòng: thả vào ô trống của bất kỳ thẻ phòng nào (đổi chỗ nếu trúng thẻ cùng cỡ trong cùng phòng) */
  _mdStart(el, ev) {
    const r = el.getBoundingClientRect(), g = el.cloneNode(true);
    g.classList.add("ghost"); g.classList.remove("sel", "dragging");
    g.style.left = "0"; g.style.top = "0"; g.style.width = el.offsetWidth + "px"; g.style.height = el.offsetHeight + "px";
    this.shadowRoot.appendChild(g);
    el.classList.add("dragging");
    this._drag = true;
    this._p4Guides(true);
    return { md: true, g, ri: +el.dataset.ri, di: +el.dataset.di, ox: ev.clientX - r.left, oy: ev.clientY - r.top, vy: 0, st: 0, last: ev, t: null };
  }
  _mdTarget(dr, ev) {
    const pv = this._pv, pg = this.shadowRoot.querySelector("#pg"), k = this._k || 1;
    if (!pv || !pg) return null;
    const rc = pg.getBoundingClientRect(), px = (ev.clientX - rc.left) / k, py = (ev.clientY - rc.top) / k;
    const gx = (ev.clientX - dr.ox - rc.left) / k, gy = (ev.clientY - dr.oy - rc.top) / k, sm = pv.sims[dr.ri][dr.di];
    const room = pv.col.rooms.find((r) => px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
    if (!room) return sm.type === "clock" ? this._mdFreeTarget(dr, pv, sm, gx, gy) : null;      // ngoài mọi thẻ phòng: đồng hồ thành thẻ tự do, thiết bị khác không thả được
    const [w, h] = p4Fit(sm, room.c, room.k), bx = room.x, by = room.y + RM.HDR + RM.HG;
    const fits = w <= room.c && h <= room.k;
    const cc = Math.max(0, Math.min(room.c - w, Math.round((gx - bx) / (P4.CW + P4.GAP)))), rr = Math.max(0, Math.min(room.k - h, Math.round((gy - by) / (P4.RH + P4.GAP))));
    const hits = room.dp.filter((q) => !(room.ri === dr.ri && q.di === dr.di) && q.c < cc + w && cc < q.c + q.w && q.r < rr + h && rr < q.r + q.h);
    let swap = -1, ok = fits && hits.length === 0;
    if (fits && hits.length === 1 && room.ri === dr.ri && hits[0].w === w && hits[0].h === h) { swap = hits[0].di; ok = true; }
    return { ri: room.ri, room, r: rr, c: cc, w, h, ok, swap, x: bx + cc * (P4.CW + P4.GAP), y: by + rr * (P4.RH + P4.GAP) };
  }
  _mdMove(dr, ev, fromTimer) {
    const k = this._k || 1;
    dr.last = ev;
    dr.g.style.transform = `translate(${ev.clientX - dr.ox}px,${ev.clientY - dr.oy}px) scale(${k})`;
    if (!fromTimer) this._edgeScroll(dr, ev, (d, e, t) => this._mdMove(d, e, t));
    const t = dr.t = this._mdTarget(dr, ev), ins = this.shadowRoot.querySelector("#ins");
    if (t) this._showIns(t.x, t.y, t.free ? t.w : t.w * P4.CW + (t.w - 1) * P4.GAP, t.free ? t.h : t.h * P4.RH + (t.h - 1) * P4.GAP, t.ok); else if (ins) ins.hidden = true;
  }
  _mdEnd(dr, commit) {
    this._mEnd(dr);
    const t = dr.t, pv = this._pv, f = pv?.f;
    if (!commit || !t || !t.ok || !f) return;
    const freeze = (ri) => { const room = pv.col.rooms.find((r) => r.ri === ri); if (room) room.dp.forEach((q) => { f.rooms[ri].devices[q.di].mp = [q.r, q.c]; }); };
    if (t.free) {                                              // thả ra ngoài thẻ phòng: thành đồng hồ tự do tại vị trí mới
      freeze(dr.ri); this._freezeCards();
      const dv = f.rooms[dr.ri].devices[dr.di]; dv.fr = [t.page, t.x8, t.y8]; delete dv.mp;
      this.s.sel = dv; this.s.selRoom = null; this._touch(); return;
    }
    freeze(t.ri); if (dr.ri !== t.ri) freeze(dr.ri);
    const src = f.rooms[dr.ri], dst = f.rooms[t.ri], dev = src.devices[dr.di], old = dev.mp ? dev.mp.slice() : null;
    if (t.swap >= 0) { const o = dst.devices[t.swap]; if (old) o.mp = old; else delete o.mp; }
    dev.mp = [t.r, t.c]; delete dev.fr;                          // thả vào ô của thẻ phòng: không còn là thẻ tự do
    if (dst !== src) { src.devices.splice(dr.di, 1); dst.devices.push(dev); }
    this.s.sel = dev; this.s.selRoom = null; this._touch();
  }

  /* Cố định vị trí mọi thẻ phòng (rp) và đồng hồ tự do (fr) đang hiển thị để thay đổi một thẻ không làm các thẻ khác bị xô lệch */
  _freezeCards() {
    const f = this._pv?.f, c = this._pv?.col; if (!f || !c || !c.frees) return;
    c.rooms.forEach((r) => { f.rooms[r.ri].rp = [r.page, r.x8, r.y8]; });
    c.frees.forEach((r) => { f.rooms[r.ri].devices[r.di].fr = [r.page, r.x8, r.y8]; });
  }

  /* Đồng hồ kéo ra ngoài mọi thẻ phòng = thẻ tự do: vị trí tự do theo bước 8px, ô xanh/đỏ báo chỗ thả (đè thẻ khác = đỏ) */
  _mdFreeTarget(dr, pv, sm, gx, gy) {
    const z = ckSize(sm.d), w = rmW(z[0]), h = rmFH(z[1]);
    const pgI = ckClamp(Math.floor((gx + w / 2) / P4.INNER), 0, pv.col.hpages);
    const x8 = ckClamp(Math.round((gx - pgI * P4.INNER) / RM.Y), 0, Math.floor((P4.INNER - w) / RM.Y)), y8 = ckClamp(Math.round(gy / RM.Y), 0, Math.floor((P4.PAGES_H - h) / RM.Y));
    const others = [...pv.col.rooms, ...pv.col.frees.filter((r) => !(r.ri === dr.ri && r.di === dr.di))].filter((r) => r.page === pgI).map((r) => ({ w: r.w, h: r.h, x: r.xp, y: r.y }));
    return { free: true, page: pgI, x8, y8, w, h, x: pgI * P4.INNER + x8 * RM.Y, y: y8 * RM.Y, ok: rmOk({ w, h, x: x8 * RM.Y, y: y8 * RM.Y }, others) };
  }

  /* Bấm ô trống của thẻ phòng: mở hộp thoại thêm thiết bị, thiết bị đầu tiên thêm vào sẽ nằm đúng ô đó */
  _openAddAt(ri, r, c) {
    const s = this.s, room = this._floor?.rooms[ri]; if (!room) return;
    s.addTo = room; s.addQ = ""; s.addAll = false; s.addCell = [r, c]; this._render();
  }
  _placeAt(room, dev) {
    const s = this.s, cell = s.addCell; s.addCell = null;
    if (!cell || !this._pv?.multi || this._pv.f !== this._floor) return;
    const it = this._pv.col.rooms.find((r) => this._floor.rooms[r.ri] === room);
    if (!it || cell[0] >= it.k || cell[1] >= it.c) return;
    if (it.dp.some((p) => p.r <= cell[0] && cell[0] < p.r + p.h && p.c <= cell[1] && cell[1] < p.c + p.w)) return;     // ô đã có thiết bị: tự xếp
    it.dp.forEach((p) => { room.devices[p.di].mp = [p.r, p.c]; });   // cố định các thiết bị cũ để thiết bị mới vào đúng ô mà không xô lệch
    dev.mp = [cell[0], cell[1]];
  }

  /* Khay "chưa vừa": thiết bị không nằm vừa trong thẻ phòng vẫn hiện ở đây (chỉ trên trình soạn) để chọn, kéo vào ô trống / phòng khác, đổi cỡ hoặc xoá */
  _ovHtml(it, sims, loc) {
    const chips = it.list.map((di, n) => {
      const sm = sims[it.ri][di], sel = !!loc && loc.ri === it.ri && loc.di === di, d = p4Dim(sm), tag = sm.full ? "2x2" : d[0] + "x" + d[1];
      return `<div class="dv ovc${sel ? " sel" : ""}" data-ri="${it.ri}" data-di="${di}" data-ov="1" title="Chưa vừa trong thẻ phòng - bấm để sửa, kéo vào ô trống hoặc phòng khác" style="left:${it.x + (n % it.per) * (OVW + 6)}px;top:${it.y + 22 + Math.floor(n / it.per) * (OVH + 6)}px;width:${OVW}px;height:${OVH}px"><ha-icon icon="${esc(sm.icon)}" style="--mdc-icon-size:18px"></ha-icon><span>${esc(sm.name)}</span><i>${tag}</i></div>`;
    }).join("");
    return `<div class="ovt" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px">⚠ ${it.list.length} thiết bị chưa vừa · bấm để sửa / kéo vào ô trống</div>${chips}`;
  }

  /* Đổi cỡ đồng hồ trong chế độ nhiều phòng (kéo góc dưới phải): đồng hồ tự do chỉ lớn đến khi chạm thẻ khác / mép trang; đồng hồ trong thẻ phòng chỉ lớn trong các ô trống của phòng */
  _ckResizeM(grip) {
    const ri = +grip.dataset.ri, di = +grip.dataset.di, f = this._floor, pv = this._pv, room = f?.rooms[ri], dev = room?.devices[di];
    if (!dev || !pv?.col?.frees) return;
    let test;
    if (Array.isArray(dev.fr)) {
      this._freezeCards();
      const me = pv.col.frees.find((r) => r.ri === ri && r.di === di); if (!me) return;
      const oth = [...pv.col.rooms, ...pv.col.frees.filter((r) => r !== me)].filter((r) => r.page === me.page).map((r) => ({ w: r.w, h: r.h, x: r.xp, y: r.y }));
      test = (cols, rows) => rmOk({ w: rmW(cols), h: rmFH(rows), x: me.xp, y: me.y }, oth);
    } else {
      const it = pv.col.rooms.find((r) => r.ri === ri), mine = it?.dp.find((p) => p.di === di); if (!mine) return;
      it.dp.forEach((p) => { room.devices[p.di].mp = [p.r, p.c]; });
      test = (cols, rows) => mine.c + cols <= it.c && mine.r + rows <= it.k && !it.dp.some((q) => q.di !== di && q.c < mine.c + cols && mine.c < q.c + q.w && q.r < mine.r + rows && mine.r < q.r + q.h);
    }
    const org = grip.closest(".dv").getBoundingClientRect();
    this._ckBusy = true;
    const mv = (ev) => {
      const k = this._k || 1, x = (ev.clientX - org.left) / k, y = (ev.clientY - org.top) / k;
      const cols = ckClamp(Math.round((x + P4.GAP) / (P4.CW + P4.GAP)), 1, P4.COLS), rows = ckClamp(Math.round((y + P4.GAP) / (P4.RH + P4.GAP)), 1, P4.ROWS);
      const cur = ckSize(dev);
      if ((cols === cur[0] && rows === cur[1]) || !test(cols, rows)) return;
      dev.cz = [cols, rows];
      this._dirty(); this._renderPreview(); this._renderInsp();
    };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); this._ckBusy = false; this._touch(); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }

  /* Đổi cỡ thẻ phòng bằng cách kéo góc dưới phải: chỉ nhận cỡ mới khi mọi thiết bị vẫn nằm trong thẻ và không đè phòng khác (không nhập số cột / hàng) */
  _rmResize(grip) {
    const ri = +grip.dataset.ri, f = this._floor, pv = this._pv, room = f?.rooms[ri], item = pv?.col.rooms.find((r) => r.ri === ri);
    if (!room || !item) return;
    const hd = this.shadowRoot.querySelector(`.rmh4[data-ri="${ri}"]`), org = hd.getBoundingClientRect(), sims = pv.sims[ri];
    const others = [...pv.col.rooms.filter((r) => r.ri !== ri), ...pv.col.frees].filter((r) => r.page === item.page).map((r) => ({ w: r.w, h: r.h, x: r.xp, y: r.y }));
    const maxC = Math.floor((P4.INNER - item.xp + P4.GAP) / (P4.CW + P4.GAP));
    let cur = [item.c, item.k], frozen = false;
    this._ckBusy = true;
    const mv = (ev) => {
      const k = this._k || 1, x = (ev.clientX - org.left) / k, y = (ev.clientY - org.top) / k;
      const c = Math.max(RM.CMIN, Math.min(P4.COLS, maxC, Math.round((x + P4.GAP) / (P4.CW + P4.GAP))));
      const kk = Math.max(1, Math.min(RM.KMAX, Math.round((y - RM.HDR - RM.HG + P4.GAP) / (P4.RH + P4.GAP))));
      if (c === cur[0] && kk === cur[1]) return;
      if (!rmFit(sims, c, kk) || !rmOk({ w: rmW(c), h: rmH(kk), x: item.xp, y: item.y }, others)) return;
      if (!frozen) { this._freezeCards(); frozen = true; }
      cur = [c, kk]; room.rc = [c, kk];
      this._dirty(); this._renderPreview(); this._renderInsp();
    };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); this._ckBusy = false; if (frozen) this._touch(); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }

  /* Đổi cỡ thẻ Đồng hồ bằng cách kéo góc dưới phải: cố định vị trí các thẻ trong phòng (gp), chỉ nhận cỡ mới khi mọi thẻ vẫn nằm đúng ô của mình */
  _ckResize(grip) {
    if (this._pv?.multi) return this._ckResizeM(grip);
    const s = this.s, ri = +grip.dataset.ri, di = +grip.dataset.di, f = this._floor, pv = this._pv;
    const room = f?.rooms[ri], dev = room?.devices[di];
    if (!dev || !pv?.sims?.[ri]) return;
    const sims = pv.sims[ri], pack0 = p4Pack(sims, P4.ROWS);
    pack0.forEach((pg, k) => pg.forEach((q) => { room.devices[q.di].gp = [k, q.r, q.c]; }));
    const org = grip.closest(".dv").getBoundingClientRect(), [c0, r0] = [dev.gp[2], dev.gp[1]];
    this._ckBusy = true;
    const mv = (ev) => {
      const k = this._k || 1, x = (ev.clientX - org.left) / k, y = (ev.clientY - org.top) / k;
      const cols = ckClamp(Math.round((x + P4.GAP) / (P4.CW + P4.GAP)), 1, P4.COLS - c0), rows = ckClamp(Math.round((y + P4.GAP) / (P4.RH + P4.GAP)), 1, P4.ROWS - r0);
      const cur = ckSize(dev);
      if (cols === cur[0] && rows === cur[1]) return;
      const old = dev.cz; dev.cz = [cols, rows];
      const pk = p4Pack(sims, P4.ROWS);
      const ok = pk.length === pack0.length && pk.every((pg, kk) => pg.every((q) => { const g = room.devices[q.di].gp; return g[0] === kk && g[1] === q.r && g[2] === q.c; }))
        && pk.reduce((n, pg) => n + pg.length, 0) === room.devices.length;
      if (!ok) { dev.cz = old; return; }
      this._dirty(); this._renderPreview(); this._renderInsp();
    };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); this._ckBusy = false; this._touch(); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }

  /* Dải chấm phân trang của tab phòng (P4): chấm dài = trang đang xem */
  _p4dots() {
    const tv = this.shadowRoot.querySelector("#tv"), dt = this.shadowRoot.querySelector("#p4dots");
    if (!tv || !dt) return;
    const n = +dt.dataset.n, idx = Math.max(0, Math.min(n - 1, Math.round(tv.scrollLeft / P4.INNER)));
    if (dt.dataset.k === String(idx)) return;
    dt.dataset.k = String(idx);
    dt.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i === idx ? "on" : ""}"></i>`).join("");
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
    const dr = { g, ri: +el.dataset.ri, di: +el.dataset.di, ox: ev.clientX - r.left, oy: ev.clientY - r.top, tgt: null, vy: 0, st: 0, last: ev, p4: null, dw: 0, dt: -1 };
    if (this._model() === "p4") this._p4Guides();
    return dr;
  }

  /* P4: khi kéo thẻ, hiện lưới ô 6x4 của từng trang (kèm 1 trang trống phía sau để kéo sang trang mới) */
  _p4Guides(noCells) {
    const pg = this.shadowRoot.querySelector("#pg"), n = (this._pv?.col?.hpages || 1) + 1;
    if (!pg) return;
    pg.querySelectorAll(".gc").forEach((e) => e.remove());
    pg.style.width = n * P4.INNER + "px";
    if (noCells) { this.shadowRoot.querySelector("#tv")?.classList.add("free"); return; }   // chế độ nhiều phòng: không vẽ lưới 6x4, chỉ thêm 1 trang trống để kéo sang
    let h = "";
    for (let k = 0; k < n; k++) for (let r = 0; r < P4.ROWS; r++) for (let c = 0; c < P4.COLS; c++)
      h += `<i class="gc" style="left:${k * P4.INNER + c * (P4.CW + P4.GAP)}px;top:${r * (P4.RH + P4.GAP)}px;width:${P4.CW}px;height:${P4.RH}px"></i>`;
    pg.insertAdjacentHTML("afterbegin", h);
    this.shadowRoot.querySelector("#tv")?.classList.add("free");
  }

  /* P4: ô lưới dưới thẻ đang kéo -> {ri, k, r, c, w, h, ok, swap} (swap = chỉ số thẻ cùng cỡ sẽ đổi chỗ) */
  _p4Target(dr, ev) {
    const pv = this._pv, pg = this.shadowRoot.querySelector("#pg"), k = this._k || 1;
    if (!pv || !pg || pv.cur < 0) return null;
    const ri = pv.cur, sm = pv.sims[dr.ri]?.[dr.di];
    if (!sm) return null;
    const [w, h] = p4Dim(sm), rc = pg.getBoundingClientRect();
    const px = (ev.clientX - dr.ox - rc.left) / k + P4.CW / 2, py = (ev.clientY - dr.oy - rc.top) / k + P4.RH / 2;
    const pack = p4Pack(pv.sims[ri], P4.ROWS), np = pack.length;
    const pgI = Math.max(0, Math.min(np, Math.floor(px / P4.INNER)));
    const c = Math.max(0, Math.min(P4.COLS - w, Math.floor((px - pgI * P4.INNER) / (P4.CW + P4.GAP))));
    const r = Math.max(0, Math.min(P4.ROWS - h, Math.floor(py / (P4.RH + P4.GAP))));
    const hit = ((pack[pgI] || []).filter((q) => !(ri === dr.ri && q.di === dr.di) && q.c < c + w && q.c + q.w > c && q.r < r + h && q.r + q.h > r));
    let ok = !hit.length, swap = -1;
    if (hit.length === 1 && ri === dr.ri && hit[0].w === w && hit[0].h === h && hit[0].c === c && hit[0].r === r) { ok = true; swap = hit[0].di; }
    return { ri, k: pgI, r, c, w, h, ok, swap };
  }

  _p4Move(dr, ev) {
    const root = this.shadowRoot, ins = root.querySelector("#ins"), f = this._pv?.f;
    /* rê thẻ lên một tab phòng và giữ ~0.5s: chuyển sang phòng đó để thả thẻ vào */
    const tabEl = root.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".p4t");
    const ti = tabEl ? +tabEl.dataset.p4t : -1;
    if (ti !== dr.dt) {
      clearTimeout(dr.dw); dr.dt = ti;
      if (ti >= 0 && f && f.rooms[this._pv.roomIdx[ti]] && this._pv.roomIdx[ti] !== this._pv.cur)
        dr.dw = setTimeout(() => {
          this.s.p4tab[f.id] = ti; this.s.pvX = 0;
          this._drag = false; this._renderPreview(); this._drag = true;
          this.shadowRoot.querySelectorAll(".dv").forEach((e) => { if (+e.dataset.ri === dr.ri && +e.dataset.di === dr.di) e.classList.add("dragging"); });
          this._p4Guides(); this._dragMove(dr, dr.last, true);
        }, 500);
    }
    const t = dr.p4 = this._p4Target(dr, ev);
    if (!t || !ins) { if (ins) ins.hidden = true; return; }
    ins.className = "ins cell" + (t.ok ? "" : " bad") + (t.swap >= 0 ? " swap" : "");
    Object.assign(ins.style, { left: t.k * P4.INNER + t.c * (P4.CW + P4.GAP) + "px", top: t.r * (P4.RH + P4.GAP) + "px",
      width: t.w * P4.CW + (t.w - 1) * P4.GAP + "px", height: t.h * P4.RH + (t.h - 1) * P4.GAP + "px" });
    ins.hidden = false;
  }

  /* Thả thẻ P4: cố định (gp) vị trí hiện tại của mọi thẻ trong phòng để các thẻ khác không bị xô lệch, rồi đặt thẻ vào ô mới / đổi chỗ */
  _p4Drop(dr) {
    const t = dr.p4, pv = this._pv, f = pv?.f;
    if (!t || !t.ok || !f) return;
    const freeze = (ri) => p4Pack(pv.sims[ri], P4.ROWS).forEach((pg, k) => pg.forEach((q) => { f.rooms[ri].devices[q.di].gp = [k, q.r, q.c]; }));
    freeze(t.ri); if (dr.ri !== t.ri) freeze(dr.ri);
    const src = f.rooms[dr.ri], dst = f.rooms[t.ri], dev = src.devices[dr.di], old = dev.gp ? dev.gp.slice() : null;
    if (t.swap >= 0) { const o = dst.devices[t.swap]; if (old) o.gp = old; else delete o.gp; }
    dev.gp = [t.k, t.r, t.c];
    if (dst !== src) { src.devices.splice(dr.di, 1); dst.devices.push(dev); }
    this.s.sel = dev; this.s.selRoom = null; this._touch();
  }

  _dragMove(dr, ev, fromTimer) {
    const root = this.shadowRoot, k = this._k || 1, ins = root.querySelector("#ins"), tv = root.querySelector("#tv");
    dr.last = ev;
    dr.g.style.transform = `translate(${ev.clientX - dr.ox}px,${ev.clientY - dr.oy}px) scale(${k})`;
    /* kéo sát mép trên / dưới màn hình -> tự cuộn cột */
    if (!fromTimer) {
      const hx = tv.classList.contains("hx"), tr = tv.getBoundingClientRect();
      const vy = hx ? (ev.clientX < tr.left + 26 * k ? -1 : ev.clientX > tr.right - 26 * k ? 1 : 0)
        : (ev.clientY < tr.top + 26 * k ? -1 : ev.clientY > tr.bottom - 26 * k ? 1 : 0);   // hx: tab phòng chia trang ngang -> tự cuộn ngang ở mép trái / phải
      if (vy !== dr.vy) {
        dr.vy = vy; clearInterval(dr.st); dr.st = 0;
        if (vy) dr.st = setInterval(() => { if (hx) tv.scrollLeft += dr.vy * 16; else tv.scrollTop += dr.vy * 10; this._dragMove(dr, dr.last, true); }, 30);
      }
    }
    dr.tgt = null;
    if (this._model() === "p4") return this._p4Move(dr, ev);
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
    clearTimeout(dr.dw);
    const pgEl = this.shadowRoot.querySelector("#pg");
    if (pgEl) { pgEl.querySelectorAll(".gc").forEach((e) => e.remove()); if (this._pv?.col?.hpages) pgEl.style.width = this._pv.col.hpages * P4.INNER + "px"; }
    if (this._model() === "p4") { if (commit) this._p4Drop(dr); return; }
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
      const eid = dev.entity_id, dm = eid.split(".")[0], virtual = dm === "solar" || dm === "energy" || dm === "clock";
      let opts = "";
      const p4 = this._model() === "p4", SZ = p4 ? P4_SIZES : CARD_SIZES, multiF = p4 && f.mode === "multi";
      const rmIt = multiF && this._pv?.f === f ? this._pv.col.rooms.find((r) => r.ri === loc.ri) : null, ovr = !!rmIt && rmIt.ovList.includes(loc.di);   // thiết bị đang nằm trong khay "chưa vừa"   // P4: "Toàn màn hình" hiện thành thẻ mini 2x2 ngay trong lưới
      if (p4 && (dm === "light" || dm === "fan" || dm === "media_player")) opts += fld("Kích thước thẻ", sel("miniSize", [[0, "Thẻ 1x1"], [1, "Thẻ 2x2"]], dev.mini ? 1 : 0));
      if (dm === "clock") { const [cc, rr] = ckSize(dev); const rng = (n) => Array.from({ length: n }, (_, i) => [i + 1, String(i + 1)]);
        opts += fld("Số cột", sel("ckCols", rng(6), cc)) + fld("Số hàng", sel("ckRows", rng(4), rr))
          + (multiF ? `<button class="wide sp-dash" data-act="ckFree">${ic(Array.isArray(dev.fr) ? "view-grid-plus-outline" : "arrow-expand-all")}<span>${Array.isArray(dev.fr) ? "Đưa vào ô của thẻ phòng" : "Chuyển thành thẻ tự do (ngoài thẻ phòng)"}</span></button>
            <p class="ihint">${Array.isArray(dev.fr) ? "<b>Thẻ tự do</b>: nằm ngoài thẻ phòng, kéo thẻ để đặt vị trí bất kỳ (bước 8px) hoặc thả vào ô trống của một thẻ phòng." : "Đồng hồ nằm <b>trong thẻ phòng</b>: kéo ra vùng trống ngoài thẻ phòng để thành thẻ tự do."} Cỡ ${cc}x${rr} ô, kéo góc dưới phải của thẻ để đổi nhanh.</p>`
            : `<p class="ihint">Cỡ ${cc}x${rr} ô. Bố cục giờ / lịch tự đổi theo cỡ; kéo góc dưới phải của thẻ trên màn hình để đổi nhanh, kéo cả thẻ để đặt vào ô bất kỳ.</p>`); }
      if (dm === "cover") opts += fld("Kiểu hiển thị", sel("coverStyle", COVER_STYLES, dev.cover_style || this._defaultCover(eid)))
        + fld("Kích thước thẻ", sel("coverSize", SZ, dev.cover_size || "full"));
      if (dm === "climate") opts += fld("Kích thước thẻ", sel("climateStyle", SZ, dev.climate_style || "full"));
      if (dm === "weather") opts += fld("Kích thước thẻ", sel("weatherStyle", p4 ? SZ : WEATHER_STYLES, dev.weather_style || "compact"));
      if (dm === "solar") opts += fld("Kích thước thẻ", sel("solarStyle", p4 ? SZ : SOLAR_STYLES, dev.solar_style || "compact"))
        + fld("Cảm biến Inverter", `<button class="cfg" data-act="solarCfg">${ic("cog-outline")}<span>Chọn cảm biến (${Object.values(dev.sensors || {}).filter(Boolean).length}/${SOLAR_TOTAL})</span></button>`);
      if (dm === "energy") opts += fld("Kích thước thẻ", sel("energyStyle", p4 ? SZ : ENERGY_STYLES, dev.energy_style || "compact"))
        + fld("Cảm biến điện năng", `<button class="cfg" data-act="energyCfg">${ic("cog-outline")}<span>${dev.energy_sensor ? "✔ " + esc(this._stateName(dev.energy_sensor)) : "Chưa chọn"}</span></button>`);
      if (SENSOR_DOMAINS.includes(dm)) opts += fld(p4 ? "Kích thước thẻ" : "Độ rộng thẻ", sel("width", p4 ? P4_WIDTHS : CARD_WIDTHS, p4 ? ((dev.width || 1) >= 2 ? 2 : 1) : dev.width || 1));
      return `${crumb}
        <div class="itag">Thiết bị</div>
        <div class="ih"><button class="iconbtn" data-act="pickIcon" title="Chọn icon">${this._iconCell(dev.icon || "mdi:help-circle-outline")}</button>
          <input data-f="devName" value="${esc(dev.name)}" maxlength="24" placeholder="${esc(dm === "clock" ? "Đồng hồ" : dm === "solar" ? "Hệ thống NLMT" : dm === "energy" ? "Biểu đồ ĐNTT" : this._stateName(eid))}"></div>
        <div class="eid" title="${esc(eid)}">${virtual ? "Thiết bị ảo (không có thực thể HA)" : esc(eid)}</div>
        ${ovr ? `<p class="ihint warn">⚠ Thiết bị này <b>chưa vừa</b> trong thẻ phòng nên chưa hiện trên màn hình thật. Kéo nó (chip đỏ dưới thẻ phòng) vào một ô trống hoặc sang phòng khác, đổi sang cỡ nhỏ hơn, hoặc xoá bớt.</p>` : ""}
        ${opts}
        ${fld("Thuộc phòng", sel("moveRoom", f.rooms.map((r, i) => [i, r.name]), loc.ri))}
        <div class="btns"><button data-act="dPrev" ${loc.di === 0 ? "disabled" : ""}>${ic("chevron-left")}<span>Trước</span></button>
          <button data-act="dNext" ${loc.di === room.devices.length - 1 ? "disabled" : ""}><span>Sau</span>${ic("chevron-right")}</button>
          <button class="del" data-act="delDev">${ic("delete-outline")}<span>Xóa</span></button></div>
        <div class="sep"></div>
        <button class="wide sp-dash" data-act="addDev">${ic("plus")}<span>Thêm thiết bị vào “${esc(room.name)}”</span></button>`;
    }
    const p4m = this._model() === "p4", multi = p4m && f.mode === "multi";
    const rOv = multi && room && this._pv?.f === f ? this._pv.col.rooms.find((r) => r.ri === loc.ri) : null;
    if (room) return `${crumb}
        <div class="itag">Phòng</div>
        <div class="ih"><input data-f="roomName" value="${esc(room.name)}" maxlength="24" placeholder="Tên phòng"></div>
        <p class="ihint">${room.devices.length ? `Phòng có <b>${room.devices.length}</b> thiết bị. Bấm một thẻ trên màn hình để sửa thiết bị đó.` : "Phòng chưa có thiết bị."}</p>
        <button class="save wide" data-act="addDev">${ic("plus")}<span>Thêm thiết bị</span></button>
        ${multi && rOv ? `<p class="ihint warn">⚠ ${rOv.ovList.length} thiết bị chưa vừa (chưa hiện trên màn hình thật). Bấm tên để chọn rồi chỉnh:</p><div class="ovl">${rOv.ovList.map((di) => `<button class="wide" data-act="pickOv" data-di="${di}">${ic("alert-outline")}<span>${esc(this._sim(room.devices[di]).name)}</span></button>`).join("")}</div>` : ""}
        ${multi ? `<button class="wide sp-dash" data-act="addFreeClock">${ic("clock-outline")}<span>Thêm đồng hồ tự do (ngoài thẻ phòng)</span></button>` : ""}
        ${multi ? `<p class="ihint">Chế độ nhiều phòng 1 màn hình: kéo <b>tên phòng</b> trên màn hình để dời cả phòng (tự do, từng 8px), kéo <b>góc dưới phải</b> thẻ phòng để đổi cỡ, kéo từng thẻ thiết bị sang ô trống khác trong phòng hoặc sang phòng khác, <b>bấm một ô trống</b> để thêm thiết bị vào đúng ô đó (không cần nhập số).</p><button class="wide sp-dash" data-act="autoRooms">${ic("view-grid-outline")}<span>Xếp lại tự động</span></button>` : ""}
        ${p4m && !multi && room.devices.some((d) => d.gp) ? `<button class="wide sp-dash" data-act="autoGrid">${ic("view-grid-outline")}<span>Xếp lại tự động</span></button>` : ""}
        <div class="btns"><button data-act="rUp" ${loc.ri === 0 ? "disabled" : ""}>${ic("arrow-up")}<span>Lên</span></button>
          <button data-act="rDown" ${loc.ri === f.rooms.length - 1 ? "disabled" : ""}>${ic("arrow-down")}<span>Xuống</span></button>
          <button class="del" data-act="delRoom">${ic("delete-outline")}<span>Xóa</span></button></div>`;
    return `${crumb}
        <div class="itag">Tầng</div>
        <div class="ih"><input data-f="floorName" value="${esc(f.name)}" maxlength="24" placeholder="Tên tầng"></div>
        ${p4m ? fld("Kiểu hiển thị tầng", sel("floorMode", [["tab", "Từng phòng · mỗi phòng 1 tab"], ["multi", "Tổng quan · nhiều phòng 1 màn hình"]], multi ? "multi" : "tab")) : ""}
        ${multi && f.rooms.length ? `<button class="wide sp-dash" data-act="addFreeClock">${ic("clock-outline")}<span>Thêm đồng hồ tự do (ngoài thẻ phòng)</span></button>` : ""}
        ${multi ? `<button class="wide sp-dash" data-act="autoRooms">${ic("view-grid-outline")}<span>Xếp lại tự động</span></button>` : ""}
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
      case "addDev": { const r = room || f?.rooms[0]; if (!r) return; s.addTo = r; s.addQ = ""; s.addAll = false; s.addCell = null; return this._render(); }
      case "toFloor": return this._select(null, null, false);
      case "toRoom": return this._select(null, room, true);
      case "delFloor": if (f && confirm(`Xóa "${f.name}" và toàn bộ phòng/thiết bị trong tầng?`)) {
        L.floors.splice(s.floor, 1); s.floor = Math.max(0, s.floor - 1); s.sel = s.selRoom = null; this._touch(); } return;
      case "fUp": if (mv(L.floors, s.floor, -1)) { s.floor--; this._touch(); } return;
      case "fDown": if (mv(L.floors, s.floor, 1)) { s.floor++; this._touch(); } return;
      case "autoRooms": f.rooms.forEach((r2) => { delete r2.rc; delete r2.rp; r2.devices.forEach((d2) => { delete d2.mp; if (Array.isArray(d2.fr)) d2.fr = []; }); }); s.pvJump = true; this._touch(); return;
      case "autoGrid": if (room) { room.devices.forEach((d) => { delete d.gp; }); s.pvJump = true; this._touch(); } return;
      case "delRoom": if (room && confirm(`Xóa phòng "${room.name}"?`)) { const keep = room.devices.filter((d) => Array.isArray(d.fr)); f.rooms.splice(loc.ri, 1); if (keep.length && f.rooms.length) f.rooms[0].devices.push(...keep);   // đồng hồ tự do không thuộc về phòng nào: chuyển sang phòng khác chứ không xoá
        s.sel = s.selRoom = null; this._touch(); } return;
      case "pickOv": { const d = room?.devices[+el?.dataset.di]; if (d) { s.sel = d; s.selRoom = null; s.pvJump = true; this._touch(); } return; }
      case "ckFree": if (dev) { if (Array.isArray(dev.fr)) delete dev.fr; else { dev.fr = []; delete dev.mp; } s.pvJump = true; this._touch(); } return;
      case "addFreeClock": { if (!f) return; const host = s.addTo || room || f.rooms[0]; if (!host) return;
        const d = { entity_id: "clock." + uid(), name: "Đồng hồ", icon: "mdi:clock-outline", cz: [1, 1], fr: [] };
        host.devices.push(d); s.sel = d; s.selRoom = null; s.addTo = null; s.addCell = null; s.pvJump = true; this._touch(); return; }
      case "rUp": if (room && mv(f.rooms, loc.ri, -1)) { s.pvJump = true; this._touch(); } return;
      case "rDown": if (room && mv(f.rooms, loc.ri, 1)) { s.pvJump = true; this._touch(); } return;
      case "dPrev": if (dev && mv(room.devices, loc.di, -1)) { s.pvJump = true; this._touch(); } return;
      case "dNext": if (dev && mv(room.devices, loc.di, 1)) { s.pvJump = true; this._touch(); } return;
      case "delDev": if (dev) { room.devices.splice(loc.di, 1); s.sel = null; s.selRoom = room; this._touch(); } return;
      case "pickIcon": if (dev) { s.picker = dev; this._render(); } return;
      case "solarCfg": if (dev) { s.solarCfg = dev; this._render(); } return;
      case "energyCfg": if (dev) { s.energyAll = false; s.energyCfg = dev; this._render(); } return;
      case "addClock": if (s.addTo) {
        const d = { entity_id: "clock." + uid(), name: "Đồng hồ", icon: "mdi:clock-outline", cz: [1, 1] };   // mặc định 1x1, người dùng tăng giảm tuỳ ý
        this._placeAt(s.addTo, d); s.addTo.devices.push(d); s.sel = d; s.selRoom = null; s.addTo = null; s.pvJump = true; this._touch(); } return;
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
    if (k === "floorMode") { if (!commit) return; f.mode = t.value === "multi" ? "multi" : "tab"; s.pvJump = true; this._touch(); return; }
    if (k === "roomName" && room) return text(room, "name", true);
    if (k === "devName" && dev) return text(dev, "name", false);
    if (!commit || !dev) return;                              // các ô chọn chỉ xử lý khi đã chọn xong
    const v = t.value;
    if (k === "width") dev.width = parseFloat(v);
    else if (k === "miniSize") dev.mini = v === "1";
    else if (k === "ckCols" || k === "ckRows") { const z = ckSize(dev); dev.cz = k === "ckCols" ? [+v, z[1]] : [z[0], +v]; }
    else if (k === "coverStyle") dev.cover_style = v;
    else if (k === "coverSize") dev.cover_size = v;
    else if (k === "climateStyle") dev.climate_style = v;
    else if (k === "weatherStyle") dev.weather_style = v;
    else if (k === "solarStyle") dev.solar_style = v;
    else if (k === "energyStyle") dev.energy_style = v;
    else if (k === "moveRoom") {
      const to = f.rooms[+v];
      if (!to || to === room) return;
      room.devices.splice(loc.di, 1); delete dev.gp; to.devices.push(dev); s.pvJump = true;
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
      <div class="shead"><b>Thêm vào “${esc(s.addTo.name)}”${s.addCell ? ` · ô hàng ${s.addCell[0] + 1}, cột ${s.addCell[1] + 1}` : ""}</b><input id="addQ" value="${esc(s.addQ)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Gõ tên thiết bị…">
        <button class="save" data-act="closeAdd">Xong</button></div>
      <div class="sbody">
        <div class="addlist">
          <button data-act="addSolar" title="Thẻ giám sát hệ thống năng lượng mặt trời (Inverter)">${ic("solar-power")}<span>Inverter (NLMT)</span></button>
          <button data-act="addEnergy" title="Biểu đồ điện năng tiêu thụ từng ngày trong tháng">${ic("meter-electric")}<span>Biểu đồ điện năng</span></button>
          ${this._model() === "p4" ? `<button data-act="addClock" title="Đồng hồ + lịch tự co giãn theo số ô (chỉ màn hình P4)">${ic("clock-outline")}<span>Đồng hồ</span></button>` : ""}
          ${this._model() === "p4" && this._floor?.mode === "multi" ? `<button data-act="addFreeClock" title="Đồng hồ nằm ngoài thẻ phòng, đặt tự do trên màn hình (mặc định 1x1)">${ic("clock-plus-outline")}<span>Đồng hồ tự do</span></button>` : ""}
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
    this._placeAt(room, dev); room.devices.push(dev); s.sel = dev; s.selRoom = null; s.pvJump = true; this._touch();     // hộp thoại giữ nguyên để thêm tiếp (chỉ thiết bị đầu tiên vào đúng ô đã bấm)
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
