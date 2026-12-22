"""Lệnh WebSocket của HA frontend cho panel cấu hình."""
from __future__ import annotations

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN
from .layout import async_get_icons, validate_layout


def async_register(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_dash_get)
    websocket_api.async_register_command(hass, ws_dash_set)
    websocket_api.async_register_command(hass, ws_list)
    websocket_api.async_register_command(hass, ws_home)
    websocket_api.async_register_command(hass, ws_get)
    websocket_api.async_register_command(hass, ws_set)
    websocket_api.async_register_command(hass, ws_icons)
    websocket_api.async_register_command(hass, ws_sync)


@websocket_api.websocket_command({vol.Required("type"): "screen_hub/home"})
@websocket_api.async_response
async def ws_home(hass, connection, msg):
    """Bố cục (chỉ đọc) cho dashboard điện thoại; không cần quyền quản trị."""
    connection.send_result(msg["id"], [
        {"entry_id": eid, "title": h.entry.title, "layout": h.layout}
        for eid, h in hass.data.get(DOMAIN, {}).items()])


def _hub(hass, connection, msg):
    hub = hass.data.get(DOMAIN, {}).get(msg["entry_id"])
    if hub is None:
        connection.send_error(msg["id"], "not_found", "Không tìm thấy màn hình")
    return hub


@websocket_api.websocket_command({vol.Required("type"): "screen_hub/list"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_list(hass, connection, msg):
    connection.send_result(msg["id"], [
        {"entry_id": eid, "title": h.entry.title, "connected": h.connected, "ver": h.entry.data.get("ver", "")}
        for eid, h in hass.data.get(DOMAIN, {}).items()])


@websocket_api.websocket_command(
    {vol.Required("type"): "screen_hub/get", vol.Required("entry_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_get(hass, connection, msg):
    if (hub := _hub(hass, connection, msg)):
        connection.send_result(msg["id"], {"layout": hub.layout, "rev": hub.rev,
                                           "connected": hub.connected})


@websocket_api.websocket_command({
    vol.Required("type"): "screen_hub/set", vol.Required("entry_id"): str,
    vol.Required("layout"): dict})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_set(hass, connection, msg):
    if not (hub := _hub(hass, connection, msg)):
        return
    try:
        await hub.async_set_layout(msg["layout"])
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_layout", str(err))
        return
    connection.send_result(msg["id"], {"rev": hub.rev})


@websocket_api.websocket_command({vol.Required("type"): "screen_hub/icons"})
@websocket_api.async_response
async def ws_icons(hass, connection, msg):
    connection.send_result(msg["id"], await async_get_icons(hass))


@websocket_api.websocket_command({
    vol.Required("type"): "screen_hub/sync", vol.Required("entry_id"): str,
    vol.Required("layout"): dict})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_sync(hass, connection, msg):
    """Lưu bố cục của màn hình nguồn rồi chép sang mọi màn hình khác (chỉ chạy khi người dùng bấm "Đồng bộ")."""
    if not (src := _hub(hass, connection, msg)):
        return
    try:
        await src.async_set_layout(msg["layout"])
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_layout", str(err))
        return
    synced, failed = [], []
    for eid, hub in hass.data.get(DOMAIN, {}).items():
        if eid == msg["entry_id"]:
            continue
        try:
            await hub.async_set_layout(src.layout)
            synced.append(eid)
        except Exception as err:  # noqa: BLE001 - một màn hình lỗi không chặn các màn còn lại
            failed.append({"entry_id": eid, "error": str(err)})
    connection.send_result(msg["id"], {"rev": src.rev, "synced": synced, "failed": failed})


def _dash_store(hass) -> Store:
    """Bố cục riêng của dashboard "Điều khiển nhà"."""
    return Store(hass, 1, f"{DOMAIN}.dashboard")


@websocket_api.websocket_command({vol.Required("type"): "screen_hub/dash/get"})
@websocket_api.async_response
async def ws_dash_get(hass, connection, msg):
    data = await _dash_store(hass).async_load()
    connection.send_result(msg["id"], {"layout": (data or {}).get("layout")})


@websocket_api.websocket_command(
    {vol.Required("type"): "screen_hub/dash/set", vol.Required("layout"): dict})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_dash_set(hass, connection, msg):
    try:
        layout = validate_layout(msg["layout"])
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_layout", str(err))
        return
    await _dash_store(hass).async_save({"layout": layout})
    connection.send_result(msg["id"], {"layout": layout})
