#!/usr/bin/env bash
set -uo pipefail

ALL_PARTS=(arch markers checkpoint contracts app build e2e evm)
DEFAULT_PARTS=(arch markers checkpoint contracts app)

FAILED=()
PASSED=()

c_red() { printf '\033[31m%s\033[0m\n' "$1"; }
c_grn() { printf '\033[32m%s\033[0m\n' "$1"; }
c_yel() { printf '\033[33m%s\033[0m\n' "$1"; }
banner() { printf '\n\033[1m########## %s ##########\033[0m\n' "$1"; }

run() {
  local label="$1"; local dir="$2"; shift 2
  banner "$label"
  if [ ! -d "$dir" ]; then
    c_yel "  BỎ QUA: không có thư mục $dir"
    return 0
  fi
  if ( cd "$dir" && "$@" ); then
    c_grn "  => PASS: $label"
    PASSED+=("$label")
  else
    c_red "  => FAIL: $label"
    FAILED+=("$label")
  fi
}

part_arch() {
  banner "LỚP 3 - 3 LUẬT KIẾN TRÚC + CẤU TRÚC REPO"
  if bash scripts/verify-arch-rules.sh; then
    c_grn "  => PASS: luật kiến trúc"; PASSED+=("luật kiến trúc")
  else
    local rc=$?
    if [ "$rc" = "2" ]; then
      c_yel "  => PASS có cảnh báo: luật kiến trúc"; PASSED+=("luật kiến trúc (có cảnh báo)")
    else
      c_red "  => FAIL: luật kiến trúc"; FAILED+=("luật kiến trúc")
    fi
  fi
}

part_markers() {
  run "LỚP 3 - ĐIỂM CẮM (marker)" . \
      node scripts/scan-pending.mjs --check
}

part_checkpoint() {
  run "LỚP 3 - KHUÔN CHECKPOINT" . \
      node scripts/check-checkpoint.mjs --in-progress
}

part_contracts() {
  run "LỚP 1 - SPEC TEST CONTRACT EVM" packages/contracts-evm \
      npx hardhat test

  c_yel "  (Soroban: tạm dừng ở khâu kiểm chứng, không cần chạy — mã nguồn Rust giữ nguyên)"
}

part_app() {
  run "APP - TYPECHECK" app npm run typecheck
  run "APP - LINT"      app npx eslint .
  run "APP - VITEST"    app npm test
}

part_build() {
  run "APP - BUILD BẢN PHÁT HÀNH" app npm run build
}

part_e2e() {
  run "APP - E2E (PLAYWRIGHT)" app npx playwright test
}

part_evm() {
  run "EVM - BUILD BẢN HARDHAT" app \
      env NEXT_DIST_DIR=.next-hardhat NEXT_PUBLIC_DEFAULT_CHAIN=hardhat-local npm run build
  case " ${FAILED[*]:-} " in *" EVM - BUILD BẢN HARDHAT "*) return 0;; esac

  trap 'bash scripts/evm-local.sh down >/dev/null 2>&1' EXIT
  run "EVM - DỰNG CHUỖI MỚI" . bash scripts/evm-local.sh reset
  case " ${FAILED[*]:-} " in
    *" EVM - DỰNG CHUỖI MỚI "*) ;;
    *) run "EVM - E2E PROJECT HARDHAT" app env E2E_CHAIN=hardhat-local npx playwright test ;;
  esac
  bash scripts/evm-local.sh down
  trap - EXIT
}

list_parts() {
  echo "Các phần gọi riêng được:"
  for p in "${ALL_PARTS[@]}"; do
    local mark="  "
    case " ${DEFAULT_PARTS[*]} " in *" $p "*) mark="* ";; esac
    echo "  ${mark}${p}"
  done
  echo
  echo "  * = thuộc bộ mặc định (chạy khi không truyền tham số)"
}

is_known_part() {
  case " ${ALL_PARTS[*]} " in *" $1 "*) return 0;; *) return 1;; esac
}

if [ "${1:-}" = "--list" ] || [ "${1:-}" = "-l" ]; then
  list_parts
  exit 0
fi

if [ "${1:-}" = "--help" ] || [ "${1:-}" = "-h" ]; then
  awk 'NR==2 { inside=1; next } inside && /^# ={10,}/ { exit } inside { sub(/^# ?/, ""); print }' "$0"
  exit 0
fi

if [ "$#" -gt 0 ]; then
  SELECTED=("$@")
  for p in "${SELECTED[@]}"; do
    if ! is_known_part "$p"; then
      c_red "Không có phần tên \"$p\"."
      list_parts
      exit 2
    fi
  done
else
  SELECTED=("${DEFAULT_PARTS[@]}")
fi

if [ ! -d app/src ] || [ ! -d packages ]; then
  c_red "Phải chạy từ gốc repo bidv-rwa-tokenize."
  exit 1
fi

for p in "${SELECTED[@]}"; do
  "part_$p"
done

banner "TỔNG KẾT"
echo "  Phần đã chạy: ${SELECTED[*]}"
echo "  Đạt:     ${#PASSED[@]}"
for p in "${PASSED[@]:-}"; do [ -n "$p" ] && echo "    PASS  $p"; done
echo "  Không đạt: ${#FAILED[@]}"
for f in "${FAILED[@]:-}"; do [ -n "$f" ] && c_red "    FAIL  $f"; done

printf '\n'
node scripts/scan-pending.mjs || c_yel "  (không in được bảng điểm cắm - xem scripts/scan-pending.mjs)"

printf '\n'
if [ "${#FAILED[@]}" -gt 0 ]; then
  c_red "  => CHƯA ĐẠT. Sửa các mục FAIL trước khi nộp checkpoint."
  exit 1
fi
c_grn "  => ĐẠT các phần đã chạy: ${SELECTED[*]}"
