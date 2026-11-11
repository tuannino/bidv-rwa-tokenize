# FE-UX-09 — Bằng chứng kiểm chứng bản cuối

Lệnh script chạy từ gốc repo; lệnh Playwright chạy trong `app`. Giữ nguyên đầu ra, kể cả mã màu ANSI.

## Bộ kiểm mặc định trước PR

```text
$ bash scripts/run-local-all.sh

[1m########## LỚP 3 - 3 LUẬT KIẾN TRÚC + CẤU TRÚC REPO ##########[0m

[1mLUẬT 1 - Mọi tương tác chain đi qua ILedgerPort[0m
[32m  PASS  viem/ethers không xuất hiện ngoài app/src/lib[0m
[32m  PASS  Không có lời gọi contract trực tiếp trong components/ và app/[0m

[1mLUẬT 2 - Mọi thao tác ký đi qua ISigner[0m
[32m  PASS  SERVER_SIGNER_PRIVATE_KEY chỉ đọc ở env.ts và server.signer.ts[0m
[33m  WARN  process.env đọc ngoài lib/config (kiểm tra xem có phải biến công khai):[0m
        app/src/lib/ledger/postgres-mock-state.store.ts:85:      if (process.env.NODE_ENV !== 'test' && process.env.VITEST !== 'true') {
        app/src/lib/signer/index.ts:40:  const kind = process.env.SIGNER_KIND === 'fireblocks' ? 'fireblocks' : 'server';
[32m  PASS  app/.env bị gitignore (không lọt vào commit)[0m
[32m  PASS  Không có private key dạng hex 64 ký tự nhúng trong mã nguồn[0m

[1mLUẬT 3 - Mọi kiểm quyền đi qua RBAC can()[0m
[32m  PASS  Không có so sánh role cứng ngoài lib/rbac[0m
[32m  PASS  actions/bank.ts có 7 server action (guard nằm ở tầng service, xem lớp 1)[0m
[32m  PASS  Bảng quyền không teo lại so với origin/dev (40 -> 40 hành động)[0m

[1mMỘT NGUỒN SỰ THẬT - ABI và địa chỉ contract[0m
[32m  PASS  Không có ABI nhúng trong app/src (chỉ dùng từ packages/shared)[0m
[33m  WARN  Địa chỉ EVM hardcode trong app/src (xác nhận có chủ đích):[0m
        app/src/components/pages/mint.tsx:206:                placeholder="0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
        app/src/components/pages/mint.tsx:212:                <span className="font-code">0x70997970C51812dc3A010C7d01b50e0d17dc79C8</span>
        app/src/lib/signer/server.signer.ts:24:      account = { address: '0x0000000000000000000000000000000000000001', type: 'json-rpc' };
[32m  PASS  Không có contract ID Stellar hardcode trong app/src[0m

[1mKHÔNG SỬA CONTRACT ĐÃ PASS TEST[0m
[33m  WARN  Chưa đặt BASE_REF nên bỏ qua so sánh contract. Dùng: BASE_REF=<commit> bash scripts/verify-arch-rules.sh[0m
[32m  PASS  Contract chính không import từ trex/ (toolchain tách biệt)[0m

[1mCHAIN ĐƯỢC PHÉP - Polygon đã loại bỏ vĩnh viễn[0m
[32m  PASS  Không còn tham chiếu Polygon/Amoy/Mumbai (ngoài comment)[0m

[1mKÝ HIỆU TOKEN - WPT / VNDB (ký hiệu cũ SPT / tVND đã bỏ)[0m
[32m  PASS  Không còn ký hiệu cũ SPT / tVND[0m

[1mCẤU TRÚC SPEC VÀ STEERING[0m
[32m  PASS  Có .kiro/steering[0m
[32m  PASS  Có .kiro/specs[0m
[32m  PASS  Có docs[0m
[32m  PASS  spec p4-mint-testnet đủ 3 file[0m
[32m  PASS  spec p7-profit-distribution đủ 3 file[0m
[32m  PASS  spec p12-redemption đủ 3 file[0m
[32m  PASS  app/package-lock.json đã được commit (npm ci trong Docker chạy được)[0m

[1mTỔNG KẾT[0m
  PASS: 20   FAIL: 0   WARN: 3
[33m  => ĐẠT nhưng có 3 cảnh báo cần xác nhận có chủ đích.[0m
[33m  => PASS có cảnh báo: luật kiến trúc[0m

[1m########## LỚP 3 - ĐIỂM CẮM (marker) ##########[0m
Marker hợp lệ: 4 điểm cắm, 2 điểm chặn, 45 bước luồng. Không có lỗi.
[32m  => PASS: LỚP 3 - ĐIỂM CẮM (marker)[0m

[1m########## LỚP 3 - KHUÔN CHECKPOINT ##########[0m
BỎ QUA  FE-UX-09: chưa có docs/CHECKPOINT_FEUX09.md — chưa viết thì chưa kiểm được khuôn.
[32m  => PASS: LỚP 3 - KHUÔN CHECKPOINT[0m

[1m########## LỚP 1 - SPEC TEST CONTRACT EVM ##########[0m
◇ injected env (7) from .env // tip: ⌁ auth for agents [www.vestauth.com]


  BE-13 - bảng số khoá vault dùng chung với mock
    ✔ op05: Bảng số OP-05: PERCENT 20%, mua 100, bán 40, chốt kỳ 1.000.000, rút 50%. Giá 100.000 VNDB/WPT. (452ms)
    ✔ rounding-pending: Làm tròn xuống như Math.mulDiv, netProceeds chặn ở 0 khi bán theo giá cao hơn, FIXED đổi sang PERCENT trước kỳ đầu, tỷ lệ chờ sau kỳ đầu, khoá vượt số dư. (81ms)

  RWA năng lượng tái tạo — chu kỳ đầu-cuối
    ✔ Mint: chỉ MINTER mint được và chỉ mint cho ví đã KYC
    ✔ Chuyển nhượng có kiểm soát: chặn ví chưa KYC và ví bị đóng băng
    ✔ Clawback: agent thu hồi WPT từ ví bị băng về ví thu hồi
    ✔ Snapshot công bằng: chuyển nhượng SAU khi chốt kỳ không đổi phần được chia của kỳ đó
    ✔ Tính & chia lợi nhuận: preview đúng, claim đúng, không claim hai lần (47ms)
    ✔ Đóng kỳ: sau thời hạn nhận, phần chưa nhận trở về quỹ chưa phân bổ
    ✔ Hoàn vốn: đốt WPT đổi VND theo tỷ giá; giảm tổng cung
    ✔ Hai kỳ liên tiếp: cơ cấu sở hữu đổi giữa hai kỳ, mỗi kỳ chia theo snapshot của kỳ đó

  OP-04 — cấp phí Sepolia
    ✔ từ chối chain khác Sepolia trước khi có thể ký
    ✔ từ chối ví mẫu từ nguồn chung và Hardhat #0, kể cả khác hoa thường
    ✔ chỉ bù phần thiếu, dùng số nguyên và làm tròn phí lên
    ✔ đủ số dư thì không tạo signer và không gửi
    ✔ --dry-run thiếu phí cũng không đọc khóa hoặc gửi giao dịch
    ✔ gửi đúng phần thiếu, gắn chain Sepolia và chờ receipt
    ✔ tham số phải chọn một chế độ và số ETH phải dương
    ✔ phân loại lỗi an toàn, không lộ URL hay thân lỗi RPC
    ✔ báo riêng thiếu khóa cấp phí
    ✔ báo riêng số dư tài khoản tổng không đủ

  OP-04 — preflight phí ví ký
    ✔ thiếu phí in lệnh nạp tổng số dư yêu cầu, script sẽ chỉ bù phần thiếu
    ✔ báo đủ khi số dư ví ký đủ deploy + whitelist + một vòng trình diễn

  OP-05 ca 2: ước phí theo thao tác và theo ví gửi
    ✔ mỗi thao tác có gas lớn hơn 0 khi mô phỏng, số giao dịch khớp bảng; demo-cycle bằng tổng
    ✔ bảng in theo thao tác, mỗi dòng ghi ví gửi; --dry-run không cần khoá tổng
    ✔ bỏ thao tác cũ cycle, mint, burn

  Oracle sản lượng điện + chia lợi nhuận theo công thức
    ✔ Công thức lợi nhuận: gross = kWh×giá, net = gross−opex, chia = net×share
    ✔ Đa xác nhận: cần đủ 2 reporter khớp số liệu mới chốt; số liệu lệch bị từ chối
    ✔ Tạo đợt chia từ oracle rồi nhà đầu tư nhận đúng theo tỷ lệ nắm giữ
    ✔ Không chia được khi oracle chưa chốt, và không chia trùng một kỳ
    ✔ opex vượt doanh thu => lợi nhuận chia = 0 (không âm)

  SC-02 - Phát hành EVM khóa theo ví SPV
    ✔ lần đầu ghi ví, cờ, số dư và phát đúng sự kiện (52ms)
    ✔ lần đầu chỉ chạy một lần, kể cả sau khi đốt hết
    ✔ mint thường bị chặn trước lần đầu và khi nhắm ví khác SPV
    ✔ thiếu MINTER_ROLE không được phát hành và không ghi cờ
    ✔ ví 0 và số lượng 0 bị chặn bằng custom error, không ghi cờ
    ✔ ví chưa whitelist bị hook chặn và hoàn nguyên ví/cờ
    ✔ ví bị đóng băng bị hook chặn và hoàn nguyên ví/cờ
    ✔ token tạm dừng bị hook chặn và hoàn nguyên ví/cờ

  SC-03 - OrderSettlement
    ✔ ca 1: triển khai nối đúng vault, token, giá và matcher duy nhất (73ms)
    ✔ ca 2: mua chuyển đủ hai chân, chỉ vault phát OrderSettled và matcher không giữ tiền
    ✔ ca 3: bán chuyển đủ hai chân và giảm thu ròng
    ✔ ca 4: giá đổi giữa đặt và khớp bị từ chối trước khi chuyển
    ✔ ca 5: đổi giá cần vai, cấm zero và phát đúng sự kiện
    ✔ ca 6: gửi lại mua, mua permit và bán đều báo OrderAlreadySettled đầu tiên
    ✔ ca 7: bốn lỗi chiều mua hoàn nguyên cả hai chân
    ✔ ca 8: bốn lỗi chiều bán hoàn nguyên cả hai chân
    ✔ ca 9: phần khoá lớn hơn số dư không chặn bán lại
    ✔ ca 10: permit VNDB chạy, ràng buộc value và bỏ qua permit đã dùng
    ✔ ca 11: permit WPT chạy và chữ ký gửi trước vẫn dùng được
    ✔ ca 12: pause chặn bốn đường lệnh nhưng không chặn giá hay vault
    ✔ ca 13: bốn đường lệnh và pause đều bị chặn đúng vai
    ✔ ca 14: thay phiên bản giữ dấu orderRef ở vault
    ✔ ca 15: module gọi lồng sell bị đúng ReentrancyGuardReentrantCall

  SC-06 - ProfitDistributor: quỹ chia một chiều
    ✔ ca 1: tạo kỳ từ quỹ lấy đúng phần chưa phân bổ, tra được theo nhãn
    ✔ ca 2: nhãn rỗng, nhãn trùng, quỹ chưa phân bổ 0, tổng cung 0 đều revert
    ✔ ca 3: không tính trùng, kỳ sau chỉ lấy tiền nạp thêm, trả hết hai kỳ không thiếu tiền
    ✔ ca 4: đóng kỳ sau hạn trả phần còn lại về quỹ, kỳ sau lấy lại được
    ✔ ca 5: đóng trước hạn, đóng hai lần, ví thiếu vai admin đều revert; kỳ đã trả hết đóng với 0
    ✔ ca 6: không còn đường rút, VNDB chỉ ra khỏi quỹ cho ví được chia
    ✔ ca 7: bất biến sổ dự trữ sau mỗi bước của một chuỗi ngẫu nhiên có hạt giống cố định (190ms)
    ✔ ca 8: createDistribution kéo tiền cũng cộng dự trữ; trộn hai cách vẫn đúng ca 3
    ✔ ca 9: phần của SPV vào vault, netProceeds của vault không đổi (46ms)

  SC-07 - công cụ an toàn
    ✔ ca 25: P4 cũ dừng trước giao dịch khi chưa Mint đầu
    ✔ OP-05 ca 5: chặn cứng khi address book của chain có SpvPaymentVault, không cần signer

  SC-07 - SpvPaymentVault: luật khoá và quyết toán
    ✔ ca 1: triển khai an toàn ở UNSET và chưa cấp matcher (49ms)
    ✔ ca 2: PERCENT kỳ đầu bám theo thu ròng sau từng lệnh (56ms)
    ✔ ca 3: thu ròng dừng ở 0 thay vì âm
    ✔ ca 4: FIXED không chặn mua lại và số rút được chặn ở 0
    ✔ ca 5: chốt kỳ lưu phần khoá và không đổi sau lệnh mới
    ✔ ca 6: tỷ lệ sau chốt chỉ áp ở kỳ tiếp theo
    ✔ ca 7: trước lần chốt đầu tỷ lệ mới có hiệu lực ngay
    ✔ ca 8: FIXED hiệu lực ngay và không thể quay về UNSET
    ✔ ca 9: mã kỳ tuần tự ở mọi chế độ
    ✔ ca 10: tỷ lệ tối đa và mulDiv xử lý số lớn
    ✔ ca 11: orderRef dùng đúng một lần cho cả hai chiều
    ✔ ca 12: số lượng, giá và thành tiền phải khớp
    ✔ ca 13: mọi hàm ghi được chặn đúng vai
    ✔ ca 14: chỉ rút phần được phép tới ví nhận đã xác minh
    ✔ ca 15: pause chỉ chặn rút, không chặn quyết toán và chốt kỳ

  SC-07 - SpvPaymentVault: nguyên tử và tương tác hợp đồng
    ✔ ca 16: matcher kéo chân vào và quyết toán nguyên tử (81ms)
    ✔ ca 17: vault phải đăng ký danh tính trước mint và chân WPT vào (55ms)
    ✔ ca 18: lợi nhuận phần SPV tăng số dư/rút được nhưng không đổi thu ròng
    ✔ ca 19: agent WPT và burner VNDB vẫn chạm được tài sản vault
    ✔ ca 20: module gọi lồng làm hoàn nguyên toàn bộ settleBuy

  SC-09 - ERC-3643 core
    IdentityRegistry
      ✔ đăng ký lặp lại được, cập nhật quốc gia và xoá xác minh
      ✔ chỉ AGENT_ROLE được sửa sổ và batch bắt buộc hai mảng cùng độ dài
    ModularCompliance
      ✔ không module thì cho qua; AllowAll cho qua; RejectAll chặn; gỡ thì cho qua
      ✔ chỉ token đã gắn gọi được ba action
    ProjectToken
      ✔ khớp selector và topic của phần IToken T-REX v4.1.6 đã hiện thực
      ✔ chỉ ví đã xác minh được nhận/chuyển; xoá danh tính chặn ngay
      ✔ bộ luật RejectAll chặn đúng lỗi và gỡ module thì chuyển lại được
      ✔ đóng băng toàn phần và một phần; cưỡng chế tự mở đúng phần cần dùng
      ✔ pause/unpause chặn và mở chuyển; chỉ PAUSER_ROLE gọi được
      ✔ thiếu sổ danh tính hoặc bộ luật báo custom error rõ
    ERC-2612 permit
      ✔ VNDB: helper ký đúng domain; permit, transferFrom, expiry, sai signer và replay
      ✔ WPT: permit độc lập KYC nhưng transferFrom vẫn qua identity và compliance (47ms)

  SC-10 - ProfitDistributor
    ✔ ca 1: claim kỳ A sau quét không lấy quỹ kỳ B (60ms)
    ✔ ca 2: distributeTo kỳ đã đóng revert cả lô
    ✔ ca 3: đúng deadline và sau deadline chưa quét không nhận được
    ✔ ca 4: đóng kỳ chỉ sau hạn, đóng một lần, kỳ đã chi hết vẫn đóng được
    ✔ ca 5: đổi claimWindow không đổi hạn kỳ cũ
    ✔ ca 6: hai kỳ mở, tự nhận và chia lô không trả trùng hay vượt quỹ

  SC-10 - callbacks cưỡng chế
    ✔ ca 7: module đếm đúng sau mint, transfer, forcedTransfer, agent burn và batch (69ms)
    ✔ ca 8: RejectAll chặn đường thường, cưỡng chế bỏ kiểm nhưng vẫn báo module
    ✔ ca 9: chưa gắn bộ luật thì cưỡng chế revert ComplianceNotSet (71ms)

  SC-10 - CH-1 cap cố định
    ✔ cap: lần đầu vượt trần bị chặn và không ghi mốc, đúng trần được phép (45ms)
    ✔ cap: mint bổ sung không vượt trần, đốt rồi chỉ mint bù trong trần (52ms)
    ✔ cap: không cho triển khai cap bằng 0

  SPEC P12 - Tất toán WPT sang VNDB
    Cấu hình của ngân hàng
      ✔ P12-1: MANAGER đặt được tỷ giá
      ✔ P12-2: tỷ giá 0 bị từ chối
      ✔ P12-3: ví không có MANAGER_ROLE không đặt được tỷ giá
      ✔ P12-4: nạp kho làm tăng thanh khoản VNDB của hợp đồng
      ✔ P12-5: quote tính đúng theo tỷ giá
    Luồng tất toán thành công
      ✔ P12-6: đổi WPT lấy VNDB đúng quote, WPT bị đốt, tổng cung giảm
      ✔ P12-7: tất toán một phần thì phần còn lại vẫn giữ
      ✔ P12-8: thanh khoản kho giảm đúng số đã trả
    Các ca bị chặn
      ✔ P12-9: đang tạm dừng thì không tất toán được
      ✔ P12-10: số lượng 0 bị từ chối
      ✔ P12-11: ví chưa KYC không tất toán được
      ✔ P12-12: kho VNDB thiếu thì từ chối và KHÔNG đốt WPT
      ✔ P12-13: THIẾU APPROVE thì tất toán thất bại (bẫy hay gặp của bản EVM)
      ✔ P12-14: approve thiếu so với số muốn tất toán thì thất bại
    Rút thanh khoản
      ✔ P12-15: MANAGER rút được VNDB dư khỏi kho
      ✔ P12-16: ví không có quyền không rút được kho

  SPEC P4 - Phát hành WPT
    Whitelist (điều kiện tuân thủ trước khi phát hành)
      ✔ P4-1: AGENT đăng ký được ví, isVerified phản ánh đúng
      ✔ P4-2: whitelist theo lô cho nhiều ví cùng lúc
      ✔ P4-3: ví KHÔNG có AGENT_ROLE không được whitelist
    Mint
      ✔ P4-4: phát hành lần đầu vào SPV đã whitelist làm tăng số dư và tổng cung
      ✔ P4-5: phát hành lần đầu vào SPV CHƯA whitelist bị chặn
      ✔ P4-6: ví KHÔNG có MINTER_ROLE không mint được
      ✔ P4-7: mint 0 sau lần đầu không làm đổi tổng cung
    Đóng băng và tạm dừng (ràng buộc tuân thủ)
      ✔ P4-8: ví bị đóng băng không nhận được token phát hành
      ✔ P4-9: khi tạm dừng toàn hệ thì không phát hành được
      ✔ P4-10: chuyển nhượng đòi CẢ HAI đầu đã whitelist
    Thu hồi cưỡng chế (clawback / forcedTransfer)
      ✔ P4-11: AGENT đốt cưỡng chế làm giảm tổng cung
      ✔ P4-12: forcedTransfer chuyển được kể cả khi bên gửi bị đóng băng
      ✔ P4-13: forcedTransfer sang ví chưa KYC bị chặn
    Thông tin token
      ✔ P4-14: decimals của bản EVM là 0 (đơn vị nguyên)
      ✔ P4-15: ký hiệu token là WPT và VNDB

  SPEC P7 - Chia lợi tức
    Tạo kỳ chia (nhánh nhập tay)
      ✔ P7-1: tạo kỳ chốt snapshot và ghi đúng tổng cung tại snapshot
      ✔ P7-2: kho VNDB được kéo vào hợp đồng khi tạo kỳ
      ✔ P7-3: amount = 0 bị từ chối
      ✔ P7-4: không có token đang lưu hành thì không tạo được kỳ
      ✔ P7-5: ví không có DISTRIBUTOR_ROLE không tạo được kỳ
      ✔ P7-6: thiếu SNAPSHOT_ROLE thì tạo kỳ thất bại (bẫy triển khai hay gặp)
    Tính phần chia theo snapshot
      ✔ P7-7: phần chia đúng tỷ lệ nắm giữ tại thời điểm chốt
      ✔ P7-8: MUA SAU KHI CHỐT không được chia kỳ đó
      ✔ P7-9: ví không nắm giữ token được chia 0
      ✔ P7-10: previewClaim trả 0 sau khi đã nhận
    Nhận lợi tức - mô hình pull
      ✔ P7-11: nhà đầu tư tự nhận và số dư VNDB tăng đúng
      ✔ P7-12: nhận lần hai không trả thêm tiền
      ✔ P7-13: nhận kỳ không tồn tại bị từ chối
    Nhận lợi tức - mô hình push (ngân hàng chia hộ)
      ✔ P7-14: ngân hàng chia hộ cho danh sách nhà đầu tư
      ✔ P7-15: ví không có quyền không được chia hộ
    Nhánh oracle (sản lượng điện)
      ✔ P7-16: oracle tính đúng doanh thu gộp, ròng và phần chia
      ✔ P7-17: tạo kỳ từ oracle dùng đúng số phần chia của oracle
      ✔ P7-18: oracle chưa chốt kỳ thì không tạo được đợt chia
      ✔ P7-19: một kỳ oracle không tạo đợt chia hai lần
      ✔ P7-20: hai reporter nộp số liệu KHÁC nhau bị chặn (chống thao túng)
      ✔ P7-21: kỳ đã chốt thì không sửa số liệu được
    Đóng kỳ sau thời hạn nhận
      ✔ P7-22: chưa hết hạn thì không đóng được
      ✔ P7-23: hết hạn thì phần chưa ai nhận trở về quỹ chưa phân bổ


  162 passing (4s)

[32m  => PASS: LỚP 1 - SPEC TEST CONTRACT EVM[0m
[33m  (Soroban: tạm dừng ở khâu kiểm chứng, không cần chạy — mã nguồn Rust giữ nguyên)[0m

[1m########## APP - TYPECHECK ##########[0m

> app@0.1.0 typecheck
> tsc --noEmit

[32m  => PASS: APP - TYPECHECK[0m

[1m########## APP - LINT ##########[0m

/home/tuanlh/.codex/worktrees/03a6/bidv-rwa-tokenize/app/test/helpers/fake-fireblocks.ts
  86:48  warning  '_call' is defined but never used  @typescript-eslint/no-unused-vars

✖ 1 problem (0 errors, 1 warning)

[32m  => PASS: APP - LINT[0m

[1m########## APP - VITEST ##########[0m

> app@0.1.0 test
> vitest --run


 RUN  v3.2.4 /home/tuanlh/.codex/worktrees/03a6/bidv-rwa-tokenize/app

 ✓ test/fix-07-evm-log-decode.test.ts (7 tests) 342ms
 ✓ test/postgres-init-isolation.test.ts (5 tests) 743ms
   ✓ khởi tạo Postgres không chờ I/O của lượt khác > A chưa xong nhưng B vẫn đọc được bằng Client riêng  450ms
 ✓ test/postgres-request-client.test.ts (6 tests) 657ms
   ✓ khởi tạo nhanh trên Client của request > lược đồ và seed đủ thì không BEGIN, không INSERT và chỉ dùng một Client  354ms
 ✓ test/issuance-service.test.ts (27 tests) 417ms
   ✓ ca 4 — phát hành đúng tổng cung lấy từ bảng dự án > phát hành đúng con số trong Project, không phải con số nào truyền vào  330ms
 ✓ test/demo-payment.test.ts (19 tests) 487ms
   ✓ ca 1 — cờ bật, Giao dịch viên nạp thành công > không đặt cờ thì dùng mặc định PoC và vẫn nạp được  352ms
 ✓ test/seller-channel.test.ts (10 tests) 518ms
   ✓ ca 1 — Tổng quan đủ sáu khối, số liệu lấy từ nghiệp vụ > nguồn cung khớp màn Giao dịch viên (getIssuanceStatus) và chuỗi  490ms
 ✓ test/ops-transactions.test.ts (7 tests) 521ms
   ✓ FE-06 — sổ lệnh vận hành > lọc từng tiêu chí, trả danh sách nhà đầu tư và phân trang thật  485ms
 ✓ test/config-service.test.ts (37 tests) 541ms
   ✓ ca 1 — giá trong cơ sở dữ liệu bằng giá quotePurchase trả về > trạng thái khởi tạo: hai nguồn đã khớp nhau  384ms
 ✓ test/investor-trading.test.ts (20 tests) 446ms
   ✓ ca 1: nhập quá trần mua thì ô số lượng tự chặn và hiện lý do > trần do số dư chia giá: vượt 1 token bị chặn, bằng trần thì qua  351ms
 ✓ test/fe-07-price-config.test.ts (3 tests) 626ms
   ✓ FE-07 ca 7: getPriceConfigOverviewAction > trả đủ bốn khối, canEdit đúng theo vai, không thêm dòng AuditLog nào  392ms
 ✓ test/maker-checker-ui.test.ts (34 tests) 515ms
 ✓ test/token-request.test.ts (35 tests) 610ms
   ✓ BE-05: chặn duyệt Mint theo pha thu hồi > [ca 3] trước maturityDate vẫn duyệt Mint được  364ms
 ✓ test/distribution-service.test.ts (44 tests) 286ms
 ✓ test/purchase-service.test.ts (94 tests) 202ms
 ✓ test/be-05-recall.test.ts (41 tests) 698ms
   ✓ BE-05: pha và mốc ngày Việt Nam > [FE-10 ca 11] mức báo trước tối thiểu theo chain và cờ trình diễn  308ms
 ✓ test/fe-08-approval.test.ts (42 tests) 242ms
 ✓ test/fe-05-permit-order.test.ts (25 tests) 340ms
stderr | test/in-04-fireblocks.test.ts > IN-04 ca 7b: lần duyệt qua Fireblocks (bộ nhớ, chain mock trong bảng) > sau khi gọi tạo: getById luôn ném, attachCustodyTxId ném, saveTxn ném sau khi có mã: đều còn EXECUTING, không FAILED
[fireblocks] Không ghi được mã Fireblocks cho yêu cầu 0912a7b4-d5b2-4190-a061-9a44adb33b2c: ghi lỗi

 ✓ test/init-sql-generated.test.ts (1 test) 62ms
stderr | test/in-04-fireblocks.test.ts > IN-04 ca 8: đối soát qua Fireblocks > Fireblocks trả 1439 (không mã, custodyTxId null, decidedAt cũ hàng năm): giữ Đang thực hiện; KHÔNG tạo giao dịch
[fireblocks] Không ghi được mã Fireblocks cho yêu cầu 37f217b3-d6ea-4acf-a134-46c64283a78d: ghi lỗi

stderr | test/in-04-fireblocks.test.ts > IN-04 ca 8: đối soát qua Fireblocks > tra lỗi 403 (theo externalTxId) hoặc 500 (theo mã Fireblocks): giữ, câu "Chưa đọc được Fireblocks; thử lại."
[fireblocks] Không ghi được mã Fireblocks cho yêu cầu 1f3f8876-b51e-45bb-b0b2-49e88f23909f: ghi lỗi

stderr | test/in-04-fireblocks.test.ts > IN-04 ca 17: tạo xong nhưng không ghi được mã Fireblocks, Fireblocks chưa đồng bộ > lần duyệt giữ EXECUTING; đối soát nhiều lần, kể cả khi đã lâu: KHÔNG FAILED
[fireblocks] Không ghi được mã Fireblocks cho yêu cầu 8aa86776-bbf0-4366-b4c6-ba3744520d24: ghi lỗi

 ✓ test/in-04-fireblocks.test.ts (51 tests | 3 skipped) 278ms
 ✓ test/fix-03-chuoi-may-chu.test.ts (7 tests) 966ms
   ✓ FIX-03 chuỗi hiển thị trong lib > ca 1: không chuỗi nào trong lib (trừ lib/store) có gạch dài, chấm giữa, mũi tên  582ms
 ✓ test/fe-ux-03c.test.ts (6 tests) 57ms
 ✓ test/distribution-trigger.test.ts (46 tests) 205ms
 ✓ test/fe-ux-05a.test.ts (25 tests) 137ms
 ✓ test/fix-01-wallet.test.ts (45 tests | 3 skipped) 154ms
 ✓ test/store-constraints.test.ts (143 tests | 1 skipped) 65ms
stderr | test/hf-03-doc-log-evm.test.ts > HF-03: đọc sự kiện EVM qua RPC riêng, theo từng đoạn block > ca 3: một đoạn quá giới hạn thì báo lỗi LedgerError, không trả lịch sử rỗng giả
Indexer evm: nguồn chuỗi lỗi khi đồng bộ 11959727-11959750; đọc trực tiếp phần còn thiếu. InvalidRequestRpcError: JSON is not a valid request object.

URL: http://127.0.0.1:36585
Request body: {"method":"eth_getLogs","params":[{"address":["0x0da99083cD6a6B41373135CbC03cd0D3D1f86861","0x257EdD71BF2DEf7b16A2DF12e4491846973905D7"],"topics":[],"fromBlock":"0xb67daf","toBlock":"0xb67dd2"}]}

Details: Under the Free tier plan, you can make eth_getLogs requests with up to a 10 block range.
Version: viem@2.56.3
    at withRetry.delay.count.count (file:///home/tuanlh/.codex/worktrees/03a6/bidv-rwa-tokenize/app/node_modules/viem/utils/buildRequest.ts:177:25)
    at processTicksAndRejections (node:internal/process/task_queues:105:5)
    at attemptRetry (file:///home/tuanlh/.codex/worktrees/03a6/bidv-rwa-tokenize/app/node_modules/viem/utils/promise/withRetry.ts:63:22) {
  details: 'Under the Free tier plan, you can make eth_getLogs requests with up to a 10 block range.',
  docsPath: undefined,
  metaMessages: [
    'URL: http://127.0.0.1:36585',
    'Request body: {"method":"eth_getLogs","params":[{"address":["0x0da99083cD6a6B41373135CbC03cd0D3D1f86861","0x257EdD71BF2DEf7b16A2DF12e4491846973905D7"],"topics":[],"fromBlock":"0xb67daf","toBlock":"0xb67dd2"}]}'
  ],
  shortMessage: 'JSON is not a valid request object.',
  version: '2.56.3',
  code: -32600,
  [cause]: RpcRequestError: RPC Request failed.
  
  URL: http://127.0.0.1:36585
  Request body: {"method":"eth_getLogs","params":[{"address":["0x0da99083cD6a6B41373135CbC03cd0D3D1f86861","0x257EdD71BF2DEf7b16A2DF12e4491846973905D7"],"topics":[],"fromBlock":"0xb67daf","toBlock":"0xb67dd2"}]}
  
  Details: Under the Free tier plan, you can make eth_getLogs requests with up to a 10 block range.
  Version: viem@2.56.3
      at request (file:///home/tuanlh/.codex/worktrees/03a6/bidv-rwa-tokenize/app/node_modules/viem/clients/transports/http.ts:177:19)
      at processTicksAndRejections (node:internal/process/task_queues:105:5)
      at withRetry.delay.count.count (file:///home/tuanlh/.codex/worktrees/03a6/bidv-rwa-tokenize/app/node_modules/viem/utils/buildRequest.ts:163:22)
      at attemptRetry (file:///home/tuanlh/.codex/worktrees/03a6/bidv-rwa-tokenize/app/node_modules/viem/utils/promise/withRetry.ts:63:22) {
    details: 'Under the Free tier plan, you can make eth_getLogs requests with up to a 10 block range.',
    docsPath: undefined,
    metaMessages: [
      'URL: http://127.0.0.1:36585',
      'Request body: {"method":"eth_getLogs","params":[{"address":["0x0da99083cD6a6B41373135CbC03cd0D3D1f86861","0x257EdD71BF2DEf7b16A2DF12e4491846973905D7"],"topics":[],"fromBlock":"0xb67daf","toBlock":"0xb67dd2"}]}'
    ],
    shortMessage: 'RPC Request failed.',
    version: '2.56.3',
    code: -32600,
    data: undefined,
    url: 'http://127.0.0.1:36585',
    [cause]: {
      code: -32600,
      message: 'Under the Free tier plan, you can make eth_getLogs requests with up to a 10 block range.'
    }
  }
}

 ✓ test/fe-ux-02a.test.ts (10 tests) 51ms
 ✓ test/hf-03-doc-log-evm.test.ts (3 tests) 120ms
 ✓ test/fe-ux-04b.test.ts (22 tests) 64ms
 ✓ test/fe-ux-04a.test.ts (18 tests) 69ms
 ✓ test/rbac.test.ts (71 tests) 76ms
 ✓ test/fe-ux-06a.test.ts (17 tests) 103ms
 ✓ test/fe-ux-04d.test.ts (31 tests) 79ms
 ✓ test/portfolio-service.test.ts (12 tests) 54ms
 ✓ test/be-13-vault-config.test.ts (38 tests | 3 skipped) 155ms
 ✓ test/fe-ux-05b.test.ts (43 tests) 138ms
 ✓ test/env-private-key.test.ts (9 tests) 60ms
 ✓ test/token-info-read.test.ts (8 tests) 56ms
 ✓ test/be-13-withdraw.test.ts (35 tests | 3 skipped) 109ms
 ✓ test/fe-ux-03a.test.ts (4 tests) 59ms
 ✓ test/sc-06-distribution-flow.test.ts (15 tests) 111ms
 ✓ test/fe-ux-03b.test.ts (10 tests) 67ms
 ✓ test/fix-02.test.ts (17 tests) 99ms
 ✓ test/fe-ux-05c.test.ts (31 tests) 82ms
 ✓ test/uiux-02-dau-man.test.ts (11 tests) 44ms
 ✓ test/check-checkpoint.test.ts (25 tests) 32ms
 ✓ test/pending-markers.test.ts (24 tests) 39ms
 ✓ test/fe-08-store.test.ts (10 tests | 1 skipped) 20ms
 ✓ test/be-13-seller.test.ts (4 tests) 63ms
 ✓ test/wallet-status.test.ts (30 tests) 40ms
 ✓ test/fe-ux-02b.test.ts (14 tests) 70ms
 ✓ test/fe-ux-06b.test.ts (24 tests) 63ms
 ✓ test/fix-09.test.ts (15 tests) 58ms
 ✓ test/fe-23-payment-withdraw.test.ts (29 tests | 2 skipped) 81ms
 ✓ test/issue-price-single-source.test.ts (16 tests) 56ms
 ✓ test/hf-01-hieu-nang.test.ts (4 tests) 17ms
 ✓ test/mock-ledger.test.ts (63 tests) 61ms
 ✓ test/indexer-sync.test.ts (11 tests) 26ms
 ✓ test/fe-10-recall-ui.test.ts (10 tests) 25ms
 ✓ test/fix-08.test.ts (19 tests) 35ms
 ✓ test/be-13-mock-vault.test.ts (11 tests) 31ms
 ✓ test/uiux-01.test.ts (12 tests) 46ms
 ✓ test/fix-05-tong-quan.test.ts (7 tests | 1 skipped) 33ms
 ✓ test/sc-06-distribution-mock.test.ts (7 tests) 25ms
 ✓ test/fix-04-noi-du-lieu-that.test.ts (11 tests) 46ms
 ✓ test/abi-contract-sync.test.ts (16 tests) 15ms
 ✓ test/four-roles-routes.test.ts (25 tests) 14ms
 ✓ test/fe-ux-04c.test.ts (21 tests) 55ms
 ✓ test/purchase-state.test.ts (19 tests) 10ms
 ✓ test/token-info-route.test.ts (6 tests) 25ms
 ✓ test/sepolia-project-seed.test.ts (3 tests) 14ms
 ✓ test/op-05-db-check-sql.test.ts (2 tests) 5ms
 ✓ test/account-info.test.ts (8 tests) 73ms
 ✓ test/evm-address-env.test.ts (5 tests) 5ms
 ✓ test/build-info.test.ts (6 tests) 6ms
 ✓ test/receipt-timeout.test.ts (5 tests) 4ms
 ✓ test/order-ref.test.ts (3 tests) 4ms
 ✓ test/fe-ux-07c.test.ts (4 tests) 11ms
 ✓ test/fe-ux-07a.test.ts (24 tests) 31ms
 ✓ test/seller-vault.test.ts (2 tests) 26ms
 ✓ test/mock-ledger-factory.test.ts (3 tests) 21ms
 ✓ test/fe-ux-08.test.ts (23 tests) 22ms
 ✓ test/fe-ux-07b.test.ts (15 tests) 41ms
 ↓ test/be-13-postgres-upgrade.test.ts (1 test | 1 skipped)
 ✓ test/mock-ledger-state-store.test.ts (13 tests | 6 skipped) 16ms
 ↓ test/be-05-recall-postgres.test.ts (2 tests | 2 skipped)
 ✓ test/account-profile.test.ts (9 tests) 17ms
 ✓ test/four-roles-shell.test.ts (19 tests) 17ms
 ✓ test/op07-chain-scope.test.ts (2 tests | 1 skipped) 3ms
 ↓ test/fe-05-permit-postgres.test.ts (2 tests | 2 skipped)
 ✓ test/fe-05-permit-domain.test.ts (9 tests) 24ms
 ✓ test/server-signer.test.ts (4 tests) 17ms
 ↓ test/postgres-seed.test.ts (1 test | 1 skipped)
 ✓ test/evm-issuance.test.ts (14 tests | 13 skipped) 10ms
 ↓ test/evm-indexer.test.ts (1 test | 1 skipped)
 ✓ test/vault.test.ts (6 tests | 3 skipped) 11ms
 ↓ test/hf-04-chot-ky-evm.test.ts (1 test | 1 skipped)
 ↓ test/in-04-fireblocks-evm.test.ts (3 tests | 3 skipped)
 ↓ test/be-13-vault-evm.test.ts (5 tests | 5 skipped)
 ↓ test/fe-05-permit-evm.test.ts (8 tests | 8 skipped)
 ↓ test/fe-07-price-evm.test.ts (1 test | 1 skipped)
 ↓ test/evm-order-settlement.test.ts (10 tests | 10 skipped)
 ↓ test/fe-08-approval-evm.test.ts (8 tests | 8 skipped)
 ↓ test/be-05-recall-evm.test.ts (1 test | 1 skipped)
 ↓ test/op-05-demo-cycle-evm.test.ts (8 tests | 8 skipped)
 ↓ test/sc-06-distribution-evm.test.ts (10 tests | 10 skipped)

 Test Files  90 passed | 15 skipped (105)
      Tests  1757 passed | 102 skipped (1859)
   Start at  10:45:46
   Duration  6.59s (transform 7.44s, setup 0ms, collect 76.44s, tests 13.08s, environment 21ms, prepare 9.19s)

[32m  => PASS: APP - VITEST[0m

[1m########## TỔNG KẾT ##########[0m
  Phần đã chạy: arch markers checkpoint contracts app
  Đạt:     7
    PASS  luật kiến trúc (có cảnh báo)
    PASS  LỚP 3 - ĐIỂM CẮM (marker)
    PASS  LỚP 3 - KHUÔN CHECKPOINT
    PASS  LỚP 1 - SPEC TEST CONTRACT EVM
    PASS  APP - TYPECHECK
    PASS  APP - LINT
    PASS  APP - VITEST
  Không đạt: 0

ĐIỂM CẮM ĐANG CHỜ

AU-01  (1 điểm cắm)
  [cắm]   app/src/app/actions/session.ts:34  setDemoRole đã sẵn: đặt cookie vai rồi refresh, KHÔNG điều hướng — dùng được để nối phiên SIWE mà giữ người dùng ở lại trang đang mở

FE-09  (2 điểm cắm)
  [cắm]   app/src/app/actions/distribution.ts:76  đã sẵn đầu cuối ở `getDistributionPeriod`: tra kỳ theo `periodKey` hoặc `periodId`, trả trạng thái kỳ kèm số hồ sơ theo từng trạng thái, tổng đã chi và số hồ sơ còn phải chi. Kiểm quyền `reconcile:read` nên hai vai vận hành đọc được và nhà đầu tư thì không. Hàm chỉ đọc và KHÔNG ghi sổ kiểm toán, nên màn theo dõi gọi lại theo chu kỳ được mà không nhấn chìm sổ
  [cắm]   app/src/lib/signer/wallet.signer.ts:10  đã sẵn: `ISigner` dựng từ provider EIP-1193 của ví, account dạng `json-rpc` nên KHÔNG giữ khóa, thiếu ví thì ném `SignerUnavailableError` có hướng dẫn. FE-05 đã dùng hàm này để ký permit (`wallet-permit.ts`); FE-09 và FE-11 dùng lại đúng hàm này cho nút ký của họ

IN-02  (1 điểm cắm)
  [cắm]   app/src/lib/bank/distribution-trigger.service.ts:302  đã sẵn đầu cuối cách phát hiện bằng hỏi định kỳ: đọc `unallocatedProfit` của quỹ, có chặn ngưỡng tối thiểu và phát hiện quỹ hụt so với dự trữ ở `runDistributionCycle`. IN-02 chỉ cần đổi NGUỒN tín hiệu sang sự kiện `Transfer` vào quỹ do Indexer đọc được; kết cục vẫn là `AWAITING_APPROVAL` cho tới khi Kiểm soát viên duyệt

SC-04  (2 điểm chặn)
  [chặn]  app/src/lib/ledger/evm.adapter.ts:1216  nợ kỹ thuật của bản tất toán đầy đủ: giá NAV và chi trả trên chuỗi
  [chặn]  app/src/lib/ledger/evm.adapter.ts:1222  nợ kỹ thuật của bản tất toán đầy đủ: giá NAV và chi trả trên chuỗi

LUỒNG NGHIỆP VỤ (marker @flow)

distribute  (24 bước)
   1  app/src/app/actions/distribution.ts:39                 nhận yêu cầu mở màn chia: tổng quan, trang lịch sử và lịch chạy trong một lượt  ::getDistributionPageAction
   2  app/src/lib/bank/distribution-approval.service.ts:603  kiểm quyền reconcile:read, đọc quỹ, dự kiến theo shareOf trên số dư hiện tại, kỳ hoạt động và lý do chưa duyệt được  ::getDistributionOverview
   3  app/src/app/actions/distribution.ts:45                 nhận lần duyệt chia của Kiểm soát viên kèm số VNDB đã xem trên màn  ::approveDistributionAction
   4  app/src/lib/bank/distribution-approval.service.ts:283  kiểm quyền distribution:approve, chain phải có vault, số duyệt phải bằng phần chưa phân bổ, giữ chỗ kỳ OPENING một kỳ hoạt động mỗi chain, mở trên chuỗi rồi so số thực tế  ::approveDistribution
   5  app/src/lib/bank/distribution.service.ts:331           dựng danh sách người nhận từ ba nguồn nghiệp vụ cộng mọi ví Transfer do Indexer trả  ::collectRecipients
   6  app/src/lib/bank/distribution.service.ts:558           mở kỳ trên chuỗi bằng nhãn dùng một lần, lưu mã giao dịch trước khi chờ, tra kỳ trên chuỗi để hoàn tất hoặc phục hồi  ::driveOpening
   7  app/src/lib/bank/distribution.service.ts:474           so số thực tế của kỳ trên chuỗi với số đã duyệt: đúng thì APPROVED, khác thì AMOUNT_CHANGED và dừng  ::decideApproval
   8  app/src/app/actions/distribution.ts:50                 nhận lần duyệt lại số thực tế trên chuỗi của kỳ AMOUNT_CHANGED hoặc kỳ cũ chưa duyệt  ::reapproveDistributionAction
   9  app/src/lib/bank/distribution-approval.service.ts:406  kiểm quyền distribution:approve, kỳ AMOUNT_CHANGED hoặc chưa duyệt, số duyệt lại phải bằng đúng số trên chuỗi, ghi APPROVED rồi chia  ::reapproveDistribution
  10  app/src/app/actions/distribution.ts:55                 nhận yêu cầu tiếp tục kỳ đã duyệt: phục hồi, đối soát vault, chia lô còn lại  ::continueDistributionAction
  11  app/src/lib/bank/distribution-approval.service.ts:480  kiểm quyền distribution:approve, phục hồi kỳ OPENING, kỳ phải APPROVED, chạy một lượt chia có ghi nguồn MANUAL  ::continueDistribution
  12  app/src/lib/bank/distribution-trigger.service.ts:479   chiếm số vòng KeeperRun kèm nguồn MANUAL hoặc KEEPER, chạy lõi một lượt chia, đóng vòng và ghi sổ  ::runApprovedPeriod
  13  app/src/lib/bank/distribution.service.ts:1186          lõi một lượt chia: kỳ phải APPROVED, chốt kỳ vault phải DONE rồi mới lập hồ sơ chờ, đối soát đã trả và gửi từng lô  ::runDistributionRound
  14  app/src/lib/bank/distribution.service.ts:821           đẩy số đã dành cho kỳ vào closePeriod của vault đúng một lần: giữ chỗ mã kỳ vault, đối soát PeriodClosed trước khi gửi lại  ::syncVaultClose
  15  app/src/lib/bank/distribution.service.ts:261           đọc số dư từng ví tại ảnh chụp, tính phần chia nhân trước chia sau  ::allocate
  16  app/src/lib/bank/distribution-trigger.service.ts:382   ghi mốc số dư đã xử lý sau khi kỳ chia xong trọn vẹn  ::settleBalanceMark
  17  app/src/lib/bank/distribution-trigger.service.ts:603   chạy một vòng keeper: dọn kỳ OPENING và phần vault, đọc quỹ, chỉ tiếp tục kỳ đã APPROVED, không bao giờ mở kỳ  ::runDistributionCycle
  18  app/src/lib/bank/distribution-trigger.service.ts:303   đọc kỳ hoạt động và phần chưa phân bổ: chỉ tiếp tục kỳ APPROVED, còn lại AWAITING_APPROVAL, không bao giờ mở kỳ  ::decideCycle
  19  app/src/app/actions/distribution.ts:60                 nhận yêu cầu xem trang lịch sử kỳ chia  ::listDistributionPeriodsAction
  20  app/src/lib/bank/distribution-approval.service.ts:710  kiểm quyền reconcile:read, trang lịch sử kỳ kèm người duyệt, số duyệt, số thực tế, duyệt lại và nguồn kích hoạt  ::listDistributionPeriods
  21  app/src/app/actions/distribution.ts:65                 nhận yêu cầu xem trang hồ sơ trả từng ví của một kỳ  ::listDistributionPayoutsAction
  22  app/src/lib/bank/distribution-approval.service.ts:747  kiểm quyền reconcile:read, trang hồ sơ trả từng ví của một kỳ gồm ví được chia 0  ::listDistributionPayouts
  23  app/src/app/actions/distribution.ts:70                 nhận yêu cầu xem lịch chạy, mới nhất trước  ::listDistributionRunsAction
  24  app/src/lib/bank/distribution-trigger.service.ts:777   kiểm quyền reconcile:read, đọc lịch chạy KeeperRun kèm nguồn kích hoạt MANUAL hoặc KEEPER  ::listDistributionRuns

issue  (9 bước)
   1  app/src/app/actions/bank.ts:40            nhận yêu cầu phát hành vào ví SPV từ giao diện, chuyển tiếp sang service  ::issueInitialSupplyAction
   2  app/src/lib/bank/issuance.service.ts:576  validate, kiểm hai lớp chặn dữ liệu thử (quyền demo:mint-token và cờ ENABLE_DEMO_TOKEN_MINT), đọc trần phát hành từ bảng dự án  ::issueInitialSupply
   3  app/src/lib/bank/issuance.service.ts:452  gửi giao dịch phát hành vào ví SPV: lần đầu qua mintInitialSupply, các lần sau qua mint  ::sent
   4  app/src/lib/bank/issuance.service.ts:127  lưu giao dịch ở trạng thái chờ, TRƯỚC khi đợi biên nhận  ::saved
   5  app/src/lib/bank/issuance.service.ts:130  đợi biên nhận theo timeout của chuỗi, rồi cập nhật trạng thái giao dịch  ::receipt
   6  app/src/lib/bank/issuance.service.ts:509  lần đầu: ghi mốc phát hành vào bảng dự án bằng khoá lạc quan  ::marked
   7  app/src/lib/bank/issuance.service.ts:538  đọc lại tổng cung từ chuỗi làm sự thật cuối cùng  ::after
   8  app/src/app/actions/bank.ts:50            nhận yêu cầu xem trạng thái phát hành, chuyển tiếp sang service  ::issuanceStatusAction
   9  app/src/lib/bank/issuance.service.ts:650  đọc trạng thái phát hành: con số dự kiến trong bảng dự án đứng cạnh tổng cung thật trên chuỗi  ::getIssuanceStatus

purchase  (12 bước)
   1  app/src/app/actions/purchase.ts:39         nhận yêu cầu xem trước điều kiện mua, trước khi có lệnh nào  ::previewPurchaseAction
   2  app/src/lib/bank/purchase.service.ts:191   kiểm quyền order:place, báo giá, chạy bộ kiểm, KHÔNG ghi gì vào cơ sở dữ liệu  ::previewPurchase
   3  app/src/app/actions/purchase.ts:46         một trong hai đường vận chuyển: nhận yêu cầu đặt lệnh; đường kia là POST /api/purchase  ::placeOrderAction
   4  app/src/lib/bank/purchase.service.ts:253   validate Zod, kiểm quyền order:place, kiểm điều kiện, lưu đúng một lệnh rồi tự quyết toán chính lệnh vừa tạo  ::placeOrder
   5  app/src/lib/ledger/ledger.port.ts:259      chốt số VNDB phải trả, tính một lần tại lúc đặt lệnh  ::quotePurchase
   6  app/src/lib/bank/purchase.service.ts:588   hệ thống nhận đúng bản ghi vừa tạo và tự quyết toán, không nhận orderId tùy ý  ::autoSettleCreatedOrder
   7  app/src/lib/bank/purchase.service.ts:1180  PLACED sang CHECKING, chạy lại bộ kiểm và chiếm EXECUTING chống gửi hai lần  ::settleStoredOrder
   8  app/src/lib/bank/purchase.service.ts:797   kiểm giá đã chốt rồi các phép đọc theo chiều lệnh (mua bốn, bán bốn), dừng ở lần trượt đầu tiên  ::runOrderChecks
   9  app/src/lib/bank/purchase.service.ts:1585  gửi giao dịch mua hoặc bán theo chiều lệnh, lưu mã tx trước khi chờ, chốt COMPLETED hoặc FAILED  ::sendAndSettle
  10  app/src/lib/ledger/ledger.port.ts:326      chuyển VNDB và WPT trong cùng một giao dịch  ::executePurchase
  11  app/src/app/actions/purchase.ts:65         một trong hai đường vận chuyển: nhận yêu cầu xem sổ lệnh; đường kia là GET /api/purchase  ::listOrdersAction
  12  app/src/lib/bank/purchase.service.ts:1772  kiểm order:read và order:read:all, lọc theo ví ở tầng service, lọc thêm chiều, mã lệnh, khoảng ngày  ::listOrders


Tổng: 4 điểm cắm · 2 điểm chặn · 45 bước luồng

[32m  => ĐẠT các phần đã chạy: arch markers checkpoint contracts app[0m

exit_code=0
```

