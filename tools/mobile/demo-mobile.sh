#!/usr/bin/env bash
# Chạy LOCA Mobile, giữ kết nối tới API server (localhost:3000) và chiếu màn hình điện thoại lên máy tính qua scrcpy.
#
# Cách dùng:
#   ./tools/mobile/demo-mobile.sh usb [--build] [--serial SERIAL]
#   ./tools/mobile/demo-mobile.sh wifi [IP[:PORT]] [--build]
#
# Ghi chú:
# - Mặc định dùng `adb reverse tcp:3000 tcp:3000` (hoạt động trên cả USB lẫn ADB-over-Wi-Fi),
#   nên app Mobile kết nối trực tiếp http://127.0.0.1:3000 mà không phụ thuộc đổi IP Wi-Fi hay firewall.
# - Chế độ `wifi` không truyền IP: tự lấy IP Wi-Fi của điện thoại đang cắm USB, bật tcpip 5555 và kết nối không dây (sau đó có thể rút cáp).
# - Chế độ `wifi IP[:PORT]`: kết nối thẳng tới điện thoại đã bật Wireless Debugging hoặc tcpip 5555.
# - Thêm `--build` khi cần build & cài lại APK debug với API_BASE_URL=http://127.0.0.1:3000.

set -Eeuo pipefail

APP_ID="com.loca.loca_mobile"
MAIN_ACTIVITY="${APP_ID}/.MainActivity"
API_PORT="${API_PORT:-3000}"
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
APK_PATH="$ROOT/apps/mobile/build/app/outputs/flutter-apk/app-arm64-v8a-debug.apk"

MODE="${1:-}"
shift || true

BUILD_APK=0
SERIAL=""
WIFI_TARGET=""
WATCHDOG_PID=""

usage() {
  cat <<'EOF'
Cách dùng:
  ./tools/mobile/demo-mobile.sh usb [--build] [--serial SERIAL]
  ./tools/mobile/demo-mobile.sh wifi [IP[:PORT]] [--build]

Ví dụ:
  # 1) Cắm cáp USB (khuyên dùng lúc báo cáo - ổn định nhất):
  ./tools/mobile/demo-mobile.sh usb

  # 2) Build & cài lại APK rồi chạy + chiếu màn hình qua USB:
  ./tools/mobile/demo-mobile.sh usb --build

  # 3) Chuyển từ USB sang Wi-Fi tự động (cắm cáp 5 giây đầu, sau đó rút cáp):
  ./tools/mobile/demo-mobile.sh wifi

  # 4) Kết nối thẳng Wi-Fi (Android 11+ Wireless Debugging hoặc đã bật tcpip 5555):
  ./tools/mobile/demo-mobile.sh wifi 192.168.1.50:5555
EOF
}

if [[ -z "$MODE" || "$MODE" == "-h" || "$MODE" == "--help" ]]; then
  usage
  exit 0
fi

if [[ "$MODE" != "usb" && "$MODE" != "wifi" ]]; then
  echo "Chế độ không hợp lệ: $MODE (chỉ nhận 'usb' hoặc 'wifi')." >&2
  usage >&2
  exit 1
fi

while (($#)); do
  case "$1" in
    --build)
      BUILD_APK=1
      shift
      ;;
    --serial)
      SERIAL="${2:?Thiếu giá trị cho --serial}"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      if [[ "$MODE" == "wifi" && -z "$WIFI_TARGET" ]]; then
        WIFI_TARGET="$1"
        shift
      else
        echo "Tham số không hỗ trợ: $1" >&2
        usage >&2
        exit 1
      fi
      ;;
  esac
done

