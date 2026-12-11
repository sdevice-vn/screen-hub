# Screen Hub for Home Assistant

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://github.com/hacs/integration)
[![Validate](https://github.com/sdevice-vn/screen-hub/actions/workflows/validate.yml/badge.svg)](https://github.com/sdevice-vn/screen-hub/actions/workflows/validate.yml)

A central control touchscreen for Home Assistant. Pair the screen with Home Assistant, then design its pages from the Home Assistant app: floors, rooms, devices and icons.

[![Floor 1](https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/floor1.png)](https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/floor1.png) [![Floor 1, page 2](https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/floor1_page2.png)](https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/floor1_page2.png)

*(Images are renders of the UI from a simulator.)*

## Features

- Pages per **floor** (e.g. "Floor 1", "Floor 2"); each floor holds **rooms** with their own titles. When a floor has too many devices it is split into extra pages automatically.
- Swipe left/right between pages, or tap the floor tabs on top to jump straight to a floor.
- Tiles for switches, lights, fans, covers, locks, scenes/scripts/buttons and sensors (temperature, humidity, ...), with a state-aware look.
- A configuration panel in the Home Assistant sidebar (works in the mobile app): add floors/rooms, pick devices, rename them and assign icons from a curated list of ~190 Material Design Icons.
- Local push over WebSocket, no cloud. Each screen has its own key; no long-lived token is stored on the device. The screen can only control entities you placed on it.
- Pairing with a 6-digit code shown on the screen; the screen is discovered through mDNS (or add it by IP).

## Hardware and firmware

The integration needs a Screen Hub screen running the Screen Hub firmware. The firmware is **free and publicly available** for every supported screen, published in a separate repository: [sdevice-vn/screen-hub-firmware](https://github.com/sdevice-vn/screen-hub-firmware).

| Screen | Board | Chip | Resolution | Flash |
| --- | --- | --- | --- | --- |
| Screen Hub HA 4inch | ES3C40P | ESP32-S3 | 480 × 320 | [Web flasher](https://sdevice-vn.github.io/screen-hub-firmware/) |
| Screen Hub HA 7inch | JC1060P470C_I_W_Y | ESP32-P4 | 1024 × 600 | [Web flasher](https://sdevice-vn.github.io/screen-hub-firmware/) |

- **Easiest way:** open the **[web flasher](https://sdevice-vn.github.io/screen-hub-firmware/)** in Chrome or Edge, connect the screen with a USB cable and press the flash button. Nothing to install.
- **Manual way:** download the ready-made `.bin` for your screen from the [latest release](https://github.com/sdevice-vn/screen-hub-firmware/releases/latest) and write it at address `0x0` with `esptool`:

  ```sh
  esptool.py --chip esp32s3 -p <PORT> write_flash 0x0 screenhub-4inch.bin   # 4inch
  esptool.py --chip esp32p4 -p <PORT> write_flash 0x0 screenhub-7inch.bin   # 7inch
  ```

The firmware is distributed as precompiled binaries; its source code is not published. Anyone can download and flash it, no account or contact required.

## Installation

### HACS

1. Open HACS (or **Settings → Marketplace** on Home Assistant 2026.11+).
2. Add `https://github.com/sdevice-vn/screen-hub` as a custom repository, category **Integration** (skip this step once the repository is in the default list).
3. Download **Screen Hub** and restart Home Assistant.

### Manual

Copy `custom_components/screen_hub` to `<config>/custom_components/` and restart Home Assistant.

## Setup

1. Flash your screen with the **[web flasher](https://sdevice-vn.github.io/screen-hub-firmware/)** (see [Hardware and firmware](#hardware-and-firmware)). On a first install, tick **Erase device**.
2. On first boot the screen shows a WiFi name + password. Join it with your phone and open `192.168.4.1` to choose your home WiFi.
3. The screen then shows a 6-digit pairing code. In Home Assistant go to **Settings → Devices & services**; the screen appears as discovered. Enter the code. (If it is not discovered, choose **Add integration → Screen Hub** and enter the screen's IP address.)
4. Open **Màn hình HA** (Screen Hub) in the sidebar (admin only) and build your floors, rooms and devices. Press **Save & send to screen**.

Leaving the IP empty when adding the integration creates a "preview" entry so you can try the panel without hardware.

### Troubleshooting the flasher

- Use Chrome or Edge on a computer; Firefox and Safari have no Web Serial.
- Use a USB cable that carries data, and install the CH340 / CP210x driver if no COM port appears.
- If the board is not detected, hold **BOOT**, press **RESET** (or plug in the USB), release **BOOT**, then try again.

## Notes

- Only entities from these domains can be placed on the screen: `switch`, `light`, `fan`, `input_boolean`, `automation`, `lock`, `cover`, `scene`, `script`, `button`, `sensor`, `binary_sensor`, `climate`, `weather`.
- The screen font covers Latin and Vietnamese characters. Other characters in device names are shown as empty boxes.
- Icons: [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache-2.0).
- Problems or questions: please open a [GitHub issue](https://github.com/sdevice-vn/screen-hub/issues).

---

## Tiếng Việt

Màn hình điều khiển trung tâm cho Home Assistant. Ghép cặp bằng mã 6 số, rồi tạo **tầng → phòng → thiết bị**, đặt tên và gán icon ngay trong app Home Assistant. Mỗi tầng là một nhóm trang (tự tách trang khi nhiều thiết bị), vuốt trái/phải để chuyển trang hoặc bấm tab tầng để nhảy nhanh.

### Phần cứng và firmware

Firmware Screen Hub được **phát hành công khai, miễn phí** cho mọi người dùng, đặt ở repository riêng: [sdevice-vn/screen-hub-firmware](https://github.com/sdevice-vn/screen-hub-firmware).

| Màn hình | Board | Chip | Độ phân giải |
| --- | --- | --- | --- |
| Screen Hub HA 4inch | ES3C40P | ESP32-S3 | 480 × 320 |
| Screen Hub HA 7inch | JC1060P470C_I_W_Y | ESP32-P4 | 1024 × 600 |

- **Cách dễ nhất:** mở **[trang nạp firmware](https://sdevice-vn.github.io/screen-hub-firmware/)** bằng Chrome hoặc Edge, cắm màn hình vào máy tính bằng cáp USB rồi bấm nút nạp. Không cần cài thêm phần mềm.
- **Nạp thủ công:** tải file `.bin` đúng loại màn hình ở [bản phát hành mới nhất](https://github.com/sdevice-vn/screen-hub-firmware/releases/latest) và nạp vào địa chỉ `0x0` bằng `esptool` (lệnh như phần tiếng Anh ở trên).

Firmware được phát hành dưới dạng file nhị phân biên dịch sẵn, mã nguồn không được công bố. Ai cũng có thể tải về và nạp, không cần liên hệ.

### Cài đặt

1. Thêm repository này vào HACS (Integration), tải **Screen Hub**, khởi động lại Home Assistant.
2. Nạp firmware bằng [trang nạp firmware](https://sdevice-vn.github.io/screen-hub-firmware/); lần đầu nên tích **Erase device**.
3. Lần đầu khởi động, màn hình hiện tên WiFi và mật khẩu. Kết nối bằng điện thoại, mở `192.168.4.1` để chọn WiFi nhà bạn.
4. Màn hình hiện mã ghép cặp 6 số. Vào **Cài đặt → Thiết bị & dịch vụ**, chọn màn hình vừa được phát hiện và nhập mã. (Nếu không tự thấy, chọn **Thêm tích hợp → Screen Hub** rồi nhập địa chỉ IP của màn hình.)
5. Mở mục **Màn hình HA** ở thanh bên để cấu hình tầng, phòng, thiết bị, rồi bấm **Save & send to screen**.

Để trống ô IP khi thêm tích hợp sẽ tạo mục "xem thử" cho bạn dùng thử giao diện cấu hình khi chưa có màn hình.

Nếu không thấy cổng COM: dùng cáp USB có truyền dữ liệu, cài driver CH340/CP210x, hoặc giữ nút **BOOT** rồi bấm **RESET** để vào chế độ nạp.