## Build bản Owner đã duyệt

```text
$ bash scripts/run-local-all.sh build

[1m########## APP - BUILD BẢN PHÁT HÀNH ##########[0m

> app@0.1.0 build
> next build

▲ Next.js 16.2.7 (Turbopack)
- Environments: .env
- Experiments (use with caution):
  · staticGenerationMaxConcurrency: 2
  · staticGenerationMinPagesPerWorker: 50
  ✓ viewTransition

  Creating an optimized production build ...
✓ Compiled successfully in 7.4s
  Running TypeScript ...
  Finished TypeScript in 13.3s ...
  Collecting page data using 19 workers ...
  Generating static pages using 19 workers (0/36) ...
  Generating static pages using 19 workers (9/36) 
  Generating static pages using 19 workers (18/36) 
  Generating static pages using 19 workers (27/36) 
✓ Generating static pages using 19 workers (36/36) in 635ms
  Finalizing page optimization ...

Route (app)
┌ ƒ /
├ ƒ /_not-found
├ ƒ /account
├ ƒ /api/balance
├ ƒ /api/investors
├ ƒ /api/keeper/distribution
├ ƒ /api/mint
├ ƒ /api/purchase
├ ƒ /api/token
├ ƒ /api/token-info
├ ƒ /api/txns
├ ƒ /api/version
├ ƒ /approvals
├ ƒ /approvals/[id]
├ ƒ /assets
├ ƒ /audit
├ ƒ /config
├ ƒ /demo-payment
├ ƒ /distribution
├ ƒ /draft
├ ƒ /gioi-thieu
├ ƒ /kyc
├ ƒ /mint
├ ƒ /orders
├ ƒ /orders/[id]
├ ƒ /portfolio
├ ƒ /recall
├ ƒ /reconciliation
├ ƒ /seller
├ ƒ /seller/transactions
├ ƒ /seller/withdraw
├ ƒ /tokens/[symbol]
├ ƒ /trade
├ ƒ /transactions
├ ƒ /transactions/[id]
├ ƒ /vault
├ ƒ /wallet
├ ƒ /wallet-binding
└ ƒ /withdraw


ƒ  (Dynamic)  server-rendered on demand

[32m  => PASS: APP - BUILD BẢN PHÁT HÀNH[0m

[1m########## TỔNG KẾT ##########[0m
  Phần đã chạy: build
  Đạt:     1
    PASS  APP - BUILD BẢN PHÁT HÀNH
  Không đạt: 0

ĐIỂM CẮM ĐANG CHỜ

AU-01  (1 điểm cắm)
  [cắm]   app/src/app/actions/session.ts:34  setDemoRole đã sẵn: đặt cookie vai rồi refresh, KHÔNG điều hướng — dùng được để nối phiên SIWE mà giữ người dùng ở lại trang đang mở

FE-09  (2 điểm cắm)
  [cắm]   app/src/app/actions/distribution.ts:76  đã sẵn đầu cuối ở `getDistributionPeriod`: tra kỳ theo `periodKey` hoặc `periodId`, trả trạng thái kỳ kèm số hồ sơ theo từng trạng thái, tổng đã chi và số hồ sơ còn phải chi. Kiểm quyền `reconcile:read` nên hai vai vận hành đọc được và nhà đầu tư thì không. Hàm chỉ đọc và KHÔNG ghi sổ kiểm toán, nên màn theo dõi gọi lại theo chu kỳ được mà không nhấn chìm sổ
  [cắm]   app/src/lib/signer/wallet.signer.ts:10  đã sẵn: `ISigner` dựng từ provider EIP-1193 của ví, account dạng `json-rpc` nên KHÔNG giữ khóa, thiếu ví thì ném `SignerUnavailableError` có hướng dẫn. FE-05 đã dùng hàm này để ký permit (`wallet-permit.ts`); FE-09 và FE-11 dùng lại đúng hàm này cho nút ký của họ

IN-02  (1 điểm cắm)
  [cắm]   app/src/lib/bank/distribution-trigger.service.ts:302  đã sẵn đầu cuối cách phát hiện bằng hỏi định kỳ: đọc `unallocatedProfit` của quỹ, có chặn ngưỡng tối thiểu và phát hiện quỹ hụt so với dự trữ ở `runDistributionCycle`. IN-02 chỉ cần đổi NGUỒN tín hiệu sang sự kiện `Transfer` vào quỹ do Indexer đọc được; kết cục vẫn là `AWAITING_APPROVAL` cho tới khi Kiểm soát viên duyệt

SC-04  (2 điểm chặn)
  [chặn]  app/src/lib/ledger/evm.adapter.ts:1216  nợ kỹ thuật của bản tất toán đầy đủ: giá NAV và chi trả trên chuỗi
  [chặn]  app/src/lib/ledger/evm.adapter.ts:1222  nợ kỹ thuật của bản tất toán đầy đủ: giá NAV và chi trả trên chuỗi

LUỒNG NGHIỆP VỤ (marker @flow)

distribute  (24 bước)
   1  app/src/app/actions/distribution.ts:39                 nhận yêu cầu mở màn chia: tổng quan, trang lịch sử và lịch chạy trong một lượt  ::getDistributionPageAction
   2  app/src/lib/bank/distribution-approval.service.ts:603  kiểm quyền reconcile:read, đọc quỹ, dự kiến theo shareOf trên số dư hiện tại, kỳ hoạt động và lý do chưa duyệt được  ::getDistributionOverview
   3  app/src/app/actions/distribution.ts:45                 nhận lần duyệt chia của Kiểm soát viên kèm số VNDB đã xem trên màn  ::approveDistributionAction
   4  app/src/lib/bank/distribution-approval.service.ts:283  kiểm quyền distribution:approve, chain phải có vault, số duyệt phải bằng phần chưa phân bổ, giữ chỗ kỳ OPENING một kỳ hoạt động mỗi chain, mở trên chuỗi rồi so số thực tế  ::approveDistribution
   5  app/src/lib/bank/distribution.service.ts:331           dựng danh sách người nhận từ ba nguồn nghiệp vụ cộng mọi ví Transfer do Indexer trả  ::collectRecipients
   6  app/src/lib/bank/distribution.service.ts:558           mở kỳ trên chuỗi bằng nhãn dùng một lần, lưu mã giao dịch trước khi chờ, tra kỳ trên chuỗi để hoàn tất hoặc phục hồi  ::driveOpening
   7  app/src/lib/bank/distribution.service.ts:474           so số thực tế của kỳ trên chuỗi với số đã duyệt: đúng thì APPROVED, khác thì AMOUNT_CHANGED và dừng  ::decideApproval
   8  app/src/app/actions/distribution.ts:50                 nhận lần duyệt lại số thực tế trên chuỗi của kỳ AMOUNT_CHANGED hoặc kỳ cũ chưa duyệt  ::reapproveDistributionAction
   9  app/src/lib/bank/distribution-approval.service.ts:406  kiểm quyền distribution:approve, kỳ AMOUNT_CHANGED hoặc chưa duyệt, số duyệt lại phải bằng đúng số trên chuỗi, ghi APPROVED rồi chia  ::reapproveDistribution
  10  app/src/app/actions/distribution.ts:55                 nhận yêu cầu tiếp tục kỳ đã duyệt: phục hồi, đối soát vault, chia lô còn lại  ::continueDistributionAction
  11  app/src/lib/bank/distribution-approval.service.ts:480  kiểm quyền distribution:approve, phục hồi kỳ OPENING, kỳ phải APPROVED, chạy một lượt chia có ghi nguồn MANUAL  ::continueDistribution
  12  app/src/lib/bank/distribution-trigger.service.ts:479   chiếm số vòng KeeperRun kèm nguồn MANUAL hoặc KEEPER, chạy lõi một lượt chia, đóng vòng và ghi sổ  ::runApprovedPeriod
  13  app/src/lib/bank/distribution.service.ts:1186          lõi một lượt chia: kỳ phải APPROVED, chốt kỳ vault phải DONE rồi mới lập hồ sơ chờ, đối soát đã trả và gửi từng lô  ::runDistributionRound
  14  app/src/lib/bank/distribution.service.ts:821           đẩy số đã dành cho kỳ vào closePeriod của vault đúng một lần: giữ chỗ mã kỳ vault, đối soát PeriodClosed trước khi gửi lại  ::syncVaultClose
  15  app/src/lib/bank/distribution.service.ts:261           đọc số dư từng ví tại ảnh chụp, tính phần chia nhân trước chia sau  ::allocate
  16  app/src/lib/bank/distribution-trigger.service.ts:382   ghi mốc số dư đã xử lý sau khi kỳ chia xong trọn vẹn  ::settleBalanceMark
  17  app/src/lib/bank/distribution-trigger.service.ts:603   chạy một vòng keeper: dọn kỳ OPENING và phần vault, đọc quỹ, chỉ tiếp tục kỳ đã APPROVED, không bao giờ mở kỳ  ::runDistributionCycle
  18  app/src/lib/bank/distribution-trigger.service.ts:303   đọc kỳ hoạt động và phần chưa phân bổ: chỉ tiếp tục kỳ APPROVED, còn lại AWAITING_APPROVAL, không bao giờ mở kỳ  ::decideCycle
  19  app/src/app/actions/distribution.ts:60                 nhận yêu cầu xem trang lịch sử kỳ chia  ::listDistributionPeriodsAction
  20  app/src/lib/bank/distribution-approval.service.ts:710  kiểm quyền reconcile:read, trang lịch sử kỳ kèm người duyệt, số duyệt, số thực tế, duyệt lại và nguồn kích hoạt  ::listDistributionPeriods
  21  app/src/app/actions/distribution.ts:65                 nhận yêu cầu xem trang hồ sơ trả từng ví của một kỳ  ::listDistributionPayoutsAction
  22  app/src/lib/bank/distribution-approval.service.ts:747  kiểm quyền reconcile:read, trang hồ sơ trả từng ví của một kỳ gồm ví được chia 0  ::listDistributionPayouts
  23  app/src/app/actions/distribution.ts:70                 nhận yêu cầu xem lịch chạy, mới nhất trước  ::listDistributionRunsAction
  24  app/src/lib/bank/distribution-trigger.service.ts:777   kiểm quyền reconcile:read, đọc lịch chạy KeeperRun kèm nguồn kích hoạt MANUAL hoặc KEEPER  ::listDistributionRuns

issue  (9 bước)
   1  app/src/app/actions/bank.ts:40            nhận yêu cầu phát hành vào ví SPV từ giao diện, chuyển tiếp sang service  ::issueInitialSupplyAction
   2  app/src/lib/bank/issuance.service.ts:576  validate, kiểm hai lớp chặn dữ liệu thử (quyền demo:mint-token và cờ ENABLE_DEMO_TOKEN_MINT), đọc trần phát hành từ bảng dự án  ::issueInitialSupply
   3  app/src/lib/bank/issuance.service.ts:452  gửi giao dịch phát hành vào ví SPV: lần đầu qua mintInitialSupply, các lần sau qua mint  ::sent
   4  app/src/lib/bank/issuance.service.ts:127  lưu giao dịch ở trạng thái chờ, TRƯỚC khi đợi biên nhận  ::saved
   5  app/src/lib/bank/issuance.service.ts:130  đợi biên nhận theo timeout của chuỗi, rồi cập nhật trạng thái giao dịch  ::receipt
   6  app/src/lib/bank/issuance.service.ts:509  lần đầu: ghi mốc phát hành vào bảng dự án bằng khoá lạc quan  ::marked
   7  app/src/lib/bank/issuance.service.ts:538  đọc lại tổng cung từ chuỗi làm sự thật cuối cùng  ::after
   8  app/src/app/actions/bank.ts:50            nhận yêu cầu xem trạng thái phát hành, chuyển tiếp sang service  ::issuanceStatusAction
   9  app/src/lib/bank/issuance.service.ts:650  đọc trạng thái phát hành: con số dự kiến trong bảng dự án đứng cạnh tổng cung thật trên chuỗi  ::getIssuanceStatus

purchase  (12 bước)
   1  app/src/app/actions/purchase.ts:39         nhận yêu cầu xem trước điều kiện mua, trước khi có lệnh nào  ::previewPurchaseAction
   2  app/src/lib/bank/purchase.service.ts:191   kiểm quyền order:place, báo giá, chạy bộ kiểm, KHÔNG ghi gì vào cơ sở dữ liệu  ::previewPurchase
   3  app/src/app/actions/purchase.ts:46         một trong hai đường vận chuyển: nhận yêu cầu đặt lệnh; đường kia là POST /api/purchase  ::placeOrderAction
   4  app/src/lib/bank/purchase.service.ts:253   validate Zod, kiểm quyền order:place, kiểm điều kiện, lưu đúng một lệnh rồi tự quyết toán chính lệnh vừa tạo  ::placeOrder
   5  app/src/lib/ledger/ledger.port.ts:259      chốt số VNDB phải trả, tính một lần tại lúc đặt lệnh  ::quotePurchase
   6  app/src/lib/bank/purchase.service.ts:588   hệ thống nhận đúng bản ghi vừa tạo và tự quyết toán, không nhận orderId tùy ý  ::autoSettleCreatedOrder
   7  app/src/lib/bank/purchase.service.ts:1180  PLACED sang CHECKING, chạy lại bộ kiểm và chiếm EXECUTING chống gửi hai lần  ::settleStoredOrder
   8  app/src/lib/bank/purchase.service.ts:797   kiểm giá đã chốt rồi các phép đọc theo chiều lệnh (mua bốn, bán bốn), dừng ở lần trượt đầu tiên  ::runOrderChecks
   9  app/src/lib/bank/purchase.service.ts:1585  gửi giao dịch mua hoặc bán theo chiều lệnh, lưu mã tx trước khi chờ, chốt COMPLETED hoặc FAILED  ::sendAndSettle
  10  app/src/lib/ledger/ledger.port.ts:326      chuyển VNDB và WPT trong cùng một giao dịch  ::executePurchase
  11  app/src/app/actions/purchase.ts:65         một trong hai đường vận chuyển: nhận yêu cầu xem sổ lệnh; đường kia là GET /api/purchase  ::listOrdersAction
  12  app/src/lib/bank/purchase.service.ts:1772  kiểm order:read và order:read:all, lọc theo ví ở tầng service, lọc thêm chiều, mã lệnh, khoảng ngày  ::listOrders


Tổng: 4 điểm cắm · 2 điểm chặn · 45 bước luồng

[32m  => ĐẠT các phần đã chạy: build[0m

exit_code=0
```