cleanup() {
  if [[ -n "$WATCHDOG_PID" ]]; then
    kill "$WATCHDOG_PID" 2>/dev/null || true
    wait "$WATCHDOG_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

for cmd in adb curl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Thiếu lệnh bắt buộc: $cmd" >&2
    exit 1
  fi
done

if ! command -v scrcpy >/dev/null 2>&1; then
  echo "Chưa cài scrcpy trên máy này. Cài nhanh bằng lệnh:" >&2
  echo "  sudo apt update && sudo apt install -y scrcpy" >&2
  exit 1
fi

adb start-server >/dev/null

detect_usb_serial() {
  adb devices | awk 'NR>1 && $2=="device" && $1 !~ /:/ {print $1}' | head -n 1
}

detect_any_serial() {
  adb devices | awk 'NR>1 && $2=="device" {print $1}' | head -n 1
}

if [[ "$MODE" == "usb" ]]; then
  if [[ -z "$SERIAL" ]]; then
    SERIAL="$(detect_usb_serial)"
  fi
  if [[ -z "$SERIAL" ]]; then
    echo "Không tìm thấy điện thoại Android qua USB (đã bật USB Debugging và bấm Allow trên điện thoại chưa?)." >&2
    adb devices -l >&2
    exit 1
  fi
  echo "[USB] Thiết bị: $SERIAL"
else
  if [[ -z "$WIFI_TARGET" ]]; then
    # Tự tìm thiết bị Wi-Fi đã kết nối sẵn; nếu chưa có thì chuyển thiết bị USB sang tcpip 5555
    EXISTING_WIFI="$(adb devices | awk 'NR>1 && $2=="device" && $1 ~ /:/ {print $1}' | head -n 1)"
    if [[ -n "$EXISTING_WIFI" ]]; then
      SERIAL="$EXISTING_WIFI"
      echo "[Wi-Fi] Dùng thiết bị Wi-Fi đang kết nối: $SERIAL"
    else
      USB_SERIAL="$(detect_usb_serial)"
      if [[ -z "$USB_SERIAL" ]]; then
        echo "Chưa có thiết bị Wi-Fi và cũng không thấy điện thoại cắm USB để chuyển sang Wi-Fi." >&2
        echo "Hãy cắm cáp USB rồi chạy lại, hoặc truyền IP trực tiếp: ./tools/mobile/demo-mobile.sh wifi <IP:PORT>" >&2
        exit 1
      fi
      PHONE_IP="$(adb -s "$USB_SERIAL" shell ip -f inet addr show wlan0 2>/dev/null | awk '/inet / {split($2,a,"/"); print a[1]; exit}' | tr -d '\r')"
      if [[ -z "$PHONE_IP" ]]; then
        PHONE_IP="$(adb -s "$USB_SERIAL" shell ip route 2>/dev/null | awk '/wlan0/ {for(i=1;i<=NF;i++) if($i=="src") {print $(i+1); exit}}' | tr -d '\r')"
      fi
      if [[ -z "$PHONE_IP" ]]; then
        echo "Không lấy được IP Wi-Fi của điện thoại. Kiểm tra điện thoại đã nối cùng mạng Wi-Fi với máy tính chưa." >&2
        exit 1
      fi
      echo "[Wi-Fi] Bật ADB TCP/IP (5555) trên $USB_SERIAL (IP: $PHONE_IP)..."
      adb -s "$USB_SERIAL" tcpip 5555 >/dev/null
      sleep 2
      WIFI_TARGET="${PHONE_IP}:5555"
      adb connect "$WIFI_TARGET"
      SERIAL="$WIFI_TARGET"
      echo "[Wi-Fi] Đã kết nối $SERIAL — bạn có thể rút cáp USB ngay bây giờ."
    fi
  else
    [[ "$WIFI_TARGET" == *:* ]] || WIFI_TARGET="${WIFI_TARGET}:5555"
    echo "[Wi-Fi] Đang kết nối tới $WIFI_TARGET..."
    adb connect "$WIFI_TARGET"
    SERIAL="$WIFI_TARGET"
  fi
fi

# Xác nhận thiết bị ở trạng thái device
STATE="$(adb -s "$SERIAL" get-state 2>/dev/null || true)"
if [[ "$STATE" != "device" ]]; then
  echo "Thiết bị $SERIAL chưa sẵn sàng (trạng thái: ${STATE:-unknown})." >&2
  adb devices -l >&2
  exit 1
fi

# Kiểm tra API server đang chạy ở cổng 3000
if curl -fsS --max-time 2 "http://127.0.0.1:${API_PORT}/ping" >/dev/null 2>&1; then
  echo "[API] Server đang chạy ổn định tại http://127.0.0.1:${API_PORT}"
else
  echo "[CẢNH BÁO] Chưa thấy API server chạy ở cổng ${API_PORT}!" >&2
  echo "  Hãy chạy ./tools/start-sites.sh (hoặc: cd apps/api && npm run start:dev) ở một terminal khác." >&2
fi

# Thiết lập tunnel reverse để điện thoại luôn gọi được http://127.0.0.1:3000 của máy tính
setup_reverse() {
  adb -s "$SERIAL" reverse "tcp:${API_PORT}" "tcp:${API_PORT}" >/dev/null
}

setup_reverse
echo "[Tunnel] Đã bật adb reverse tcp:${API_PORT} -> tcp:${API_PORT}"

# Kiểm tra app đã cài chưa; nếu chưa có hoặc có --build thì build & cài mới
INSTALLED="$(adb -s "$SERIAL" shell pm list packages "$APP_ID" 2>/dev/null | tr -d '\r' || true)"
if [[ "$BUILD_APK" -eq 1 || "$INSTALLED" != *"package:${APP_ID}"* ]]; then
  if ! command -v flutter >/dev/null 2>&1; then
    echo "Cần lệnh flutter để build APK nhưng không tìm thấy flutter trong PATH." >&2
    exit 1
  fi
  echo "[Mobile] Đang build APK debug với API_BASE_URL=http://127.0.0.1:${API_PORT}..."
  (
    cd "$ROOT/apps/mobile"
    flutter build apk --debug --no-pub --target-platform android-arm64 --split-per-abi \
      --dart-define="API_BASE_URL=http://127.0.0.1:${API_PORT}"
  )
  echo "[Mobile] Đang cài APK lên $SERIAL..."
  adb -s "$SERIAL" install -r "$APK_PATH"
fi

# Khởi động app LOCA Mobile trên điện thoại
echo "[Mobile] Mở ứng dụng $APP_ID..."
adb -s "$SERIAL" shell am start -n "$MAIN_ACTIVITY" >/dev/null

# Watchdog tự nối lại adb reverse mỗi 5 giây nếu cáp/Wi-Fi bị chập chờn lúc báo cáo
(
  while true; do
    sleep 5
    if ! adb -s "$SERIAL" reverse --list 2>/dev/null | grep -q "tcp:${API_PORT} tcp:${API_PORT}"; then
      adb -s "$SERIAL" reverse "tcp:${API_PORT}" "tcp:${API_PORT}" >/dev/null 2>&1 || true
    fi
  done
) &
WATCHDOG_PID="$!"

# Chiếu màn hình điện thoại lên máy tính qua scrcpy
echo "[Display] Mở cửa sổ chiếu màn hình (Ctrl+C hoặc đóng cửa sổ để dừng)..."
SCRCPY_OPTS=(
  -s "$SERIAL"
  --window-title "LOCA Mobile ($MODE)"
  --stay-awake
  --max-size 1080
  --video-bit-rate 8M
)
if [[ "$MODE" == "wifi" ]]; then
  SCRCPY_OPTS+=(--max-fps 60)
fi

exec_scrcpy() {
  scrcpy "${SCRCPY_OPTS[@]}" ${SCRCPY_EXTRA_ARGS:-}
}

exec_scrcpy
