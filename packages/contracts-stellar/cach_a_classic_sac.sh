#!/usr/bin/env bash
set -euo pipefail
NET=testnet
CODE=WPT

echo "== 1. Tạo và nạp ví: issuer (nhà phát hành) và investorA =="
stellar keys generate issuer    --network $NET --fund || true
stellar keys generate investorA --network $NET --fund || true
ISSUER=$(stellar keys address issuer)
INVA=$(stellar keys address investorA)
echo "ISSUER=$ISSUER"
echo "INVA=$INVA"

echo "== 2. Bật cờ trên tài khoản phát hành =="
stellar tx new set-options \
  --source issuer --network $NET \
  --set-required \
  --set-revocable \
  --set-clawback-enabled

echo "== 3. Triển khai SAC cho tài sản $CODE:$ISSUER =="
stellar contract asset deploy --asset "$CODE:$ISSUER" --source issuer --network $NET || true
SAC=$(stellar contract asset id --asset "$CODE:$ISSUER" --network $NET)
echo "SAC=$SAC"

echo "== 4. investorA lập trustline tới tài sản (bắt buộc với classic asset) =="
stellar tx new change-trust --line "$CODE:$ISSUER" --source investorA --network $NET

echo "== 5. Issuer whitelist (authorize) trustline của investorA =="
stellar tx new set-trustline-flags \
  --asset "$CODE:$ISSUER" --trustor "$INVA" \
  --set-authorize \
  --source issuer --network $NET

echo "== 6. MINT: phát hành 1.000 $CODE cho investorA qua hàm mint của SAC =="
stellar contract invoke --id "$SAC" --source issuer --network $NET -- \
  mint --to "$INVA" --amount 10000000000

echo "   balance investorA:"
stellar contract invoke --id "$SAC" --source issuer --network $NET -- \
  balance --id "$INVA"

echo "== 7. FREEZE: đóng băng investorA (gỡ authorize) =="
stellar contract invoke --id "$SAC" --source issuer --network $NET -- \
  set_authorized --id "$INVA" --authorize false

echo "== 8. Mở băng lại =="
stellar contract invoke --id "$SAC" --source issuer --network $NET -- \
  set_authorized --id "$INVA" --authorize true

echo "== 9. CLAWBACK: thu hồi cưỡng chế 100 $CODE (đốt luôn) =="
stellar contract invoke --id "$SAC" --source issuer --network $NET -- \
  clawback --from "$INVA" --amount 1000000000

echo "   balance investorA sau clawback:"
stellar contract invoke --id "$SAC" --source issuer --network $NET -- \
  balance --id "$INVA"

echo "== 10. BURN: người nắm giữ tự đốt (hoặc chuyển về issuer sẽ tự burn) =="
stellar contract invoke --id "$SAC" --source investorA --network $NET -- \
  burn --from "$INVA" --amount 1000000000

echo "Hoàn tất Cách A. Đối chiếu chi phí và đánh đổi với Cách B trong guide."
