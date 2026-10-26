#!/usr/bin/env bash
# API + customer/provider Web sessions + Admin. Requires PostgreSQL/Redis running.
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
PIDS=()
for command in node npm curl ss setsid; do
  command -v "$command" >/dev/null || { echo "Thiếu lệnh: $command" >&2; exit 1; }
done
umask 077
LOG_DIR="$(mktemp -d "${TMPDIR:-/tmp}/loca-sites.XXXXXX")"

cleanup() {
  trap - EXIT INT TERM
  for pid in "${PIDS[@]}"; do kill -- "-$pid" 2>/dev/null || true; done
  for pid in "${PIDS[@]}"; do wait "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

start() {
  local name="$1" directory="$2" port="$3" listener pid current_dir
  shift 3
  listener="$(ss -ltnp "sport = :$port" | tail -n +2)"
  if [[ -n "$listener" ]]; then
    pid="$(sed -n 's/.*pid=\([0-9]*\).*/\1/p' <<< "$listener" | head -n 1)"
    current_dir="$(readlink "/proc/${pid:-unknown}/cwd" 2>/dev/null || true)"
    if [[ "$current_dir" != "$ROOT/$directory" ]]; then
      echo "Cổng $port đang do tiến trình khác sử dụng. Hãy kiểm tra trước khi chạy lại." >&2
      exit 1
    fi
    echo "$name: dùng tiến trình có sẵn ở cổng $port."
    return
  fi
  [[ -d "$ROOT/$directory/node_modules" ]] || {
    echo "Thiếu dependencies trong $directory; hãy cài trước." >&2; exit 1;
  }
  (cd "$ROOT/$directory" && exec setsid "$@") >"$LOG_DIR/$name.log" 2>&1 &
  PIDS+=("$!")
  echo "$name: đang khởi chạy ở cổng $port."
}

ready() {
  local port="$1" path="$2" attempt
  for ((attempt=0; attempt<90; attempt++)); do
    if curl -fsS --max-time 2 "http://localhost:$port$path" >/dev/null 2>&1; then return; fi
    for pid in "${PIDS[@]}"; do
      if ! kill -0 "$pid" 2>/dev/null; then
        echo "Một tiến trình đã dừng. Xem log tại $LOG_DIR" >&2; exit 1
      fi
    done
    sleep 1
  done
  echo "Cổng $port chưa sẵn sàng. Xem log tại $LOG_DIR" >&2
  exit 1
}

start api apps/api 3000 env BOOKING_SIMULATION=true CORS_ORIGINS=http://localhost:5173,http://localhost:5174,http://localhost:5175 npm run start:dev
ready 3000 /ping
for port in 5173 5174 5175; do
  cors_headers="$(curl -fsS --max-time 5 -D - -o /dev/null -X OPTIONS \
    http://localhost:3000/auth/login \
    -H "Origin: http://localhost:$port" \
    -H 'Access-Control-Request-Method: POST' 2>/dev/null || true)"
  if ! grep -qi "^Access-Control-Allow-Origin: http://localhost:$port" <<< "$cors_headers"; then
    echo "API chưa cho phép CORS cổng $port. Dừng API cũ rồi chạy lại script này." >&2
    exit 1
  fi
done
start customer apps/web 5173 npm run dev -- --host 0.0.0.0 --port 5173 --strictPort
start provider apps/web 5174 npm run dev -- --host 0.0.0.0 --port 5174 --strictPort
start admin apps/admin 5175 npm run dev -- --host 0.0.0.0 --port 5175 --strictPort
for port in 5173 5174 5175; do ready "$port" /; done

echo
echo 'Khách hàng:   http://localhost:5173'
echo 'Nhà cung cấp: http://localhost:5174'
echo 'Admin:        http://localhost:5175'
echo "Log: $LOG_DIR"
echo 'Ctrl+C để dừng các tiến trình do script này tạo; tiến trình có sẵn được giữ nguyên.'
echo 'API mới bật BOOKING_SIMULATION=true; API có sẵn giữ nguyên cấu hình.'
echo 'Script không khởi chạy mô phỏng di chuyển.'
if ((${#PIDS[@]})); then
  wait -n "${PIDS[@]}"
else
  echo 'Tất cả dịch vụ đã chạy sẵn.'
fi
