#!/usr/bin/env bash
printf '%s\n' 'Demo độc lập đã ngừng. Đăng nhập Admin và mở /simulation.' >&2
exit 1
set -euo pipefail
echo "Demo Task195 đã ngừng sử dụng. Chạy: node tools/simulator/report/run.mjs" >&2
exit 1
task_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)"
demo_container='loca-task195-demo'
demo_pids=()
demo_owns_container=false
if docker inspect "$demo_container" >/dev/null 2>&1; then
  echo 'Demo195 đang có container. Dừng instance hiện tại trước; công cụ không tự xóa instance đang dùng.' >&2
  exit 1
fi
cleanup() {
  trap - EXIT INT TERM
  for demo_pid in "${demo_pids[@]}"; do kill "$demo_pid" 2>/dev/null || true; done
  for demo_pid in "${demo_pids[@]}"; do wait "$demo_pid" 2>/dev/null || true; done
  if [[ "$demo_owns_container" == true ]]; then docker stop "$demo_container" >/dev/null 2>&1 || true; fi
  if ! docker inspect "$demo_container" >/dev/null 2>&1; then
    node --input-type=module - "$task_root" <<'JS'
import {readFile,writeFile} from 'node:fs/promises';
const file=process.argv[2]+'/docs/reviews/connection-demo-195/acceptance.json';
try{const data=JSON.parse(await readFile(file));data.cleanup=true;data.cleanedAt=new Date().toISOString();await writeFile(file,JSON.stringify(data,null,2))}catch{}
JS
  fi
}
trap cleanup EXIT INT TERM
npm run build --prefix "$task_root/apps/api"
docker run --rm -d --name "$demo_container" -p 127.0.0.1:55495:5432 --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=loca195 postgis/postgis:16-3.4-alpine >/dev/null
demo_owns_container=true
for attempt in {1..30}; do
  if docker exec "$demo_container" pg_isready -h 127.0.0.1 -U postgres -d loca195 >/dev/null 2>&1; then break; fi
  sleep 1
done
cd -- "$task_root"
node tools/simulator/connection-demo/server.mjs --isolated &
demo_server_pid=$!
demo_pids+=("$demo_server_pid")
for demo_port in 5183 5184 5185; do
  (cd -- "$task_root/apps/web" && exec env VITE_API_BASE_URL=http://127.0.0.1:3015 ./node_modules/.bin/vite --host 127.0.0.1 --port "$demo_port" --strictPort) &
  demo_pids+=("$!")
done
echo 'Điều phối: http://127.0.0.1:3015/demo · Ctrl+C để dừng và dọn DB RAM.'
wait "$demo_server_pid"
