#!/usr/bin/env bash
set -euo pipefail
# Usage: tools/mobile/install-dev.sh DEVICE_SERIAL
# Requires an already authorized ADB device; never changes pairing/permissions.
serial=${1:?Cần serial từ adb devices}
repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
adb -s "$serial" get-state
adb -s "$serial" reverse tcp:3000 tcp:3000
cd "$repo/apps/mobile"
flutter analyze --no-pub
flutter test --no-pub
flutter build apk --debug --no-pub --target-platform android-arm64 --split-per-abi --dart-define=API_BASE_URL=http://127.0.0.1:3000
adb -s "$serial" install -r build/app/outputs/flutter-apk/app-arm64-v8a-debug.apk
adb -s "$serial" shell am start -n com.loca.loca_mobile/.MainActivity