## E2E hồi quy trên bản cuối

```text
$ E2E_BASE_URL=http://localhost:3115 npx playwright test top-banner.spec.ts fe-ux-01b-khung.spec.ts fe-ux-07b-thanh-dau.spec.ts fe-ux-08-chuyen-dong.spec.ts --project=mock --output=/tmp/banner-pr-e2e-results

Running 20 tests using 1 worker

  ✓   1 [mock] › e2e/fe-ux-01b-khung.spec.ts:34:7 › FE-UX-01b khung giao diện › ca 1: thanh bên 270 px, thu gọn 88 px, nhớ lựa chọn khi tải lại, không lệch hydrate (1.1s)
  ✓   2 [mock] › e2e/fe-ux-01b-khung.spec.ts:61:7 › FE-UX-01b khung giao diện › ca 2: khi thu gọn vẫn giữ tên mục, số việc chờ trong liên kết, ô chọn vai, số liên kết (851ms)
  ✓   3 [mock] › e2e/fe-ux-01b-khung.spec.ts:80:7 › FE-UX-01b khung giao diện › ca 3: tên màn trên thanh đầu là phần tử cuối của breadcrumbs, đúng một h1, header ngoài main (1.5s)
  ✓   4 [mock] › e2e/fe-ux-01b-khung.spec.ts:103:7 › FE-UX-01b khung giao diện › ca 4: 390 px, ngăn kéo mở bằng nút menu, đóng bằng Esc, lớp phủ, mục menu; không tràn ngang (5.2s)
  ✓   5 [mock] › e2e/fe-ux-01b-khung.spec.ts:157:7 › FE-UX-01b khung giao diện › ca 5: ô chọn vai và chain là select gốc trong thanh bên; đổi vai chạy như cũ (469ms)
  ✓   6 [mock] › e2e/fe-ux-01b-khung.spec.ts:171:7 › FE-UX-01b khung giao diện › ca 6: công tắc Lưu ký có ở Giao dịch viên kèm ghi chú, không có ở Nhà đầu tư (689ms)
  ✓   7 [mock] › e2e/fe-ux-07b-thanh-dau.spec.ts:36:7 › FE-UX-07b thanh đầu › ca 1: hình học trùng khung nội dung ở 1440, 1100, 1099, 390 px; dính cách đỉnh khi cuộn (7.7s)
  ✓   8 [mock] › e2e/fe-ux-07b-thanh-dau.spec.ts:65:7 › FE-UX-07b thanh đầu › ca 2: hai trạng thái theo --hp, Sáng và Tối; 390 px Sáng ở đầu trang nền 4% (10.0s)
  ✓   9 [mock] › e2e/fe-ux-07b-thanh-dau.spec.ts:103:7 › FE-UX-07b thanh đầu › ca 3: giảm chuyển động thì --hp nhảy thẳng, đường chân trời đứng yên (2.0s)
  ✓  10 [mock] › e2e/fe-ux-07b-thanh-dau.spec.ts:118:7 › FE-UX-07b thanh đầu › ca 4: nút ví, nút Sáng Tối, hộp thoại RainbowKit; logo nhỏ dưới 1100 px mờ dần, không chồng tên màn (4.6s)
  ✓  11 [mock] › e2e/fe-ux-07b-thanh-dau.spec.ts:153:7 › FE-UX-07b thanh đầu › ca 5: nhãn "Private Chain"; năm màn không lỗi ở 1440 và 390 px (21.4s)
  ✓  12 [mock] › e2e/fe-ux-08-chuyen-dong.spec.ts:77:7 › FE-UX-08 chuyển động › ca 1: gợi ý cuộn nằm trên hàng ô số liệu, dưới hàng nút màn đầu, ở năm bề rộng (9.5s)
  ✓  13 [mock] › e2e/fe-ux-08-chuyen-dong.spec.ts:114:7 › FE-UX-08 chuyển động › ca 2: về đầu trang chạy ngược lên thấy đường đi, dừng khi người dùng cuộn hoặc bấm; giảm chuyển động thì tức thì (8.7s)
FE-UX-08 1440x1300: hydrate 179 ms, opacity 0.00 0.00 0.00 0.00 0.00 0.00
(node:27968) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
FE-UX-08 1440x900: hydrate 139 ms, opacity 0.00 0.00 0.00 0.00 0.00 0.00
FE-UX-08 390x844: hydrate 149 ms, opacity 0.00 0.00 0.00 0.00 0.00 0.00
FE-UX-08 1440x1300 sự kiện kết thúc giả: hydrate 173 ms, opacity 0.00 0.00 0.00 0.00 0.00 0.00
  ✓  14 [mock] › e2e/fe-ux-08-chuyen-dong.spec.ts:361:7 › FE-UX-08 chuyển động › ca 3: số lăn của sáu ô số liệu; chữ trong DOM luôn đúng; cột dừng đúng dòng; giảm chuyển động thì không lăn (28.8s)
  ✓  15 [mock] › e2e/fe-ux-08-chuyen-dong.spec.ts:513:7 › FE-UX-08 chuyển động › ca 4: hiện dần khi cuộn; chỉ ẩn phần chưa thấy; Tab vào đích đang chờ thì hiện ngay; giảm chuyển động không gắn gì (13.6s)
  ✓  16 [mock] › e2e/fe-ux-08-chuyen-dong.spec.ts:601:7 › FE-UX-08 chuyển động › ca 5: tiêu đề màn mờ dần theo --hp, không nhoè, nút cạnh tiêu đề vẫn rõ; đổi trang thì tìm lại (4.1s)
  ✓  17 [mock] › e2e/fe-ux-08-chuyen-dong.spec.ts:687:7 › FE-UX-08 chuyển động › ca 6: đổi trang có chuyển trang; nội dung cũ mờ không quá 200 ms; không chụp cả trang; thanh đầu chụp riêng (14.1s)
  ✓  18 [mock] › e2e/fe-ux-08-chuyen-dong.spec.ts:757:7 › FE-UX-08 chuyển động › ca 7: không lỗi console, pageerror, hydrate khi mở, cuộn tới đáy và về đầu ở sáu màn, hai bề rộng (1.5m)
  ✓  19 [mock] › e2e/top-banner.spec.ts:11:5 › banner nhường nút, tiêu đề ở dưới và không tràn ở desktop/mobile (1.2s)
  ✓  20 [mock] › e2e/top-banner.spec.ts:44:5 › kéo đầu trang có giới hạn, thả trở về; cuộn và reduced motion không kéo (2.7s)

  20 passed (3.9m)

exit_code=0
```
