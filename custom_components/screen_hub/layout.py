"""Kiểm tra / chuẩn hoá layout (Tầng -> Phòng -> Thiết bị) và dựng thông điệp gửi xuống màn hình."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import voluptuous as vol
from homeassistant.core import HomeAssistant

from .solar import RETIRED_ROLES as SOLAR_RETIRED_ROLES, ROLES as SOLAR_ROLES

from .const import (ACTION_DOMAINS, CARD_WIDTHS, CLOCK_DOMAIN, CLOCK_MAX_COLS, CLOCK_MAX_ROWS, CLIMATE_DOMAIN, CLIMATE_STYLES, COVER_DOMAIN, COVER_SIZES, COVER_STYLES, CURTAIN_CLASSES, DEFAULT_ICON, ENERGY_DOMAIN, ENERGY_STYLES,
                    ICONS_KEY, MAX_DEVICES_PER_ROOM, MAX_DEVICES_TOTAL, FAN_DOMAIN, MEDIA_DOMAIN, SOLAR_DOMAIN, SOLAR_STYLES, WEATHER_DOMAIN, WEATHER_STYLES,
                    MAX_FLOORS, MAX_NAME_LEN, MAX_ROOMS_PER_FLOOR, SUPPORTED_DOMAINS,
                    TOGGLE_DOMAINS)

_ICONS_FILE = Path(__file__).with_name("mdi_icons.json")


def load_icons() -> list[dict[str, Any]]:
    """Đọc file icon từ đĩa (I/O chặn). KHÔNG gọi trực tiếp trong event loop - dùng async_get_icons."""
    return json.loads(_ICONS_FILE.read_text(encoding="utf-8"))["icons"]


async def async_get_icons(hass: HomeAssistant) -> list[dict[str, Any]]:
    """Trả về danh sách icon đã cache trong bộ nhớ; chỉ đọc file đúng một lần (trong executor)."""
    icons = hass.data.get(ICONS_KEY)
    if icons is None:
        icons = await hass.async_add_executor_job(load_icons)
        hass.data[ICONS_KEY] = icons
    return icons


def _name(v: Any) -> str:
    s = str(v).strip()
    if not s:
        raise vol.Invalid("tên không được để trống")
    if len(s) > MAX_NAME_LEN:
        raise vol.Invalid(f"tên tối đa {MAX_NAME_LEN} ký tự")
    return s


def _entity_id(v: Any) -> str:
    s = str(v).strip().lower()
    if "." not in s or s.split(".", 1)[0] not in SUPPORTED_DOMAINS:
        raise vol.Invalid(f"entity không được hỗ trợ: {s}")
    return s


def _solar_sensors(v: Any) -> dict[str, str]:
    """Bảng role -> entity_id cảm biến của Inverter; bỏ qua ô để trống."""
    if not isinstance(v, dict):
        raise vol.Invalid("sensors phải là bảng role -> entity_id")
    out: dict[str, str] = {}
    for role, eid in v.items():
        if role in SOLAR_RETIRED_ROLES:
            continue
        if role not in SOLAR_ROLES:
            raise vol.Invalid(f"role không hợp lệ: {role}")
        eid = str(eid or "").strip().lower()
        if not eid:
            continue
        if "." not in eid or eid.split(".", 1)[0] not in ("sensor", "input_number", "number"):
            raise vol.Invalid(f"cảm biến không hợp lệ: {eid}")
        out[role] = eid
    return out


def _energy_sensor(v: Any) -> str:
    """Cảm biến điện năng cộng dồn của Biểu đồ ĐNTT; rỗng = chưa chọn."""
    s = str(v or "").strip().lower()
    if s and (not s.startswith("sensor.") or len(s) <= 7):
        raise vol.Invalid(f"cảm biến không hợp lệ: {s}")
    return s


def _free_pos(v: Any) -> list[int]:
    """Đồng hồ tự do (chế độ nhiều phòng, ngoài thẻ phòng): [] = tự xếp, [trang, x/8px, y/8px] = vị trí tự chọn."""
    if not isinstance(v, (list, tuple)) or len(v) not in (0, 3):
        raise vol.Invalid("fr phải là [] hoặc [trang, x/8px, y/8px]")
    out = [int(n) for n in v]
    if any(n < 0 or n > 255 for n in out) or (out and out[0] > 31):
        raise vol.Invalid("fr ngoài phạm vi")
    return out


DEVICE_SCHEMA = vol.Schema({
    vol.Required("entity_id"): _entity_id,
    vol.Optional("name", default=""): vol.Any("", _name),   # rỗng = dùng friendly_name của HA
    vol.Optional("icon", default=""): str,
    vol.Optional("cover_style", default=""): vol.In(("",) + COVER_STYLES),   # chỉ dùng cho cover.*
    vol.Optional("cover_size", default="full"): vol.In(COVER_SIZES),          # chỉ dùng cho cover.*: thẻ thu nhỏ / toàn màn hình
    vol.Optional("climate_style", default="full"): vol.In(CLIMATE_STYLES),    # chỉ dùng cho climate.*: thẻ thu nhỏ / toàn màn hình
    vol.Optional("weather_style", default="compact"): vol.In(WEATHER_STYLES),   # chỉ dùng cho weather.*
    vol.Optional("solar_style", default="compact"): vol.In(SOLAR_STYLES),       # chỉ dùng cho solar.* (Inverter)
    vol.Optional("energy_style", default="compact"): vol.In(ENERGY_STYLES),     # chỉ dùng cho energy.* (Biểu đồ ĐNTT)
    vol.Optional("energy_sensor", default=""): _energy_sensor,                  # chỉ dùng cho energy.*: cảm biến điện năng cộng dồn
    vol.Optional("sensors", default=dict): _solar_sensors,                      # chỉ dùng cho solar.*: role -> cảm biến
    vol.Optional("width", default=1): vol.In(CARD_WIDTHS),                  # độ rộng thẻ (chỉ dùng cho sensor)
    vol.Optional("mini", default=False): bool,
    vol.Optional("cz"): vol.All([int], vol.Length(min=2, max=2), lambda v: [max(1, min(CLOCK_MAX_COLS, v[0])), max(1, min(CLOCK_MAX_ROWS, v[1]))]),   # clock.*: cỡ thẻ [cột, hàng] trên lưới 6x4
    vol.Optional("fr"): _free_pos,   # clock.*: thẻ TỰ DO nằm ngoài thẻ phòng (P4 chế độ nhiều phòng); [] = tự xếp, [trang, x/8px, y/8px] = vị trí
    vol.Optional("mp"): vol.All([vol.All(int, vol.Range(min=0, max=15))], vol.Length(min=2, max=2)),   # P4 chế độ nhiều phòng: ô [hàng, cột] bên trong thẻ phòng
    vol.Optional("gp"): vol.All([vol.All(int, vol.Range(min=0, max=63))], vol.Length(min=3, max=3)),   # P4: vị trí thẻ tự chọn [trang, hàng, cột] trên lưới 6x4                              # light / fan / media_player: thẻ mini 2x2 (chỉ màn hình P4 hiểu)
})
def _room_sensors(v: dict) -> dict[str, str]:
    out: dict[str, str] = {}
    for k in ("t", "h", "p"):
        eid = str(v.get(k) or "").strip().lower()
        if not eid:
            continue
        if "." not in eid or eid.split(".", 1)[0] not in ("sensor", "input_number", "number"):
            raise vol.Invalid(f"cảm biến không hợp lệ: {eid}")
        out[k] = eid
    return out


ROOM_SCHEMA = vol.Schema({
    vol.Required("id"): str,
    vol.Required("name"): _name,
    vol.Optional("devices", default=list): vol.All([DEVICE_SCHEMA], vol.Length(max=MAX_DEVICES_PER_ROOM)),
    # P4 chế độ "multi": cỡ thẻ phòng [cột 2..6, hàng 1..3] và vị trí [trang, cột, y/8px]; thiếu = tự tính / tự xếp
    # P4: viên cảm biến ở tiêu đề khay phòng - 3 ô cố định (t = nhiệt độ, h = độ ẩm, p = công suất), mỗi ô một entity; rỗng = không hiện
    vol.Optional("hs", default=dict): vol.All(dict, lambda v: _room_sensors(v)),
    vol.Optional("rc"): vol.All([int], vol.Length(min=2, max=2), lambda v: [max(1, min(6, v[0])), max(1, min(3, v[1]))]),
    vol.Optional("rp"): vol.All([vol.All(int, vol.Range(min=0, max=255))], vol.Length(min=3, max=3)),   # [trang, x/8px, y/8px]
})
FLOOR_SCHEMA = vol.Schema({
    vol.Required("id"): str,
    vol.Required("name"): _name,
    vol.Optional("rooms", default=list): vol.All([ROOM_SCHEMA], vol.Length(max=MAX_ROOMS_PER_FLOOR)),
    vol.Optional("mode", default="tab"): vol.In(["tab", "multi"]),   # P4: "tab" = mỗi phòng một tab; "multi" = nhiều thẻ phòng trên một màn hình
})
LAYOUT_SCHEMA = vol.Schema({
    vol.Required("floors"): vol.All([FLOOR_SCHEMA], vol.Length(max=MAX_FLOORS)),
})


def validate_layout(raw: dict[str, Any]) -> dict[str, Any]:
    layout = LAYOUT_SCHEMA(raw)
    total = sum(len(r["devices"]) for f in layout["floors"] for r in f["rooms"])
    if total > MAX_DEVICES_TOTAL:
        raise vol.Invalid(f"tối đa {MAX_DEVICES_TOTAL} thiết bị")
    return layout


def tile_type(entity_id: str) -> str:
    domain = entity_id.split(".", 1)[0]
    if domain == COVER_DOMAIN:
        return "cover"
    if domain == CLIMATE_DOMAIN:
        return "climate"
    if domain == FAN_DOMAIN:
        return "fan"
    if domain == MEDIA_DOMAIN:
        return "media"
    if domain == WEATHER_DOMAIN:
        return "weather"
    if domain == SOLAR_DOMAIN:
        return "solar"
    if domain == ENERGY_DOMAIN:
        return "energy"
    if domain == CLOCK_DOMAIN:
        return "clock"
    if domain in TOGGLE_DOMAINS:
        return "toggle"
    if domain in ACTION_DOMAINS:
        return "action"
    return "sensor"


def entity_ids(layout: dict[str, Any]) -> list[str]:
    seen: dict[str, None] = {}
    for f in layout["floors"]:
        for r in f["rooms"]:
            for d in r["devices"]:
                seen[d["entity_id"]] = None
            for eid in (r.get("hs") or {}).values():
                seen[eid] = None
    return list(seen)


def watch_ids(layout: dict[str, Any]) -> list[str]:
    """Các entity thật của HA cần theo dõi: thiết bị thường + cảm biến của từng Inverter (thiết bị ảo không có state)."""
    seen: dict[str, None] = {}
    for f in layout["floors"]:
        for r in f["rooms"]:
            for eid in (r.get("hs") or {}).values():
                seen[eid] = None
            for d in r["devices"]:
                if d["entity_id"].split(".", 1)[0] == SOLAR_DOMAIN:
                    for eid in (d.get("sensors") or {}).values():
                        seen[eid] = None
                elif d["entity_id"].split(".", 1)[0] == ENERGY_DOMAIN:
                    if d.get("energy_sensor"):
                        seen[d["energy_sensor"]] = None
                elif d["entity_id"].split(".", 1)[0] == CLOCK_DOMAIN:
                    pass                                        # thiết bị ảo: giờ do màn hình tự lấy, không theo dõi entity nào
                else:
                    seen[d["entity_id"]] = None
    return list(seen)


def solar_devices(layout: dict[str, Any]) -> dict[str, dict[str, str]]:
    """entity_id ảo của Inverter -> bảng cảm biến."""
    return {d["entity_id"]: d.get("sensors") or {} for f in layout["floors"] for r in f["rooms"]
            for d in r["devices"] if d["entity_id"].split(".", 1)[0] == SOLAR_DOMAIN}


def energy_devices(layout: dict[str, Any]) -> dict[str, str]:
    """entity_id ảo của Biểu đồ ĐNTT -> cảm biến điện năng cộng dồn ("" nếu chưa chọn)."""
    return {d["entity_id"]: d.get("energy_sensor") or "" for f in layout["floors"] for r in f["rooms"]
            for d in r["devices"] if d["entity_id"].split(".", 1)[0] == ENERGY_DOMAIN}


def default_cover_style(device_class: str) -> str:
    return "curtain_both" if device_class in CURTAIN_CLASSES else "roller"


def build_device_layout(layout: dict[str, Any], icons: list[dict[str, Any]],
                        friendly: dict[str, str],
                        device_classes: dict[str, str] | None = None) -> dict[str, Any]:
    """Layout rút gọn: icon đã đổi sang codepoint, loại tile đã xác định."""
    cp = {i["name"]: i["cp"] for i in icons}
    out_floors = []
    for f in layout["floors"]:
        rooms = []
        for r in f["rooms"]:
            devs = []
            for d in r["devices"]:
                eid = d["entity_id"]
                icon = d["icon"] or DEFAULT_ICON.get(eid.split(".", 1)[0], "mdi:eye")
                dev = {
                    "e": eid,
                    "n": d["name"] or friendly.get(eid) or eid.split(".", 1)[1],
                    "i": cp.get(icon, cp.get("mdi:eye", 0)),
                    "t": tile_type(eid),
                }
                if dev["t"] == "sensor" and d.get("width", 1) != 1:
                    dev["w"] = int(round(float(d["width"]) * 2))    # đơn vị nửa cột: 3 = ×1.5, 4 = ×2
                if dev["t"] == "weather" and d.get("weather_style") == "full":
                    dev["ws"] = "full"                          # mặc định (thu nhỏ) thì không gửi
                if dev["t"] == "solar" and d.get("solar_style") == "full":
                    dev["ws"] = "full"
                if dev["t"] == "energy" and d.get("energy_style") == "full":
                    dev["ws"] = "full"
                if dev["t"] == "cover":
                    dev["cs"] = d.get("cover_style") or default_cover_style((device_classes or {}).get(eid, ""))
                    if d.get("cover_size") == "compact":
                        dev["ws"] = "compact"                   # mặc định (toàn màn hình) thì không gửi
                if dev["t"] == "climate" and d.get("climate_style") == "compact":
                    dev["ws"] = "compact"
                if d.get("mini") and (eid.startswith("light.") or dev["t"] in ("fan", "media")):
                    dev["ws"] = "mini"                          # màn hình S3 bỏ qua; P4 vẽ thẻ mini điều khiển trực tiếp
                if dev["t"] == "clock":
                    cz = d.get("cz") or [1, 1]                  # mặc định 1x1
                    dev["cz"] = [int(cz[0]), int(cz[1])]        # cỡ thẻ đồng hồ [cột, hàng]; màn hình S3 bỏ qua
                    if "fr" in d:
                        dev["fr"] = list(d["fr"])               # đồng hồ tự do: [] = tự xếp, [trang, x/8px, y/8px]; màn hình S3 bỏ qua
                    if not d["name"]:
                        dev["n"] = "Đồng hồ"
                if d.get("mp"):
                    dev["mp"] = list(d["mp"])                   # màn hình S3 bỏ qua; P4 (nhiều phòng 1 màn hình) đặt thẻ đúng ô [hàng, cột] trong thẻ phòng
                if d.get("gp"):
                    dev["gp"] = list(d["gp"])                   # màn hình S3 bỏ qua; P4 đặt thẻ đúng ô [trang, hàng, cột]
                devs.append(dev)
            room_out = {"n": r["name"], "d": devs}
            if r.get("hs"):
                room_out["hs"] = dict(r["hs"])                  # cảm biến tiêu đề khay {t,h,p}: cả màn hình P4 (7″) và S3 (4″) đều hiển thị
            if r.get("rc"):
                room_out["rc"] = list(r["rc"])
            if r.get("rp"):
                room_out["rp"] = list(r["rp"])
            rooms.append(room_out)
        out_floors.append({"n": f["name"], "r": rooms, "m": 1 if f.get("mode") == "multi" else 0})
    return {"f": out_floors}


def build_device_messages(layout: dict[str, Any], icons: list[dict[str, Any]],
                          friendly: dict[str, str], rev: int,
                          device_classes: dict[str, str] | None = None) -> list[dict[str, Any]]:
    """Chia layout thành nhiều thông điệp nhỏ (mỗi phòng một tin) vì thư viện WebSocket trên
    ESP32 giới hạn ~15KB mỗi tin. Màn hình chỉ áp dụng layout khi nhận `layout_end`."""
    compact = build_device_layout(layout, icons, friendly, device_classes)["f"]
    msgs: list[dict[str, Any]] = [
        {"type": "layout_begin", "rev": rev, "floors": [f["n"] for f in compact],
         "fm": [f["m"] for f in compact]}]
    for fi, f in enumerate(compact):
        for r in f["r"]:
            msg = {"type": "room", "rev": rev, "fi": fi, "n": r["n"], "d": r["d"]}
            for key in ("rc", "rp", "hs"):
                if key in r:
                    msg[key] = r[key]
            msgs.append(msg)
    msgs.append({"type": "layout_end", "rev": rev})
    return msgs
