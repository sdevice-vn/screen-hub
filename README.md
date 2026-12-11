# Screen Hub for Home Assistant

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://github.com/hacs/integration)
[![Validate](https://github.com/sdevice-vn/screen-hub/actions/workflows/validate.yml/badge.svg)](https://github.com/sdevice-vn/screen-hub/actions/workflows/validate.yml)

A central control touchscreen for Home Assistant. Pair the screen with Home Assistant, then design its pages from the Home Assistant app: floors, rooms, devices and icons.

<p align="center">
  <a href="https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/floor1.png"><img src="https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/floor1.png" width="32%" alt="Floor 1"></a>
  <a href="https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/climate.png"><img src="https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/climate.png" width="32%" alt="Climate"></a>
  <a href="https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/cover.png"><img src="https://raw.githubusercontent.com/sdevice-vn/screen-hub/main/docs/cover.png" width="32%" alt="Cover"></a>
</p>

*(Images are renders of the UI from a simulator.)*

## Features

- Pages per **floor** (e.g. "Floor 1", "Floor 2"); each floor holds **rooms** with their own titles. When a floor has too many devices it is split into extra pages automatically.
- Swipe left/right between pages, or tap the floor tabs on top to jump straight to a floor.
- Tiles for switches, lights, fans, covers, locks, scenes/scripts/buttons and sensors (temperature, humidity, ...), with a state-aware look.
- A configuration panel in the Home Assistant sidebar (works in the mobile app): add floors/rooms, pick devices, rename them and assign icons from a curated list of ~190 Material Design Icons.
- Local push over WebSocket, no cloud. Each screen has its own key; no long-lived token is stored on the device. The screen can only control entities you placed on it.
- Pairing with a 6-digit code shown on the screen; the screen is discovered through mDNS (or add it by IP).

## Hardware and firmware

The integration needs a Screen Hub screen running the Screen Hub firmware. The firmware is **free and publicly available**: the ready-to-flash files are in the [`firmware`](firmware) folder of this repository, and anyone can download and flash them, no account or contact required.

| Screen | Board | Chip | Resolution | Firmware file (flash at `0x0`) |
| --- | --- | --- | --- | --- |
| Screen Hub HA 4inch | ES3C40P | ESP32-S3 | 480 × 320 | [`screenhub-4inch.bin`](https://github.com/sdevice-vn/screen-hub/raw/main/firmware/screenhub-4inch.bin) |
| Screen Hub HA 7inch | JC1060P470C_I_W_Y | ESP32-P4 | 1024 × 600 | [`screenhub-7inch.bin`](https://github.com/sdevice-vn/screen-hub/raw/main/firmware/screenhub-7inch.bin) |

The firmware is distributed as precompiled binaries; its source code is not published.

### Flashing the firmware

Use the **Flash Download Tool 3.9.7** from Espressif (Windows). A copy is included in this repository: [`tools/flash_download_tool_3.9.7.zip`](https://github.com/sdevice-vn/screen-hub/raw/main/tools/flash_download_tool_3.9.7.zip). The official download page is [espressif.com/en/support/download/other-tools](https://www.espressif.com/en/support/download/other-tools).

1. Download the tool and the `.bin` file for your screen (table above). Unzip the tool and run `flash_download_tool_3.9.7.exe`.
2. Connect the screen to your PC with a USB data cable. If no COM port appears, install the CH340 / CP210x driver.
3. In the start window choose **ChipType**: `ESP32-S3` for the 4inch screen, `ESP32-P4` for the 7inch screen. Keep **WorkMode** = `Develop` and **LoadMode** = `UART`, then press **OK**.
4. In the first row:
   - tick the checkbox on the left,
   - choose your `.bin` file with the `...` button,
   - type the address **`0x0`** in the `@` box.
5. Tick **DoNotChgBin** (keeps the image exactly as built). Leave **SPI SPEED** / **SPI MODE** at their defaults.
6. Choose the screen's **COM** port and set **BAUD** to `460800` (use `115200` if the transfer is unstable).
7. On a first install press **ERASE** and wait for `FINISH`. Skip this when updating, to keep WiFi and pairing.
8. Press **START**. When the tool shows `FINISH`, unplug and replug the screen (or press **RESET**); it boots into the Screen Hub firmware.

If the tool cannot connect, put the board in download mode: hold **BOOT**, press **RESET** (or plug in the USB cable), release **BOOT**, then press **START** again.

> The 7inch screen uses an ESP32-P4. If **ESP32-P4** is missing from the **ChipType** list of your version, download the latest Flash Download Tool from the Espressif page above.

## Installation

### HACS

1. Open HACS (or **Settings → Marketplace** on Home Assistant 2026.11+).
2. Add `https://github.com/sdevice-vn/screen-hub` as a custom repository, category **Integration** (skip this step once the repository is in the default list).
3. Download **Screen Hub** and restart Home Assistant.

### Manual

Copy `custom_components/screen_hub` to `<config>/custom_components/` and restart Home Assistant.

## Setup

1. Flash your screen with the firmware from this repository, following [Flashing the firmware](#flashing-the-firmware).
2. On first boot the screen shows a WiFi name + password. Join it with your phone and open `192.168.4.1` to choose your home WiFi.
3. The screen then shows a 6-digit pairing code. In Home Assistant go to **Settings → Devices & services**; the screen appears as discovered. Enter the code. (If it is not discovered, choose **Add integration → Screen Hub** and enter the screen's IP address.)
4. Open **Màn hình HA** (Screen Hub) in the sidebar (admin only) and build your floors, rooms and devices. Press **Save & send to screen**.

Leaving the IP empty when adding the integration creates a "preview" entry so you can try the panel without hardware.

## Notes

- Only entities from these domains can be placed on the screen: `switch`, `light`, `fan`, `input_boolean`, `automation`, `lock`, `cover`, `scene`, `script`, `button`, `sensor`, `binary_sensor`, `climate`, `weather`.
- The screen font covers Latin and Vietnamese characters. Other characters in device names are shown as empty boxes.
- Icons: [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache-2.0).
- The Flash Download Tool is a product of Espressif Systems and is subject to Espressif's own license terms.
- Problems or questions: please open a [GitHub issue](https://github.com/sdevice-vn/screen-hub/issues).

---

## Tiếng Việt

Màn hình điều khiển trung tâm cho Home Assistant. Ghép cặp bằng mã 6 số, rồi tạo **tầng → phòng → thiết bị**, đặt tên và gán icon ngay trong app Home Assistant. Mỗi tầng là một nhóm trang (tự tách trang khi nhiều thiết bị), vuốt trái/phải để chuyển trang hoặc bấm tab tầng để nhảy nhanh.

### Phần cứng và firmware

Firmware Screen Hub được **phát hành công khai, miễn phí**: file nạp sẵn nằm trong thư mục [`firmware`](firmware) của repository này, ai cũng có thể tải về và nạp, không cần liên hệ.

| Màn hình | Board | Chip | Độ phân giải | File firmware (nạp ở địa chỉ `0x0`) |
| --- | --- | --- | --- | --- |
| Screen Hub HA 4inch | ES3C40P | ESP32-S3 | 480 × 320 | [`screenhub-4inch.bin`](https://github.com/sdevice-vn/screen-hub/raw/main/firmware/screenhub-4inch.bin) |
| Screen Hub HA 7inch | JC1060P470C_I_W_Y | ESP32-P4 | 1024 × 600 | [`screenhub-7inch.bin`](https://github.com/sdevice-vn/screen-hub/raw/main/firmware/screenhub-7inch.bin) |

Firmware được phát hành dưới dạng file nhị phân biên dịch sẵn, mã nguồn không được công bố.

### Hướng dẫn nạp firmware

Dùng công cụ **Flash Download Tool 3.9.7** của Espressif (Windows). Bản kèm sẵn trong repository: [`tools/flash_download_tool_3.9.7.zip`](https://github.com/sdevice-vn/screen-hub/raw/main/tools/flash_download_tool_3.9.7.zip). Trang tải chính thức: [espressif.com/en/support/download/other-tools](https://www.espressif.com/en/support/download/other-tools).

1. Tải công cụ và file `.bin` đúng loại màn hình (bảng trên). Giải nén công cụ và chạy `flash_download_tool_3.9.7.exe`.
2. Cắm màn hình vào máy tính bằng cáp USB có truyền dữ liệu. Nếu không thấy cổng COM, cài driver CH340 / CP210x.
3. Ở cửa sổ đầu tiên chọn **ChipType**: `ESP32-S3` cho màn 4inch, `ESP32-P4` cho màn 7inch. Giữ **WorkMode** = `Develop`, **LoadMode** = `UART`, bấm **OK**.
4. Ở dòng đầu tiên:
   - tích ô vuông bên trái,
   - bấm nút `...` để chọn file `.bin`,
   - nhập địa chỉ **`0x0`** vào ô `@`.
5. Tích **DoNotChgBin** (giữ nguyên file như lúc build). Để **SPI SPEED** / **SPI MODE** mặc định.
6. Chọn cổng **COM** của màn hình, đặt **BAUD** = `460800` (nếu nạp không ổn định thì dùng `115200`).
7. Lần đầu bấm **ERASE** và đợi `FINISH`. Khi chỉ cập nhật thì bỏ qua bước này để giữ WiFi và ghép cặp.
8. Bấm **START**. Khi công cụ báo `FINISH`, rút và cắm lại USB (hoặc bấm **RESET**), màn hình sẽ khởi động với firmware Screen Hub.

Nếu công cụ không kết nối được, đưa board vào chế độ nạp: giữ nút **BOOT**, bấm **RESET** (hoặc cắm USB), thả **BOOT**, rồi bấm **START** lại.

> Màn 7inch dùng ESP32-P4. Nếu danh sách **ChipType** của phiên bản bạn đang dùng không có **ESP32-P4**, hãy tải bản Flash Download Tool mới nhất ở trang Espressif phía trên.

### Cài đặt

1. Thêm repository này vào HACS (Integration), tải **Screen Hub**, khởi động lại Home Assistant.
2. Nạp firmware theo [Hướng dẫn nạp firmware](#hướng-dẫn-nạp-firmware).
3. Lần đầu khởi động, màn hình hiện tên WiFi và mật khẩu. Kết nối bằng điện thoại, mở `192.168.4.1` để chọn WiFi nhà bạn.
4. Màn hình hiện mã ghép cặp 6 số. Vào **Cài đặt → Thiết bị & dịch vụ**, chọn màn hình vừa được phát hiện và nhập mã. (Nếu không tự thấy, chọn **Thêm tích hợp → Screen Hub** rồi nhập địa chỉ IP của màn hình.)
5. Mở mục **Màn hình HA** ở thanh bên để cấu hình tầng, phòng, thiết bị, rồi bấm **Save & send to screen**.

Để trống ô IP khi thêm tích hợp sẽ tạo mục "xem thử" cho bạn dùng thử giao diện cấu hình khi chưa có màn hình.
