# Hướng dẫn nghiệp vụ (UserGuide): BIDV RWA Tokenize

| | |
|---|---|
| Dự án | Token hoá Nhà máy điện gió An Viên, bản thử nghiệm (PoC) |
| Chốt tại | nhánh `feat/fe-ux-08-chuyen-dong` (FE-UX-08, từ `release/ui-v2` @ `373d7aa`), ngày 08/11/2026 |
| Nơi đặt trong repo | `docs/USER_GUIDE.md`, cùng thư mục với runbook `docs/TESTNET_SEPOLIA.md` |
| Người cập nhật | Người viết mã cập nhật trong commit tài liệu cuối của mỗi task, như `docs/tech-report.md` (xem mục 0) |
| Nguồn | Đọc mã nguồn tại commit trên, tài liệu bàn giao, DS-01 bản 5, các spec đã chốt. Mọi khẳng định về màn hình có đường dẫn tệp để kiểm lại |

Tài liệu này trả lời ba câu hỏi: nghiệp vụ nào đã chốt ra sao (Phần 1); màn nào đã dùng được, cho vai nào, trên chain nào (Phần 2); trên từng màn, mỗi con số lấy từ đâu và dùng để làm gì (Phần 3). Mục "Lệch" ở Phần 3 ghi những chỗ giao diện chưa khớp logic nghiệp vụ, để đưa vào task sửa.

## Mục lục

- [0. Quy tắc cập nhật tài liệu](#0-quy-tắc-cập-nhật-tài-liệu)
- [Phần 1. Nghiệp vụ và quyết định đã chốt](#phần-1-nghiệp-vụ-và-quyết-định-đã-chốt)
- [Phần 2. Bảng tổng hợp màn hình](#phần-2-bảng-tổng-hợp-màn-hình)
- [Phần 3. Chi tiết từng màn hình](#phần-3-chi-tiết-từng-màn-hình)
- [Phụ lục A. Trạng thái và nhãn](#phụ-lục-a-trạng-thái-và-nhãn)
- [Phụ lục B. Tham số cấu hình (SystemConfig)](#phụ-lục-b-tham-số-cấu-hình-systemconfig)
- [Phụ lục C. Danh sách lệch cần đưa vào task](#phụ-lục-c-danh-sách-lệch-cần-đưa-vào-task)

---

## 0. Quy tắc cập nhật tài liệu

Áp dụng cho mọi task có đổi màn hình, quyền, luồng nghiệp vụ hoặc nguồn dữ liệu của một trường hiển thị:

1. **Phần 1:** thêm hoặc sửa dòng quyết định khi chủ dự án chốt (ghi mã QĐ, ngày, task thực hiện). Không xoá quyết định cũ đã bị thay; ghi "Thay bởi ..." để giữ vết.
2. **Phần 2:** sửa dòng của màn bị đổi: trạng thái, số action khi mở, task còn chờ. Màn mới thì thêm dòng.
3. **Phần 3:** sửa bảng trường của màn bị đổi, kể cả nguồn dữ liệu (hàm service, bảng, cột, hàm hợp đồng). Lệch đã sửa thì xoá khỏi mục "Lệch" và khỏi Phụ lục C, ghi task đã sửa vào lịch sử cuối tài liệu.
4. Dòng "Chốt tại" ở đầu tệp ghi commit mới.
5. Không dùng các ký tự: dấu chấm giữa dòng, gạch ngang dài, mũi tên, dấu nhân. Viết "nhân", "sang", hoặc dấu ">" cho đường dẫn điều hướng.
6. Checkpoint của task ghi một dòng "UserGuide: đã cập nhật mục ..." hoặc "UserGuide: không ảnh hưởng (lý do)".

---

## Phần 1. Nghiệp vụ và quyết định đã chốt

Ký hiệu trạng thái: **Đã chạy** (có trên `dev`, đã kiểm trên chuỗi thật nếu là nghiệp vụ chuỗi), **Một phần**, **Chưa làm**, **Hoãn**.

### 1.1. Vai, kênh và nguyên tắc kiểm soát

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| Bốn vai | Nhà đầu tư (INVESTOR), Người bán (SELLER, pháp nhân SPV ngoài ngân hàng), Giao dịch viên (TELLER), Kiểm soát viên (CONTROLLER). Mỗi vai một kênh, menu suy từ vai | FE-20 | Đã chạy |
| Chọn vai bản thử | Vai và kênh lấy từ cookie, chọn ở bộ chọn "Vai trò" trên đầu trang. Chưa có đăng nhập thật | Nợ AU-01 (P1) | Một phần |
| Lập duyệt (maker-checker) | Giao dịch viên lập yêu cầu Mint/Burn, Kiểm soát viên duyệt hoặc từ chối. Người lập không được tự duyệt hay tự từ chối | BE-12, FE-22 | Đã chạy |
| Không ai Mint/Burn thẳng | Quyền `token:mint`, `token:burn` không thuộc vai nào; lập duyệt là đường duy nhất | FE-22 | Đã chạy |
| Người bán chỉ đọc, trừ rút tiền | Người bán không có quyền vận hành; quyền ghi duy nhất là `vault:withdraw` | FE-21, BE-13 | Đã chạy |
| Kiểm soát viên không đặt giá | Giá phát hành do Giao dịch viên đặt. Ngoại lệ: Kiểm soát viên cấu hình khoá vault và duyệt chia lợi nhuận | Chốt 07/10, 20/10 | Đã chạy |
| Hai vai vận hành không kết nối ví | Giao dịch của ngân hàng ký bằng ví máy chủ; chỉ Nhà đầu tư và Người bán có `wallet:connect` | FE-02 | Đã chạy (IN-04: Mint, Burn của lập duyệt ký được qua Fireblocks, xem mục 1.4) |
| Sổ kiểm toán | Mọi thao tác ghi, và cả nhiều thao tác đọc, ghi một dòng `AuditLog` | Kiến trúc | Đã chạy (xem lệch L-01) |
| Lịch sử cấu hình | Mọi tham số Kiểm soát viên cấu hình phải có lịch sử từng lần đổi. `SystemConfig` tự ghi `SystemConfigHistory`; cấu hình vault dựng lịch sử từ sự kiện trên chuỗi | Chốt 20/10, BE-13 bản 2.1 | Đã chạy |
| Nhiều loại token, nhiều dự án (định hướng) | Hệ thống hướng tới nhiều loại token (WPT, TCC), mỗi loại nhiều dự án, mỗi dự án một token riêng. PoC chỉ vận hành WPT. Ô chọn token ở đầu màn CHỈ để hiển thị: không đổi dữ liệu, không gửi mã token đi đâu; dòng TCC khoá "(chưa hỗ trợ)". Lộ trình MT-01 tới MT-07 ở `docs/20261102_NO_KY_THUAT_DA_TOKEN.md` | UIUX-02, chốt 02/11 | Một phần (chỉ giao diện; nối thật thuộc MT-05) |
| Hiệu năng là điều kiện nghiệm thu | Mỗi màn gọi tối đa một server action khi mở; liên kết tắt tải trước; đọc chuỗi gom lô; quét sự kiện có mốc block | Chốt 21/10, HF-01 | Đã chạy (còn `/vault`, PERF-01) |

### 1.2. Chuỗi (chain) và môi trường

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| Bốn chain trong bộ chọn | `mock` (mô phỏng, mặc định), `hardhat-local` (nút cục bộ), `evm` (Sepolia), `stellar` (không chọn được) | OP-02, OP-03 | Đã chạy |
| Một chain thật duy nhất có vault | Chỉ chạy phương án vault trên `evm`. Điểm khôi phục phương án ví SPV thường: tag `poc-spv-vi-thuong-20261019` | Chốt 19/10 | Đã chạy |
| Bộ hợp đồng Sepolia hiện hành | 9 hợp đồng, triển khai 21/10/2026, block 11959727 (ProjectToken `0x257E…05D7`, vault `0x0da9…6861`, OrderSettlement `0x6D98…fD27`) | OP-05 PR B (#64) | Đã chạy |
| Database và Hyperdrive | Neon vùng Singapore (`ap-southeast-1`), database `rwa-bid-vault`; Hyperdrive tắt cache | OP-05, chốt 21/10 | Đã chạy |
| RPC | Ghi và đọc trạng thái qua `RPC_EVM` (Alchemy). Đọc sự kiện qua `RPC_EVM_LOGS`, mặc định RPC công khai publicnode, quét theo đoạn 10.000 block | HF-03, HF-04 | Đã chạy |
| Indexer sự kiện | Lịch sử sự kiện vault và danh sách mọi ví từng gửi/nhận WPT lấy từ Indexer; số dư, giá và trạng thái hiện tại vẫn đọc trực tiếp từ chuỗi | IN-01 | Đã chạy |
| Chain mock dùng chung database | Trạng thái chain mock lưu Postgres một dòng mỗi chain, hai trình duyệt thấy như nhau | OP-07 | Đã chạy |
| Stellar | Tạm dừng ở khâu kiểm chứng | OP-01 | Hoãn |

### 1.3. Định danh, danh sách được phép và ví

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| KYC mô phỏng | KYC tự duyệt (`USE_MOCK_KYC`), hồ sơ khách hàng là dữ liệu mẫu trong mã | PoC | Một phần |
| Danh sách được phép trên chuỗi | WPT theo ERC-3643 phương án C: `IdentityRegistry` rút gọn trả lời "ví đã xác minh", `ModularCompliance` với module mặc định cho phép tất cả, không ONCHAINID | QĐ-9, SC-09 | Đã chạy |
| Đăng ký ví | Làm ở màn `/mint` (nút "KYC + Whitelist"), ví được ghi vào `IdentityRegistry` | BE-02 | Thay bởi dòng "Định danh ví" (FIX-01); nút ở `/mint` vẫn còn |
| Liên kết ví vào hồ sơ | Người dùng tự nhập ví của mình ở `/account`, app so ví đang kết nối khi đặt lệnh. Trên Sepolia bắt buộc liên kết; ví mẫu Hardhat bị từ chối. Chưa ký chứng minh sở hữu (nợ) | QĐ-I OP-05, CH-2 | Thay bởi dòng "Định danh ví" (FIX-01) |
| Định danh ví | Chỉ ngân hàng gắn ví cho hồ sơ: Giao dịch viên ở màn `/wallet-binding` định danh ví trên chuỗi (KYC, whitelist, chờ biên nhận) rồi gắn ví cho hồ sơ Nhà đầu tư hoặc Người bán, trong một thao tác. Một ví thuộc đúng một hồ sơ trên mỗi chain; một hồ sơ có nhiều ví. Khách hàng không tự cấu hình ví. Ví mẫu của hồ sơ coi là đã định danh chỉ trên mock, hardhat-local. Bảng `WalletBinding`; bảng `ProfileWallet` cũ giữ lại, không đọc, không chép | FIX-01 QĐ-1 tới QĐ-4, chốt 27/10 | Đã chạy |
| Chốt chặn ví của phiên | Mọi dữ liệu tài khoản (tài sản, lịch sử giao dịch, lệnh, số dư) và mọi lệnh của Nhà đầu tư, Người bán chỉ phục vụ ví đã gắn cho hồ sơ của phiên trên đúng chain đang chọn; ví khác trả "Ví chưa được định danh" (mã `WALLET_NOT_BOUND`), ghi AuditLog DENIED không lộ hồ sơ chủ thật của ví. Đọc lệnh, đọc giao dịch của vai khách hàng bắt buộc có chain | FIX-01 QĐ-3, QĐ-11 | Đã chạy |
| Ủy quyền bằng chữ ký | VNDB và WPT có `permit` (EIP-2612); nhà đầu tư ký, ví máy chủ gửi và trả phí | QĐ-10, FE-05 | Đã chạy |

### 1.4. Phát hành và huỷ token (Mint, Burn)

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| Trần nguồn cung | 20.000.000 WPT, cố định trên hợp đồng (`cap`), WPT không có phần thập phân | SC-10 CH-1 | Đã chạy |
| Mint luôn vào ví thanh toán SPV | Lần đầu `mintInitialSupply` ghi ví SPV vĩnh viễn; các lần sau chỉ Mint vào đúng ví đó | SC-02 | Đã chạy |
| Ví thanh toán SPV là vault (R6) | Chain có `SpvPaymentVault` thì mọi lần Mint phải đích là địa chỉ vault | SC-07 R6 | Đã chạy |
| Burn | Chỉ đốt phần WPT chưa phân phối trong ví SPV (vault); chọn "Toàn bộ nguồn cung" khi không còn WPT lưu hành | SC-02, BE-12 | Đã chạy |
| Burn toàn bộ nguồn cung bằng đúng tổng cung | Chọn "Toàn bộ nguồn cung" thì số lượng luôn lấy tổng cung hiện tại (tự điền, không sửa được, đọc lại thì điền lại); máy chủ chặn khi số lượng khác tổng cung, cả lúc lập lẫn lúc duyệt (điều kiện "Số lượng bằng tổng cung") | FIX-02 QĐ-5, chốt 29/10 | Đã chạy |
| Một yêu cầu Mint đang chờ mỗi lúc | Đang có yêu cầu Mint PENDING hoặc EXECUTING thì không lập yêu cầu Mint mới | BE-12 | Thay bởi dòng "Nhiều yêu cầu Mint cùng lúc" (FIX-02) |
| Nhiều yêu cầu Mint cùng lúc | Giao dịch viên lập được nhiều yêu cầu Mint cho cùng token khi yêu cầu trước còn chờ; mỗi yêu cầu vẫn phải không vượt trần còn lại tại lúc lập | FIX-02 QĐ-3, chốt 29/10 | Đã chạy |
| Cảnh báo khi duyệt | Mở chi tiết yêu cầu đang chờ, máy chủ so số lượng với số liệu token đọc trong cùng lần: Mint vượt phần còn được phép phát hành, Burn toàn bộ nguồn cung mà tổng cung đã đổi, Burn vượt phần chưa phân phối, hoặc không đọc được số liệu token thì hiện khối cảnh báo vàng và khoá nút "Chấp nhận"; "Từ chối" vẫn dùng được. Lúc bấm duyệt máy chủ vẫn kiểm lại toàn bộ | FIX-02 QĐ-4, chốt 29/10 | Đã chạy |
| Giá phát hành | Mặc định 100.000 VNDB mỗi WPT, mỗi chain một giá (`wpt.issue_price_vnd.<chain>`), Giao dịch viên đặt ở màn `/config`; giá trên hợp đồng `OrderSettlement.price` là giá chốt lệnh | BE-04, FE-27, FE-07 | Đã chạy |
| Phát hành thẳng dữ liệu thử | Chỉ trên `mock`, sau hai lớp chặn (cờ `ENABLE_DEMO_TOKEN_MINT` mặc định tắt, rồi quyền) | FE-22 | Đã chạy |
| Ký Mint, Burn qua Fireblocks (Vault Account) | Công tắc "Lưu ký Fireblocks" bật thì lần duyệt Mint, Burn trên chain có trong bảng `FIREBLOCKS_CHAIN_ASSETS` (mặc định chỉ Sepolia `evm`) gửi giao dịch qua một Vault Account của ngân hàng (mặc định vault 11), thay khoá trên máy chủ. Vault phải giữ `MINTER_ROLE` (Mint) và `AGENT_ROLE` (Burn) trên `ProjectToken`; thiếu vai thì lần duyệt bị chặn, yêu cầu giữ Chờ duyệt. Không dùng Embedded Wallets | IN-04 QĐ-1, QĐ-9, chốt 29/10 | Đã chạy (thử với Fireblocks giả; Sepolia chờ chủ dự án cấp vai, nạp ETH, đặt khoá) |
| Công tắc Lưu ký Fireblocks | Cấu hình hệ thống dùng chung (`SystemConfig` khoá `custody.fireblocks.enabled`, mặc định tắt), có lịch sử; Giao dịch viên và Kiểm soát viên bật tắt được (quyền `custody:toggle`), mỗi lần đổi ghi sổ kiểm toán. Chỉ BẬT được khi đã cấu hình Fireblocks (khoá API, khoá riêng, vault); TẮT luôn được. Công tắc bật mà cấu hình mất, hoặc bảng chain sai: lần duyệt bị chặn, KHÔNG tự quay về khoá máy chủ | IN-04 QĐ-5, QĐ-13 | Đã chạy |
| Cách thực hiện chốt lúc duyệt | Lần duyệt chốt cách thực hiện (khoá máy chủ hay Fireblocks) và bối cảnh ký (vault, địa chỉ, mã tài sản, hợp đồng đích, dấu của lời gọi) ngay khi chiếm quyền. Đối soát về sau theo bối cảnh đã ghi, không theo công tắc hiện tại; cấu hình Fireblocks đổi thì đối soát dừng, chờ phục hồi cấu hình cũ | IN-04 QĐ-6, QĐ-14 | Đã chạy |
| Không gửi trùng qua Fireblocks | Mỗi yêu cầu nhiều nhất MỘT giao dịch Fireblocks (`externalTxId` là mã yêu cầu); đối soát chỉ tra, không tạo giao dịch. Kết cục cuối do biên nhận trên chuỗi quyết định, và chỉ chốt khi giao dịch đúng người gửi (vault), đúng hợp đồng, đúng dữ liệu gọi đã chuẩn bị. Chưa rõ thì giữ Đang thực hiện | IN-04 QĐ-7, QĐ-8, QĐ-15 | Đã chạy |
| Lớp duyệt của Fireblocks (TAP) | Không dùng: Sandbox dùng chung không cho cấu hình. Lớp duyệt duy nhất là lập và duyệt của ứng dụng | IN-04 QĐ-2 | Không làm |
| Phạm vi Fireblocks | CHỈ ba lời gọi của lập duyệt (`mintInitialSupply`, `mint`, `burn`). Trang ẩn `/mint`, phát hành thử, đốt theo lô khi thu hồi, vault, chia lợi nhuận, VNDB vẫn ký bằng khoá máy chủ. Phía Nhà đầu tư, Embedded Wallets, webhook, Gas Station là nợ kỹ thuật | IN-04 QĐ-3, mục 4 | Ngoài phạm vi |

### 1.5. Tiền VNDB và nạp PoC

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| VNDB | 1 VNDB bằng 1 VND, token thanh toán trên chuỗi | PoC | Đã chạy |
| Nạp PoC | Giao dịch viên nạp VNDB cho ví đã đăng ký hoặc ví Người bán, sau hai lớp chặn (cờ `ENABLE_DEMO_PAYMENT_MINT` bật cho bản thử, rồi quyền `demo:mint-payment`); trần một lần mặc định 1.000.000.000 | BE-16, CH-6 OP-05 | Đã chạy |
| Trước triển khai thật | Tắt cờ nạp và gỡ màn nạp | Nợ P1 | Chưa làm |

### 1.6. Mua bán token

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| Nhà đầu tư chỉ mua | Mặc định Nhà đầu tư chỉ đặt lệnh mua; lệnh bán mới bị máy chủ chặn ở xem trước, chuẩn bị chữ ký và đặt lệnh ("Nhà đầu tư không được bán token."), màn `/trade` không hiện nút Bán. Bật lại bằng cờ `ENABLE_INVESTOR_SELL=true`. Gửi lại đúng yêu cầu bán đã tạo khi cờ còn bật vẫn nhận lại lệnh cũ | FIX-02 QĐ-1, QĐ-2, chốt 29/10 | Đã chạy |
| Tự khớp | Lệnh hợp lệ tự quyết toán, không chờ người bấm | BE-17 | Đã chạy |
| Quyết toán nguyên tử trên chuỗi | `OrderSettlement` chuyển VNDB và WPT trong một giao dịch, tiền vào thẳng vault; kiểm `vndb = wpt nhân giá hiện tại` | SC-03, QĐ-15 | Đã chạy |
| Chống trùng hai tầng | Ngoài chuỗi: `clientRequestId` duy nhất theo ví. Trên chuỗi: `orderRef` (mã lệnh) đã dùng thì hợp đồng từ chối | BE-17, SC-03 QĐ-17 | Đã chạy |
| Ký permit khi đặt lệnh | Trên chain EVM, nhà đầu tư ký cho phép chi đúng số tiền hoặc số token của lệnh, hạn 30 phút; máy chủ kiểm chữ ký, nonce, hạn | FE-05 | Đã chạy |
| Điều kiện trước lệnh | Năm điều kiện: Tài khoản, Định danh, Ví, Token được phép giao dịch, Rủi ro | BE-14, FE-05 | Đã chạy |
| Lệnh kẹt | Giao dịch viên can thiệp: CHECKING được gửi tiếp; EXECUTING có mã giao dịch chỉ đối soát; EXECUTING chưa có mã thì tra chuỗi, không gửi lại mù | BE-17, SC-03 R5 | Một phần (xem lệch L-14) |
| Quét lệnh kẹt tự động | Chưa có tiến trình tự quét; lệnh kẹt ở PLACED chỉ được dọn khi hết hạn | Nợ P2 | Chưa làm |
| Phí giao dịch | Hiển thị theo cấu hình, không trừ ở đâu (mặc định 0) | PoC | Một phần |
| Một nguồn giá cho khách hàng | Mọi màn khách hàng hiện "giá phát hành" bằng đúng giá lệnh sẽ được chốt: chain có OrderSettlement đọc giá trên hợp đồng, chain khác đọc giá đã cấu hình (`readEffectiveIssuePrice`). Cảnh báo lệch giá chỉ hiện cho nhân viên ở `/config` | FE-07 (đóng L-02) | Đã chạy |
| Đổi giá chờ xác nhận | Đổi giá chỉ ghi database sau biên nhận CONFIRMED; FAILED hoặc chưa có biên nhận thì database không đổi. Chặn đổi giá khi chain còn lệnh Đã đặt, Đang kiểm tra, Đang quyết toán (lệnh đã chốt theo giá cũ sẽ bị hợp đồng từ chối). Lý do bắt buộc, có lịch sử kèm mã giao dịch. Không lập duyệt hai người: Giao dịch viên đặt, Kiểm soát viên giám sát qua lịch sử và sổ kiểm toán | FE-07 | Đã chạy |

### 1.7. Vault thanh toán SPV và Người bán rút tiền

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| Vault là hợp đồng | Tiền bán WPT vào `SpvPaymentVault`; luật khoá ép trên chuỗi | PA-02, SC-07 | Đã chạy |
| Hai chế độ khoá | FIXED: khoá một số VNDB cố định. PERCENT: trước kỳ chia đầu khoá tỷ lệ nhân thu ròng; từ kỳ đầu khoá tỷ lệ nhân số đã chia kỳ trước. Hợp đồng khởi tạo UNSET (khoá toàn bộ) | DS-01 QĐ-13 bản 5, QĐ-25 | Đã chạy |
| Ưu tiên và mặc định | Kiểm soát viên nhập số cố định thì chuyển FIXED (ưu tiên); để trống thì PERCENT, mặc định 20%, cấu hình được | CH-1 OP-05, chốt 20/10 | Thay bởi dòng "Một chế độ khoá" (UIUX-01) |
| Một chế độ khoá | Kiểm soát viên chọn MỘT chế độ: "Theo tỷ lệ %" hoặc "Khoá số cố định", chỉ nhập ô của chế độ đó; nhập cả hai thì máy chủ từ chối. Mặc định chọn theo chế độ hiện hành (UNSET thì theo tỷ lệ %, mặc định 20%) | UIUX-01 C1, C3, chốt 26/10 | Đã chạy |
| Tỷ lệ mới | Trước kỳ đầu áp ngay; sau đó ghi "chờ áp", áp ở lần chốt kỳ kế tiếp. FIXED áp ngay. Màn hiện câu hiệu lực theo trường `percentApplies` của máy chủ; SC-11 sẽ sửa hợp đồng để tỷ lệ áp ngay, khi đó chỉ máy chủ đổi | Chốt 19/10, UIUX-01 QĐ-1 | Đã chạy (SC-11 chờ) |
| Ví nhận tiền rút | Do Kiểm soát viên đặt, phải đã đăng ký trên chuỗi, khác địa chỉ vault; tiền rút luôn về ví này | CH-3 SC-07, BE-13 | Thay bởi dòng "Ví nhận do Người bán chọn" (FIX-01) |
| Ví nhận do Người bán chọn | Người bán nhập ví nhận ở lệnh rút (điền sẵn ví đang đặt trên vault). Ví phải đúng dạng, khác 0, khác địa chỉ vault, đã whitelist; không bắt buộc đã gắn cho hồ sơ. Ví khác ví đang đặt thì lệnh gửi thêm một giao dịch đặt ví nhận (`setPayoutWallet`), chờ biên nhận và đọc lại vault rồi mới rút; chưa có biên nhận thì lệnh dừng ở "Đã đặt ví nhận, chờ gửi rút" để Người bán bấm gửi rút sau. Kiểm soát viên không còn ô ví nhận ở `/vault` | FIX-01 QĐ-6, QĐ-8, chốt 27/10 | Đã chạy |
| Rút tiền | Người bán tạo lệnh, xác nhận mã một lần sáu số, hoàn tất ngay, không qua duyệt, không thu phí; mỗi chain một lệnh rút đang dở | URD III.5, BE-13 | Đã chạy |
| Mã một lần | Bản thử chỉ kiểm định dạng sáu chữ số, chưa gửi mã thật | Nợ AU-01 | Một phần |
| Mất mã giao dịch khi rút | Không tự gửi lại; lệnh chuyển "Cần Kiểm soát viên xem" (NEEDS_REVIEW), Kiểm soát viên xác nhận bằng mã giao dịch hoặc đánh dấu thất bại. Không sửa vault trong PoC | Chốt 20/10 | Đã chạy (nợ sửa hợp đồng) |
| Hạn mức và phí của FE-21 | Đã gỡ | BE-13 QĐ-H | Đã chạy |

### 1.8. Chia lợi nhuận

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| Quỹ chia là hợp đồng | `ProfitDistributor` chỉ nhận vào, không có đường rút; phần dư kỳ trả về quỹ khi đóng kỳ | PA-04, SC-06 | Đã chạy |
| Mẫu số | Chia theo tổng cung tại ảnh chụp; phần của WPT chưa bán (nằm trong vault) trả vào vault | QĐ-12 (thay QĐ-8), SC-06 | Đã chạy |
| Kiểm soát viên duyệt tổng số | Duyệt đúng số VNDB chưa phân bổ; bấm duyệt thì hệ thống mở kỳ, chốt kỳ vault rồi chia ngay. Danh sách và tỷ lệ chỉ là dự kiến | CH-5 OP-05, FE-08 | Đã chạy |
| Số trên chuỗi khác số duyệt | Dừng ở AMOUNT_CHANGED, không chốt vault, không trả; Kiểm soát viên duyệt lại số thực tế | FE-08 CH-2 | Đã chạy |
| Chỉ trả khi vault đã chốt kỳ | Chốt kỳ vault (`closePeriod`) xong (DONE) mới gửi lô | FE-08 QĐ-D | Đã chạy |
| Một kỳ hoạt động mỗi chain | Cột `activeChain` duy nhất | FE-08 QĐ-B | Đã chạy |
| Trả theo lô | Ngân hàng trả theo lô (`distributeTo`); hợp đồng giữ sẵn `claim` cho nhà đầu tư tự nhận sau này | QĐ-14 | Đã chạy |
| Tiến trình tự động | API keeper giữ để tự động hoá; keeper không tự mở kỳ, chỉ tiếp tục kỳ đã duyệt; OP-05 không dùng lịch | FE-08 QĐ-E, nợ QĐ-H | Một phần |
| Tiền lợi nhuận vào quỹ | Bản thử Mint VNDB thẳng vào quỹ (bước tay); tự phát hiện tiền vào bằng sự kiện ở IN-02 | OP-05 lượt 13.6 | Một phần |
| Nhà đầu tư xem kỳ chia và lợi tức | Chưa có màn | FE-09 | Chưa làm |

### 1.9. Nhà đầu tư rút VNDB, thu hồi và tất toán

| Quyết định | Nội dung | Nguồn | Trạng thái |
|---|---|---|---|
| Nhà đầu tư rút VNDB | Hoàn tất ngay, không mã một lần, không qua Giao dịch viên hay Kiểm soát viên | URD, CH-3 BE-13 | Thay bởi các dòng FE-23 dưới đây |
| Rút VNDB ra ví ngoài | Nhà đầu tư chuyển VNDB từ ví đã định danh của mình sang một ví nhận đã whitelist (không bắt buộc gắn cho hồ sơ nào; khác ví gửi; không là địa chỉ hệ thống). Xác nhận bằng mã một lần sáu chữ số, không qua Giao dịch viên hay Kiểm soát viên. Rút về tài khoản ngân hàng chưa làm | FE-23 QĐ-2, QĐ-7, chốt 28/10 | Đã chạy |
| Ví của Nhà đầu tư ký | VNDB nằm trong ví của Nhà đầu tư nên máy chủ không chuyển được: máy chủ lập lệnh và trả giao dịch cần gửi đúng một lần, ví trình duyệt ký và gửi, Nhà đầu tư trả phí gas. Chain mock không có ví: máy chủ chuyển thay | FE-23 QĐ-1, QĐ-4, QĐ-13 | Đã chạy |
| Bằng chứng hoàn tất | Máy chủ không tin mã trình duyệt báo: chỉ chốt "Hoàn tất" khi trên chuỗi có giao dịch do ví gửi gửi, dữ liệu gọi mang nhãn của lệnh (32 byte nối sau `transfer`), và có log `Transfer` của VNDB đúng ví gửi, ví nhận, số lượng. Mất mã thì đối soát tìm theo nhãn; lệnh huỷ, hết hạn, thất bại trong 24 giờ được quét lại | FE-23 QĐ-9 tới QĐ-12 | Đã chạy |
| Hạn mức ngày khi rút | `dailyTransactionLimitVnd` của hồ sơ chưa áp cho lệnh rút | FE-23 mục 3 | Nợ kỹ thuật |
| Ví Fireblocks thay ví trình duyệt | Trao đổi sau | FE-23 mục 3 | Nợ kỹ thuật |
| Thu hồi WPT khi dự án hết hạn (PoC) | Kiểm soát viên mở đợt, đặt ngày hết hạn và số ngày báo trước; tới hạn thì máy chủ chặn lệnh mới/Mint, sau ngày thu hồi có thể `pause` ProjectToken và agent đốt WPT ngoài vault theo lô 10. PoC không trả tiền trên chuỗi | BE-05, FE-10 | Đã có màn `/recall`; Giao dịch viên chỉ xem |
| Mở đóng băng | Chỉ được `unpause` trước khi giao dịch đốt đầu tiên được gửi; sau đó việc thu hồi không đảo ngược | BE-05 QĐ-R14, FE-10 | Đã có hộp xác nhận trên `/recall` |
| Tất toán đầy đủ (mua lại theo NAV) | Trả VNDB theo NAV và hợp đồng tất toán riêng | SC-04 | Chưa làm |

Mốc ngày dùng múi giờ Việt Nam. `noticeDays` mặc định 30, tối đa 365; chỉ `mock`,
`hardhat-local` hoặc môi trường bật `ENABLE_DEMO_RECALL=true` cho phép 0 ngày. Cờ PoC không
bao giờ cho đặt ngày hết hạn trong quá khứ. Trên Sepolia, chỉ diễn tập sau khi Sếp quyết định:
sau lần đốt đầu tiên, WPT đã mất không thể khôi phục bằng chức năng này.

### 1.10. Kết quả kiểm chứng trên Sepolia (OP-05, 21/10/2026)

Vòng nghiệp vụ chạy đủ trên Sepolia: Mint đầu vào vault, liên kết ví, nạp VNDB, mua 100 rồi bán 40 WPT bằng chữ ký permit, nạp lợi nhuận 1.000.000 VNDB, Kiểm soát viên duyệt và chia (Nhà đầu tư 6 VNDB, vault 999.994 VNDB vì tổng cung 10.000.000 WPT), Người bán rút 3.399.997 VNDB. Số dư cuối khớp bảng kỳ vọng tính lại (chi tiết `docs/CHECKPOINT_OP05.md` mục 6).

---

## Phần 2. Bảng tổng hợp màn hình

### 2.1. Ma trận vai và menu

| Route | Nhà đầu tư | Người bán | Giao dịch viên | Kiểm soát viên |
|---|---|---|---|---|
| `/portfolio` | Tổng quan (E) | | | |
| `/trade` | Giao dịch token (G) | | | |
| `/orders` | Quản lý lệnh (Q) | | | |
| `/withdraw` | Rút VNDB (R) | | | |
| `/seller` | | Tổng quan (E) | | |
| `/seller/transactions` | | Danh sách giao dịch (D) | | |
| `/seller/withdraw` | | Tạo lệnh rút (R) | | |
| `/wallet` | Kết nối ví (V) | Kết nối ví (V) | | |
| `/account` | Thông tin tài khoản (T) | Thông tin tài khoản (T) | Thông tin tài khoản (T) | Thông tin tài khoản (T) |
| `/` | | | Bảng điều khiển (E) | Bảng điều khiển (E) |
| `/draft` | | | Lập lệnh (L) | |
| `/transactions` | | | Giao dịch (G) | Giao dịch (G) |
| `/distribution` | | | Chia lợi nhuận (chỉ xem) (C) | Chia lợi nhuận (C) |
| `/vault` | | | Vault thanh toán SPV (K) | Vault thanh toán SPV (K) |
| `/config` | | | Giá và phát hành (H) | Giá và phát hành (H) |
| `/recall` | | | Thu hồi token (chỉ xem) (U) | Thu hồi token (U) |
| `/approvals` | | | | Phê duyệt lệnh (P) |
| `/demo-payment` | | | Nạp VNDB (N), nhóm "Nghiệp vụ ẩn", khi cờ bật | |
| `/wallet-binding` | | | Định danh ví (I), nhóm "Nghiệp vụ ẩn" | |
| Không trong menu | `/orders/[id]`, `/tokens/[symbol]` | | `/mint`, `/kyc`, `/assets`, `/audit`, `/reconciliation`, `/transactions/[id]` | `/approvals/[id]`, `/transactions/[id]`, `/mint`, `/kyc`, `/assets`, `/audit`, `/reconciliation` |

Nhóm "Nghiệp vụ ẩn" (FIX-01 QĐ-5) chỉ có ở menu Giao dịch viên, đứng ngay sau nhóm "Vận hành", thu gọn mặc định, bấm tiêu đề để mở; đang ở một màn của nhóm thì nhóm tự mở. Thứ tự: "Nạp VNDB" (khi cờ bật) rồi "Định danh ví".

Đáy menu của Giao dịch viên và Kiểm soát viên, ngay trên khối trạng thái mạng, có dòng "Lưu ký Fireblocks" kèm công tắc (IN-04, mục 3.0).

Đáy menu của Nhà đầu tư, ngay trên ô Chain, có liên kết "Giới thiệu dự án" tới trang giới thiệu `/gioi-thieu` (FE-UX-07a, mục 3.7). Đây không phải mục menu: không có phím tắt, không sáng như mục đang mở.

Chữ trong ngoặc là phím tắt hiển thị cạnh menu. Hiện chỉ là nhãn, bấm phím chưa chuyển màn (`components/layout/sidebar.tsx:278`).

### 2.2. Trạng thái từng màn

Cột "Chain": **M** = mock, **H** = hardhat-local, **S** = Sepolia (`evm`). Stellar không chọn được nên không ghi. "Action khi mở" là số server action gọi khi mở màn (mục tiêu tối đa 1). "Ghi chuỗi" là màn có thao tác gửi giao dịch lên chuỗi.

| Route | Tên | Vai | Nghiệp vụ | Chain | Trạng thái | Action khi mở | Ghi chuỗi | Còn chờ |
|---|---|---|---|---|---|---|---|---|
| `/portfolio` | Tổng quan nhà đầu tư | Nhà đầu tư | Danh mục | M H S | Một phần: có số dư VNDB và tên dự án thật (FIX-04); trạng thái vận hành, vùng, số nhà đầu tư là số mẫu kèm "unverified"; trên mock vẫn đòi ví trình duyệt | 3 (1 khi chưa có ví) | Không | FE-04 |
| `/trade` | Giao dịch token | Nhà đầu tư | Mua bán token | M H S | Dùng được; mặc định chỉ mua (cờ `ENABLE_INVESTOR_SELL`, FIX-02); ô chọn token chưa có tác dụng | 1 | Có (mua; bán khi bật cờ) | SC-04 (cờ tất toán EVM) |
| `/orders` | Quản lý lệnh | Nhà đầu tư | Mua bán token | M H S | Dùng được; tối đa 200 lệnh, không phân trang | 1 | Không | |
| `/orders/[id]` | Chi tiết lệnh | Nhà đầu tư | Mua bán token | M H S | Dùng được; nhật ký chỉ quét 500 dòng gần nhất | 1 | Không | |
| `/tokens/[symbol]` | Chi tiết token dự án | Nhà đầu tư | Danh mục | M H S | Một phần: chỉ WPT có số thật, hai dự án khác là mẫu; số mẫu kèm "unverified" (FIX-04) | 0 hoặc 1 | Không | |
| `/withdraw` | Rút VNDB | Nhà đầu tư | Rút VNDB ra ví nhận đã whitelist | M H S | Dùng được (FE-23); ví của Nhà đầu tư ký, trả gas | 1 | Có (ví Nhà đầu tư gửi; mock: máy chủ chuyển thay) | Hạn mức ngày, rút về tài khoản ngân hàng, ví Fireblocks (nợ) |
| `/seller` | Tổng quan Người bán | Người bán | Tổng quan, vault | M H S | Dùng được: lệnh mua và bán trong ngày là số thật (FIX-04) | 1 | Không | |
| `/seller/transactions` | Danh sách giao dịch | Người bán | Sổ giao dịch | M H S | Dùng được; lọc trong bộ nhớ trên 500 dòng gần nhất | 1 | Không | |
| `/seller/withdraw` | Tạo lệnh rút | Người bán | Rút tiền SPV | M H S | Dùng được (cần Kiểm soát viên cấu hình khoá trước); Người bán chọn ví nhận (FIX-01) | 2 | Có (đặt ví nhận, rút) | AU-01 (mã một lần thật) |
| `/wallet` | Kết nối ví | Nhà đầu tư, Người bán | Ví | H S (mock không cần ví) | Dùng được | 0 | Không | |
| `/account` | Thông tin tài khoản | Cả bốn vai | Hồ sơ, ví thanh toán | M H S | Một phần: hồ sơ là dữ liệu mẫu, mỗi khối kèm "unverified" (FIX-04); ô "Ví thanh toán" chỉ xem, kèm nhãn định danh (FIX-01) | 0 (nhân viên), 1 (khách hàng) | Không | AU-01 |
| `/` | Bảng điều khiển | Giao dịch viên, Kiểm soát viên | Tổng quan dự án | M H S | Một phần: dự án đã phát hành, tổng cung, nhà đầu tư đã định danh, lợi tức đã chia là số thật theo chain (FIX-05); sản lượng và token TCC là mẫu kèm "unverified" | 1 | Không | |
| `/draft` | Lập lệnh | Giao dịch viên | Mint, Burn (lập) | M H S | Dùng được | 2 | Không (chỉ lập) | |
| `/approvals` | Phê duyệt lệnh | Kiểm soát viên | Mint, Burn (duyệt) | M H S | Dùng được; có thẻ Lịch sử phê duyệt (UIUX-01) | 1 + 1 mỗi hàng chờ | Không | |
| `/approvals/[id]` | Chi tiết yêu cầu | Kiểm soát viên | Mint, Burn (duyệt, đối soát) | M H S | Dùng được; giao dịch chưa có biên nhận giữ Đang thực hiện, có nút Đối soát (HF-05); cảnh báo số liệu khoá nút Chấp nhận (FIX-02); dòng "Thực hiện qua", đối soát qua Fireblocks (IN-04) | 1 | Có (mint, burn) | |
| `/transactions` | Giao dịch | Giao dịch viên, Kiểm soát viên | Lệnh mua bán, can thiệp lệnh kẹt | M H S | Một phần: thiếu nút cho lệnh EXECUTING mất mã | 1 | Có (can thiệp) | |
| `/transactions/[id]` | Chi tiết lệnh | Giao dịch viên, Kiểm soát viên | Lệnh mua bán | M H S | Dùng được (chỉ xem) | 1 | Không | |
| `/vault` | Vault thanh toán SPV | Giao dịch viên (xem), Kiểm soát viên | Cấu hình khoá, đối soát rút | M H S | Dùng được; cấu hình theo một chế độ (UIUX-01), không còn ô ví nhận (FIX-01); mở màn 3 action nối tiếp | 3 | Có (cấu hình) | PERF-01, SC-11 |
| `/config` | Giá và phát hành | Giao dịch viên (đổi giá), Kiểm soát viên (xem) | Giá phát hành, tình trạng phát hành | M H S | Dùng được (FE-07) | 1 | Có (đổi giá) | Màn tham số hệ thống khác (nợ) |
| `/recall` | Thu hồi token | Giao dịch viên (xem), Kiểm soát viên | Lập lịch, đóng băng, thu hồi theo lô | M H S | Dùng được; Stellar chưa có adapter token | 1 | Có (đóng băng, mở lại, burn) | SC-04 cho chi trả theo NAV |
| `/distribution` | Chia lợi nhuận | Giao dịch viên (xem), Kiểm soát viên | Chia lợi nhuận | M H S | Dùng được | 1 | Có (mở kỳ, chốt vault, chia) | FE-09, IN-02 |
| `/demo-payment` | Nạp VNDB | Giao dịch viên | Nạp PoC | M H S | Dùng được (chỉ bản thử) | 1 | Có (mint VNDB) | |
| `/wallet-binding` | Định danh ví | Giao dịch viên | Định danh và gắn ví cho hồ sơ | M H S | Dùng được (FIX-01) | 1 | Có (whitelist) | Ký chứng minh sở hữu ví (AU-01) |
| `/mint` | Phát hành WPT (dữ liệu thử) | Giao dịch viên, Kiểm soát viên | KYC, danh sách được phép; phát hành thử | M H S (phát hành thử chỉ M) | Một phần: KYC dùng được, phát hành thử tắt mặc định | 1 hoặc 2 | Có (đăng ký ví) | |
| `/kyc` | Nhà đầu tư và KYC | Giao dịch viên, Kiểm soát viên | KYC | | Chỗ trống, ghi "(đang hiển thị dữ liệu mẫu)" sau tiêu đề (FIX-05) | 0 | | |
| `/assets` | Dự án điện gió | Giao dịch viên, Kiểm soát viên | Danh mục dự án | | Chỗ trống (số mẫu), ghi "(đang hiển thị dữ liệu mẫu)" sau tiêu đề (FIX-05) | 0 | | |
| `/audit` | Sổ kiểm toán | Giao dịch viên, Kiểm soát viên | Kiểm toán | M H S | Dùng được: 100 dòng gần nhất, không lọc | 0 (đọc trong Server Component) | | |
| `/reconciliation` | Đối soát doanh thu điện | Giao dịch viên, Kiểm soát viên | Đối soát | | Chỗ trống, ghi "(đang hiển thị dữ liệu mẫu)" sau tiêu đề (FIX-05) | 0 | | |
| `/gioi-thieu` | Trang giới thiệu | Công khai, không cần vai | Giới thiệu dự án, chọn vai để vào thử | Không theo chain | Dùng được (FE-UX-07a): số liệu là hằng mẫu kèm "unverified", video và ảnh 3D là tạm | 0 | Không | Video và ảnh chính thức |

### 2.3. Tóm tắt theo nghiệp vụ

| Nghiệp vụ | Màn chính | Đi trọn trên Sepolia | Còn thiếu |
|---|---|---|---|
| Phát hành, huỷ token | `/draft`, `/approvals` | Có | Màn cấu hình giá (FE-07) |
| Định danh và gắn ví | `/wallet-binding` | Có (cần Giao dịch viên gắn lại ví cho mọi khách hàng sau khi triển khai FIX-01) | Màn KYC thật (`/kyc`), ký chứng minh sở hữu ví |
| Nạp VNDB PoC | `/demo-payment` | Có | |
| Mua bán token | `/trade`, `/orders`, `/transactions` | Có | Nút cho lệnh EXECUTING mất mã; quét lệnh kẹt tự động |
| Cấu hình vault, Người bán rút | `/vault`, `/seller/withdraw` | Có | Mã một lần thật |
| Chia lợi nhuận | `/distribution` | Có | Màn của Nhà đầu tư (FE-09); tự phát hiện tiền vào (IN-02) |
| Nhà đầu tư rút VNDB | `/withdraw` | Có (cần ví trình duyệt có ETH trả gas) | Rút về tài khoản ngân hàng, hạn mức ngày |
| Thu hồi khi hết hạn | `/recall`, `/portfolio`, `/trade` | Hardhat local đã đạt; chưa diễn tập Sepolia | SC-04 cho trả tiền theo NAV |
| Tổng quan, báo cáo | `/`, `/portfolio`, `/assets`, `/reconciliation` | Một phần | Số liệu thật thay dữ liệu mẫu |

---

## Phần 3. Chi tiết từng màn hình

Quy ước chung cho Phần 3:

- **Nguồn dữ liệu** ghi theo chuỗi: server action > hàm service > bảng và cột database, hoặc hàm adapter > hàm đọc của hợp đồng. "SystemConfig `khoá`" là tham số cấu hình trong database. "Tính" là giá trị máy chủ hoặc trình duyệt tính ra.
- Đường dẫn tệp tính từ `app/src/` trừ khi ghi khác.
- **Sổ kiểm toán:** hàm nào dùng `authorize()` (`lib/bank/authorize.ts`) đều ghi một dòng `AuditLog` mỗi lần gọi, kể cả khi chỉ đọc. Hàm dùng `assertCan()` không ghi.
- **Ví hồ sơ trên mock:** màn đặt lệnh trên `mock` dùng ví mẫu của hồ sơ (NDT001), không cần ví trình duyệt (`ownMockWallet`). Trên chain khác dùng ví đang kết nối, ví đó phải được Giao dịch viên gắn cho hồ sơ ở `/wallet-binding` (FIX-01).
- **"Ví chưa được định danh" (FIX-01 E1):** ví đang kết nối chưa gắn cho hồ sơ của phiên trên chain đang chọn thì các khối tài sản, lịch sử giao dịch, lệnh của tôi, chi tiết lệnh, khối đặt lệnh của `/trade` hiện thông báo dùng chung `WalletNotBoundNotice` (tiêu đề "Ví chưa được định danh", dòng phụ "Ví <rút gọn> chưa được ngân hàng định danh cho tài khoản này. Liên hệ ngân hàng hoặc kết nối ví khác."), không hiện số liệu, khoá nút gửi lệnh. Thông tin token và giá vẫn hiện. Không thêm action: thông báo dựa trên mã `WALLET_NOT_BOUND` của action có sẵn, hoặc `walletBound: false` của `getTradeContextAction`. Kết quả mỗi khối giữ kèm khoá `chain|ví` của lần gọi, kết quả về muộn của ví hoặc chain cũ bị bỏ (E6).
- **Giao diện chung** (FE-UX-01a): mở trang lần đầu (trình duyệt chưa lưu lựa chọn) ra giao diện **Sáng**; nút mặt trăng, mặt trời ở thanh trên cùng đổi Sáng, Tối, lựa chọn lưu trong trình duyệt và còn sau khi tải lại. Màu theo bản chốt UI/UX: xanh ngọc làm màu chính (nút chính, liên kết, số nổi bật), vàng làm màu nhấn, nền Sáng xanh xám rất nhạt, nền Tối gần đen ánh xanh. Chữ dùng font **Roboto** (có đủ dấu tiếng Việt); địa chỉ ví, mã băm, mã yêu cầu, mã lệnh, mã quyền, mã OTP dùng **Roboto Condensed** (hẹp, dễ đọc chuỗi dài); số tiền, số lượng, phần trăm, ngày giờ dùng chữ số đều cột để thẳng hàng trong bảng. Thẻ và hộp thoại bo góc 22 px, nút bo tròn hoàn toàn, tiêu đề bảng chữ nhỏ trên nền nhạt. Khung (thanh bên, thanh đầu, ngăn kéo) theo FE-UX-01b, xem mục 3.0.
- **Ô trống** (FIX-03): số lượng và mốc thời gian chưa có giá trị hiển thị gạch ngắn `–` (`formatAmount`, `formatDateTime` ở `lib/format.ts`). Ô viết cứng trong component có thể vẫn hiện gạch dài, chờ đợt làm mới giao diện (FIX-03 QĐ-7).
- **Ghi chú "unverified"** (FIX-04): chữ chìm cỡ nhỏ đặt cạnh số liệu hoặc khối chưa có nguồn dữ liệu thật trong hệ thống (số mẫu trong mã, ví dụ `lib/mock-data.ts`, hồ sơ mẫu). Dừng chuột trên chữ để xem lý do. Thay nhãn "dữ liệu mẫu" cũ (`components/ui/unverified-note.tsx`).
- **"(đang hiển thị dữ liệu mẫu)"** (FIX-05): chữ nhỏ, mờ ngay sau tiêu đề của màn mà TOÀN BỘ số liệu là mẫu (`/assets`, `/kyc`, `/reconciliation`; `components/ui/sample-data-note.tsx`). Khác "unverified" (gắn với từng số liệu hay khối riêng lẻ trong màn có cả số thật).
- Số dư "trên chuỗi" của `mock` là sổ cái mô phỏng (bảng `MockLedgerState`), của `hardhat-local` và Sepolia là hàm đọc hợp đồng.
- Viết tắt ở mục 3.4: `S` = `lib/bank/token-request.service.ts`, `I` = `lib/bank/issuance.service.ts`.
- **Người thao tác:** lấy từ `DEMO_ACTOR`, trống thì theo vai: GDV001 (Giao dịch viên), KSV001 (Kiểm soát viên), NB001 (Người bán), NDT001 (Nhà đầu tư) (`lib/rbac/session.ts:50`).
- **Vault mock mới dựng** ở trạng thái `UNSET` (khoá toàn bộ, chưa có ví nhận). Người bán chỉ rút được sau khi Kiểm soát viên cấu hình khoá ở `/vault`; ví nhận do Người bán chọn ở lệnh rút (FIX-01).
- Mỗi màn có khối **Lệch**: chỗ mã hoặc giao diện khác ý nghiệp vụ. Mã `L-xx` tra ở Phụ lục C. Nội dung Phần 3 dựng từ đọc mã nguồn tại `24f3b7c`, đối chiếu với kết quả chạy Sepolia của OP-05.

### 3.0. Khung chung: thanh bên, thanh đầu, ngăn kéo (FE-UX-01b), công tắc Lưu ký Fireblocks, màn chặn vai (IN-04), ô chọn token, gợi ý trên menu (UIUX-02)

**Thanh bên** (`components/layout/sidebar.tsx`, FE-UX-01b): thẻ nổi cách mép 12 px, bo góc lớn, rộng 270 px.

- **Đầu:** logo BIDV (chữ xanh ngọc, bông mai vàng; giao diện Tối chữ trắng; dòng dưới "RWA Tokenize Platform"), bấm về trang đầu của menu. Dưới logo là ô **Vai trò** (chọn vai giả lập, trước nằm ở thanh trên cùng); mỗi lựa chọn ghi "{vai} ({mã})", ví dụ "Người bán (NB001)" (FIX-08).
- **Menu:** mỗi mục có biểu tượng trong vòng tròn, nhãn, ô phím tắt; mục đang mở nền xanh ngọc chữ trắng. Luôn chỉ **một** mục sáng: mục có đường dẫn khớp dài nhất với màn đang xem (FIX-08, `components/layout/active-nav.ts`), ví dụ ở `/seller/withdraw` chỉ "Tạo lệnh rút" sáng, "Tổng quan" không sáng theo; màn không có trong menu (như `/tokens/WPT`) thì không mục nào sáng. Mục đang sáng được đánh dấu `aria-current="page"` cho trình đọc màn hình. Số việc chờ (Lập lệnh, Phê duyệt lệnh) là viên tròn bên phải nhãn: 0 nền xám, khác 0 nền vàng. Mục, nhãn, thứ tự, nhóm, điều kiện hiện "Nạp VNDB", "Định danh ví" không đổi; nhóm "Nghiệp vụ ẩn" vẫn gập được và tự mở khi đang ở màn trong nhóm.
- **Đáy:** riêng Nhà đầu tư, dòng đầu là liên kết **Giới thiệu dự án** có mũi tên xanh mờ (dịch sang phải khi rê chuột), mở trang giới thiệu `/gioi-thieu` (FE-UX-07a, `components/layout/intro-link.tsx`, mục 3.7); thanh bên thu gọn chỉ còn mũi tên, tên hiện khi dừng chuột; ở ngăn kéo, bấm liên kết thì ngăn kéo đóng. Ba vai còn lại không có liên kết này. Tiếp theo là công tắc Lưu ký Fireblocks (vai có quyền), ô **Chain** (trước nằm ở thanh trên cùng; chain chưa dùng được ghi "{chain}: chưa dùng được" và không chọn được; lựa chọn "Private Chain" là chain nội bộ (Hardhat) cho demo đầy đủ, trước FE-UX-07b ghi "Hardhat Local", chỉ đổi chữ hiển thị, khoá `hardhat-local` và chain ID 31337 giữ nguyên), dòng `chain, vai trò VAI` chữ mã, và nút **Thu gọn thanh bên**.
- **Thu gọn** (màn từ 1100 px): thanh bên còn 88 px, chỉ còn biểu tượng; số việc chờ thành viên nhỏ ở góc biểu tượng; ô Vai trò và Chain thành nút biểu tượng, bấm thì mở rộng lại để chọn. Lựa chọn thu gọn lưu trong trình duyệt (khoá `bidv-rail`), còn sau khi tải lại.

**Thanh đầu** (`components/layout/header.tsx`, FE-UX-07b theo bản chốt): viên nang cao 44 px (dưới 1100 px 46 px), cùng mép với nội dung màn, dính cách đỉnh 10 px (8 px) khi cuộn. Hai trạng thái theo vị trí cuộn: **ở đầu trang** thanh trong suốt, chỉ có nút **Kết nối ví** màu vàng và nút Sáng Tối (dưới 1100 px thêm nút menu và logo nhỏ); **cuộn qua tiêu đề màn** thì thanh chuyển dần sang nền xanh tối, hiện tên màn chữ trắng có vạch màu phía trước (phần tử cuối của breadcrumb trang truyền vào; màn chi tiết là 8 ký tự đầu của mã hoặc ký hiệu token), đường sáng mép dưới hiện theo, logo nhỏ mờ đi. Bật giảm chuyển động thì thanh đổi trạng thái ngay, không chuyển dần. Nội dung màn nằm dưới mép màn hình (ô số liệu, thẻ) hiện dần khi cuộn tới, tiêu đề màn mờ dần khi thanh đầu hiện tên màn, đổi trang thì nội dung cũ mờ đi nhanh; bật giảm chuyển động ở hệ điều hành thì không có hiệu ứng hiện dần và chuyển trang (FE-UX-08). Nút ví: chưa kết nối ghi "Kết nối ví" (dưới 640 px chỉ còn biểu tượng), sai mạng ghi "Sai mạng" nền đỏ nhạt, đã kết nối hiện địa chỉ rút gọn; bấm mở hộp thoại của RainbowKit như trước (`components/layout/header-wallet-button.tsx`).

**Màn hẹp dưới 1100 px (điện thoại, máy tính bảng dọc):** thanh bên ẩn; nút **Mở menu** (ba gạch) ở đầu thanh đầu mở thanh bên dạng ngăn kéo trượt từ trái, nền phía sau mờ đi và không bấm được. Đóng bằng nút X, chạm vùng mờ, phím Esc, bấm một mục menu hoặc khi chuyển trang. Khi đóng, ngăn kéo không nhận Tab; khi mở, Tab chỉ đi trong ngăn kéo.

**Chuyển động** (FE-UX-01c, chỉ bằng CSS, không đổi dữ liệu hay thao tác): phía sau nội dung có ba quầng sáng xanh ngọc, vàng trôi rất chậm (giao diện Tối mờ hơn); mỗi lần vào màn, nội dung hiện dần và nhích lên trong nửa giây; mép dưới thanh đầu có đường sáng xanh vàng chạy ngang; số việc chờ khác 0 có vòng sáng vàng toả ra (số 0 đứng yên); rê chuột lên mục menu thì biểu tượng xoay nhẹ, lên nút Sáng Tối thì nút xoay, lên nút chính (nền xanh) thì nút nhấc lên và có vệt sáng quét ngang (nút đang khoá thì không). **Tắt chuyển động:** bật thiết lập giảm chuyển động của hệ điều hành (Windows: Cài đặt, Trợ năng, Hiệu ứng hình ảnh, tắt Hiệu ứng hoạt ảnh; macOS: Cài đặt hệ thống, Trợ năng, Màn hình, Giảm chuyển động; Android, iOS: mục Trợ năng tương ứng). Khi đó mọi hiệu ứng dừng, nội dung hiện ngay, quầng sáng đứng yên.

**Thành phần màn dùng chung** (FE-UX-02a, `components/ui`, chỉ đổi trình bày): ô số liệu (`Kpi`) bo 22 px có nhãn, biểu tượng tròn, con số lớn; ô có bốn sắc theo ngữ nghĩa: xanh ngọc đậm (số chính của màn), vàng (tiền đã chia), xanh nhạt (số liên quan sản lượng hoặc nguồn cung chưa phân phối), vàng nhạt (dự phòng cho màn sau); ô thường nền thẻ. Nhãn trạng thái tô màu theo nhóm: xanh lá là xong (Hoàn tất, CONFIRMED), vàng là đang chạy (Đã đặt, Đang kiểm tra, Đang quyết toán), đỏ là dừng (Bị từ chối, Thất bại, FAILED), xanh dương là hết hạn (`components/trading/order-status-tone.ts`). Hộp thông báo (`Alert`) cùng bốn màu kèm biểu tượng; ghi chú chỉ đọc, ghi chú PoC dùng màu xanh dương. Danh sách đang tải, lỗi, rỗng hiện khung xám (lỗi khung đỏ) có biểu tượng tròn ở giữa (`EmptyState`). Ô nhập, ô chọn cao 44 px, bo 14 px, nền nhạt. Trang chặn vai (Nạp VNDB, Định danh ví) là thẻ đỏ nhạt có biểu tượng khiên. Chữ, nút, bộ lọc, điều kiện khoá không đổi.

**Thu hồi token** (`/recall`, FE-UX-02b, chưa có mục riêng ở Phần 3): khi có đợt, bốn bước "Đã mở đợt", "Đến hạn", "Đã đóng băng", "Hoàn tất" nằm trong một thẻ, dạng chấm tròn nối đường: bước đã qua xanh có dấu tích, bước đang ở viền vàng (ở giai đoạn đã hoàn tất thì bước "Hoàn tất" viền vàng), bước chưa tới mờ. Thẻ "Tình trạng đợt thu hồi" có hàng nhãn đầu (giai đoạn đợt xanh dương, "Đã huỷ" đỏ, "Token trên chuỗi" vàng khi đang đóng băng), mười ô thông tin dạng ô nền nhạt (4 cột từ 1100 px, 2 cột từ 640 px), cảnh báo khoá chain và "Chưa thể đóng băng" là hộp vàng, tiến độ lô là hộp xanh dương; vùng nút có đường kẻ phía trên, mỗi nút có biểu tượng. Bảng hồ sơ có nhãn trạng thái tô màu: Chờ đốt vàng, Đã đốt xanh lá, Lỗi đỏ, Dự kiến và các trạng thái giữa xanh dương (`components/recall/case-tone.ts`). Lỗi thao tác trong hộp thoại hiện trong hộp đỏ, tiêu điểm đặt vào câu lỗi.


Cấu hình, bật lần đầu, vận hành và đường lùi của Fireblocks: runbook `docs/RUNBOOK_FIREBLOCKS.md`.

**Công tắc "Lưu ký Fireblocks"** (`components/layout/custody-toggle.tsx`), ở đáy menu, ngay trên khối trạng thái mạng, chỉ với Giao dịch viên và Kiểm soát viên (quyền `custody:toggle`).

- **Nguồn:** `AppLayout` đọc `getCustodyStateForLayout()` (`lib/bank/custody.service.ts`): một lần đọc `SystemConfig` khoá `custody.fireblocks.enabled` theo khoá chính, cùng cấu hình Fireblocks và bảng chain từ biến môi trường. Không phải server action, không thêm action khi mở màn. Đọc lỗi thì hiện như đang tắt, dòng phụ "Chưa đọc được trạng thái".
- **Hình:** biểu tượng chìa khoá, nhãn, công tắc dạng viên thuốc: bật thì nền xanh ngọc (màu chính), núm bên phải; tắt thì nền xám, núm bên trái; có hiệu ứng trượt (FE-UX-01b). Thanh bên thu gọn thì chỉ còn công tắc.
- **Khi nào khoá:** chưa cấu hình Fireblocks và đang tắt: công tắc mờ, con trỏ cấm, gợi ý "Chưa cấu hình Fireblocks". Đang bật mà thiếu cấu hình: vẫn bấm được để TẮT, dòng phụ "Thiếu cấu hình; lần duyệt sẽ bị chặn".
- **Dòng phụ khác:** chain đang chọn không có trong bảng: "Không áp dụng cho chain này"; bảng chain sai mà công tắc bật: "Bảng chain sai; lần duyệt sẽ bị chặn".
- **Bấm:** `setFireblocksCustodyAction` > `setFireblocksCustody`: `authorize('custody:toggle')`; bật khi chưa cấu hình thì lỗi "Chưa cấu hình Fireblocks (khoá API, vault); không bật được."; ghi `SystemConfig` kèm lịch sử và AuditLog `custody:toggle` SUCCESS "Lưu ký Fireblocks: tắt sang bật". Thành công thì tải lại trang; lỗi thì hiện câu dưới công tắc.

**Màn chặn vai** (`components/layout/channel-guard.tsx`): mở một màn không thuộc vai đang có hiệu lực thì hiện "Không có quyền vào kênh ...". Màn này không có khung (thanh bên, thanh đầu) nên không đổi vai được; câu hướng dẫn: "Bấm 'Về trang của vai hiện tại' rồi đổi vai ở đầu thanh bên" (FE-UX-01b); IN-04 thêm nút "Về trang của vai hiện tại" trỏ trang mặc định của vai (`roleHomeHref`, `components/layout/role-home.ts`): Nhà đầu tư `/portfolio`, Người bán `/seller`, Giao dịch viên và Kiểm soát viên `/`.

**Ô chọn token** (`components/token/token-scope-select.tsx`, UIUX-02), một hàng riêng ngay dưới tiêu đề của 10 màn: `/draft`, `/approvals`, `/config`, `/vault`, `/distribution`, `/recall`, `/portfolio`, `/seller`, `/seller/withdraw`; riêng `/trade` nằm ở chỗ ô Token cũ trong thẻ "Đặt lệnh". Từ FE-UX-02b, ở `/draft`, `/config`, `/recall` (và `/distribution` từ FE-UX-03b, `/vault` từ FE-UX-03c) ô này nằm cùng hàng với tiêu đề (bên phải), dưới 640 px xuống hàng.

- **Danh sách:** token thật của màn (mặc định WPT), rồi luôn có dòng TCC (Tokenized Carbon Credit) kèm thẻ chữ mờ "(chưa hỗ trợ)", không chọn được bằng chuột hay bàn phím. Danh sách token rỗng (`/trade` trên chain chưa có dự án): ô trống, gợi ý "Chưa có token".
- **Gõ lọc:** bấm vào ô thì xổ đủ danh sách và chọn sẵn chữ; gõ mã token thì lọc, không phân biệt hoa thường: mã bắt đầu bằng chữ gõ lên đầu, rồi mã chứa chữ gõ, rồi tên dự án hoặc tên loại token chứa chữ gõ. Không dòng nào khớp: "Không có token khớp". Mũi tên lên, xuống đi qua các dòng chọn được; Enter chọn; Esc hoặc rời ô thì trả về token đang chọn.
- **Chỉ hiển thị:** chọn token không đổi dữ liệu, không gọi action, không lưu lựa chọn. Ô không bao giờ khoá vì chỉ có một token; chỉ khoá ở `/trade` khi giao dịch tạm dừng. Không đặt ở `/withdraw` (VNDB dùng chung mọi dự án), các màn danh sách và chi tiết, các màn tổng hợp, quản trị.

**Dòng mô tả và gợi ý trên menu** (UIUX-02): các màn không còn dòng mô tả dưới tiêu đề. Câu mô tả chức năng màn chuyển thành gợi ý hiện khi dừng chuột khoảng 3 giây trên mục menu tương ứng (`components/layout/hover-hint.tsx`, dựng trên `components/ui/tooltip.tsx`; câu lấy từ trường `hint` của mục menu trong `components/layout/nav-config.ts`). Năm màn không có trong menu (`/audit`, `/mint`, `/assets`, `/kyc`, `/reconciliation`) đặt gợi ý trên tiêu đề màn. Rời chuột là ẩn. Trình đọc màn hình đọc câu gợi ý ngay như mô tả của liên kết hoặc tiêu đề, không phải chờ. Màn hình cảm ứng không có gợi ý.

**Tiêu đề Tổng quan** (UIUX-02): màn `/` của Giao dịch viên, Kiểm soát viên có tiêu đề và breadcrumb "Tổng quan" (trước là "Tổng quan điện gió"); mục menu vẫn là "Bảng điều khiển".

### 3.1. Nhà đầu tư

#### 3.1.1. `/portfolio` Tổng quan

- **Vai:** INVESTOR. Menu "Tổng quan", phím tắt E. Đây là màn mặc định của kênh nhà đầu tư.
- **Chain:**
  - Trên mọi chain đều cần ví trình duyệt (wagmi `useAccount`), kể cả mock: màn này không dùng ví hồ sơ (`components/investor/asset-summary.tsx:29`, `components/investor/transaction-history-box.tsx:25`).
  - Không có thao tác nào cần ký.
  - Hộp "Trạng thái phát hành" đọc được khi chưa kết nối ví.
- **Trạng thái:** Dùng được một phần. Số dư VNDB và tên dự án đã lên chuỗi đọc thật (FIX-04). Trạng thái vận hành, vùng, hai dự án chưa lên chuỗi và số nhà đầu tư nắm giữ là số mẫu (`MOCK_PROJECTS`, `MOCK_WIND_STATS` trong `lib/mock-data.ts`), kèm ghi chú "unverified". Không có marker @pending/@blocked.
- **Bố cục (FE-UX-04a):** tiêu đề và ô chọn token cùng hàng. Từ 1100 px lưới 12 cột: hàng trên "Tài sản đã đầu tư" (7 cột, nền xanh) và "Trạng thái phát hành" (5 cột); hàng dưới "Giao dịch gần đây" (7 cột) và "Token dự án điện gió" (5 cột). Hẹp hơn thì một cột, cùng thứ tự đó. Câu "Chưa có thị trường thứ cấp..." là khối thông báo dưới danh sách thông số, không nằm trong danh sách.
- **Một lời gọi cho hai hộp (FIX-04 F2):** hộp "Trạng thái phát hành" và "Token dự án điện gió" dùng chung `useTokenSummary` (`components/investor/use-token-summary.ts`): cùng chain thì chỉ một lời gọi `getTokenSummaryAction`. Lời gọi lỗi thì cả hai hộp hết tải, hộp trạng thái báo "Chưa đọc được thông tin token, thử tải lại trang."
- **Nghiệp vụ:** Danh mục (vị thế đầu tư).
- **Action khi mở:**
  - 3 action khi đã kết nối ví: `getPortfolioAction`, `getWalletTransactionsAction`, `getTokenSummaryAction`.
  - 1 action khi chưa kết nối (chỉ `getTokenSummaryAction`).
  - Gọi lại khi đổi chain hoặc đổi ví.
  - Cả 3 đều qua `authorize('portfolio:read')`, nên mỗi lần mở ghi 3 dòng `AuditLog`.
  - Khi người dùng thao tác: 0 action (màn này chỉ có liên kết).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Tổng quan nhà đầu tư (tiêu đề) | Tên màn | Văn bản cố định | Chỉ hiển thị |
| **Hộp "Tài sản đã đầu tư"** (nhãn on-chain) | Vị thế của ví đang kết nối | `getPortfolioAction` > `portfolio.service.getPortfolio` | Hiện câu mời kết nối nếu chưa có ví |
| Chưa kết nối ví / liên kết "Ví của tôi" | Mời kết nối ví | Trạng thái wagmi | Liên kết sang /wallet |
| WPT đang giữ | Số WPT ví đang giữ | On-chain `ledger.balanceOf(wallet)` | Chỉ hiển thị; dùng để tính giá trị quy đổi |
| Giá trị theo giá phát hành | Số dư nhân giá phát hành | Tính toán: `wptToVnd(balance, issuePrice)`. Giá là giá áp dụng cho lệnh, `readEffectiveIssuePrice` (`lib/bank/issue-price.ts:40`): chain có OrderSettlement thì `OrderSettlement.price` (`quotePurchase(1n)`), chain khác (mock, stellar) thì SystemConfig `wpt.issue_price_vnd.<chain>` (`lib/bank/portfolio.service.ts:94`, FE-07) | Chỉ hiển thị |
| Quy đổi theo giá phát hành ... ₫/WPT | Giá phát hành đang dùng để quy đổi | SystemConfig như dòng trên | Chỉ hiển thị |
| đã KYC / chưa KYC | Ví có trong danh sách được phép không | On-chain `ledger.isWhitelisted` (trên evm là `IdentityRegistry.isVerified`) | Chỉ hiển thị |
| đang đóng băng | Ví bị đóng băng | On-chain `ledger.isFrozen` | Chỉ hiện khi đúng |
| Địa chỉ ví rút gọn | Ví đang xem | Địa chỉ wagmi | Chỉ hiển thị |
| Số dư VNDB | Số VNDB ví đang giữ, dấu chấm hàng nghìn | On-chain `ledger.paymentBalanceOf(wallet)`, đọc cùng lô với số dư WPT (`getPortfolio.paymentBalance`, FIX-04 B1). Đọc lỗi thì "Chưa đọc được số dư VNDB", phần còn lại của hộp vẫn hiện | Chỉ hiển thị |
| **Hộp "Trạng thái phát hành"** | Thông số token trên chain đang chọn | `getTokenSummaryAction` > `getTokenSummary` | Không cần ví |
| Ký hiệu token (on-chain) | Ký hiệu token | On-chain `ledger.tokenInfo().symbol` | Chỉ hiển thị |
| Tổng cung đã phát hành (on-chain) | Tổng cung | On-chain `tokenInfo().totalSupply` | Chỉ hiển thị |
| Giá phát hành | Giá phát hành áp dụng cho lệnh | `readEffectiveIssuePrice` (`lib/bank/portfolio.service.ts:188`), cùng nguồn với dòng trên (FE-07) | Chỉ hiển thị |
| Dự án | Tên dự án | Bảng dự án: `getTokenSummary.projectName` > `ProjectStore.findProject({ tokenSymbol, chain })` (FIX-04 B2). Không có dòng hoặc đọc lỗi thì "Chưa đọc được" | Chỉ hiển thị |
| Trạng thái vận hành (unverified) | Vận hành / bảo trì | `MOCK_PROJECTS.status` (số mẫu) | Chỉ hiển thị |
| **Hộp "Giao dịch gần đây"** (on-chain) | 20 giao dịch gần nhất của ví | `getWalletTransactionsAction` > `getWalletTransactions` > `store.listTxns` (bảng `Txn`, lọc theo `toWallet` hoặc `fromWallet`, `limit` 20) | Chỉ hiển thị |
| Thời điểm | Lúc ghi giao dịch | `Txn.createdAt` | Chỉ hiển thị |
| Nghiệp vụ | Loại giao dịch | `Txn.operation` (mã thô như `purchase`, `sale`) | Chỉ hiển thị |
| Số lượng | Số WPT | `Txn.amount` | Chỉ hiển thị |
| Trạng thái | Trạng thái giao dịch | `Txn.status` (mã thô như `CONFIRMED`, `FAILED`) | Chỉ hiển thị |
| Tra cứu | Mã giao dịch, có liên kết Etherscan trên Sepolia | `Txn.txHash` + `explorerTxUrl` | Mở trình khám phá khối; mock và hardhat chỉ hiện chữ |
| Chưa có giao dịch nào | Trạng thái rỗng | Văn bản cố định | Chỉ hiển thị |
| **Hộp "Token dự án điện gió"** | Danh sách dự án | `MOCK_PROJECTS` (3 dự án, mã trong source) | Bấm một dòng để mở /tokens/[symbol] |
| Ký hiệu + nhãn on-chain / "unverified" | Token đã lên chuỗi hay chưa | `MOCK_PROJECTS.onChain` | Chỉ hiển thị |
| Tên, vùng, trạng thái | Thông tin dự án | Dòng đã lên chuỗi: tên từ bảng dự án (`projectName`, cùng lời gọi với hộp trạng thái); đang tải, lỗi hoặc không có thì tên mẫu kèm "unverified". Dòng khác: `MOCK_PROJECTS`. Vùng, trạng thái: `REGION_LABELS`, `PROJECT_STATUS_LABELS` (số mẫu, kèm "unverified") | Chỉ hiển thị |
| nhà đầu tư nắm giữ | Số nhà đầu tư | `MOCK_WIND_STATS.whitelistedInvestors` (128, mã trong source). Dự án chưa lên chuỗi hiện dấu gạch ngang | Chỉ hiển thị, kèm "unverified" (đếm thật cần chỉ mục sự kiện, tách khỏi FIX-04) |


**Lệch** (tra mã ở Phụ lục C)

- **L-03.** Trên chain mock, màn này đòi ví trình duyệt, trong khi /trade, /orders và /tokens/[symbol] dùng ví hồ sơ và ghi "Không cần kết nối ví trình duyệt". `app/(investor)/portfolio/page.tsx:14` không truyền `mockWallet` xuống; `components/investor/asset-summary.tsx:91` và `components/investor/transaction-history-box.tsx:77` chặn khi chưa có ví wagmi. Hệ quả: cùng một người dùng mock thấy vị thế trên /tokens/WPT nhưng thấy "Chưa kết nối ví" ở /portfolio.
- **L-30.** Huy hiệu ghi "đã KYC" nhưng thực chất đọc danh sách được phép on-chain, không đọc hồ sơ định danh (`components/investor/asset-holdings.tsx:59`).
- **L-31.** Cột "Nghiệp vụ" và "Trạng thái" hiện mã tiếng Anh thô (`components/investor/transaction-table.tsx:39` và `:51`).
- **L-32.** Câu trạng thái rỗng "sau khi ngân hàng phát hành WPT về ví này" (`components/investor/transaction-history-box.tsx:94`) bỏ sót trường hợp ví có giao dịch mua hoặc bán.
- **L-33.** Liên kết ghi "Ví của tôi" trong khi menu gọi là "Kết nối ví" (`components/investor/asset-summary.tsx:97`).


#### 3.1.2. `/trade` Giao dịch token

- **Vai:** INVESTOR. Menu "Giao dịch token", phím tắt G. Các action còn kiểm quyền `order:place` ở service.
- **Chain:**
  - **mock:** dùng ví hồ sơ (`ownMockWallet`: ví đã liên kết, không có thì ví mẫu NDT001), không cần extension, không ký. Phép kiểm ủy quyền dùng số ủy quyền thực tế trong ledger mock, được cộng khi nạp VNDB mô phỏng (`lib/ledger/mock.adapter.ts:614-622`).
  - **hardhat-local và Sepolia:** cần ví trình duyệt đã kết nối, đúng mạng (`useWalletStatus().canSign`), và phải ký permit EIP-2612. Mua thì ký trên VNDB, bán thì ký trên WPT. Bên được chi là địa chỉ `OrderSettlement`; thiếu địa chỉ này thì báo lỗi (`lib/bank/permit.ts:118-129`).
  - **Sepolia:** ví phải liên kết trong hồ sơ, nếu không điều kiện "Định danh" trượt với câu "Ví không thuộc hồ sơ nhà đầu tư đang đăng nhập".
  - **Cờ tất toán trên evm:** `@blocked SC-04` (`lib/ledger/evm.adapter.ts:1164-1166`), nên trạng thái tất toán dựa vào bảng `Project`.
- **Trạng thái:** Dùng được. Riêng ô "Token" chưa có tác dụng, và cờ tất toán trên evm chờ SC-04.
- **Bố cục (FE-UX-04b):** tiêu đề, dòng chế độ mô phỏng (khối thông báo, chỉ trên mock). Từ 1100 px lưới 12 cột: thẻ "Đặt lệnh" 7 cột bên trái; cột phải 5 cột gồm "Tóm tắt lệnh" (nền xanh) rồi "Thông tin token". Thẻ "Lệnh vừa gửi" rộng hết dưới lưới. Hẹp hơn thì một cột theo thứ tự đó. Trong thẻ Đặt lệnh, Số lượng và Giá cùng hàng từ 640 px; "Tổng giá trị dự kiến" là ô vàng; năm điều kiện mỗi điều kiện một ô. Phần trình bày của Tóm tắt lệnh, Thông tin token, Lệnh vừa gửi, câu chữ ký, Chưa kết nối ví nằm ở `components/trading/trade-panels.tsx`.
- **Nghiệp vụ:** Mua bán token (mua WPT từ ví SPV của người bán; bán lại cho ví SPV chỉ khi bật cờ `ENABLE_INVESTOR_SELL`, mặc định tắt, FIX-02).
- **Action khi mở:**
  - 1 action: `getTradeContextAction`.
- **Action khi thao tác:**
  - `previewTradeAction`: mỗi lần đổi chiều hoặc số lượng hợp lệ, trễ 400 ms.
  - `preparePermitAction`: khi mở hộp xác nhận, chỉ trên evm.
  - `placeOrderAction`: khi bấm gửi.
  - `listOrdersAction`: hỏi lại mỗi 3 giây tới khi lệnh có kết cục.
  - `getTradeContextAction`: gọi lại sau khi đặt lệnh và sau khi có kết cục.
  - Một lần đặt lệnh điển hình: 4 action trên mock; 5 action trở lên trên evm (thêm `preparePermitAction`), cộng các lần hỏi lại 3 giây.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Chế độ mô phỏng đang dùng ví trong hồ sơ... | Ví đang dùng trên mock | `ownMockWallet()` (server, ví mẫu của hồ sơ) | Chỉ hiện trên mock |
| Chưa kết nối ví | Chặn màn khi thiếu ví | wagmi | Liên kết sang /wallet |
| **Đặt lệnh** | Khung nhập lệnh | | |
| Token (ô chọn) | Token của lệnh | `getTradeContext` > `projectStore.listProjects({chain})` (bảng `Project`: `tokenSymbol`, `name`) | Bị khoá khi chỉ có 1 token. Không gửi đi đâu, xem phần Lệch |
| Mua / Bán | Chiều lệnh. Cờ tắt (mặc định): không có hai nút chọn chiều, câu mô tả là "Mua token từ người bán theo giá phát hành do ngân hàng cấu hình."; cờ bật: hai nút Mua, Bán | `getTradeContext` > `sellEnabled` (cờ `ENABLE_INVESTOR_SELL`), danh sách chiều `tradeSides` (`components/trading/sides.ts`); chiều đang chọn là state giao diện | Gửi kèm `side` trong preview, preparePermit, placeOrder; quyết định trần áp dụng. Máy chủ chặn `SELL` khi cờ tắt dù giao diện gửi lên |
| Số lượng | Số WPT | Người dùng nhập. Kiểm ở giao diện: số nguyên > 0 và ≤ `caps[side].max` (`components/trading/gates.ts:52-64`). Kiểm ở server: `amountSchema`, chuỗi `^\d+$` và > 0 (`lib/bank/schemas.ts:52-57`) | Gửi làm `wptAmount` |
| Câu trần (Tối đa ... token: ...) | Giới hạn đang ràng buộc | Tính trong `quantityCaps` (`lib/bank/trade.service.ts:97-115`). Mua: min(số dư VNDB / giá, số chưa phân phối). Bán: số WPT đang giữ | Chặn ô số lượng |
| Giá (VNDB / token, chỉ để xem) | Đơn giá dùng để chốt lệnh | On-chain `ledger.quotePurchase(1n)` (evm: `OrderSettlement.price`; mock: giá trong state ledger) | Chỉ hiển thị; cũng là mẫu số khi tính trần mua |
| Tổng giá trị dự kiến | Số VNDB dự kiến | `previewTradeAction` > `previewPurchase` > `runOrderChecks` > `quotePurchase(amount)` | Chỉ hiển thị. Số chốt thật được tính lại trong `placeOrder` |
| **Kiểm tra trước lệnh** | Năm điều kiện | `previewTrade` (`lib/bank/trade.service.ts:280-348`) | Nút xác nhận chỉ mở khi cả năm điều kiện đạt |
| Tài khoản | Có quyền đặt lệnh | `can(role,'order:place')` | Điều kiện 1 |
| Định danh | Hồ sơ KYC đã duyệt, ví thuộc hồ sơ của phiên, ví có trong danh sách được phép | Hồ sơ mẫu viết cứng (`SAMPLE_ACCOUNT_PROFILES.identityStatus`), `resolveWalletOwner` (bảng `WalletBinding`; ví mẫu chỉ trên mock, hardhat-local), on-chain `isWhitelisted` | Điều kiện 2. Ví chưa gắn: khối đặt lệnh hiện "Ví chưa được định danh", ô số lượng khoá với lý do đó (FIX-01) |
| Ví | Ví không bị đóng băng | On-chain `isFrozen` | Điều kiện 3 |
| Token được phép giao dịch | Token đã phát hành, chưa tất toán | Bảng `Project.status`, on-chain `spvWallet()`, `isSettlementMode()` (evm: chờ SC-04) | Điều kiện 4 |
| Rủi ro | AML đạt, hạng rủi ro không cao, đạt các phép kiểm số dư | Hồ sơ mẫu (`amlStatus`, `riskRating`) và `runOrderChecks`. Mua: số dư VNDB, ủy quyền, tồn WPT của SPV, khả năng chuyển. Bán: số WPT đang giữ, ủy quyền WPT, VNDB của SPV, khả năng chuyển | Điều kiện 5 |
| Xác nhận lệnh mua/bán (nút) | Mở hộp đối chiếu | Mở khi `confirmBlockReason` trả null | Trên evm gọi thêm `preparePermitAction` |
| Câu lý do khoá / lỗi gửi | Vì sao nút bị khoá; lỗi từ server | gates hoặc kết quả `placeOrder` | Chỉ hiển thị |
| **Tóm tắt lệnh** | | | |
| Loại lệnh / Số lượng / Giá / Tổng giá trị dự kiến | Lặp lại số đang nhập | Như các dòng trên | Chỉ hiển thị |
| Token đang giữ | WPT của ví | On-chain `balanceOf(wallet)` | Chỉ hiển thị; là trần khi bán |
| Số dư VNDB | VNDB của ví | On-chain `paymentBalanceOf` (evm: `VNDToken.balanceOf`) | Chỉ hiển thị; dùng tính trần khi mua |
| **Thông tin token** | | `tokenInfoOf` | |
| Dự án | Tên dự án | Bảng `Project.name` (dòng đầu tiên) | Chỉ hiển thị |
| Trần phát hành | Trần cung | Bảng `Project.totalSupply` | Chỉ hiển thị |
| Giá phát hành | Giá áp dụng cho lệnh, cùng số với ô "Giá" | `readEffectiveIssuePrice(chain, quoted)` dùng lại chính lời đọc `quotePurchase(1n)` của ô "Giá" (`lib/bank/trade.service.ts:142`, FE-07); chain không có OrderSettlement đọc giá đã cấu hình | Chỉ hiển thị |
| Trạng thái token | Chưa phát hành / Đã phát hành / Đã đóng | Bảng `Project.status` | Chỉ hiển thị |
| Trạng thái giao dịch | Đang mở / Tạm dừng (tất toán) | On-chain `isSettlementMode` (evm luôn null) | Chỉ hiển thị |
| Số chưa phân phối | WPT còn trong ví SPV | On-chain `balanceOf(spvWallet())` | Chỉ hiển thị; là một trần khi mua |
| Tuổi thọ còn lại / Lợi tức mục tiêu / Phí giao dịch | Điều khoản token | SystemConfig `wpt.remaining_lifetime_years`, `wpt.annual_yield_percent`, `wpt.trading_fee_percent` (mặc định 15 năm / 5,8 / 0) | Chỉ hiển thị; phí không được trừ ở đâu cả |
| **Hộp "Đối chiếu lệnh lần cuối"** | Xác nhận lần cuối | | |
| Loại lệnh, Số lượng, Giá, Tổng giá trị | Như trên | Như trên | Chỉ hiển thị |
| Bạn sẽ ký cho phép hệ thống chi đúng ... (chỉ evm) | Nội dung permit và hạn hiệu lực | `preparePermitAction` > `preparePermit`: `quotePurchase`, `permitNonce`, `latestBlockTimestamp` + SystemConfig `order.permit_ttl_seconds` (mặc định 1800) | Typed data đưa cho ví ký |
| Dải sai mạng / lý do không ký được | Ví sai chain hoặc chưa sẵn sàng | `useWalletStatus` | Khoá nút ký; có nút chuyển mạng |
| Quay lại | Đóng hộp | | Không gọi action |
| Gửi lệnh (mock) / Ký và đặt lệnh (evm) | Đặt lệnh | `placeOrderAction` > `placeOrder`. Schema `placeOrderSchema`, strict, có `clientRequestId` dạng UUID và `permit` gồm `value`, `deadline`, `nonce`, `signature` 65 byte | Quyền `order:place` (authorize). Ghi `AuditLog` (`order:place`), tạo dòng `PurchaseOrder`, rồi tự quyết toán: trạng thái PLACED > CHECKING > EXECUTING > COMPLETED/FAILED/REJECTED. Gửi tx on-chain `OrderSettlement.buy/sell` (evm dùng `buyWithPermit/sellWithPermit`), ký bằng ví ngân hàng. Ghi dòng `Txn` (`purchase`/`sale`) và `AuditLog` `order:auto-execute` |
| **Lệnh mua/bán vừa gửi: <trạng thái>** | Theo dõi lệnh | Kết quả `placeOrder`, rồi `listOrdersAction` mỗi 3 giây | Liên kết "Xem chi tiết" sang /orders/[id] |
| Mã giao dịch (mô phỏng) | Tx hash | `PurchaseOrder.txHash` | Chỉ hiển thị |
| Lý do | Lý do trượt | `PurchaseOrder.reason` | Chỉ hiển thị |
| Tiến trình 5 bước + bốn bút toán | Tạo lệnh, Kiểm tra, Đối chiếu số dư, Quyết toán, Hoàn tất | Ánh xạ từ `status` và các mốc `checkingAt`, `reconciledAt`, `settlingAt`, `completedAt` (`lib/bank/settlement-steps.ts`) | Chỉ hiển thị |


**Lệch** (tra mã ở Phụ lục C)

- **L-04.** Ô "Token" không có `onChange` (`components/pages/investor-trade.tsx:312`, `TokenScopeSelect` không truyền hàm đổi token). Server luôn lấy `projects[0]` (`lib/bank/trade.service.ts:145`), và `placeOrder` không nhận trường token. Chọn token khác không có tác dụng.
- **L-05.** "Trạng thái giao dịch" được tính là `settling !== true` (`lib/bank/trade.service.ts:146`). Giá trị này bỏ qua `Project.status`, và trên evm `settling` luôn null, nên huy hiệu hiện "Đang mở" kể cả khi dự án CLOSED. Trong khi đó điều kiện 4 lại trượt ("đang ở giai đoạn tất toán hoặc đã đóng", `:380-386`).
- **L-06.** Điều kiện "Tài khoản" chỉ kiểm quyền (`lib/bank/trade.service.ts:310-315`), không kiểm `AccountStatus` (ACTIVE/LOCKED). Hạn mức `dailyTransactionLimitVnd` hiện trên màn tài khoản nhưng không được kiểm ở đâu khi đặt lệnh (chỉ được đọc ở `components/pages/account-info.tsx:225`).
- **L-34.** Định danh, AML và hạng rủi ro lấy từ hồ sơ mẫu viết cứng (`lib/bank/account-profile.service.ts:55-114`), không lấy từ DB.
- **L-01.** Vòng hỏi lại 3 giây gọi `listOrders`, hàm này dùng `authorize` (`lib/bank/purchase.service.ts:1710`), nên mỗi lần hỏi ghi một dòng `AuditLog` `order:read`. Điều này ngược với lý do ghi ở `lib/bank/trade.service.ts:35-37` (không ghi sổ kiểm toán cho lần đọc lặp lại).
- **L-35.** "Phí giao dịch" chỉ để hiển thị; không có phép trừ phí nào trong `placeOrder`.
- **L-36.** Chiều bán dùng cùng đơn giá `quotePurchase` với chiều mua.
- **L-37.** Trần khi bán chỉ xét số WPT đang giữ. Thanh khoản VNDB của người bán chỉ lộ ra ở điều kiện "Rủi ro".


#### 3.1.3. `/orders` Quản lý lệnh

- **Vai:** INVESTOR. Menu "Quản lý lệnh", phím tắt Q. Service kiểm thêm `order:read`. INVESTOR không có `order:read:all`, nên bắt buộc phải lọc theo ví.
- **Chain:** mock dùng ví hồ sơ. hardhat-local và Sepolia dùng ví wagmi đang kết nối, và chỉ thấy lệnh của ví đó. Không có thao tác ký.
- **Trạng thái:** Dùng được.
- **Bố cục (FE-UX-04c):** tiêu đề; dòng chế độ mô phỏng là khối thông báo (chỉ trên mock); thẻ "Bộ lọc" năm ô (5 cột từ 1100 px, 2 cột từ 640 px, một cột hẹp hơn), ô Mã lệnh có biểu tượng tìm; thẻ bảng lệnh, nhãn trạng thái có sắc theo trạng thái (Hoàn tất xanh, đang xử lý vàng, Bị từ chối, Thất bại đỏ, Hết hạn xanh dương), liên kết "Chi tiết" có mũi tên. Đang tải, rỗng, chưa kết nối ví là khối trống có biểu tượng; lỗi là khối thông báo đỏ.
- **Nghiệp vụ:** Mua bán token (tra cứu lệnh).
- **Action khi mở:**
  - 1 action: `listOrdersAction`.
- **Action khi thao tác:**
  - 1 `listOrdersAction` cho mỗi thay đổi ô lọc, gọi theo từng ký tự gõ, không có độ trễ.
  - Sắp xếp và bấm "Chi tiết": 0 action.
  - Mỗi lần gọi ghi một dòng `AuditLog` `order:read`.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Chế độ mô phỏng đang lọc theo ví... | Ví đang lọc | `ownMockWallet()` | Chỉ hiện trên mock |
| **Bộ lọc** | | `orderQueryOf` (`components/trading/gates.ts:121-132`), luôn kèm `investorWallet` và `limit` 200 | Gửi lên `listOrdersAction` |
| Mã lệnh (UUID) | Lọc theo mã | Người dùng nhập. `orderIdSchema` đòi UUID (`lib/bank/schemas.ts:181-184`) | Tham số `orderId` |
| Chiều (Mọi chiều / Mua / Bán) | Lọc theo chiều | `ORDER_SIDES` | Tham số `side` |
| Trạng thái (Mọi trạng thái / 7 trạng thái) | Lọc theo trạng thái | `ORDER_STATUSES` với nhãn Đã đặt, Đang kiểm tra, Đang quyết toán, Hoàn tất, Bị từ chối, Thất bại, Hết hạn | Tham số `status` |
| Từ ngày / Đến ngày | Khoảng ngày tạo, tính theo giờ Việt Nam, gồm cả hai đầu | `z.iso.date`; kiểm thêm từ ngày ≤ đến ngày (`lib/bank/schemas.ts:209-216`) | `createdFrom`/`createdTo` (`orderCreatedRange`) |
| **Bảng** (bấm tiêu đề cột để sắp xếp) | Danh sách lệnh | `listOrders` > `orderStore.listOrders` (bảng `PurchaseOrder`) | Sắp xếp ngay trên trình duyệt (`sortOrders`) |
| Mã lệnh | 8 ký tự đầu; di chuột xem đủ | `PurchaseOrder.id` | Chỉ hiển thị |
| Thời điểm tạo | | `createdAt` | Chỉ hiển thị |
| Chiều | Mua / Bán | `side` | Chỉ hiển thị |
| Số lượng | WPT | `wptAmount` | Chỉ hiển thị |
| Giá | Đơn giá đã chốt | Tính toán: `vndAmount / wptAmount`, chia lấy phần nguyên (`gates.ts:135-138`) | Chỉ hiển thị |
| Giá trị | VNDB đã chốt lúc đặt lệnh | `vndAmount` | Chỉ hiển thị |
| Trạng thái | | `status` | Chỉ hiển thị |
| Cập nhật | | `updatedAt` | Chỉ hiển thị |
| Chi tiết | Liên kết | | Mở /orders/[id] |
| Không có lệnh nào khớp bộ lọc | Trạng thái rỗng | | Chỉ hiển thị |


**Lệch** (tra mã ở Phụ lục C)

- **L-38.** Gõ dở một mã lệnh (chưa đủ UUID) làm server trả "Dữ liệu không hợp lệ.", và câu này thay chỗ bảng (`components/pages/investor-orders.tsx:134` và `:164-165`). Không có thông báo nằm ngay cạnh ô nhập. Chọn "Từ ngày" sau "Đến ngày" cũng bị như vậy.
- **L-01.** Mỗi ký tự gõ là một lời gọi server và một dòng `AuditLog`.
- **L-39.** Mỗi lần chỉ tải tối đa 200 lệnh (`components/trading/gates.ts:130`), không có phân trang. Sắp xếp chỉ áp dụng trên 200 dòng đó.


#### 3.1.4. `/orders/[id]` Chi tiết lệnh

Không có mục menu, mở từ nút "Chi tiết" hoặc "Xem chi tiết".

- **Vai:** INVESTOR. Breadcrumb: Nhà đầu tư > Quản lý lệnh > 8 ký tự đầu của mã.
- **Chain:** như /orders. Lệnh của ví khác trả về "Không tìm thấy lệnh ... trong phạm vi được xem."
- **Trạng thái:** Dùng được. Nhật ký kiểm toán có giới hạn, xem phần Lệch.
- **Bố cục (FE-UX-04c):** nội dung lệnh không đổi; chưa kết nối ví, đang tải là khối trống có biểu tượng, lỗi (gồm "Không tìm thấy lệnh") là khối thông báo đỏ.
- **Nghiệp vụ:** Mua bán token.
- **Action khi mở:**
  - 1 action: `getOrderDetailAction` > `trade.service.getOrderDetail` > `listOrders` (authorize `order:read`, ghi 1 dòng `AuditLog`) rồi `store.listAudit({limit:500})`.
  - Khi người dùng thao tác: 0 action.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Lệnh mua/bán <8 ký tự> + huy hiệu trạng thái | Tiêu đề | `PurchaseOrder.side`, `id`, `status` | Chỉ hiển thị |
| **Thông tin lệnh** | | Bảng `PurchaseOrder` | |
| Mã lệnh | UUID đầy đủ | `id` | Chỉ hiển thị |
| Chiều | Mua / Bán | `side` | Chỉ hiển thị |
| Số lượng | WPT | `wptAmount` | Chỉ hiển thị |
| Giá | Đơn giá đã chốt | Tính toán `vndAmount / wptAmount` | Chỉ hiển thị |
| Giá trị | VNDB đã chốt | `vndAmount` | Chỉ hiển thị |
| Ví | Ví đặt lệnh | `investorWallet` | Chỉ hiển thị |
| Thời điểm tạo / Cập nhật | | `createdAt` / `updatedAt` | Chỉ hiển thị |
| Mã giao dịch | Tx hash, hoặc "chưa có" | `txHash` | Chỉ hiển thị, không có liên kết |
| Lý do | Lý do bị từ chối hoặc thất bại, hoặc "không có" | `reason` | Chỉ hiển thị |
| **Tiến trình quyết toán** | 5 bước kèm mốc thời gian, bốn bút toán, kết cục | `toSettlementSteps` / `toSettlementView` (`lib/bank/settlement-steps.ts:71-171`) | Chỉ hiển thị |
| **Nhật ký kiểm toán của lệnh** | Các dòng sổ kiểm toán có nhắc mã lệnh | Bảng `AuditLog`: `createdAt`, `action`, `actorRole`, `outcome`, `detail`. Lọc bằng `detail.includes(orderId)` trong 500 dòng mới nhất | Chỉ hiển thị |
| Chưa có dòng nhật ký nào gắn với lệnh này | Trạng thái rỗng | | Chỉ hiển thị |


**Lệch** (tra mã ở Phụ lục C)

- **L-40.** Nhật ký chỉ quét 500 dòng `AuditLog` mới nhất (`lib/bank/trade.service.ts:424-425`, có ghi chú `ponytail`). Mọi lần đọc qua `authorize` (/portfolio ghi 3 dòng mỗi lần mở, /orders ghi 1 dòng mỗi ký tự, /trade ghi 1 dòng mỗi 3 giây) đều chiếm chỗ trong 500 dòng này. Vì vậy lệnh không cũ lắm vẫn có thể hiện "Chưa có dòng nhật ký nào".
- **L-41.** Các lần đặt lệnh bị từ chối trước khi tạo bản ghi không có mã lệnh trong `detail` (`lib/bank/purchase.service.ts:238-245`), nên không xuất hiện ở đây.
- **L-42.** Nhật ký hiện mã thô `action`, `actorRole` và `outcome` (ví dụ `order:auto-execute`, `INVESTOR`, `SUCCESS`) (`components/trading/order-detail-content.tsx:96-98`).
- **L-43.** Bước quyết toán tự động ghi `actorRole` là INVESTOR, dù tx do ví ngân hàng ký.
- **L-44.** "Mã giao dịch" không có liên kết sang trình khám phá khối và không ghi "mô phỏng" như màn /trade.


#### 3.1.5. `/tokens/[symbol]` Chi tiết token dự án

Không có mục menu, mở từ hộp "Token dự án điện gió" ở `/portfolio`.

- **Vai:** INVESTOR. Breadcrumb: Nhà đầu tư > Tổng quan > ký hiệu token. Ký hiệu không có trong `MOCK_PROJECTS` thì ra trang 404 (`app/(investor)/tokens/[symbol]/page.tsx:22-25`).
- **Chain:** mock dùng ví hồ sơ. hardhat-local và Sepolia dùng ví wagmi. Không có thao tác ký.
- **Trạng thái:** Dùng được một phần. Chỉ dự án WPT (`onChain: true`) có số liệu thật; WPT-PQY và WPT-NTH là dữ liệu mẫu hoàn toàn.
- **Thứ tự thẻ (FE-UX-04a):** "Vị thế của bạn" (nền xanh), "Thông tin dự án", "Thông tin token", rồi "Tình hình vận hành". Từ 1100 px ba thẻ đầu chung một hàng (mỗi thẻ 4 trên 12 cột), "Tình hình vận hành" trải hết hàng dưới; hẹp hơn thì một cột, cùng thứ tự. Trước FE-UX-04a "Vị thế của bạn" đứng cuối.
- **Nghiệp vụ:** Danh mục (thông tin dự án và vị thế).
- **Action khi mở:**
  - 1 action (`getPortfolioAction`, ghi 1 dòng `AuditLog`) khi dự án đã lên chuỗi và có ví; ngược lại 0 action.
  - Phía server còn đọc trực tiếp, không qua server action: `readTokenTerms()` (SystemConfig) và `ownMockWallet()`.
  - Khi người dùng thao tác: 0 action.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Tên dự án, ký hiệu, nhãn on-chain / "chưa triển khai trên chuỗi" | Tiêu đề | `MOCK_PROJECTS` | Chỉ hiển thị |
| Vùng, địa điểm, trạng thái (unverified) | | `MOCK_PROJECTS` (số mẫu) | Chỉ hiển thị |
| **Vị thế của bạn** | | `getPortfolioAction` | |
| Đang giữ | WPT ví đang giữ | On-chain `balanceOf` | Chỉ hiển thị |
| Giá trị theo giá phát hành | Số dư nhân giá áp dụng cho lệnh | Tính toán từ `readEffectiveIssuePrice` (FE-07) | Chỉ hiển thị |
| Kết nối ví ở góc trên phải... / Chưa có token trên chuỗi... | Trạng thái chặn | | Chỉ hiển thị |
| **Thông tin dự án** (unverified) | Mã dự án, Công suất đặt, Số tổ máy, Giá bán điện (PPA), Vận hành từ, Đơn vị vận hành | `MOCK_PROJECTS` | Chỉ hiển thị |
| **Thông tin token** (nhãn on-chain nếu đã lên chuỗi, "unverified" nếu chưa) | | | |
| Ký hiệu | | `MOCK_PROJECTS.tokenSymbol` | Chỉ hiển thị |
| Tuổi thọ còn lại / Lợi tức mục tiêu / Phí giao dịch | Điều khoản | SystemConfig `wpt.remaining_lifetime_years`, `wpt.annual_yield_percent`, `wpt.trading_fee_percent` | Chỉ hiển thị, giống nhau cho mọi dự án |
| Tên token / Tổng cung (dự án đã lên chuỗi) | | On-chain `tokenInfo().name` / `.totalSupply` | Chỉ hiển thị |
| Giá phát hành (dự án đã lên chuỗi) | Giá áp dụng cho lệnh | `getTokenSummary` > `readEffectiveIssuePrice` (FE-07) | Chỉ hiển thị |
| WPT dự kiến phát hành (dự án chưa lên chuỗi, hoặc chưa tải xong) | | `MOCK_PROJECTS.wptIssued` | Chỉ hiển thị |
| **Tình hình vận hành** (unverified) | Sản lượng luỹ kế, Hệ số công suất (hai ô số liệu), Sản lượng theo kỳ (biểu đồ cột minh hoạ và danh sách sáu kỳ cùng số) | `MOCK_PROJECTS`, `MOCK_GENERATION_SERIES`; ghi rõ sẽ do EnergyOracle cấp | Chỉ hiển thị |


**Lệch** (tra mã ở Phụ lục C)

- **L-45.** Thẻ "Thông tin token" mang nhãn on-chain (`components/pages/investor-token-detail.tsx:198`), nhưng Tuổi thọ, Lợi tức, Phí (`:206-212`) đọc từ SystemConfig, không đọc từ chuỗi. (Giá phát hành đã đọc theo giá áp dụng cho lệnh từ FE-07.)
- **L-46.** Trang tra dự án trong `MOCK_PROJECTS` viết cứng (`app/(investor)/tokens/[symbol]/page.tsx:22`), không tra bảng `Project` mà /trade dùng. Hai màn có thể hiện tên dự án khác nhau.
- **L-47.** Khi dự án đã lên chuỗi nhưng `getPortfolioAction` lỗi hoặc chưa trả về, thẻ thông tin token hiện dòng mẫu "WPT dự kiến phát hành" (`:214-233`) mà không báo là đang tải hay đã lỗi.
- **L-03.** Ở chế độ mock, màn này hiện vị thế bằng ví hồ sơ, còn /portfolio đòi ví trình duyệt (xem mục /portfolio).


#### 3.1.6. `/withdraw` Rút VNDB

- **Vai:** INVESTOR (cổng `portfolio:read` của khu vực; tạo lệnh cần `payment:withdraw`, chỉ INVESTOR). Menu "Rút VNDB", phím tắt R.
- **Chain:**
  - mock: ví gửi là ví mẫu của hồ sơ; không có ví trình duyệt nên máy chủ chuyển thay (`mockTransferPayment`), lệnh về "Hoàn tất" ngay sau khi xác nhận.
  - hardhat-local, evm: ví gửi là ví đang kết nối; ví ký và gửi `transfer` của VNDB, Nhà đầu tư trả gas bằng ETH của mạng. Chưa kết nối ví thì màn mời kết nối, liên kết tới `/wallet`.
  - stellar: chưa có (`LedgerNotImplementedError`).
- **Trạng thái:** Dùng được (FE-23).
- **Nghiệp vụ:** Rút VNDB từ ví đã định danh sang ví nhận đã whitelist.
- **Action khi mở:** 1 action `getPaymentWithdrawPageAction({chain, wallet})`: `assertCan` (không ghi sổ mỗi lần mở), chốt chặn ví của phiên, đối soát lệnh đang dở của ví và tối đa 5 lệnh cuối âm đã từng gửi trong 24 giờ, đọc số dư VNDB (`paymentBalanceOf`), 50 lệnh gần nhất của ví trên chain. Kết quả giữ kèm khoá `chain|ví`.
- **Action khi thao tác:**
  - "Tạo lệnh rút": `checkPaymentWithdrawTargetAction` (kiểm ví nhận, không ghi sổ), đạt thì mở hộp mã một lần.
  - "Xác nhận": `createPaymentWithdrawAction` (A1) rồi ngay `beginPaymentSendAction` (A8); chain khác mock: ví gửi giao dịch rồi `submitPaymentWithdrawTxAction` (A2); từ chối ký (4001) thì `cancelPaymentWithdrawAction` với `walletRejected`.
  - Dòng "Chờ gửi": "Gửi từ ví" (A8), "Huỷ" (A3). Dòng "Chờ ký trong ví": chỉ "Huỷ".
- **Bố cục (FE-UX-04d):** tiêu đề; từ 1100 px lưới 12 cột: thẻ "Thông tin lệnh rút" 7 cột, thẻ "Hệ thống tính" 5 cột cao bằng nhau; hẹp hơn thì xếp dọc, "Hệ thống tính" dưới nút "Tạo lệnh rút". Thẻ "Lệnh rút của tôi" rộng hết bên dưới. Ba thẻ có biểu tượng tiêu đề. Ô Số tiền rút có chữ "VNDB" bên phải trong khung ô; ô Mạng có biểu tượng liên kết, ô Ví gửi có biểu tượng khoá bên trái (trang trí, không đổi nhãn); "Đã định danh" là nhãn xanh lá. Câu vượt số dư và lỗi ví nhận màu đỏ; kết quả là khối thông báo xanh lá (thành công) hoặc đỏ (lỗi). "Hệ thống tính": hai dòng Số dư VNDB, Số rút có kẻ ngăn, câu phí gas có biểu tượng ngọn lửa (chỉ chain thật), "Số dư sau rút" là ô vàng đậm dính đáy thẻ (không nổi khi rê chuột). Nhãn trạng thái của dòng lệnh có sắc: Chờ gửi, Chờ ký trong ví, Đã gửi chờ xác nhận vàng; Hoàn tất xanh lá; Thất bại đỏ; Đã huỷ, Hết hạn xanh dương; mã giao dịch có liên kết màu chủ đạo. Chưa kết nối ví, đang đọc số dư, chưa có lệnh là khối trống có biểu tượng; lỗi tải là khối thông báo đỏ; lỗi trong hộp mã một lần là khối thông báo đỏ. Một dòng bảng nằm ở `components/withdraw/withdraw-request-row.tsx`, hàm định dạng ở `components/withdraw/format.ts` (tách để kiểm bằng dữ liệu giả, không đổi logic).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Số tiền rút (VNDB) | Số nguyên VNDB, ô tự thêm dấu chấm hàng nghìn | Người dùng nhập; máy chủ kiểm `^\d+$`, lớn hơn 0, không vượt số dư | Vượt số dư thì hiện "Vượt số dư: chỉ rút được tối đa X VNDB." và khoá nút |
| Mạng | Chỉ đọc | Nhãn chain | |
| Ví gửi + nhãn "Đã định danh" | Chỉ đọc | Mock: ví mẫu (`ownMockWallet`); chain khác: ví wagmi | Ví chưa gắn cho hồ sơ: cả màn thay bằng "Ví chưa được định danh" |
| Ví nhận | Ô nhập địa chỉ | Người dùng nhập. Máy chủ kiểm: đúng dạng, khác 0, không là ví mẫu công khai trên chain thật, khác ví gửi, không là địa chỉ hệ thống (mọi hợp đồng trong sổ địa chỉ, vault, quỹ chia lợi nhuận, ví SPV), đã whitelist | Không bắt buộc gắn cho hồ sơ nào |
| Mục đích, Ghi chú | Bắt buộc tối đa 200 ký tự; tuỳ chọn tối đa 500 | `PaymentWithdrawRequest.purpose`, `note` | |
| Hộp "Xác nhận mã một lần" | 6 chữ số; dòng "Ví nhận: <ví> (đã whitelist)" | Chỉ kiểm dạng; mã không lưu, không vào log, sổ kiểm toán hay câu lỗi | |
| Dòng kết quả | "Đã rút X VNDB tới ví ..."; "Đã gửi, chờ xác nhận trên chuỗi; mở lại màn sau ít phút."; câu lỗi | Kết quả action | |
| **Khối Hệ thống tính** | Số dư VNDB, Số rút; "Phí gas do ví của bạn trả bằng ETH của mạng." (ẩn trên mock); ô "Số dư sau rút" (VNDB) ở đáy thẻ | `paymentBalanceOf` lúc mở màn | Ảnh chụp lúc mở; máy chủ đọc lại khi tạo và khi gửi |
| **Bảng Lệnh rút của tôi** | Mã, Thời điểm, Số tiền, Ví nhận, Trạng thái, Mã giao dịch (`completedTxHash` hoặc `submittedTxHash`, link explorer trên evm), Lý do, Thao tác | Bảng `PaymentWithdrawRequest` lọc theo chain và ví gửi | |

**Luồng** (`lib/bank/payment-withdraw.service.ts`):
1. A1 tạo lệnh: `authorize('payment:withdraw')`; dạng mã một lần và số tiền; chốt chặn ví gửi; ví nhận; chống trùng `clientRequestId` theo ví (cùng nội dung trả lệnh cũ, KHÔNG kèm giao dịch); mỗi ví mỗi chain một lệnh đang dở; whitelist ví nhận và số dư đọc ngay trên chuỗi; ghi lệnh "Chờ gửi" kèm khối mới nhất. Mọi kết cục từ bước ví nhận trở đi ghi sổ `payment:withdraw`. A1 không chuyển tiền.
2. A8 bắt đầu gửi: đọc lại whitelist và số dư (không đạt thì huỷ); chuyển "Chờ ký trong ví" bằng câu có điều kiện, chỉ lần chuyển thành công mới trả giao dịch: `to` là VNDB, `data` là `transfer(ví nhận, số)` nối 32 byte nhãn lệnh. Lần gọi sau: "Lệnh đã được gửi tới ví; chờ kết quả hoặc huỷ.".
3. A2 báo mã: người gửi khác ví gửi thì từ chối; nút chưa thấy giao dịch vẫn nhận ("Đã gửi, chờ xác nhận"), rồi đối soát ngay.
4. Đối soát: lệnh "Chờ ký trong ví" luôn quét theo nhãn, quá 30 phút không thấy thì "Hết hạn"; lệnh "Đã gửi" đọc biên nhận ngay, khớp bằng chứng thì "Hoàn tất", thất bại hoặc không khớp (hoặc chuỗi không biết mã quá 30 phút) thì quét theo nhãn trước rồi mới "Thất bại"; lệnh huỷ, hết hạn, thất bại trong 24 giờ được quét lại.
5. A3 huỷ: từ "Chờ gửi" huỷ ngay; từ "Chờ ký trong ví" quét theo nhãn trước, thấy thì "Hoàn tất".


### 3.2. Người bán

#### 3.2.1. `/seller` Tổng quan

- **Vai:** chỉ Người bán (SELLER). Cổng `seller:read` (`app/(seller)/layout.tsx`, `lib/rbac/area-gates.ts`); service kiểm lại `seller:read` (`lib/bank/seller.service.ts:115`). Menu "Tổng quan", phím tắt E.
- **Chain:**
  - mock: chạy đủ, số liệu vault mô phỏng tính bằng `lib/ledger/vault-lock.ts`.
  - hardhat-local, evm: số đọc trực tiếp từ getter của `SpvPaymentVault` (`lib/ledger/evm.adapter.ts:1183-1240`).
  - stellar: màn báo lỗi vì `spvWallet()` và `profitPoolBalance()` ném `LedgerNotImplementedError` (`lib/ledger/stellar.adapter.ts:77,131`) trong `Promise.all` (`seller.service.ts:118-128`).
- **Trạng thái:** Dùng được một phần.
  - Stellar là Chỗ trống, chờ Phase 7 Soroban (SC-02).
  - Hai ô "bán" bị gắn cứng (xem phần Lệch).
  - Trên EVM, "Trạng thái giao dịch" luôn là "Đang mở bán": `isSettlementMode` mang marker `@blocked SC-04` (`evm.adapter.ts:1164`), service bắt lỗi và coi như false (`seller.service.ts:39-46`).
- **Nghiệp vụ:** Tổng quan Người bán (chỉ đọc).
- **Action khi mở:** 1 action `getSellerOverviewAction({chain})` > `getSellerOverview`. Ghi 1 dòng AuditLog `seller:read`. Đổi chain thì gọi lại. Không có action khi tương tác; hai nút chỉ là liên kết.
- **Bố cục (FE-UX-05a):** tiêu đề bên trái, hai nút lối tắt bên phải cùng hàng; ô chọn token hàng riêng. "Token khớp lệnh trong ngày" là bốn ô số liệu cùng một hàng từ 1100 px (hai cột từ 640 px): Số lượng mua ô xanh đậm, Tổng giá trị mua ô vàng, hai ô bán ô thường. Các thẻ có biểu tượng tiêu đề; nguồn cung và thông tin token là danh sách kẻ ngăn, số đậm canh phải; Trạng thái token là nhãn xanh dương, Trạng thái giao dịch nhãn xanh lá khi đang mở bán, vàng khi tạm dừng. Trong hai thẻ ví mỗi số là một ô nền nhạt; "VNDB còn rút được", "Hạn mức còn rút được" là ô vàng. Cảnh báo đối soát là khối thông báo đỏ; đang đọc là khối trống có biểu tượng quay; lỗi là khối thông báo đỏ. Số rỗng hiện gạch ngang ngắn (U+2013). Phần có số liệu nằm ở `components/seller/seller-overview-body.tsx`, `nf` và `describePolicy` ở `components/seller/format.ts`, hook `useSellerOverview` ở `components/seller/use-seller-overview.ts` (tách để kiểm bằng dữ liệu giả và để `/seller/withdraw` không kéo theo cả trang Tổng quan; không đổi logic).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Token (ô chọn, UIUX-02) | Token đang xem | Mặc định WPT; dòng TCC khoá "(chưa hỗ trợ)" | Chỉ hiển thị, chưa đổi dữ liệu (mục 3.0) |
| Danh sách giao dịch (nút) | Lối tắt | Link `/seller/transactions` | Điều hướng |
| Tạo lệnh rút (nút) | Lối tắt | Link `/seller/withdraw` | Điều hướng |
| **Khối Token khớp lệnh trong ngày** | | | |
| Số lượng mua (WPT), gợi ý "N lệnh" | WPT của lệnh mua đã khớp trong ngày giờ VN | `orderDailyStats` > `OrderStore.summarizeCompleted`: bảng `PurchaseOrder`, `status=COMPLETED`, theo `completedAt`, `side=BUY`, SUM(`wptAmount`), COUNT (`lib/store/postgres.order.store.ts:248`) | Theo dõi bán trong ngày |
| Tổng giá trị mua (VNDB) | VNDB của các lệnh trên | Như trên, SUM(`vndAmount`) | Như trên |
| Số lượng bán (WPT), gợi ý "N lệnh" | WPT của lệnh bán đã khớp trong ngày giờ VN (FIX-04) | `getSellerOverview.today.sell` (`count`, `wpt`): như dòng mua, `side=SELL` | Theo dõi mua lại trong ngày |
| Tổng giá trị bán (VNDB) | VNDB của các lệnh bán trên | `today.sell.vnd` | Như trên |
| **Khối Thông tin nguồn cung** (chỉ token đầu tiên `tokens[0]`) | | | |
| Trần phát hành | Số token tối đa | DB: `Project.totalSupply` (`issuance.service.ts:119`) | Giới hạn phát hành |
| Số còn được phát hành | Trần trừ tổng cung, không âm | Tính: `Project.totalSupply` trừ `tokenInfo().totalSupply` trên chuỗi | Biết còn mint được bao nhiêu |
| Tổng cung hiện tại | Token đang tồn tại | Chuỗi: `ledger.tokenInfo()` > `totalSupply()` | |
| Chưa phân phối | WPT còn ở ví thanh toán | Chuỗi: `ledger.balanceOf(paymentWallet)`; `paymentWallet` = địa chỉ vault, không có vault thì lấy `spvWallet()` (`seller.service.ts:131,140`) | Tồn kho chưa bán |
| Đang lưu hành | WPT đã ở ví nhà đầu tư | Tính: tổng cung trừ chưa phân phối | |
| **Khối Thông tin token** | | | |
| Mã token / Dự án | Ký hiệu, tên dự án | DB: `Project.tokenSymbol`, `Project.name` | |
| Trần phát hành | Như trên | DB: `Project.totalSupply` | |
| Giá phát hành (VNDB) | Giá 1 WPT áp dụng cho lệnh | `readEffectiveIssuePrice` (`lib/bank/seller.service.ts:125`, FE-07): chain có OrderSettlement đọc `OrderSettlement.price`, chain khác đọc SystemConfig | Chỉ hiển thị |
| Tuổi thọ còn lại | Số năm | DB: `SystemConfig` `wpt.remaining_lifetime_years`, mặc định 15 | Điều khoản |
| Lợi tức mục tiêu | %/năm | DB: `SystemConfig` `wpt.annual_yield_percent`, mặc định 5.8 | Điều khoản |
| Phí giao dịch | %, bằng 0 thì hiện "Không tính" | DB: `SystemConfig` `wpt.trading_fee_percent`, mặc định 0 | Điều khoản, không dùng ở luồng nào khác |
| Trạng thái token | Chưa phát hành / Đã phát hành / Đã tất toán | DB: `Project.status` (DRAFT/ISSUED/CLOSED) | |
| Trạng thái giao dịch | Đang mở bán / Ngừng bán (đang tất toán) | Chuỗi: `ledger.isSettlementMode()`; lỗi chưa hiện thực thì coi như false | Xem phần Trạng thái |
| **Bảng Tồn kho token** | Mỗi dòng là một `Project` của chain, 5 cột như khối nguồn cung | DB `Project` + chuỗi | Xem phần Lệch |
| **Khối Tài sản trong ví thanh toán** | | | |
| Token chưa phân phối (WPT) | Như "Chưa phân phối", gợi ý "Không rút qua kênh này, lệnh rút chỉ áp cho VNDB." | Như trên | |
| VNDB | Số dư VNDB của vault | Chuỗi: `VNDToken.balanceOf(vault)` (`vaultStatus().vndbBalance`); không có vault thì `paymentBalanceOf(spvWallet)` | |
| VNDB đã khoá | Phần khoá | Chuỗi: getter vault `lockedAmount()` | |
| VNDB còn rút được | Phần vượt khoá | Chuỗi: getter vault `withdrawable()` | |
| Địa chỉ vault: <địa chỉ> | Địa chỉ vault, hoặc ví SPV (UIUX-01 E1 đổi nhãn để không trùng nghĩa với ví thanh toán của tài khoản) | `vault.address` hoặc `spvWallet()` | |
| Cảnh báo đỏ | "Ví SPV trên chuỗi không phải vault: ..." | Tính: `spvWallet()` khác `vault.address` (`seller.service.ts:159-162`) | Đối soát cấu hình |
| "Chưa phát hành lần nào nên chưa có ví thanh toán." | | `paymentWallet === null` | |
| **Khối Số dư ví** | | | |
| VNDB ví thanh toán | Trùng ô "VNDB" ở trên | Như trên | |
| VNDB ví chia lợi nhuận | Quỹ chia lợi nhuận | Chuỗi: `profitPoolBalance()` = `VNDToken.balanceOf(ProfitDistributor)` (`evm.adapter.ts:1067`) | |
| Phần khoá | Trùng "VNDB đã khoá" | `lockedAmount()` | |
| Hạn mức còn rút được | Trùng "VNDB còn rút được" | `withdrawable()` | Xem phần Lệch |
| Dòng chú thích luật khoá | Câu mô tả theo `lockMode` | `describePolicy()` (`components/seller/format.ts:14-24`) đọc `lockMode`, `fixedLockAmount`, `percentRateBps`, `netProceeds`, `percentLocked` của vault | Xem phần Lệch |


**Lệch** (tra mã ở Phụ lục C)

- **L-08.** Chú thích chế độ PERCENT (`components/seller/format.ts:20-23`) in cả "thu ròng" lẫn "phần khoá kỳ gần nhất" nhưng không nói số nào đang áp dụng. Theo hợp đồng (`packages/contracts-evm/contracts/SpvPaymentVault.sol:106-113`):
   - Chưa chốt kỳ nào (`lastPeriodRef == 0`): khoá = `netProceeds` nhân tỷ lệ. Lúc này `percentLocked` hiện ra là 0, dễ hiểu nhầm.
   - Đã chốt kỳ: khoá = `percentLocked`, tức tỷ lệ nhân `distributedPrev` (lợi nhuận đã chia kỳ trước, `SpvPaymentVault.sol:159`), không còn tính trên thu ròng.
   - `SellerWithdrawPolicy` không mang `lastPeriodRef` và tỷ lệ chờ (`pendingPercentRateBps`) (`seller.service.ts:62-69`), nên màn không giải thích được đúng.
- **L-09.** "Hạn mức còn rút được" (`components/seller/seller-overview-body.tsx:250`) dùng chữ "hạn mức" của mô hình FE-21 đã bị gỡ (BE-13 QĐ-H, `seller.service.ts:58-61`). Giá trị thật là `withdrawable()` của vault, giống hệt ô "VNDB còn rút được".
- **L-50.** Bảng Tồn kho lặp một dòng cho mỗi `Project`, nhưng mọi dòng đọc chung một `tokenInfo()` và `balanceOf` của chain. Có nhiều dự án trên một chain thì các dòng ra cùng số.
- **L-51.** Định nghĩa "Chưa phân phối" ghi "ví thanh toán của Người bán", thực chất là số dư WPT của vault SPV.
- **L-52.** `payoutWallet` và `withdrawalsPaused` có trong dữ liệu trả về nhưng màn này không hiển thị.


#### 3.2.2. `/seller/transactions` Danh sách giao dịch

- **Vai:** chỉ SELLER (cổng `seller:read`, service kiểm lại ở `seller.service.ts:296`). Phím tắt D.
- **Chain:** chỉ đọc kho DB, không đọc chuỗi, nên chạy được trên cả 4 chain. Trên stellar thường rỗng.
- **Trạng thái:** Dùng được. Ghi chú kỹ thuật `ponytail` (`seller.service.ts:35`): lọc và phân trang làm trong bộ nhớ, trên tối đa 500 lệnh và 500 lệnh rút mới nhất.
- **Nghiệp vụ:** Tổng quan Người bán (sổ giao dịch).
- **Action khi mở:** 1 action `listSellerTransactionsAction` > `listSellerTransactions`. Mỗi lần đổi bộ lọc hoặc đổi trang gọi thêm 1 lần. Ô tìm kiếm gọi theo từng phím gõ, không có debounce. Mỗi lần gọi ghi 1 dòng AuditLog `seller:read`.
- **Bố cục (FE-UX-05a):** tiêu đề; một thẻ gồm bộ lọc năm ô (5 cột từ 1100 px, 2 cột từ 640 px), ô tìm có biểu tượng kính lúp; bảng 9 cột cuộn ngang trên màn hẹp; nhãn trạng thái có sắc (lệnh mua bán theo sắc chung của trạng thái lệnh; lệnh rút: Hoàn tất xanh lá, Thất bại đỏ, còn lại vàng); dòng phân trang chữ trái, hai nút phải. Đang tải, không có giao dịch là khối trống có biểu tượng; lỗi là khối thông báo đỏ. Nhãn và sắc trạng thái lệnh rút (`WITHDRAW_STATUS_LABELS`, `WITHDRAW_STATUS_TONES`) nằm ở `components/seller/labels.ts` (nhãn dùng chung với `/seller/withdraw`).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Ô "Mã lệnh hoặc ví nhà đầu tư" | Tìm chuỗi con, không phân biệt hoa thường | Service lọc `PurchaseOrder.id` / `investorWallet`; với lệnh rút lọc `WithdrawRequest.id` / `payoutWallet` / `txHash` (`seller.service.ts:319-333`) | Tìm lệnh |
| Loại: Mọi loại / Mua / Bán / Rút | Lọc loại | `type`: BUY và SELL lọc `PurchaseOrder.side`; WITHDRAW lấy bảng `WithdrawRequest` | |
| Trạng thái | Danh sách đổi theo loại; ở "Mọi loại", trạng thái chỉ có ở lệnh rút mang hậu tố "(rút)" | `ORDER_STATUSES` / `WITHDRAW_STATUSES`. Server từ chối trạng thái không thuộc loại (`seller.service.ts:287-294`). Đổi loại thì xoá trạng thái không hợp lệ | |
| Từ ngày / Đến ngày | Lọc theo ngày tạo, giờ Việt Nam | `createdAt` đổi sang ngày Asia/Ho_Chi_Minh (`seller.service.ts:32,320`) | |
| Mã lệnh | 8 ký tự đầu, rê chuột thấy mã đủ | `PurchaseOrder.id` / `WithdrawRequest.id` | |
| Nhà đầu tư / ví nhận | Ví rút gọn | `PurchaseOrder.investorWallet`, hoặc `WithdrawRequest.payoutWallet` (ảnh chụp lúc tạo lệnh) | |
| Loại | Mua / Bán / Rút | `PurchaseOrder.side` hoặc hằng WITHDRAW | |
| Số token | WPT; để trống với lệnh rút | `PurchaseOrder.wptAmount` | |
| Số VNDB | | `PurchaseOrder.vndAmount` / `WithdrawRequest.amount` | |
| Bước hiện tại | Lệnh: "1. Đặt lệnh" đến "4. Đã giao token". Lệnh rút: **mục đích** | `STEP_LABELS[status]` hoặc `WithdrawRequest.purpose` (`seller-transactions.tsx:192`) | Xem phần Lệch |
| Trạng thái | Nhãn badge có sắc (FE-UX-05a) | Lệnh: PLACED...EXPIRED. Lệnh rút: SENDING "Đang gửi", SENT "Đã gửi, chờ biên nhận", COMPLETED, FAILED, NEEDS_REVIEW "Cần Kiểm soát viên xem" | |
| Tạo lúc / Cập nhật | Giờ máy người dùng (vi-VN) | `createdAt` / `updatedAt` | |
| Dòng phân trang | "{tổng} giao dịch, trang x/y" (FE-UX-05a đổi dấu chấm giữa thành dấu phẩy); cỡ trang 20 | `total` tính sau khi lọc trong bộ nhớ | |
| Trang trước / Trang sau | | `page` gửi lên server | |


**Lệch** (tra mã ở Phụ lục C)

- **L-53.** Cột "Bước hiện tại" hiện mục đích rút cho lệnh rút (`seller-transactions.tsx:172,192`), không phải một bước.
- **L-54.** `STEP_LABELS` mô tả luồng mua ("4. Đã giao token", `seller-transactions.tsx:41-49`) nhưng áp cả cho lệnh Bán.
- **L-55.** Placeholder chỉ nói "Mã lệnh hoặc ví nhà đầu tư" (`seller-transactions.tsx:132`), trong khi server còn tìm theo ví nhận và txHash của lệnh rút.
- **L-56.** Sổ vượt 500 dòng thì `total` và phân trang thiếu dòng cũ (`seller.service.ts:35-36`).
- **L-57.** Lệnh rút có `txHash` nhưng bảng này không hiện cột mã giao dịch.


#### 3.2.3. `/seller/withdraw` Tạo lệnh rút

- **Vai:** chỉ SELLER. Cổng khu vực `seller:read`; tạo lệnh và đọc "Yêu cầu rút của tôi" cần `vault:withdraw`, quyền ghi duy nhất của SELLER (`lib/rbac/permissions.ts:214`). Phím tắt R.
- **Chain:**
  - mock: rút trên vault logic.
  - hardhat-local, evm: ví ký phía máy chủ gọi `SpvPaymentVault.withdraw(amount)`, cần `WITHDRAWER_ROLE` (`evm.adapter.ts:1342-1344`).
  - stellar: khối tính toán báo lỗi (overview lỗi), `withdrawFromVault` là `todoNeeds` (`stellar.adapter.ts:201`). Bảng "Yêu cầu rút của tôi" vẫn tải được.
- **Trạng thái:** Dùng được trên mock, hardhat-local, evm, với điều kiện Kiểm soát viên đã cấu hình luật khoá trên `/vault`. Ví nhận do Người bán chọn ở lệnh (FIX-01). Stellar là Chỗ trống (Phase 7 Soroban).
- **Nghiệp vụ:** Rút tiền SPV.
- **Action khi mở:** 2 action.
  - `getSellerOverviewAction`: ghi AuditLog `seller:read`.
  - `reconcileAndListMyWithdrawRequestsAction` (`app/actions/withdraw.ts:360-363`): đối soát rồi đọc danh sách trong một lượt. Ghi AuditLog `vault:read` và `vault:withdraw`.
- **Action khi bấm Tạo lệnh rút:** 1 action `checkPayoutWalletAction` (kiểm ví nhận trước khi mở hộp mã một lần, `assertCan`, không ghi sổ).
- **Action khi bấm Xác nhận:** 1 action `createWithdrawRequestAction` (hoặc `continueWithdrawRequestAction` khi gửi rút cho lệnh đã đặt ví nhận), sau đó tự gọi lại 2 action khi mở. Nút "Huỷ" trên dòng lệnh gọi `cancelWithdrawRequestAction`.
- **Bố cục (FE-UX-05c):** tiêu đề; ô chọn token hàng riêng. Từ 1100 px lưới 12 cột: thẻ "Thông tin lệnh rút" 7 cột, thẻ "Hệ thống tính" 5 cột; hẹp hơn thì xếp dọc, "Hệ thống tính" dưới nút "Tạo lệnh rút". Thẻ "Yêu cầu rút của tôi" rộng hết bên dưới. Ba thẻ có biểu tượng tiêu đề. Ô Mạng có biểu tượng liên kết, ô Ví nhận có biểu tượng ví bên trái (trang trí, không đổi nhãn). Câu vượt phần được rút và lỗi ví nhận màu đỏ; câu chặn là khối thông báo vàng; kết quả là khối thông báo xanh lá (thành công) hoặc đỏ (lỗi), cùng hàng với nút "Tạo lệnh rút". "Hệ thống tính": bốn dòng kẻ ngăn, nhãn trái số phải, "Số tiền nhận được" đậm; hai câu ghi chú có biểu tượng đầu dòng. Nhãn trạng thái của dòng lệnh có sắc theo bảng chung với `/seller/transactions` (Hoàn tất xanh lá, Thất bại đỏ, còn lại vàng); mã giao dịch có liên kết màu chủ đạo. Đang đọc số dư, chưa có yêu cầu rút là khối trống có biểu tượng; lỗi tải là khối thông báo đỏ; lỗi trong hộp mã một lần là khối thông báo đỏ. Một dòng bảng nằm ở `components/seller/seller-withdraw-row.tsx` (tách để kiểm bằng dữ liệu giả, không đổi logic).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Số tiền rút (VNDB) | Số nguyên VNDB, ô tự thêm dấu chấm hàng nghìn khi gõ (UIUX-01 A1), gửi máy chủ chuỗi chữ số thô | Người dùng nhập. Màn kiểm bằng `quoteWithdraw` (`lib/bank/withdraw-limit.ts`). Server kiểm `^\d+$` và > 0 (`withdraw.service.ts:176`) | |
| "Vượt phần được rút: chỉ rút được tối đa X VNDB." | Cảnh báo ngay khi gõ | So với `withdrawable()` đọc lúc mở màn | Chặn nút |
| Mạng | Chỉ đọc | Nhãn chain từ public config | |
| Ví nhận | Ô nhập, điền sẵn ví đang đặt trên vault (trống khi chưa đặt). Nút "Dùng ví đang kết nối" (ẩn trên mock). Khác ví đang đặt thì hiện "Đổi ví nhận: hệ thống gửi thêm một giao dịch đặt ví nhận trước khi rút." | Điền sẵn: getter vault `payoutWallet()`. Kiểm: `payoutWalletFormatError`, `payoutWalletVaultError`, `isWhitelisted` (`lib/bank/payout-wallet.ts`). Không bắt buộc đã gắn cho hồ sơ | Tiền rút về ví này (FIX-01 G1, G2) |
| Mục đích | Bắt buộc, tối đa 200 ký tự | Ghi vào `WithdrawRequest.purpose` | |
| Ghi chú | Tuỳ chọn, tối đa 500 ký tự | Ghi vào `WithdrawRequest.note` | |
| Dòng chặn | "Chain này chưa có vault...", "Vault đang tạm dừng rút." | `withdrawableVnd`, `withdrawalsPaused` (getter `paused()`). Vault chưa có ví nhận không còn chặn (G2b) | Tắt nút |
| **Tạo lệnh rút** (nút) | Kiểm ví nhận rồi mở hộp OTP | Bật khi: không có dòng chặn, số hợp lệ, không vượt, có mục đích, có ví nhận. `checkPayoutWalletAction` không đạt thì hiện lỗi dưới ô ví nhận, không mở hộp. Mỗi lần mở hộp sinh một `clientRequestId` (UUID) mới | |
| Hộp "Xác nhận mã một lần" | Nhập 6 chữ số; ghi rõ "Bản thử: chưa gửi mã thật..." và dòng "Ví nhận: <ví> (đã whitelist)" | Chỉ kiểm dạng `^\d{6}$`, cả ở màn lẫn server. Mã không lưu, không vào log | Dùng chung cho tạo lệnh và gửi rút lệnh đã đặt ví nhận |
| **Xác nhận** (nút) | Gửi lệnh | `createWithdrawRequest`, xem luồng bên dưới | |
| Dòng kết quả | COMPLETED: "Đã rút X VNDB về ví ...". Đã gửi đặt ví nhận, chưa có biên nhận: câu báo đang chờ xác nhận đặt ví nhận. Trạng thái khác: "Lệnh rút đang ở trạng thái: ..." | Kết quả action | |
| **Khối Hệ thống tính** | | | |
| Số dư VNDB của vault | | Chuỗi: `VNDToken.balanceOf(vault)` | |
| Phần khoá | | Chuỗi: `lockedAmount()` | |
| Phần được rút | | Chuỗi: `withdrawable()` | |
| Số tiền nhận được | Bằng số rút (PoC không thu phí) | Tính: `quoteWithdraw` | |
| Chú thích luật khoá | Giống `/seller` | `describePolicy()` | Xem Lệch mục 2 của `/seller` |
| "Phí ngân hàng ngoài chuỗi: chưa áp dụng (POC)." | | Hằng số | |
| **Bảng Yêu cầu rút của tôi** (50 lệnh, chỉ của người đang thao tác) | | `listMyWithdrawRequests`: `WithdrawRequest` lọc theo `chain` và `createdBy` = actor | |
| Mã / Số tiền / Ví nhận / Mục đích | | `id` (8 ký tự), `amount`, `payoutWallet`, `purpose` | |
| Trạng thái | Badge có sắc (FE-UX-05c); rê chuột thấy `reason`. Nhãn mới (FIX-01): "Đang đặt ví nhận" (PAYOUT_SENDING, PAYOUT_SENT), "Đã đặt ví nhận, chờ gửi rút" (PAYOUT_SET), "Cần xem xét (đặt ví nhận)" (PAYOUT_REVIEW) | `WithdrawRequest.status`, `reason` | |
| Nút "Gửi lệnh rút", "Huỷ" | Chỉ trên dòng PAYOUT_SET | `continueWithdrawRequest` (mã một lần, đọc lại vault ngay lúc gửi: đúng ví, không tạm dừng, không vượt phần được rút; không đạt thì FAILED, nhả khoá); `cancelWithdrawRequest` (FAILED "Đã huỷ", nhả khoá) | Chỉ người tạo lệnh |
| Giao dịch | txHash rút gọn. Có link explorer chỉ trên evm (Etherscan Sepolia) | `WithdrawRequest.txHash`, `explorerTxUrl` | |
| Thời điểm | | `createdAt` | |

**Luồng "Tạo lệnh rút"** (`withdraw.service.ts:151-366`):
1. Kiểm dữ liệu vào bằng zod.
2. `authorize('vault:withdraw')`: ghi AuditLog ALLOWED hoặc DENIED.
3. Kiểm OTP sáu số, rồi kiểm số tiền. Sai thì ghi AuditLog FAILURE "Từ chối trước khi gửi".
4. Kiểm dạng ví nhận (đúng dạng, khác 0, không phải ví mẫu công khai trên chain thật). Chống trùng: cùng `clientRequestId` và cùng nội dung (gồm ví nhận) thì trả lại lệnh cũ; khác nội dung thì từ chối ở mọi trạng thái của lệnh cũ.
5. Lấy khoá `VaultOperationLock` (chain, kind=WITHDRAW). Đang có thao tác khác thì báo VAULT_BUSY: "đang lưu cấu hình khoá", "đang đóng băng hoặc thu hồi token" hoặc "đã có lệnh rút đang dở".
6. Đọc `vaultStatus()` ngay lúc này rồi kiểm: có vault, ví nhận khác địa chỉ vault, không tạm dừng, `amount <= withdrawable()`, ví nhận đã whitelist.
7. Ghi `WithdrawRequest` kèm `payoutWallet`, `claimedBlock` và `activeChain` (mỗi chain chỉ một lệnh dở). Trạng thái đầu: SENDING khi ví nhận trùng ví đang đặt trên vault; ngược lại PAYOUT_SENDING.
7a. Lệnh PAYOUT_SENDING (FIX-01): gửi `setPayoutWallet(ví nhận)`.
   - Revert: FAILED, nhả khoá. Lỗi chưa rõ: giữ PAYOUT_SENDING và khoá, không gửi lại, không rút.
   - Có mã: PAYOUT_SENT, lưu `payoutTxHash`, ghi `Txn` (`operation=vault:setPayoutWallet`), rồi chờ biên nhận. Biên nhận FAILED: FAILED, nhả khoá. Chưa có biên nhận: dừng ở PAYOUT_SENT (khoá giữ). CONFIRMED: đọc lại vault; ví khớp thì SENDING và đi tiếp bước 8, khác thì PAYOUT_REVIEW.
   - Mỗi kết cục ghi AuditLog `vault:payout:set`.
8. Đọc lại ví trên vault lần cuối; khác ví của lệnh thì FAILED "Ví nhận trên vault khác ví của lệnh; không gửi rút.", nhả khoá. Gọi `withdrawFromVault`:
   - Revert: chuyển FAILED và nhả khoá.
   - Lỗi chưa rõ đã lên chuỗi hay chưa: giữ SENDING, không gửi lại.
9. Có txHash thì chuyển SENT, ghi `Txn` (`operation=vault:withdraw`, `status=PENDING`, `toWallet=payoutWallet`).
10. Chờ biên nhận (30 giây, riêng evm 90 giây):
    - Thành công và có sự kiện `Withdrawn` đúng ví nhận, đúng số tiền: COMPLETED.
    - Revert: FAILED.
    - Thành công nhưng không có sự kiện khớp: NEEDS_REVIEW.
    - Có kết cục thì cập nhật `Txn.status` và ghi AuditLog. Về trạng thái cuối thì nhả khoá.
    - Chưa có biên nhận: giữ SENT.

**Luồng đối soát** khi mở lại màn (`withdraw.service.ts:404-436`):
- Lệnh SENT: chốt theo biên nhận như trên.
- Lệnh SENDING quá hạn chờ: luôn chuyển NEEDS_REVIEW, kèm danh sách sự kiện ứng viên. Không bao giờ tự kết luận COMPLETED.
- Lệnh PAYOUT_SENT (FIX-01): đọc kết cục ngay bằng `txReceiptStatus` (không chờ). CONFIRMED và vault đúng ví: PAYOUT_SET (Người bán bấm "Gửi lệnh rút"); vault khác ví: PAYOUT_REVIEW; FAILED: FAILED, nhả khoá; PENDING: giữ; không thấy giao dịch sau thời gian chờ: PAYOUT_REVIEW.
- Lệnh PAYOUT_SENDING quá hạn chờ: PAYOUT_REVIEW. Kiểm soát viên chỉ đánh dấu thất bại được, và chỉ khi ví ký ngân hàng không còn giao dịch đang chờ (`hasPendingSignerTx`).
- Kiểm soát viên xử lý lệnh NEEDS_REVIEW trên `/vault` qua `resolveWithdrawRequest` (`vault:reconcile`).


**Lệch** (tra mã ở Phụ lục C)

- **L-58.** Lệnh về SENT (đã gửi, chờ biên nhận) vẫn hiện bằng giọng lỗi màu đỏ (`seller-withdraw.tsx:144-149`).
- **L-18.** Đối soát kiểm quyền bằng `anyOf(['vault:read','vault:withdraw'])` nhưng `authorize` ghi sổ với tên `vault:read` (`withdraw.service.ts:409`). Vì vậy AuditLog có dòng SELLER + `vault:read` + ALLOWED, dù SELLER không có quyền `vault:read` trong bảng quyền.
- **L-59.** Đối soát chỉ quét 20 lệnh SENDING/SENT (`withdraw.service.ts:412`). Bảng "Yêu cầu rút của tôi" giới hạn 50 dòng.
- **L-60.** Màn tính "Số tiền nhận được" trên chuỗi chưa trim (`seller-withdraw.tsx:98`), còn server trim. Số có khoảng trắng thì màn hiện dấu gạch ngang dài và tắt nút, dù server sẽ nhận.
- **L-61.** Số dư và "Phần được rút" trên màn chỉ là ảnh chụp lúc mở màn. Giới hạn thật được đọc lại trên chuỗi khi gửi lệnh (bước 6), nên màn có thể chấp nhận một số mà server từ chối.


### 3.3. Màn dùng chung cho khách hàng

#### 3.3.1. `/wallet` Kết nối ví

- **Vai:** INVESTOR và SELLER, cổng `wallet:connect` (`app/(wallet)/layout.tsx`). Phím tắt V, có ở cả hai menu.
- **Chain** (`lib/wallet/wallet-status.ts:101-162`):
  - mock: thẻ "Đang ở chế độ mô phỏng", không cần ví.
  - stellar: "Chưa hỗ trợ ví cho mạng này".
  - hardhat-local, evm: dùng ví trình duyệt qua RainbowKit/wagmi.
- **Trạng thái:** Dùng được trên hardhat-local và evm. Stellar là Chỗ trống (ví trình duyệt chỉ hỗ trợ họ EVM).
- **Bố cục (FE-UX-04c):** ví đã kết nối: từ 1100 px lưới 12 cột, thẻ "Ví đã kết nối" nền xanh 7 cột (địa chỉ rút gọn cỡ lớn, nút sao chép, xem trên explorer, dòng cuối nút Ngắt kết nối) và ô vàng "Số dư ETH" 5 cột; hẹp hơn thì hai khối xếp dọc. Sai mạng, lệch mạng là khối cảnh báo đỏ; ghi chú phạm vi cuối màn là khối thông báo không có `role`. Ba ý của "Chưa kết nối ví" là danh sách chấm tròn.
- **Nghiệp vụ:** Liên kết ví (kết nối ví trình duyệt, không lưu vào hồ sơ).
- **Action khi mở:** 0 server action. Số dư đọc `eth_getBalance` qua wagmi từ trình duyệt (`lib/hooks/use-native-balance.ts`).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Ví của tôi (tiêu đề) | | Tĩnh | |
| Chưa có ví trong trình duyệt | Hướng dẫn cài MetaMask hoặc Rabby, 3 bước | Không dò thấy ví được tiêm | |
| Chưa kết nối ví + nút **Kết nối ví** | Mở hộp thoại chọn ví của RainbowKit | wagmi `isConnected=false` | |
| Ví đang ở mạng khác + nút "Chuyển ví sang <mạng>" | Ví ở chainId ngoài danh sách cho phép, hoặc lệch với chain của trang | wagmi `chainId` so với `CHAINS[appChain].chainId` | Người dùng tự bấm chuyển, không tự đổi |
| Nút "Hoặc xem trang theo <mạng>" | Đổi chain của trang theo chain của ví | Chỉ hiện khi chain đó chọn được | |
| Ví đã kết nối, nhãn badge tên mạng | | `CHAINS[chainKey].label` | |
| Địa chỉ ví + nút **Sao chép** | Địa chỉ rút gọn; nút chép địa chỉ đầy đủ | wagmi `address`, `navigator.clipboard` | |
| Xem trên Etherscan | Chỉ có trên evm | `explorerAddressUrl` | |
| Số dư ETH | Đồng trả phí mạng, không phải VNDB | wagmi `useBalance` | |
| **Ngắt kết nối** (nút) | | `disconnect()` của wagmi | |
| Dòng ghi chú cuối trang | Ví chỉ dùng cho thao tác của nhà đầu tư; thao tác của ngân hàng ký phía máy chủ | Tĩnh | |


**Lệch** (tra mã ở Phụ lục C)

- **L-62.** Breadcrumb là "Nhà đầu tư > Ví của tôi" (`app/(wallet)/wallet/page.tsx:16`), nhưng Người bán cũng vào được trang này. Tiêu đề "Ví của tôi" khác nhãn menu "Kết nối ví".
- **L-63.** Mọi câu chữ đều nói về nhà đầu tư, ví dụ "Ví ở trang này chỉ dùng cho thao tác của nhà đầu tư" (`wallet-connect.tsx:254`). Với SELLER, không màn Người bán nào dùng ví trình duyệt: lệnh rút ký phía máy chủ.
- **L-64.** Kết nối ví ở đây không ghi gì vào hồ sơ. Ví do Giao dịch viên định danh và gắn cho hồ sơ ở `/wallet-binding` (FIX-01).
- **L-65.** "Số WPT đang giữ xem ở trang Tổng quan" (`wallet-status-card.tsx:95`): với SELLER, trang Tổng quan hiện số của vault, không phải số của ví đang kết nối.


#### 3.3.2. `/account` Thông tin tài khoản

- **Vai:** cả 4 vai, cổng `balance:read` (`app/(account)/layout.tsx`). Phím tắt T.
  - Ô "Ví thanh toán" chỉ hiện với vai khách hàng (INVESTOR, SELLER): trang bọc trong `AccountWalletProvider` (`app/(account)/account/page.tsx`, `components/pages/account-wallet.tsx`). Service kiểm lại `wallet:connect`.
- **Chain:** phần hồ sơ không phụ thuộc chain. Ô "Ví thanh toán" theo chain đang chọn:
  - mock: ví mẫu của hồ sơ, nhãn "Đã định danh".
  - chain khác: ví đang kết nối (wagmi `useAccount`), nhãn "Đã định danh" hoặc "Ví chưa được định danh"; chưa kết nối ví thì "Chưa kết nối ví." kèm liên kết "Kết nối ví" tới `/wallet`.
- **Trạng thái:** Dùng được một phần. Hồ sơ là dữ liệu mẫu cố định trong mã (`SAMPLE_ACCOUNT_PROFILES`), chờ AU-01 thay bằng phiên đăng nhập thật. FIX-01 bỏ khối tự nhập ví: khách hàng không tự cấu hình ví; ví do Giao dịch viên gắn ở `/wallet-binding`.
- **Nghiệp vụ:** Hồ sơ, và xem ví thanh toán (FIX-01 F).
- **Action khi mở:**
  - Vai nhân viên: 0 server action. `getOwnAccountProfile()` được gọi thẳng trong Server Component, không ghi AuditLog.
  - Vai khách hàng: thêm 1 action `getAccountWalletAction({chain, wallet?})`, trả `{ wallet, bound }`, không ghi AuditLog (`assertCan`). Gọi lại khi ví kết nối hoặc chain đổi; kết quả giữ kèm khoá `chain|ví`, kết quả về muộn của ví hoặc chain cũ bị bỏ (E6).
- **Bố cục (FE-UX-05b):** tiêu đề và nhãn "Chỉ đọc" một hàng. Từ 1100 px lưới 12 cột, đầu màn là ô xanh đậm 4 cột (vòng tròn vàng có chữ viết tắt của tên, rồi Họ và tên hoặc Tên pháp nhân cỡ lớn kèm "unverified", Mã người dùng với khách hàng, Vai trò); khách hàng có thêm thẻ "Thông tin cá nhân/pháp nhân" 8 cột, "Thông tin tài khoản" 4 cột dạng dòng kẻ ngăn, "Hồ sơ định danh và rủi ro" 8 cột; cán bộ có thẻ "Thông tin cán bộ" 8 cột. Họ và tên, Mã người dùng, Vai trò dời từ các thẻ lên ô xanh, không bớt trường. Trong thẻ mỗi trường là một ô nền nhạt (2 cột từ 640 px, 3 cột từ 1180 px); "Ví thanh toán" hết hàng (cá nhân) hoặc rộng 2 cột (tổ chức); "Hạn mức giao dịch mỗi ngày" là ô vàng rộng 2 cột. Nhãn có sắc: trạng thái tài khoản (Đang hoạt động xanh lá, Đã khoá đỏ), trạng thái định danh ở thẻ đầu (Đã xác minh xanh lá, Đang xác minh vàng, Không đạt đỏ), xếp hạng rủi ro (Thấp xám, Trung bình vàng, Cao đỏ), ví (Đã định danh xanh lá, Ví chưa được định danh đỏ). Dưới 1100 px một cột, ô xanh trên cùng. Phần dựng ô ví nằm ở `components/account/payment-wallet-content.tsx`, chữ viết tắt ở `components/account/initials.ts` (tách để kiểm bằng dữ liệu giả, không đổi logic).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Thông tin tài khoản + badge "Chỉ đọc" | | Tĩnh | Khối hồ sơ không có nút hay ô nhập nào |
| **Ô xanh đầu màn** (unverified) | Chữ viết tắt; Họ và tên / Tên pháp nhân; Mã người dùng (khách hàng); Vai trò | `fullName` (chữ viết tắt suy từ tên: tổ chức hai từ cuối, cá nhân từ đầu và từ cuối), `actorId`, `role` | FE-UX-05b dời lên từ các thẻ |
| **Khách hàng: Thông tin cá nhân / Thông tin pháp nhân** (unverified; riêng Ví thanh toán lấy từ ví kết nối và trạng thái định danh) | | | |
| Người liên hệ | Chỉ với tổ chức | `contactPerson` | |
| Số điện thoại / Thư điện tử | | `phone` / `email` | |
| Trạng thái định danh | Đã xác minh / Đang xác minh / Không đạt | `identityStatus` | Hiện hai lần trên màn |
| Ví thanh toán | Địa chỉ ví kèm nhãn "Đã định danh" hoặc "Ví chưa được định danh"; chưa kết nối ví thì "Chưa kết nối ví." và liên kết "Kết nối ví" | `getAccountWallet`: mock trả ví mẫu và `bound=true`; chain khác `resolveWalletOwner` (bảng `WalletBinding`, ví mẫu chỉ trên hardhat-local) so với hồ sơ của phiên | Cả cá nhân và tổ chức cùng một nhãn |
| **Khách hàng: Thông tin tài khoản** (unverified) | | | |
| Trạng thái | | `status` (Đang hoạt động / Đã khoá) | Mã người dùng, Vai trò ở ô xanh |
| Ngày tạo / Hoạt động gần nhất | | `createdAt` / `lastActiveAt`, chuỗi cố định | |
| **Khách hàng: Hồ sơ định danh và rủi ro** (unverified) | | | |
| Loại khách hàng | Cá nhân / Tổ chức | `customerType` | |
| Xếp hạng rủi ro / Phòng chống rửa tiền | | `riskRating` / `amlStatus` | Màn Giao dịch token đọc hai trường này khi kiểm tra trước lệnh |
| Hạn mức giao dịch mỗi ngày | VNDB | `dailyTransactionLimitVnd` | Xem phần Lệch |
| **Nhân viên: Thông tin cán bộ** (unverified) | Mã cán bộ, Trạng thái, SĐT, Email, Hoạt động gần nhất (Họ và tên, Vai trò ở ô xanh) | Hồ sơ mẫu GDV001, KSV001 | |


**Lệch** (tra mã ở Phụ lục C)

- **L-06.** "Hạn mức giao dịch mỗi ngày" chỉ để hiển thị. Không service nào kiểm trường `dailyTransactionLimitVnd`.

FIX-01 đã sửa L-10 (form ghi ví trong trang "Chỉ đọc"), L-66, L-67, L-68 (luồng tự liên kết ví đã bỏ).


#### 3.4.1. `/` Bảng điều khiển

**Thông tin chung**
- **Vai:** Giao dịch viên, Kiểm soát viên. Menu: "Bảng điều khiển", phím E. Tiêu đề màn: "Tổng quan".
- **Chain:** số thật theo chain đang chọn (FIX-05); đổi chain thì đọc lại.
- **Trạng thái:** Một phần. Bốn số liệu đọc thật, sản lượng và token TCC là số mẫu kèm "unverified" (chưa có nguồn thật).
- **Nghiệp vụ:** Tổng quan danh mục điện gió.
- **Action khi mở:** 1 action `getOpsOverviewAction(chain)` > `getOpsOverview` (`lib/bank/overview.service.ts`): kiểm `assertCan('ops:read')`, KHÔNG ghi sổ kiểm toán; đọc song song bốn nguồn, nguồn nào lỗi thì ô đó "Chưa đọc được", các ô khác vẫn hiện. Gọi lại khi đổi chain. Nhà đầu tư, Người bán gọi thẳng action thì bị từ chối.
- **Bố cục** (FE-UX-02a): từ 1100 px lưới 12 cột: ô "Tổng cung token" xanh ngọc đậm chiếm 4 cột bên trái và hai hàng (con số lớn, thanh WPT, dòng TCC); bên phải hàng trên là "Dự án đang triển khai", "Nhà đầu tư đã định danh" (ô thường), hàng dưới là "Sản lượng luỹ kế" (xanh nhạt) và "Lợi tức đã chia" (vàng). Thẻ biểu đồ trải hết chiều ngang, hai biểu đồ cạnh nhau, mỗi biểu đồ có tiêu đề kèm biểu tượng. Dưới 1100 px hai cột (từ 640 px), dưới 640 px một cột. Lỗi đọc số liệu hiện hộp đỏ dưới tiêu đề.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Tổng quan (tiêu đề) | Tiêu đề màn (UIUX-02; trước là "Tổng quan điện gió") | Hằng trong `dashboard.tsx` | Hiển thị |
| Phát hành WPT (nút) | Liên kết | `href="/mint"` | Dẫn sang màn dữ liệu thử, không phải màn Lập lệnh |
| Dự án đang triển khai | Số dự án đã phát hành token trên chain đang chọn | Bảng `Project`, `status = ISSUED` (`DRAFT` không tính), đọc tối đa 50 dòng | Hiển thị |
| Tổng cung token | Tổng cung token đang chạy, kèm ký hiệu; hai thanh theo loại token: WPT (thanh đầy) và TCC ("–", "unverified", chưa hỗ trợ) | Chuỗi: `ledger.tokenInfo().totalSupply` | Hiển thị |
| Nhà đầu tư đã định danh | Số hồ sơ Nhà đầu tư KHÁC NHAU có ít nhất một ví đã gắn trên chain; hồ sơ Người bán và mã không có hồ sơ không tính | Bảng `WalletBinding` (tối đa 200 ví, chạm giới hạn thì thêm dấu `+`), lọc theo vai trong danh sách hồ sơ mẫu (chờ AU-01) | Hiển thị |
| Sản lượng luỹ kế (unverified) | MWh | `MOCK_WIND_STATS.cumulativeGenerationMwh` (số mẫu) | Hiển thị |
| Lợi tức đã chia | Tổng VNDB các kỳ chia đã hoàn tất, kèm "N kỳ đã hoàn tất" | Bảng `DistributionPeriod`, `status = COMPLETED`, SUM(`totalAmount`); kỳ đang mở, hết hạn, đã đóng không tính; tối đa 100 kỳ (thêm `+` sau số kỳ khi chạm giới hạn) | Hiển thị |
| Sản lượng và lợi tức theo kỳ: "Lợi tức theo kỳ" | 6 kỳ chia đã hoàn tất gần nhất, kỳ cũ bên trái; chưa có kỳ nào thì "Chưa có kỳ chia nào hoàn tất." | Như dòng trên | Hiển thị |
| Sản lượng và lợi tức theo kỳ: "Sản lượng theo tháng" (unverified) | Sản lượng mẫu theo tháng | `MOCK_GENERATION_SERIES` | Hai biểu đồ riêng vì khác trục thời gian (tháng và mã kỳ chia) |


**Lệch** (tra mã ở Phụ lục C)

- **L-69.** Tiêu đề và breadcrumb ghi "Tổng quan" (`dashboard.tsx:91`, `app/(ops)/page.tsx:6`), mục menu ghi "Bảng điều khiển". UIUX-02 QĐ-10 chủ ý giữ hai tên; thiết kế lại màn thuộc đợt chuẩn hoá dữ liệu sau FIX-04.
- **L-26.** Nút "Phát hành WPT" dẫn tới `/mint` (`dashboard.tsx:92-95`). Từ FE-22, phát hành chính thức là `/draft` kèm Kiểm soát viên duyệt. Kiểm soát viên cũng thấy nút này.


#### 3.4.2. `/draft` Lập lệnh

**Thông tin chung**
- **Vai:** chỉ Giao dịch viên (cổng `ops:draft:read`). Quyền thao tác thật là `order:draft`, kiểm trong service.
- **Menu:** "Lập lệnh", phím L. Có badge "số việc chờ" = số yêu cầu PENDING do chính mình lập (`S:675`).
- **Chain:** đọc theo chain đang chọn. Dự án chỉ có trên mock và hardhat-local, cộng evm nếu bật cờ. Luật R6 áp cho ví đích Mint.
- **Trạng thái:** **Dùng được**.
- **Nghiệp vụ:** Phát hành và huỷ token (người lập trong mô hình lập duyệt Mint/Burn).
- **Action khi mở:**
  - `getDraftStatsAction(chain)`
  - `listTokenRequestsAction({chain, mine:true, type:'MINT'|'BURN', limit:50})`
  - Khi gõ ký hiệu token (chờ 300 ms): `GET /api/token-info` gọi `getTokenInfo`
- **Action khi tương tác:**
  - Mỗi lần nội dung đổi: `previewTokenRequestAction`
  - Bấm gửi: `createTokenRequestAction`
- **Bố cục** (FE-UX-02b): tiêu đề và ô chọn token cùng hàng; hai ô số liệu "Yêu cầu tạo token đang chờ", "Yêu cầu huỷ token đang chờ" (chưa đọc được thì "–"); hai thẻ biểu mẫu cạnh nhau từ 1100 px, mỗi thẻ có biểu tượng tiêu đề; khối "Thông tin token" và "Kiểm tra trước khi lập" là ô nền nhạt; khối "Thông tin token" một cột 10 dòng, nhãn trái giá trị phải, giá trị dài (hợp đồng, ví) xuống dòng thay vì bị cắt (FE-UX-06b, cùng ở `/approvals/[id]`); ô Số lượng khi tự điền tổng cung có nền đậm hơn; cảnh báo huỷ toàn bộ nguồn cung là hộp đỏ; thẻ "Yêu cầu đã lập" có nhãn trạng thái tô màu (Chờ duyệt vàng, Đang xử lý xanh dương, Hoàn tất xanh lá, Từ chối và Thất bại đỏ; cũng áp ở `/approvals`, `/approvals/[id]`), bảng đang tải hiện khung có vòng quay.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Yêu cầu tạo token đang chờ / Yêu cầu huỷ token đang chờ | Số yêu cầu PENDING của chính mình, theo loại | `getDraftStats` > `TokenRequest` đếm theo `status=PENDING, makerId, type, chain` (`S:790`) | Theo dõi việc đã gửi |
| Thẻ "Tạo token" / "Huỷ token" | 2 form cùng khuôn | | |
| Mã hoặc ký hiệu token | Ký hiệu, tự viết hoa, mẫu "WPT" | tra `Project` theo `(tokenSymbol, chain)` | Chọn token; chỉ tra được theo ký hiệu |
| Khối "Thông tin token": Dự án | Tên dự án | `Project.name` | Đối chiếu |
| Hợp đồng | Địa chỉ hợp đồng | `Project.contractAddress`, trống thì hiện "chưa ghi trong bảng dự án" | Đối chiếu |
| Trần phát hành | Trần | `Project.totalSupply` | Giới hạn Mint |
| Số còn được phát hành | Trần trừ tổng cung, không âm | `I:115` `remainingIssuanceCap` | Điều kiện Mint |
| Tổng cung hiện tại | Tổng cung | `ledger.tokenInfo().totalSupply` (on-chain) | |
| Số chưa phân phối | WPT còn trong ví SPV | `ledger.balanceOf(spvWallet)` | Điều kiện Burn |
| Số đang lưu hành | Tổng cung trừ chưa phân phối | `readSupplyMetrics` (`I:145`) | Điều kiện Burn toàn bộ |
| Mã người bán | Mã người bán | hằng `SAMPLE_ACCOUNTS.seller` = NB001 (`S:778`) | Hiển thị |
| Ví thanh toán | Ví SPV trên chuỗi; nếu chưa có thì "chưa có (chưa phát hành lần nào)" | `ledger.spvWallet()` | Ví đích Mint / ví bị đốt khi Burn |
| Phát hành lần đầu | Mốc phát hành đầu | `Project.issuedAt` | |
| Thử đọc lại thông tin token (nút) | Đọc lại khi lỗi | `/api/token-info` | |
| Ví đích (ví thanh toán SPV), chỉ thẻ Mint | Đã có ví SPV thì khoá ô và tự điền; chưa có thì nhập tay "0x…" | `spvWallet` | Vào `TokenRequest.wallet` |
| Nguồn huỷ, chỉ thẻ Burn | "Phần chưa phân phối" / "Toàn bộ nguồn cung" | `BURN_SOURCE_LABELS` (`components/maker-checker/gates.ts:87`) | Chọn toàn bộ thì ô số lượng lấy tổng cung hiện tại, khoá ô, hiện cảnh báo; quay về "Phần chưa phân phối" thì ô số lượng rỗng |
| Tôi xác nhận huỷ toàn bộ nguồn cung (ô tích) | Xác nhận lại | trạng thái máy khách | Bắt buộc mới gửi được |
| Số lượng | Số nguyên lớn hơn 0; ô tự thêm dấu chấm hàng nghìn khi gõ (UIUX-01 A1), gửi máy chủ chuỗi chữ số thô. Burn "Toàn bộ nguồn cung" (FIX-02): ô chỉ đọc, nền xám, luôn bằng tổng cung của khối "Thông tin token" kể cả khi khối đó tải xong hoặc tải lại sau lúc chọn nguồn; chú thích "Tự điền bằng tổng cung hiện tại, không sửa được."; chưa có thông tin token thì ô rỗng, chú thích "Nhập mã token để hệ thống điền tổng cung." và nút gửi khoá | Gõ tay: `amountSchema`. Toàn bộ nguồn cung: `burnAmountShown` (`components/maker-checker/gates.ts`) lấy `totalSupply` của `readTokenInfo` | `TokenRequest.amount` |
| Ngày hiệu lực | YYYY-MM-DD, tuỳ chọn | | `TokenRequest.effectiveDate` |
| Lý do | Bắt buộc, 1 đến 500 ký tự | | `TokenRequest.reason` |
| Chứng từ | Tuỳ chọn, tối đa 120 ký tự | | `documentRef` |
| Ghi chú | Tuỳ chọn, tối đa 1000 ký tự | | `note` |
| Kiểm tra trước khi lập | Danh sách điều kiện, mỗi dòng "Đạt" hoặc "Không đạt: chi tiết"; số trong câu có dấu chấm hàng nghìn (UIUX-01 A2) | `previewTokenRequest` (`S:276`). Mint: quyền lập, Dự án tồn tại, Không vượt trần còn lại, Ví đích hợp lệ (whitelist, không đóng băng, đúng vault R6, đúng ví SPV). Từ FIX-02 không còn điều kiện "Không có yêu cầu Mint khác đang chờ": lập được nhiều yêu cầu Mint cùng token. Burn: quyền lập, Dự án tồn tại, Có ví SPV, Không vượt phần chưa phân phối; khi chọn toàn bộ thêm Số lượng bằng tổng cung ("Số lượng X; tổng cung hiện tại Y.", FIX-02) và Không còn token lưu hành | Khoá nút gửi nếu trượt; không ghi gì |
| Gửi yêu cầu tạo token / Gửi yêu cầu huỷ token (nút), dòng "Chưa gửi được: ..." | Lập yêu cầu | `createTokenRequest` (`S:305`): `authorize('order:draft')` ghi AuditLog ALLOWED/DENIED; đánh giá lại điều kiện; ghi `TokenRequest` PENDING; AuditLog `order:draft` SUCCESS/FAILURE | Chưa đổi gì trên chuỗi |
| Bảng "Yêu cầu đã lập" (2 bảng con: tạo / huỷ) | Yêu cầu của chính mình, mới nhất trước, tối đa 50 | `listTokenRequests` với `mine` | Không có liên kết sang chi tiết |
| Cột bảng: Mã yêu cầu (8 ký tự), Thời điểm lập, Token (chỉ ký hiệu), Số lượng, Nguồn (chỉ khi có Burn), Người lập, Lý do, Trạng thái, Chain (nhãn chain), Kết quả | | các cột `TokenRequest`; Chain là `CHAINS[chain].label` | "Kết quả" theo trạng thái: từ chối là "<vai> <mã người> từ chối do: <lý do>", ví dụ "Kiểm soát viên KSV001 từ chối do: Sai chứng từ"; lý do thất bại; "Đã gửi tx..., chờ kết cục"; hoàn tất là "<mã người> duyệt, tx <12 ký tự đầu>…" (UIUX-01 A4, B1 tới B3) |
| Badge trạng thái | PENDING = Chờ duyệt; EXECUTING = Đang xử lý; COMPLETED = Hoàn tất; REJECTED = Từ chối; FAILED = Thất bại | `STATUS_LABELS` (`gates.ts:17`) | Chỉ đi một chiều: PENDING sang EXECUTING hoặc REJECTED; EXECUTING sang COMPLETED hoặc FAILED |


**Lệch** (tra mã ở Phụ lục C)

- **L-11.** **Ngày hiệu lực chỉ được lưu, không ràng buộc.** Lúc duyệt hệ thống thực hiện ngay, không so ngày (`S:350`, không có chỗ dùng nào khác).
- **L-71.** **Vault không hiện trên màn.** Khi chưa có ví SPV, ô ví đích bắt nhập tay, nhưng màn không hiện địa chỉ vault mà R6 bắt buộc. Người dùng chỉ thấy địa chỉ vault trong câu lỗi của khối kiểm tra (`draft.tsx:419-438`).
- **L-72.** **Nhãn "Mã hoặc ký hiệu token" gây hiểu nhầm.** Hệ thống chỉ tra theo `tokenSymbol` (`lib/bank/schemas.ts` `tokenInfoQuerySchema`).
- **L-73.** **"Mã người bán" là hằng NB001**, không đọc từ dữ liệu dự án (`S:729-732`).
- **L-01.** **Mỗi lần tải danh sách ghi một dòng AuditLog ALLOWED.** `listTokenRequests` dùng `authorize`, trái với chú thích ở `S:707-709` ("phép đọc dùng assertCan, không ghi sổ") (`S:659`).


#### 3.4.3. `/approvals` Phê duyệt lệnh

**Thông tin chung**
- **Vai:** chỉ Kiểm soát viên (cổng `ops:approve:read`). Menu nhóm "Kiểm soát", nhãn "Phê duyệt lệnh", phím P.
- **Badge số chờ:** số yêu cầu PENDING do người khác lập (`S:685`).
- **Chain:** chỉ thấy yêu cầu của chain đang chọn.
- **Trạng thái:** **Dùng được**.
- **Nghiệp vụ:** Phát hành và huỷ token (người duyệt).
- **Action khi mở:**
  - `getApprovalStatsAction(chain)`: trả cả ba số liệu và lịch sử phê duyệt (UIUX-01 QĐ-5), không thêm action
  - `listTokenRequestsAction({chain, type, status, limit:200})` cho mỗi hàng chờ; gọi lại khi đổi bộ lọc trạng thái
- **Bố cục** (FE-UX-03a): tiêu đề và ô chọn token cùng hàng; ba ô số liệu "Đang chờ duyệt", "Đã duyệt hôm nay", "Đã từ chối hôm nay" cạnh nhau từ 1100 px (chưa đọc được thì "–"); thẻ "Hàng chờ tạo token", "Hàng chờ huỷ token", "Lịch sử phê duyệt" có biểu tượng tiêu đề; hàng bộ lọc: ô tìm co giãn, ô trạng thái rộng khoảng 220 px; bảng đang tải hiện khung có vòng quay, rỗng hiện khung "Không có yêu cầu nào khớp."; nhãn trạng thái tô màu như `/draft`.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Đang chờ duyệt | PENDING do người khác lập | `countPendingWork` (`S:675`) | Bằng số trên menu |
| Đã duyệt hôm nay | Đã quyết duyệt từ 00:00 giờ VN, gồm EXECUTING, COMPLETED, FAILED | `TokenRequest.decidedAt >= startOfVietnamDay` (`S:835`) | Không phân biệt người duyệt |
| Đã từ chối hôm nay | REJECTED từ 00:00 giờ VN | như trên | |
| Hàng chờ tạo token / Hàng chờ huỷ token | 2 bảng theo loại | `listTokenRequests` (`type` = MINT/BURN) | |
| Tìm kiếm | Lọc chữ trên các dòng đã tải: mã, người lập, lý do, token, chứng từ | chỉ lọc ở máy khách | Không gửi lên máy chủ |
| Trạng thái (bộ lọc) | Mặc định "Chờ duyệt"; có "Tất cả trạng thái" và đủ 5 trạng thái | gửi lên máy chủ | |
| Dòng báo "Đang hiện 200 yêu cầu mới nhất..." | Báo chạm ngưỡng | `QUEUE_LIMIT` = 200 | Không có phân trang |
| Bảng: cùng cột với màn /draft; "Mã yêu cầu" là liên kết `/approvals/<id>` | | `components/maker-checker/request-table.tsx` | Mở chi tiết để quyết |
| **Thẻ "Lịch sử phê duyệt"** (dưới hai hàng chờ) | 50 yêu cầu đã có quyết định gần nhất của chain, mọi loại, mới quyết định trước | `getApprovalStats` > `history`: `listRequests({chain, decided:true, limit:50})` (`TokenRequest.decidedAt` khác null) | Tra lại các quyết định đã đưa ra |
| Cột thẻ lịch sử: Mã yêu cầu (liên kết), Loại ("Tạo token" / "Huỷ token"), Token, Số lượng, Nguồn (chỉ khi có Burn), Người lập, Người duyệt, Thời điểm duyệt, Trạng thái, Chain, Kết quả | | `checkerId`, `decidedAt` | Đủ 50 dòng thì có câu "Hiện 50 quyết định gần nhất."; đang tải hiện "Đang tải…"; lỗi đọc dùng chung câu lỗi của thẻ số liệu |


**Lệch** (tra mã ở Phụ lục C)

- **L-74.** Thẻ số liệu chỉ đếm theo chain đang chọn.
- **L-01.** Tải danh sách cũng ghi AuditLog ALLOWED, giống màn /draft (`S:659`).


#### 3.4.4. `/approvals/[id]` Chi tiết yêu cầu

**Thông tin chung**
- **Vai:** Kiểm soát viên. Không có trong menu; mở từ liên kết trong hàng chờ.
- **Chain:** yêu cầu khác chain đang chọn thì báo lỗi "thuộc chain X, không phải chain đang chọn Y" (`S:1191`).
- **Trạng thái:** **Dùng được**.
- **Nghiệp vụ:** Phát hành và huỷ token (duyệt, từ chối, đối soát yêu cầu đang thực hiện).
- **Action khi mở:** `getTokenRequestDetailAction({requestId, chain})`. Một action (đo lại ở HF-05, vai Kiểm soát viên; vai Giao dịch viên gặp màn chặn quyền, 0 action).
- **Action khi tương tác:** `approveTokenRequestAction`, `rejectTokenRequestAction`, `reconcileTokenRequestAction` (HF-05, chỉ khi bấm "Đối soát"). Sau mỗi thao tác thì đọc lại toàn bộ.
- **Bố cục** (FE-UX-03a): liên kết "Về danh sách" có mũi tên ở đầu, rồi tiêu đề và mã đầy đủ. Thẻ "Hành động": nhãn trạng thái góc trên phải; từ 1100 px cột trái gồm lý do khoá (hộp vàng có biểu tượng khoá), ô "Lý do từ chối", cảnh báo duyệt (hộp vàng); cột phải ba nút cao xếp dọc ("Chấp nhận" xanh, "Từ chối" đỏ, "Đối soát" viền); dưới 1100 px xếp dọc, nút trải ngang. Kết quả thao tác là hộp xanh lá, vàng hoặc đỏ. "Thông tin token" và "Nội dung yêu cầu" cạnh nhau, cao bằng nhau; ô thiếu dữ liệu in "–". "Nhật ký" dạng dòng thời gian (chấm tròn, đường nối), người thao tác sau dấu phẩy. Khối hành động nằm ở `components/maker-checker/approval-actions.tsx` (tách để kiểm bằng dữ liệu giả, không đổi logic).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Chi tiết yêu cầu, mã UUID, "Về danh sách" | | URL | |
| Khối "Hành động", badge trạng thái | 5 trạng thái như ở /draft | `TokenRequest.status` | |
| Hộp lý do khoá nút | Yêu cầu không còn PENDING: "Yêu cầu đang ở trạng thái ..."; người xem là người lập: "Bạn (...) đã lập yêu cầu này nên không được duyệt hay từ chối nó" | `selfApprovalReason` (`S:1209`): so `makerId` với mã người đang xem | Luật lập duyệt: người lập không tự duyệt, không tự từ chối |
| Khối cảnh báo vàng trên hai nút (FIX-02) | Yêu cầu đang chờ mà số liệu token hiện tại không đủ để thực hiện. Câu theo loại, xét theo thứ tự, lấy cái đầu: "Không đọc được số liệu token để kiểm tra."; Mint vượt phần còn được phép phát hành: "Không đủ số lượng token còn được phép phát hành." kèm "Số lượng yêu cầu X; còn được phép phát hành Y."; Burn toàn bộ nguồn cung mà tổng cung đã đổi: "Tổng cung đã đổi so với lúc lập yêu cầu huỷ toàn bộ nguồn cung." kèm "Số lượng yêu cầu X; tổng cung hiện tại Y."; Burn vượt phần chưa phân phối: "Không đủ số lượng token chưa phân phối còn lại." kèm "Số lượng yêu cầu X; phần chưa phân phối còn Y.". Dòng cuối: nút "Chấp nhận" đã khoá, có thể từ chối | `approveWarning` tính ở máy chủ trong cùng lần đọc chi tiết (`approveWarningOf`, `lib/bank/token-request.service.ts`), không thêm action | Chỉ khoá nút "Chấp nhận" (`approveBlockReason`); nút "Từ chối" giữ luật cũ. Lúc bấm duyệt máy chủ vẫn kiểm lại toàn bộ |
| Lý do từ chối | Bắt buộc khi từ chối, 1 đến 500 ký tự | | `TokenRequest.rejectReason` |
| Chấp nhận (nút) | Duyệt | `approveTokenRequest` (`S:418`), chi tiết bên dưới bảng | |
| Từ chối (nút) | Từ chối | `rejectTokenRequest` (`S:831`): `authorize('order:approve')`; chặn tự từ chối; PENDING sang REJECTED; AuditLog SUCCESS. Thiếu lý do thì ghi AuditLog FAILURE | Không tác động chuỗi |
| Đối soát (nút, HF-05, IN-04) | Chốt yêu cầu đang thực hiện theo biên nhận thật của giao dịch đã gửi; với yêu cầu thực hiện qua Fireblocks chưa có mã giao dịch thì tra Fireblocks trước | Hiện khi yêu cầu EXECUTING, có quyền duyệt, và (có mã giao dịch HOẶC thực hiện qua Fireblocks): cờ `canReconcile` tính ở máy chủ trong cùng lần đọc chi tiết, không thêm action khi mở. Bấm thì gọi `reconcileTokenRequest`, chi tiết bên dưới bảng | Không gửi giao dịch mới, không tạo giao dịch Fireblocks mới |
| Thông báo sau thao tác | Xanh: "Đã chấp nhận. Yêu cầu đã thực hiện xong trên chuỗi." (chỉ khi COMPLETED). Vàng (HF-05): "Đã gửi lên chuỗi nhưng chưa có xác nhận sau N giây. Yêu cầu giữ trạng thái Đang thực hiện; bấm Đối soát sau ít phút." (N = thời gian chờ biên nhận của chain: 30 giây hardhat, mock; 90 giây Sepolia). Đỏ: lỗi, hoặc đối soát thấy giao dịch thất bại Vàng (IN-04): câu máy chủ trả kèm khi yêu cầu giữ Đang thực hiện, ví dụ "Đã gửi Fireblocks, chưa rõ kết quả; bấm Đối soát sau.", "Yêu cầu đang được đối soát ở lượt khác.", "Fireblocks chưa có giao dịch của yêu cầu này (mã 1439); giữ Đang thực hiện, cần xử lý tay.", "Chưa đọc được Fireblocks; thử lại.", "Cấu hình Fireblocks đã đổi so với lúc duyệt (vault ...); phục hồi cấu hình cũ để đối soát.", "Giao dịch ... không khớp lời gọi đã chuẩn bị; cần đối soát tay." | `outcomeFeedback` (`components/pages/approval-detail.tsx:60`) theo `status` của yêu cầu trả về | |
| Khối "Thông tin token" | Như ở /draft, số đọc tại thời điểm xem | `readTokenInfo` | |
| Khối "Nội dung yêu cầu": Loại, Token, Số lượng, Nguồn, Ví tác động, Lý do, Chứng từ, Ngày hiệu lực, Ghi chú, Người lập, Thời điểm lập, Mã giao dịch | | các cột `TokenRequest` | |
| Thực hiện qua (dòng cuối khối "Nội dung yêu cầu", IN-04) | Chờ duyệt: cách sẽ dùng nếu duyệt bây giờ; đã duyệt: cách đã ghi lúc chiếm quyền. Giá trị "Khoá ký máy chủ", "Fireblocks, vault <id> (<địa chỉ rút gọn>)" kèm "; mã Fireblocks <mã>" khi có; từ chối: "Không thực hiện (đã từ chối)"; đọc công tắc lỗi: "Chưa đọc được" | `custodyLabel` dựng ở máy chủ trong `getTokenRequestDetail` (`custodyFor` với `getCustodyStateForLayout()`, hoặc `TokenRequest.custody`, `custodyContext`, `custodyTxId`), không thêm action | Biết lần duyệt ký bằng gì |
| Nhật ký | Mốc thời gian, nhãn ("Lập yêu cầu, chờ duyệt"; "Từ chối"; "Chấp nhận, hoàn tất trên chuỗi"; "Chấp nhận, thất bại khi thực hiện"; "Chấp nhận, đang xử lý trên chuỗi"), người, chi tiết | `timelineOf` (`S:1136`), dựng từ các mốc lưu trên chính yêu cầu | Không đọc AuditLog |

**Các bước khi bấm "Chấp nhận"** (`approveTokenRequest`, `S:418`):
1. `authorize('order:approve')`, ghi AuditLog ALLOWED.
2. Chặn tự duyệt. Nếu người duyệt là người lập: AuditLog DENIED, lỗi `SELF_APPROVAL`.
3. Kiểm lại toàn bộ điều kiện và kiểm ví tác động không đổi. Nếu trượt: AuditLog FAILURE, yêu cầu giữ nguyên PENDING.
4. (IN-04) Chọn cách thực hiện theo công tắc và chain TẠI LÚC DUYỆT (`custodyFor`): công tắc tắt, hoặc chain ngoài bảng: khoá máy chủ. Công tắc bật cho chain này: Fireblocks. Bị chặn (REQUEST_CHECK, AuditLog FAILURE, yêu cầu giữ PENDING, không bao giờ quay về khoá máy chủ) khi: đọc công tắc lỗi ("Không đọc được trạng thái Lưu ký Fireblocks; thử lại."), bảng chain sai, công tắc bật mà thiếu cấu hình, vault thiếu `MINTER_ROLE` (Mint) hoặc `AGENT_ROLE` (Burn) trên `ProjectToken`.
5. Chiếm quyền thực hiện: PENDING sang EXECUTING bằng câu `UPDATE` có điều kiện, ghi cùng câu cách thực hiện (`custody`) và, với Fireblocks, bối cảnh ký (`custodyContext`: mã tham chiếu cấu hình, vault, địa chỉ, mã tài sản, chain).
6. Thực hiện trên chuỗi:
   - Mint: `executeIssuance` (`I:209`), gọi `mintInitialSupply` (lần đầu) hoặc `mint` (các lần sau) vào ví SPV/vault.
   - Burn: `executeBurn` (`S:578`), `ledger.burn(spv)`.
   - Qua Fireblocks (IN-04, `lib/custody/fireblocks-execution.ts`): mô phỏng lời gọi với người gửi là vault (revert thì Thất bại, chưa gửi gì); ghi hợp đồng đích và dấu `keccak256` của dữ liệu gọi vào bối cảnh; tạo MỘT giao dịch `CONTRACT_CALL` với `externalTxId` là mã yêu cầu; hỏi trạng thái mỗi 3 giây, tối đa `FIREBLOCKS_HASH_WAIT_MS` (30 giây). Có mã giao dịch thì gắn vào yêu cầu bằng câu có điều kiện (chưa có mã); lượt thua không ghi gì, trả câu "Yêu cầu đang được đối soát ở lượt khác.". Fireblocks từ chối chắc chắn (mã từ chối đồng bộ rồi tra lại không thấy, hoặc `CANCELLED`, `BLOCKED`, `REJECTED`, `FAILED` vì thiếu phí mà không có mã giao dịch) thì Thất bại. Mọi trường hợp chưa rõ khác (lỗi mạng, hết giờ, trùng mã, tra lỗi) giữ EXECUTING, AuditLog `order:approve` SUCCESS "đã gửi Fireblocks, chưa rõ kết quả, cần đối soát".
7. Ghi sổ giao dịch: `Txn` lưu PENDING trước khi chờ biên nhận, gắn `txHash` vào `TokenRequest`, sau đó cập nhật trạng thái `Txn` theo biên nhận.
8. Chốt theo biên nhận (HF-05):
   - **CONFIRMED:** (IN-04) với Fireblocks, trước hết so giao dịch trên chuỗi với lời gọi đã chuẩn bị: người gửi là vault, đích là hợp đồng, `keccak256(input)` bằng dấu đã ghi; lệch thì giữ EXECUTING, AuditLog FAILURE nêu trường lệch, câu "cần đối soát tay". Khớp thì đọc tổng cung (Mint) rồi gọi thao tác lưu trữ `finalizeTokenRequest` (`finalizeConfirmed`, `S:624`): trong MỘT transaction, EXECUTING sang COMPLETED, ghi `Project.issuedAt` nếu chưa có (Mint), ghi AuditLog `token:mint` hoặc `token:burn` SUCCESS và `order:approve` SUCCESS. Đọc tổng cung lỗi hoặc transaction lỗi: không ghi gì, yêu cầu giữ EXECUTING, màn báo "đã xác nhận trên chuỗi, chưa chốt được, bấm Đối soát lại". Biên nhận CONFIRMED không bao giờ dẫn tới FAILED.
   - **FAILED:** EXECUTING sang FAILED, AuditLog `token:mint` hoặc `token:burn` FAILURE.
   - **PENDING** (hết thời gian chờ biên nhận: 30 giây hardhat, 90 giây Sepolia): yêu cầu giữ EXECUTING kèm mã giao dịch; không ghi `issuedAt`, không ghi sổ SUCCESS cho thao tác token; AuditLog `order:approve` SUCCESS với chi tiết "đã gửi, chưa có biên nhận, cần đối soát". Màn báo vàng.
   - Chờ biên nhận ném lỗi sau khi đã gửi: giữ EXECUTING (như trước HF-05), AuditLog `order:approve` FAILURE "cần đối soát". Với Fireblocks, mọi lỗi phát sinh sau lúc đã gọi tạo giao dịch đều giữ EXECUTING (IN-04 QĐ-8b).
   - Dòng `Txn` của giao dịch qua Fireblocks ghi `actorAddress` là địa chỉ vault.

**Các bước khi bấm "Đối soát"** (`reconcileTokenRequest`, `S:743`, HF-05):
1. `authorize('order:approve')`. Yêu cầu phải EXECUTING, đúng chain đang chọn, và có `txHash` (hoặc thực hiện qua Fireblocks); không thì báo lỗi, không ghi gì.
   - (IN-04) Qua Fireblocks mà chưa có mã giao dịch: cấu hình hiện tại thiếu, hoặc khác bối cảnh đã ghi (mã tham chiếu cấu hình hay vault): KHÔNG tra, giữ nguyên, câu "Cấu hình Fireblocks đã đổi so với lúc duyệt (vault ...); phục hồi cấu hình cũ để đối soát.". Không thì tra Fireblocks MỘT lần (theo mã Fireblocks nếu có, không thì theo mã yêu cầu): tra lỗi thì giữ, câu "Chưa đọc được Fireblocks; thử lại."; Fireblocks chưa có giao dịch (mã 1439) thì giữ, không có nhánh tự Thất bại theo thời gian; trạng thái âm không mã thì Thất bại; có mã thì gắn mã có điều kiện, ghi MỘT dòng `Txn` của vault rồi đi tiếp các bước dưới. Đối soát không bao giờ tạo giao dịch Fireblocks; công tắc đã tắt sau lúc duyệt vẫn đối soát qua Fireblocks.
2. Đọc biên nhận MỘT lần, chờ tối đa 1 giây (cùng mức `RECHECK_RECEIPT_TIMEOUT_MS` của luồng chia). Đọc lỗi thì coi như còn chờ.
3. Cập nhật `Txn` theo `(chain, txHash)` (`syncTxnFromReceipt`, `S:708`): có dòng thì sang CONFIRMED hoặc FAILED (PENDING giữ nguyên); không có dòng thì (trừ yêu cầu qua Fireblocks, IN-04: chỉ cập nhật, không thêm) tạo một dòng, không tạo trùng.
4. CONFIRMED: chốt như bước 8 của "Chấp nhận" (kể cả bước so lời gọi của Fireblocks). Lượt khác đã chốt trước thì báo "đã được chốt ở lượt khác", không ghi thêm.
5. FAILED: trong MỘT transaction, EXECUTING sang FAILED kèm lý do và AuditLog `order:approve` FAILURE.
6. PENDING: không đổi gì, màn báo vàng "Chưa có biên nhận cho giao dịch...".
7. Không bao giờ gửi giao dịch mới.

Yêu cầu EXECUTING **không có** mã giao dịch ký bằng khoá máy chủ (tiến trình chết trước khi gắn mã): không có nút Đối soát, như trước HF-05; để task xử lý yêu cầu kẹt. Yêu cầu qua Fireblocks chưa rõ kết quả (1439 kéo dài, giao dịch không khớp, `FAILED` không mã lý do khác) cũng giữ EXECUTING chờ task đó (L-15).


**Lệch** (tra mã ở Phụ lục C)

- **L-15.** **Không có hộp xác nhận trước khi Chấp nhận.** Bấm một lần là thực hiện ngay trên chuỗi.
- **L-15.** **Yêu cầu EXECUTING kẹt không có thao tác xử lý.** Nhật ký ghi "cần đối soát" nhưng không có nút nào. Từ IN-04 gồm cả yêu cầu qua Fireblocks chưa rõ kết quả hoặc giao dịch không khớp lời gọi đã chuẩn bị: đối soát chỉ báo, không đóng được.


#### 3.4.5. `/transactions` Giao dịch

**Thông tin chung**
- **Vai:** Giao dịch viên và Kiểm soát viên (`ops:read`, `order:read`, `order:read:all`). Menu "Giao dịch", phím G.
- **Can thiệp:** chỉ vai có `order:execute`, tức Giao dịch viên. Kiểm soát viên thấy dòng "Vai trò Kiểm soát viên chỉ có quyền xem...".
- **Chain:** lọc theo chain đang chọn. Can thiệp lệnh EXECUTING mất mã tx chỉ an toàn trên chain có khoá chống trùng (mock, hoặc chain có `OrderSettlement`) (`lib/bank/purchase.service.ts:1378`).
- **Trạng thái:** **Dùng được một phần**. Danh sách dùng được; một nhánh can thiệp không có nút (xem phần lệch).
- **Nghiệp vụ:** Giao dịch và can thiệp lệnh kẹt.
- **Action khi mở:** `listOpsOrdersAction({chain, q, investorWallet, side, status, fromDate, toDate, page, pageSize:12})` (`lib/bank/ops-transactions.service.ts:81`).
- **Action khi tương tác:** `executeOrderAction({chain, orderId})`.
- **Bố cục** (FE-UX-02a): ghi chú chỉ xem (Kiểm soát viên) là hộp xanh dương; ba ô số liệu: Tổng cung (xanh ngọc đậm), Chưa phân phối (xanh nhạt), Đang lưu hành (ô thường), đơn vị WPT đặt nhỏ sau con số; một thẻ chứa bộ lọc, thông báo sau can thiệp, bảng (nhãn trạng thái tô màu theo nhóm; ô Hành động trống in "–") và phân trang.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Tổng cung / Chưa phân phối / Đang lưu hành | Số liệu nguồn cung (WPT) | `readSupplyMetrics(chain, projects[0])` | Cập nhật sau khi khớp lệnh |
| Tìm mã lệnh hoặc nhà đầu tư… | Tìm một phần mã lệnh hoặc ví (chờ 300 ms) | lọc `search` ở cổng lưu trữ | |
| Tất cả nhà đầu tư (ô chọn) | Các ví đã từng đặt lệnh | `listOrderInvestors({chain})` | |
| Mọi chiều | Mua / Bán | `ORDER_SIDES` | |
| Mọi trạng thái | 7 trạng thái lệnh: PLACED = Đã đặt; CHECKING = Đang kiểm tra; EXECUTING = Đang quyết toán; COMPLETED = Hoàn tất; REJECTED = Bị từ chối; FAILED = Thất bại; EXPIRED = Hết hạn | `components/trading/gates.ts:21` | |
| Từ ngày / Đến ngày | Khoảng ngày tạo lệnh, theo giờ VN | `orderCreatedRange` | |
| Cột: Mã lệnh (liên kết chi tiết), Nhà đầu tư, Chiều, WPT, VNDB, Bước hiện tại (nhãn bước kèm "Đã xong" / "Đang xử lý" / "Dừng tại đây" / "Chưa tới"), Trạng thái, Tạo lúc, Cập nhật | Bảng `PurchaseOrder` | `toOrderView` kèm `currentStepOf`. 5 bước: Tạo lệnh, Kiểm tra, Đối chiếu số dư, Quyết toán, Hoàn tất (`lib/bank/settlement-steps.ts`) | |
| Hành động (cột, chỉ khi có quyền) | CHECKING: nút "Tiếp tục quyết toán"; EXECUTING có tx: nút "Đối soát giao dịch"; EXECUTING không tx: chữ "Cần đối soát tay"; trạng thái khác: dấu gạch ngang | `interventionOf` (`ops-transactions.service.ts:64`) | Nút gọi `executeOrder` (`purchase.service.ts:1079`): `authorize('order:execute')`; CHECKING thì chạy lại kiểm tra rồi gửi tx (`Txn`); có tx thì chỉ hỏi biên nhận, không phát lại; AuditLog `order:intervene` |
| "Hiển thị a đến b / n bản ghi", "Trang trước" / "Trang sau", "x / y" | Phân trang, 12 dòng mỗi trang | `total`, `totalPages` | |


**Lệch** (tra mã ở Phụ lục C)

- **L-14.** **Thiếu nút cho lệnh EXECUTING mất mã tx.** Máy chủ đã hỗ trợ phục hồi trường hợp này qua `recoverExecutingWithoutTx`: tra `OrderSettled` trên chuỗi rồi chốt, hoặc đưa về CHECKING (`purchase.service.ts:1122,1442`). Giao diện lại chặn và chỉ hiện "Cần đối soát tay" (`ops-transactions.tsx:116,263-279`; `ops-transactions.service.ts:129-130`).
- **L-14.** **Lệnh kẹt ở PLACED không can thiệp được** (`INTERVENTION_ORDER_STATUSES` = CHECKING, EXECUTING).
- **L-75.** **Nguồn cung chỉ tính cho dự án đầu tiên của chain** (`ops-transactions.service.ts:117`).


#### 3.4.6. `/transactions/[id]` Chi tiết lệnh

**Thông tin chung**
- **Vai:** như /transactions. Không có trong menu.
- **Trạng thái:** **Dùng được**. Chỉ xem, không có nút can thiệp.
- **Nghiệp vụ:** Giao dịch.
- **Action khi mở:** `getOpsOrderDetailAction({chain, orderId})`: kiểm `ops:read`, rồi gọi `getOrderDetail` (`lib/bank/trade.service.ts:434`).
- **Bố cục** (FE-UX-02a, dùng chung với `/orders/[id]` và kết quả đặt lệnh ở `/trade`): từ 1100 px "Thông tin lệnh" (5 cột) và "Tiến trình quyết toán" (7 cột) cạnh nhau, "Nhật ký kiểm toán của lệnh" trải hết chiều ngang dạng dòng thời gian. Năm bước là chấm tròn nối đường: xong dấu tích xanh, đang xử lý vàng, dừng đỏ, chưa tới xám. Quy tắc, kết cục, bốn bút toán nằm trong khung nền nhạt.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Lệnh mua/bán + mã 8 ký tự, badge trạng thái | | `PurchaseOrder` | |
| Thông tin lệnh: Mã lệnh, Chiều, Số lượng, Giá (VNDB), Giá trị, Ví, Thời điểm tạo, Cập nhật, Mã giao dịch ("chưa có"), Lý do ("không có") | | cột lệnh, `unitPriceOf` | |
| Tiến trình quyết toán: Bước 1 đến 5, trạng thái ("Xong", "Đang xử lý", "Chưa tới", "Dừng ở bước này"), mốc thời gian | | `toSettlementSteps` | |
| Quy tắc, Kết cục ("cả bốn bút toán đã ghi" / "không bút toán nào được ghi..." / "chưa có kết cục"), 4 bút toán Nhà đầu tư/Người bán WPT/VNDB | | `settlement` | |
| Nhật ký kiểm toán của lệnh: thời điểm, hành động, vai, kết quả, chi tiết | | AuditLog: 500 dòng mới nhất, lọc dòng có `detail` chứa mã lệnh | |
| Về danh sách giao dịch | | | |


**Lệch** (tra mã ở Phụ lục C)

- **L-40.** Nhật ký chỉ quét 500 dòng AuditLog mới nhất (`trade.service.ts:425,447`), nên lệnh cũ có thể mất nhật ký.
- **L-76.** Không có nút can thiệp ở màn chi tiết; can thiệp chỉ làm được ở danh sách.


#### 3.4.7. `/demo-payment` Nạp VNDB

**Thông tin chung**
- **Vai:** chặn 2 lớp, kiểm cờ trước, quyền sau: cờ `ENABLE_DEMO_PAYMENT_MINT` (mặc định `true`, `env.ts:134`; `wrangler.json` và `docker-compose` đều `true`), rồi quyền `demo:mint-payment` (chỉ Giao dịch viên).
- **Menu:** mục nằm trong nhóm thu gọn "Nghiệp vụ ẩn" (đứng trước "Định danh ví") khi qua cả 2 lớp (`withHiddenOps`, `components/layout/nav-config.ts`), nhãn "Nạp VNDB", phím N. Trước FIX-01 mục ghép vào cuối nhóm "Vận hành".
- **Vai khác hoặc cờ tắt:** trang hiện "Chức năng nạp VNDB mô phỏng không khả dụng" (`app/(ops)/demo-payment/page.tsx:17`).
- **Chain:** `ledger.mintPayment` chạy trên mock, hardhat-local, evm.
- **Trạng thái:** **Dùng được** (chỉ cho bản PoC).
- **Nghiệp vụ:** Nạp tiền PoC.
- **Action khi mở:** `demoPaymentContextAction({chain})` (kiểm 2 lớp, không ghi sổ).
- **Action khi tương tác:** `mintDemoPaymentAction`.
- **Bố cục** (FE-UX-02a): hộp ghi chú xanh dương; thẻ "Nạp vào ví" rộng hai phần ba từ 1100 px; câu "Tối đa một lần: … VNDB." giữ trong dòng gợi ý; kết quả nạp là hộp xanh lá hoặc đỏ; câu thành công nối bằng dấu phẩy (trước là dấu chấm giữa); ví trống in "–"; trạng thái lịch sử tô màu (CONFIRMED xanh lá, FAILED đỏ, còn lại vàng).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Hộp ghi chú hai dòng: "VNDB (giả lập theo yêu cầu của nghiệp vụ): Là đồng Stablecoin do bên thứ ba phát hành dùng để thanh toán mua bán WPT Token" và "Chức năng chỉ dùng cho bản PoC: tạo VNDB không có tiền gửi thật đứng sau. Sẽ tắt khi lên môi trường thật" | | Tĩnh (UIUX-01 G2) | |
| Ví đích, danh sách gợi ý ("Ví người bán" / "Đã nạp trước đó"), nút địa chỉ ví người bán | Ví nhận VNDB | `spvWallet` cùng các ví trong lịch sử | Chỉ nhận ví đã whitelist hoặc ví người bán (SPV) |
| Số VNDB | Số nguyên lớn hơn 0 | | |
| Gợi ý nhanh: "Nhà đầu tư mẫu: 500.000.000", "Ví người bán: 1.000.000.000" | Điền nhanh số tiền | `DEMO_PAYMENT_QUICK_AMOUNTS`, lọc bỏ mức vượt trần | |
| Tối đa một lần: X VNDB | Trần một lần nạp | SystemConfig `demo.payment_mint_max_vnd`; trống thì mặc định 1.000.000.000 | |
| Nạp VNDB (nút) | Phát hành VNDB | `mintDemoPayment`: `authorize` (DENIED nếu bị chặn); vượt trần hoặc ví không hợp lệ thì AuditLog FAILURE; `ledger.mintPayment`; `Txn` (`operation=payment-mint`) PENDING rồi cập nhật; AuditLog `demo:mint-payment`; đọc lại `paymentBalanceOf` | Tạo tiền để luồng mua chạy được |
| Lịch sử các lần nạp: Thời điểm, Ví đích, Số VNDB, Trạng thái, Vai trò | | 200 `Txn` mới nhất của chain, lọc `payment-mint` | |


**Lệch** (tra mã ở Phụ lục C)

- **L-28.** **Chú thích mặc định của cờ mâu thuẫn nhau.** `lib/rbac/permissions.ts:437` ghi cờ "mặc định tắt", nhưng thực tế mặc định bật (`env.ts:134`) và `demo-payment.service.ts:23` cũng ghi "mặc định bật".
- **L-77.** **Lịch sử có thể thiếu.** Lần nạp cũ hơn 200 giao dịch không hiện (`lib/bank/demo-payment.service.ts:178-180`).


#### 3.4.8. `/mint` Phát hành WPT (dữ liệu thử)

**Thông tin chung**
- **Vai:** Giao dịch viên và Kiểm soát viên vào được (`ops:read`). **Không có trong menu**, chỉ vào bằng URL hoặc nút "Phát hành WPT" ở Bảng điều khiển (`app/(ops)/layout.tsx:17-19`).
- **Quyền nút:** nút KYC cần `kyc:approve` và `investor:whitelist` (chỉ Giao dịch viên). Nút phát hành cần cờ `ENABLE_DEMO_TOKEN_MINT` (mặc định `false`, `lib/config/env.ts:143`) VÀ quyền `demo:mint-token` (kiểm cờ trước, quyền sau).
- **Chain:** phát hành trực tiếp chỉ chạy trên `mock`, chain khác bị từ chối và ghi AuditLog FAILURE (`lib/bank/mint.service.ts:175`). KYC/whitelist chạy trên mọi chain đã hiện thực.
- **Trạng thái:** **Dùng được một phần**. KYC/whitelist chạy được; phát hành bị tắt mặc định.
- **Nghiệp vụ:** KYC/whitelist và dữ liệu thử phát hành.
- **Action khi mở và khi đổi ví:** `listTransactionsAction({chain, limit:20})`; khi ví hợp lệ thì thêm `readBalanceAction`.
- **Action khi tương tác:** `onboardInvestorAction`, `mintAction` (gọi `mintToInvestorDirect`).
- **Bố cục (FE-UX-06b):** tiêu đề; dưới là hộp thông báo xanh dương trỏ tới "Lập lệnh". Từ 1100 px lưới 12 cột: thẻ "Nhà đầu tư" 8 cột bên trái, thẻ "Trạng thái on-chain" 4 cột bên phải; hẹp hơn thì một cột, Trạng thái on-chain dưới Nhà đầu tư. Thẻ "Lịch sử giao dịch" rộng hết dưới lưới. Ba thẻ có biểu tượng tiêu đề. Kết quả thao tác là hộp thông báo dưới hàng nút: xanh lá khi thành công, đỏ khi lỗi; chuỗi dài (ví 42 ký tự) tự xuống dòng. Thẻ Trạng thái on-chain là ba dòng kẻ ngăn. Lịch sử rỗng là khối trống có biểu tượng. Bảng lịch sử nằm ở `components/mint/txn-history-table.tsx` (tách để kiểm bằng dữ liệu giả; không đổi logic).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Hộp chú thích trỏ tới "Lập lệnh" | Phát hành chính thức nằm ở /draft | | |
| Kết quả thao tác | Câu KYC "KYC {mã} đã duyệt, whitelist={…}, tx {…}… ({trạng thái})"; câu phát hành "Đã phát hành {n} WPT, số dư mới {…}, tx {…}… ({trạng thái})" (FE-UX-06b: dấu phẩy thay chấm giữa); câu lỗi của máy chủ | kết quả action | Câu gợi ý dưới ô số lượng: "WPT có 0 chữ số thập phân: nhập số nguyên." |
| Ví nhà đầu tư | Địa chỉ 0x + 40 ký tự hex | | |
| Số lượng WPT | Số nguyên, mặc định 100 | | |
| Nút "1. KYC + Whitelist" (trước FE-UX-06b có dấu chấm giữa sau số 1) | KYC mock tự duyệt, rồi whitelist on-chain | `onboardInvestor`: KYC provider; `ledger.whitelist`; `Txn` (`operation=whitelist`); AuditLog `investor:whitelist` | Mở điều kiện nắm giữ WPT và nạp VNDB |
| Nút "2. Phát hành dữ liệu thử" (như trên) | Mint thẳng vào ví nhà đầu tư | `mintToInvestorDirect`: chặn nếu ví chưa whitelist; `ledger.mint`; `Txn` PENDING rồi cập nhật trạng thái; AuditLog `token:mint` | Không qua lập duyệt |
| Trạng thái on-chain: Số dư WPT, Whitelist ("đã KYC" nhãn xanh lá / "chưa KYC" nhãn vàng), Đóng băng ("đang băng" nhãn đỏ / "bình thường" nhãn viền) | | `ledger.balanceOf`, `isWhitelisted`, `isFrozen` | |
| Lịch sử giao dịch (chain): Thời điểm, Nghiệp vụ, Ví nhận, Số lượng, Trạng thái (CONFIRMED xanh lá / FAILED đỏ / PENDING vàng), Vai trò | 20 giao dịch mới nhất của mọi loại; ô trống là gạch ngang ngắn (U+2013) | bảng `Txn` | |


**Lệch** (tra mã ở Phụ lục C)

- **L-01.** Mỗi lần tải và mỗi lần gõ ví đều ghi AuditLog ALLOWED, vì `readBalance` và `listTransactions` dùng `authorize` (`mint.service.ts:266,286`).
- **L-78.** Cột Thời điểm chỉ hiện giờ, không có ngày (`components/mint/txn-history-table.tsx:29`).
- **L-79.** Trang `/kyc` là chỗ trống. Từ FIX-01, đường chính để định danh ví cho khách hàng là `/wallet-binding` (định danh và gắn hồ sơ một lần); nút "KYC + Whitelist" ở đây chỉ whitelist, không gắn ví cho hồ sơ nào, nên ví đó vẫn "Ví chưa được định danh" ở màn khách hàng.

#### 3.4.9. `/wallet-binding` Định danh ví

**Thông tin chung**
- **Vai:** chỉ Giao dịch viên (`investor:whitelist`; service kiểm thêm `kyc:approve`). Vai khác mở URL thấy câu không có quyền (`app/(ops)/wallet-binding/page.tsx`).
- **Menu:** nhóm thu gọn "Nghiệp vụ ẩn", nhãn "Định danh ví", phím I. Đường dẫn: Vận hành > Nghiệp vụ ẩn > Định danh ví.
- **Chain:** mock, hardhat-local, evm. Trên evm ví mẫu công khai của Hardhat bị từ chối.
- **Trạng thái:** **Dùng được** (FIX-01 B1 tới B4).
- **Nghiệp vụ:** định danh ví trên chuỗi và gắn ví cho hồ sơ Nhà đầu tư hoặc Người bán trong MỘT thao tác.
- **Action khi mở:** 1 action `listWalletBindingsAction({chain})` (`assertCan`, chỉ đọc database, không chạm chuỗi): 200 ví gắn gần nhất của chain, mới gắn trước, kèm danh sách hồ sơ khách hàng cho ô chọn. Đổi chain thì gọi lại.
- **Action khi bấm:** `bindProfileWalletAction({chain, actorId, wallet})`, xong thì tải lại danh sách.
- **Bố cục** (FE-UX-02a): hai thẻ có biểu tượng tiêu đề; kết quả là hộp xanh lá hoặc đỏ; danh sách đang tải, lỗi, rỗng hiện khung có biểu tượng.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Hồ sơ (ô chọn) | Mã, tên, vai của hồ sơ khách hàng | `listCustomerProfiles` (hồ sơ mẫu NDT001, NB001) | |
| Địa chỉ ví | 0x + 40 hex | Người dùng nhập | |
| **Định danh và gắn ví** (nút) | Định danh và gắn | `bindProfileWallet`, xem luồng bên dưới | |
| Kết quả | "Đã định danh và gắn ví ... cho hồ sơ ...", kèm mã giao dịch định danh; ví đã gắn từ trước cho đúng hồ sơ: "Ví đã được gắn từ trước cho ví ..."; hoặc câu lỗi | Kết quả action | |
| **Bảng Ví đã định danh** | Ví, Hồ sơ, Vai, Người gắn, Lúc gắn | Bảng `WalletBinding` (`chain`, `walletKey` khoá chính; `wallet`, `actorId`, `boundBy`, `boundAt`) | "Hiện 200 ví gần nhất" khi bị cắt |
| Chú thích | "Trên mock và hardhat-local, ví mẫu của hồ sơ được coi là đã định danh dù không có trong bảng." | Tĩnh | |

**Luồng "Định danh và gắn ví"** (`lib/bank/wallet-binding.service.ts`):
1. `authorize('investor:whitelist')` (ghi AuditLog), kiểm thêm `kyc:approve`.
2. Chuẩn hoá ví; tìm hồ sơ khách hàng; trên chain thật từ chối ví mẫu công khai của Hardhat ("Ví mẫu công khai của Hardhat không định danh được trên chain thật.").
3. Ví đã thuộc hồ sơ khác trên chain này (bảng `WalletBinding`, hoặc ví mẫu của hồ sơ khác trên mock, hardhat-local): "Ví đã được định danh cho hồ sơ khác.", không gửi giao dịch.
4. KYC mô phỏng; ví chưa whitelist thì gửi whitelist, ghi `Txn` và AuditLog `investor:whitelist`, chờ biên nhận. Chỉ gắn khi biên nhận CONFIRMED; FAILED hoặc chưa có biên nhận thì trả lỗi LEDGER, không gắn.
5. Ghi `WalletBinding` (một câu ghi; hai lần gắn song song cùng ví cho hai hồ sơ thì đúng một lần thắng, lần kia nhận câu ở bước 3). Gắn lại đúng hồ sơ cũ thì thành công, không thêm dòng.
6. Mọi kết cục ghi AuditLog `profile:wallet:bind`.




### 3.5. Giao dịch viên và Kiểm soát viên: vault và chia lợi nhuận

#### 3.5.1. `/vault` Vault thanh toán SPV

**Bố cục** (FE-UX-03c): tiêu đề và ô chọn token cùng hàng. Bốn trường đầu của "Trạng thái hiện tại" là bốn ô số liệu cùng một hàng từ 1100 px (hai cột từ 640 px): "Số dư VNDB" ô xanh đậm lớn, "Số VNDB đang khoá", "Số dư WPT" ô thường, "VNDB có thể rút" ô vàng. Ngay dưới là thẻ "Trạng thái hiện tại" gồm các ô nền nhạt theo đúng thứ tự còn lại (Chế độ khoá, Tỷ lệ áp hoặc Mức khoá cố định theo chế độ, Lợi nhuận chia quý trước, Ngày cấu hình có hiệu lực, Địa chỉ vault đủ ký tự, Trạng thái rút là nhãn xanh lá "Đang hoạt động" hoặc vàng "Đang tạm dừng"); câu tỷ lệ chờ áp là hộp xanh dương cuối thẻ. Thẻ "Cấu hình khoá": câu chỉ xem và câu đang bận là hộp xanh dương; hai chế độ là nút chuyển (vẫn là nút chọn gốc, bấm chuột hoặc phím mũi tên, có vòng tiêu điểm khi dùng bàn phím, mờ khi chỉ xem); ô tỷ lệ có hậu tố "%", ô số cố định có hậu tố "VNDB"; kết quả lưu là hộp xanh lá (kèm danh sách bước) hoặc đỏ. Các thẻ "Lịch sử cấu hình", "Lệnh rút cần xem xét" (nút "Đối soát lệnh rút" có biểu tượng làm mới, mỗi lệnh là một ô nền nhạt, ô mã giao dịch và lý do mỗi loại một hàng), "Lịch sử chốt kỳ" có biểu tượng tiêu đề; rỗng, đang đọc là khung có biểu tượng; lỗi là hộp đỏ. Một dòng lệnh rút nằm ở `components/vault/withdraw-review-item.tsx` (tách để kiểm bằng dữ liệu giả, không đổi logic).

**Vai:** Giao dịch viên (TELLER) và Kiểm soát viên (CONTROLLER). Menu cho cả hai vai là "Vault thanh toán SPV" (phím tắt K), trong `components/layout/nav-config.ts:249-255` và `:316-322`. Cổng vào trang là `assertCan('vault:read')` ở `app/(ops)/vault/page.tsx:7`.

Quyền nằm trong `lib/rbac/permissions.ts`:
- `vault:read` thuộc READ_ONLY nên cả hai vai đều có (`:255`).
- `vault:configure` và `vault:reconcile` chỉ CONTROLLER có (`:344-345`).

**Chain** (đi theo chain đang chọn, qua `useSelectedChain`):
- **mock:** vault logic. `vaultStatus()` không bao giờ trả `null`. Sự kiện cấu hình, chốt kỳ và rút đọc từ bộ nhớ mô phỏng (`lib/ledger/mock.adapter.ts:913-1086`). Không có explorer nên mã giao dịch chỉ là chữ, không có link.
- **hardhat-local và evm (Sepolia):** đọc qua `lib/ledger/evm.adapter.ts`. Nếu address book không có `SpvPaymentVault` thì `vaultStatus` trả `null` (`:1184`).
  - Sự kiện (`PeriodClosed`, `LockModeChanged`, `FixedLockSet`, `PercentRateSet`, `PayoutWalletSet`, `Withdrawn`) quét từ `deployBlock` qua `scanLogs`. Mỗi đoạn quét dài `EVM_LOG_BLOCK_CHUNK` block, mặc định 10000 (`:260`).
  - Với evm, sự kiện đọc qua `RPC_EVM_LOGS`. Để trống thì dùng RPC công khai mặc định (`lib/chains/registry.ts:37`).
  - Thiếu `deployBlock` thì báo lỗi riêng cho từng phần lịch sử, trạng thái hiện tại vẫn hiện.
  - Chỉ Sepolia có link Etherscan.
- **stellar:** `vaultStatus` trả `null` (`lib/ledger/stellar.adapter.ts:175`). Màn hiện "Chain này chưa triển khai vault thanh toán SPV" và không có card nào khác.

**Trạng thái:** đã chạy đầu cuối (BE-13, SC-07). Màn này và các service vault/rút không có marker `@pending` hay `@blocked`.

**Nghiệp vụ:**
- Xem số dư và phần bị khoá của vault.
- Kiểm soát viên chọn MỘT chế độ khoá (theo tỷ lệ % hoặc khoá số cố định). Ví nhận tiền rút do Người bán chọn khi tạo lệnh rút (FIX-01 H).
- Xem lịch sử cấu hình đọc từ sự kiện trên chuỗi.
- Xem lịch sử chốt kỳ.
- Đối soát lệnh rút và chốt lệnh `NEEDS_REVIEW`.

**Action khi mở:** tổng 3 server action, chạy nối tiếp. Mỗi action gọi `authorize()` nên ghi 1 dòng audit ALLOWED (`lib/bank/authorize.ts:35`).
1. `getVaultOverviewAction` > `getVaultOverview`. Trong cùng action đọc song song `vaultPeriodCloses(10)` và `vaultConfigEvents()` (UIUX-01 QĐ-6), mỗi phép đọc tự bắt lỗi.
2. Chỉ khi vault tồn tại thì mới mount thêm `getVaultConfigHistoryAction({page:1,pageSize:10})` và `listWithdrawReviewsAction`.

Trên stellar chỉ có action 1.

**Action khi thao tác:**

| Thao tác | Action gọi | Sau đó tải lại |
|---|---|---|
| Lưu cấu hình | `saveVaultConfigAction` | overview và lịch sử cấu hình |
| Đối soát | `reconcileWithdrawRequestsAction` | danh sách rút cần xem xét, overview, lịch sử cấu hình |
| Chốt lệnh rút | `resolveWithdrawRequestAction` | như Đối soát |
| Đổi trang lịch sử | `getVaultConfigHistoryAction` | |

##### Card "Trạng thái hiện tại"
Nguồn chung: `getVaultOverviewAction` > `vault.service.getVaultOverview` > `ledger.vaultStatus()`. Getter là của contract `SpvPaymentVault`, trừ khi ghi khác. Từ UIUX-01 khối chỉ hiện các trường dưới đây, đúng thứ tự (`VaultStatusMetrics` trong `components/pages/vault-status.tsx`).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng để |
|---|---|---|---|
| Số dư VNDB | VNDB trong vault | `VNDToken.balanceOf(vault)` | |
| Số VNDB đang khoá | Phần không được rút | `lockedAmount()`: UNSET = toàn bộ số dư; FIXED = fixedLock; PERCENT = thu ròng nhân tỷ lệ trước kỳ đầu, `percentLocked` từ kỳ đầu | |
| Số dư WPT | WPT vault đang giữ (chưa bán) | `ProjectToken.balanceOf(vault)` | Vault cũng được chia lợi nhuận |
| VNDB có thể rút | Số dư trừ phần khoá, thấp nhất 0 | `withdrawable()` | Hạn mức rút của Người bán |
| Chế độ khoá | UNSET "Chưa cấu hình, khoá toàn bộ"; FIXED "Khoá số tiền cố định"; PERCENT "Khoá theo tỷ lệ kỳ" | `lockMode()` | Biết cách tính phần khoá |
| Tỷ lệ áp | Chỉ hiện khi PERCENT | `percentRateBps()` / 100 | |
| Mức khoá cố định | Chỉ hiện khi FIXED | `fixedLockAmount()` | |
| Lợi nhuận chia quý trước | Số đã chia ở lần chốt kỳ gần nhất | `lastDistributedPrev()` | |
| Ngày cấu hình có hiệu lực | Mốc của sự kiện cấu hình mới nhất còn hiệu lực: `LOCK_MODE` cùng `FIXED_LOCK` (khi FIXED) hoặc `PERCENT_RATE` (khi PERCENT); tỷ lệ chờ không tính. "Chưa cấu hình" khi UNSET hoặc chưa có sự kiện; "Không xác định được" khi block không có giờ; "Không đọc được" khi lỗi đọc sự kiện | `vaultConfigEvents()` qua hàm thuần `configEffectiveAt` (`lib/bank/vault-config.ts`), xếp theo block rồi logIndex | Sau kỳ đầu, khi tỷ lệ chờ được áp ở lần chốt kỳ, ngày ở đây vẫn là ngày lưu tỷ lệ (chấp nhận, SC-11 bỏ tỷ lệ chờ) |
| Địa chỉ vault | Địa chỉ hợp đồng vault | address book (mock: địa chỉ mô phỏng) | Đối chiếu |
| Trạng thái rút | "Đang tạm dừng" hoặc "Đang hoạt động" | `paused()` | |
| Ghi chú dưới bảng (khi có tỷ lệ chờ) | "Tỷ lệ X% đã lưu, áp từ lần chốt kỳ tiếp theo." | `pendingPercentRateBps()` khi `hasPendingRate()` | |

UIUX-01 bỏ khỏi khối này: Thu ròng, Kỳ gần nhất, Phần khoá theo kỳ, Tỷ lệ chờ áp (thành ghi chú), Ví nhận tiền rút (xem ô của biểu mẫu "Cấu hình khoá"), Khoá cố định khi không ở chế độ FIXED. Máy chủ vẫn trả các trường này.

##### Card "Cấu hình khoá"
`components/pages/vault-status.tsx`, hàm `VaultConfigCard`

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng để |
|---|---|---|---|
| Câu giải thích | "Chọn một chế độ khoá: theo tỷ lệ % trên thu ròng của kỳ, hoặc khoá đúng một số VNDB cố định." và "Ví nhận tiền rút do Người bán chọn khi tạo lệnh rút." (FIX-01 H2) | Tĩnh | |
| Nhóm chọn "Chế độ khoá" | "Theo tỷ lệ %" hoặc "Khoá số cố định"; chỉ hiện ô của chế độ đang chọn | Chọn sẵn theo `config.mode`: chế độ hiện hành, UNSET thì theo tỷ lệ % | UIUX-01 C1 |
| "Chỉ Kiểm soát viên lưu được cấu hình; vai của bạn chỉ xem." | Vai TELLER thấy câu này | `config.canConfigure = can(role,'vault:configure')` | Teller thấy ô nhưng bị khoá, không có nút |
| "Vault đang có thao tác khác (lệnh rút đang dở / lần lưu cấu hình khác) từ ..." | Khoá vận hành của chain đang bị giữ | `VaultOperationLock` (kind, acquiredAt) | |
| Tỷ lệ khoá (%) | Ô nhập tỷ lệ, chỉ khi chọn "Theo tỷ lệ %" | Điền sẵn: UNSET dùng `vault.default_percent_bps` (mặc định 2000 = 20%); chế độ khác dùng tỷ lệ chờ, không có thì tỷ lệ đang áp; bằng 0 thì về mặc định | Lớn hơn 0, tối đa 100, tối đa 2 chữ số thập phân (`vault-config.ts:13`) |
| Số khoá cố định (VNDB) | Ô nhập số, chỉ khi chọn "Khoá số cố định"; tự thêm dấu chấm hàng nghìn khi gõ | Điền sẵn `fixedLockAmount` khi lớn hơn 0 | Bắt buộc, số nguyên lớn hơn 0 |
| Câu hiệu lực dưới ô | "Khoá số cố định": "Có hiệu lực ngay khi lưu."; "Theo tỷ lệ %": "Có hiệu lực ngay khi lưu." khi `percentApplies` là NOW, "Tỷ lệ mới áp từ lần chốt kỳ tiếp theo." khi NEXT_PERIOD | `config.percentApplies`: hiện NEXT_PERIOD khi `lastPeriodRef > 0` (QĐ-1; SC-11 sẽ đổi thành luôn NOW) | UIUX-01 C4 |
| Nút "Lưu cấu hình khoá" | Chỉ Kiểm soát viên thấy | `saveVaultConfigAction` > `saveVaultConfig` | Kiểm quyền `vault:configure`, kiểm dạng, lấy khoá CONFIG, đọc chuỗi, lập các bước rồi gửi lần lượt từng giao dịch |
| Kết quả: "Đã lưu cấu hình lên chuỗi." kèm danh sách bước | Mỗi bước: nhãn ("Đặt số khoá cố định", "Đặt tỷ lệ khoá", "Đổi chế độ khoá"; bước đặt ví nhận đã bỏ ở FIX-01), cũ sang mới, mã giao dịch | `planVaultConfig` (`vault-config.ts:87`) | |
| Kết quả: "Chuỗi đã đúng cấu hình này, không gửi giao dịch nào." | outcome NO_CHANGE | | |
| Lỗi | "Cấu hình khoá chưa hợp lệ." kèm lỗi từng ô; gửi cả tỷ lệ và số cố định thì lỗi "Chỉ nhập một trong hai: tỷ lệ % hoặc số khoá cố định." gắn vào ô không thuộc chế độ đã chọn, kiểm trước khi lấy khoá hay chạm chuỗi (UIUX-01 C3); VAULT_BUSY; LEDGER: "Lưu cấu hình dừng ở bước ...: ... Đã xong: ... Lưu lại để gửi phần còn thiếu." | `configFailure` (`vault.service.ts`) | Khi lỗi LEDGER thì màn tải lại |

Thứ tự giao dịch khi lưu:
1. Đích FIXED: `setFixedLock` (nếu khác) rồi `setLockMode(FIXED)`.
2. Đích PERCENT: `setPercentRate` (nếu khác tỷ lệ chờ, không có thì tỷ lệ đang áp) rồi `setLockMode(PERCENT)`.

Đầu vào còn trường `payoutWallet` thì máy chủ bỏ qua, không gửi `setPayoutWallet` (FIX-01 H1).

##### Card "Lịch sử cấu hình"
Nguồn: `getVaultConfigHistoryAction` > `getVaultConfigHistory` > `ledger.vaultConfigEvents()`, mới nhất trước, 10 dòng mỗi trang.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu |
|---|---|---|
| Block | Block của sự kiện | `blockNumber` của log |
| Thời điểm | Thời gian của block | `getBlock().timestamp` |
| Tham số | "Chế độ khoá", "Tỷ lệ khoá", "Tỷ lệ chờ áp", "Số khoá cố định", "Ví nhận tiền rút" | `LockModeChanged`, `PercentRateSet(pending=false/true)`, `FixedLockSet`, `PayoutWalletSet` |
| Giá trị cũ | Suy ra từ sự kiện trước đó cùng tham số. Ban đầu: UNSET, 0, "Chưa có" | `INITIAL_CONFIG_VALUE` (`vault.service.ts:370`) |
| Giá trị mới | Giá trị trong sự kiện | |
| Giao dịch | Mã giao dịch, có link explorer nếu chain có explorer | `txHash` |
| Người thao tác | "Kiểm soát viên (ví ký 0x...)"; dòng "Ví nhận tiền rút" do lệnh rút đặt thì là "Người bán (ví ký 0x...)" (FIX-01); "Ngoài app" nếu bảng `Txn` không có giao dịch này | `store.findTxnByHash` > `Txn.actorRole`, `actorAddress` |
| Phân trang | "Trang x/y, N thay đổi", nút "Trang trước" / "Trang sau" | Chỉ hiện khi tổng số dòng lớn hơn 10 |

##### Card "Lệnh rút cần xem xét"
Nguồn: `listWithdrawReviewsAction` > `listWithdrawReviews`. Kiểm `vault:read`; lấy `WithdrawRequest` có status `NEEDS_REVIEW` hoặc `PAYOUT_REVIEW` (FIX-01), tối đa 20 lệnh. Lệnh `PAYOUT_REVIEW` chưa rút tiền nên không có sự kiện ứng viên và chỉ có điều khiển "Đánh dấu thất bại"; máy chủ từ chối khi ví ký ngân hàng còn giao dịch đang chờ ("Ví ký ngân hàng còn giao dịch đang chờ; chờ giao dịch đó có kết cục rồi chốt lại.").

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng để |
|---|---|---|---|
| Nút "Đối soát lệnh rút" | Hai vai đều bấm được | `reconcileWithdrawRequests`: lệnh `SENT` thì chốt theo biên nhận; lệnh `SENDING` quá thời gian chờ biên nhận thì chuyển `NEEDS_REVIEW`; lệnh `PAYOUT_SENT`, `PAYOUT_SENDING` xem mục 3.2.3 | Kết quả: "Đã đối soát các lệnh rút chưa kết thúc." |
| Dòng lệnh | Mã 8 ký tự: số VNDB tới ví, tạo lúc ... | `WithdrawRequest.id`, `amount`, `payoutWallet`, `createdAt` | |
| Lý do | Vì sao lệnh cần xem xét | `WithdrawRequest.reason` | |
| "Sự kiện Withdrawn ứng viên (chỉ để xem, không chứng minh thuộc lệnh này)" | Các tx kèm block | `ledger.findVaultWithdrawals` lọc từ `claimedBlock`, đúng ví, đúng số, đúng ví ký | Chỉ để tham khảo |
| Ô "Mã giao dịch 0x..." và nút "Xác nhận hoàn tất" | Chỉ Kiểm soát viên thấy (`canResolveWithdrawals`) | `resolveWithdrawRequest(outcome=COMPLETED)`. Điều kiện: mã dạng 0x + 64 hex, chưa gán cho lệnh khác, biên nhận CONFIRMED và có `Withdrawn` khớp ví và số | Chuyển COMPLETED, thêm `Txn` nếu chưa có, nhả khoá vận hành |
| Ô "Lý do, ví dụ đã kiểm explorer" và nút "Đánh dấu thất bại" | Chỉ Kiểm soát viên thấy | `resolveWithdrawRequest(outcome=FAILED)`, bắt buộc có lý do | Chuyển FAILED, nhả khoá |
| Thông báo | "Lệnh rút xxxxxxxx đã chốt: hoàn tất/thất bại." hoặc câu lỗi | | |

Trạng thái lệnh rút (`WITHDRAW_STATUSES`, `vault.store.port.ts`): PAYOUT_SENDING, PAYOUT_SENT, PAYOUT_SET, PAYOUT_REVIEW (FIX-01), SENDING, SENT, COMPLETED, FAILED, NEEDS_REVIEW. Màn chỉ hiện NEEDS_REVIEW và PAYOUT_REVIEW.

##### Card "Lịch sử chốt kỳ (10 lần gần nhất)"
Nguồn: overview > `ledger.vaultPeriodCloses(10)`, sự kiện `PeriodClosed`. Lỗi đọc hiện riêng trong card (`historyError`).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu |
|---|---|---|
| Kỳ | periodRef | `PeriodClosed.periodRef` |
| Đã chia kỳ trước | Số kỳ chia đã đẩy vào vault | `distributedPrev` |
| Tỷ lệ | Tỷ lệ áp lúc chốt (đã gồm tỷ lệ chờ) | `rateBps` |
| Phần khoá | Phần khoá chốt cho kỳ | `percentLocked` |
| Người đặt | Ví ký gọi `closePeriod` | `operator` |
| Thời điểm | | timestamp của block |
| Giao dịch | | `txHash` |


**Lệch** (tra mã ở Phụ lục C)

- **L-80.** Tên quyền đúng là `vault:configure`, không có `vault:config`; tài liệu nào ghi `vault:config` là ghi sai (`permissions.ts:212`).
- **L-16.** Mở màn ghi 3 dòng audit ALLOWED và gọi 3 action nối tiếp. Màn /distribution đã gom về một action (HF-01), màn này chưa (`vault-status.tsx:481`, `:357`, `:222`).
- **L-17.** `closePeriod` áp tỷ lệ chờ mà không phát `PercentRateSet` (`SpvPaymentVault.sol:153-157`; mock tương tự ở `mock.adapter.ts:948`). Vì vậy "Lịch sử cấu hình" không có dòng "Tỷ lệ khoá" cho lần áp này; giá trị cũ của lần đặt sau suy theo sự kiện PERCENT_RATE trước đó.
- **L-18.** Giao dịch viên bấm được "Đối soát lệnh rút" (quyền `vault:read` hoặc `vault:withdraw`). Dòng audit chuyển `NEEDS_REVIEW` khi đó ghi action `vault:reconcile` dưới vai TELLER (`withdraw.service.ts:409`, `:428`), dù TELLER không có quyền `vault:reconcile`.
- **L-81.** Giao dịch viên thấy toàn bộ form cấu hình nhưng bị khoá kèm câu giải thích. Nút lưu ẩn (`vault-status.tsx:119`, `:175`).
- **L-83.** "Khoá cố định" vẫn hiện số cũ khi đang ở chế độ PERCENT, dễ hiểu nhầm là đang áp (`:428`).
- **L-84.** Card "Lệnh rút cần xem xét" không tải lại khi lưu cấu hình. Nó chỉ tải lại khi chính nó thao tác (`:539-544`).


#### 3.5.2. `/distribution` Chia lợi nhuận

Menu Kiểm soát viên: "Chia lợi nhuận". Menu Giao dịch viên: "Chia lợi nhuận (chỉ xem)".

**Bố cục** (FE-UX-03b): tiêu đề và ô chọn token cùng hàng; kết quả thao tác là hộp xanh lá (chia xong) hoặc đỏ (mọi kết cục khác và lỗi). Nhóm "Quỹ chia" là bốn ô số liệu: "Số dư quỹ" ô xanh đậm lớn, "Chưa phân bổ" ô vàng, "Tổng dự trữ các kỳ", "Ngưỡng tối thiểu" ô thường; từ 1100 px Kiểm soát viên thấy thẻ "Duyệt chia" bên phải (lý do chưa duyệt được mỗi dòng một biểu tượng cảnh báo, nút ở đáy thẻ), Giao dịch viên không có thẻ này nên bốn ô trải hết chiều ngang. Thẻ "Dự kiến (tham khảo)" nền nhạt, bảng người nhận cuộn dọc tối đa 280 px, đầu bảng dính; danh sách bị cắt là hộp vàng. Thẻ "Kỳ hoạt động" gồm các ô nền nhạt, nhãn trạng thái kỳ, trạng thái duyệt, chốt kỳ vault tô màu, ghi chú là hộp xanh dương. Bảng "Danh sách kỳ chia", "Hồ sơ trả từng ví" (khung nền nhạt trong thẻ lịch sử) và "Lịch chạy" (thẻ riêng ngay dưới) có nhãn trạng thái tô màu: chờ, đang mở, đang chia, đang chạy vàng; đã gửi, đã mở, đã đóng xanh dương; hoàn tất, đã duyệt, đã trả, đã chốt, SUCCESS xanh lá; hết hạn, lỗi, CONFLICT, FAILED đỏ (`components/distribution/status-tone.ts`). Chain không có vault: thẻ thông báo trải ngang, thẻ "Duyệt chia" (Kiểm soát viên) vẫn hiện bên dưới với nút khoá. Thẻ "Kỳ hoạt động" nằm ở `components/distribution/active-period-card.tsx` (tách để kiểm bằng dữ liệu giả, không đổi logic).

**Vai:**
- Menu theo vai: TELLER thấy "Chia lợi nhuận (chỉ xem)" (`nav-config.ts:242-248`), CONTROLLER thấy "Chia lợi nhuận" (`:309-315`), cùng phím tắt C.
- Cổng trang là `assertCan('reconcile:read')` (`app/(ops)/distribution/page.tsx:8`). Không có quyền tên `distribution:read`; các hàm đọc đều kiểm `reconcile:read`, thuộc READ_ONLY nên cả hai vai có.
- Ghi (duyệt, duyệt lại, tiếp tục) cần `distribution:approve`, chỉ CONTROLLER có (`permissions.ts:90`, `:347`).
- TELLER còn `distribution:snapshot` và `distribution:execute`, nhưng không server action nào dùng chúng (`actions/distribution.ts:23-26`).

**Chain:** được hỗ trợ khi `vaultStatus() !== null`, tức mock, và hardhat-local/evm có SpvPaymentVault.
- Nguồn quỹ trên EVM: `VNDToken.balanceOf(ProfitDistributor)`, `ProfitDistributor.totalReserved()`, `unallocatedBalance()` (`evm.adapter.ts:1067-1079`). Mock dùng `profitPool`, `totalReserved`, `unallocated(s)`.
- Stellar: `supported=false`. Màn hiện card "Chain "stellar" không có vault thanh toán nên không hỗ trợ luồng chia đã duyệt."; lịch sử kỳ và lịch chạy vẫn hiện.
- Chốt kỳ vault trên EVM đối soát sự kiện `PeriodClosed` qua RPC log. Nếu RPC log trễ thì đọc từ biên nhận của `vaultCloseTxHash` (HF-04, `evm.adapter.ts:1273`).

**Trạng thái:** đã chạy đầu cuối (FE-08). Marker liên quan:
- `@pending FE-09` ở `getDistributionPeriodAction` (`actions/distribution.ts:76`). Màn không gọi action này; nó dành cho màn theo dõi kỳ.
- `@pending IN-02` ở `decideCycle` của keeper (`distribution-trigger.service.ts:302`). Hiện keeper phát hiện tiền mới bằng cách hỏi định kỳ; IN-02 sẽ đổi sang sự kiện `Transfer` qua Indexer.
- Nợ QĐ-H: keeper chạy dưới vai mặc định bản demo.

**Nghiệp vụ:**
- Kiểm soát viên duyệt **tổng số** VNDB chưa phân bổ của kỳ, không duyệt danh sách hay tỷ lệ.
- Hệ thống giữ chỗ kỳ (mỗi chain tối đa một kỳ hoạt động), mở kỳ trên chuỗi, rồi so số thực tế:
  - Khớp: APPROVED, chốt kỳ vault (`closePeriod`), rồi chia lô (tối đa `max_batches_per_run` lô mỗi lượt).
  - Khác: AMOUNT_CHANGED, dừng chờ duyệt lại.

**Action khi mở:** đúng 1 action, `getDistributionPageAction({chain,page:1,pageSize:10,runLimit:20})`. Nó chạy song song ba phần: `getDistributionOverview`, `listDistributionPeriods`, `listDistributionRuns` (`distribution-approval.service.ts:796`). Cả ba dùng `assertCan`, nên đọc không ghi audit.

**Action khi thao tác:**
- `approveDistributionAction`, `reapproveDistributionAction`, `continueDistributionAction`. Sau mỗi action, màn gọi lại `getDistributionPageAction`.
- Đổi trang lịch sử từ trang 2 trở đi: `listDistributionPeriodsAction`.
- "Xem hồ sơ" và đổi trang hồ sơ: `listDistributionPayoutsAction`.

**Tham số SystemConfig** (mặc định ở `lib/config/issue-terms.ts:159-231`, đọc ở `lib/store/config-values.ts`):

| Khóa | Mặc định | Ghi chú |
|---|---|---|
| `distribution.min_new_balance` | 1000 | Ngưỡng tối thiểu |
| `distribution.batch_size` | 50 | Tối đa 500 |
| `distribution.max_batches_per_run` | 5 | Tối đa 100 |
| `distribution.stuck_after_runs` | 3 | |
| `distribution.dust_wallet` | không có | Chỉ ghi nhận, không chuyển tiền |
| `distribution.last_settled_balance` | | Mốc hiển thị |

##### Card "Quỹ chia"
Ẩn khi chain không hỗ trợ. Nguồn: overview > `getDistributionOverview`.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng để |
|---|---|---|---|
| Số dư quỹ | Tổng VNDB trong quỹ chia | `ledger.profitPoolBalance()` | Đối chiếu với dự trữ |
| Tổng dự trữ các kỳ | Phần còn nợ của các kỳ chưa đóng | `ledger.reservedProfit()` | |
| Chưa phân bổ | Tiền mới, chưa thuộc kỳ nào | `ledger.unallocatedProfit()` | Chính là số được duyệt |
| Ngưỡng tối thiểu | Dưới ngưỡng thì không duyệt được | `distribution.min_new_balance` | |

##### Card "Dự kiến (tham khảo)"

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng để |
|---|---|---|---|
| Câu "Theo số dư WPT hiện tại trên tổng cung X WPT ... Tổng dự kiến Y VNDB, phần dư làm tròn Z VNDB." | X = tổng cung, Y = tổng các phần, Z = chưa phân bổ trừ Y | `ledger.tokenInfo().totalSupply` | Chỉ tham khảo; quyền hưởng chốt theo ảnh chụp lúc mở kỳ |
| "Danh sách người nhận bị cắt nên không đầy đủ; nút duyệt bị khoá." | Khi danh sách chạm `MAX_RECIPIENT_SCAN` = 5000 ví | `collectRecipients().truncated` | |
| Ví | Ví nhận; ví vault thêm "(vault)" | `collectRecipients`: ví có lệnh mua COMPLETED trên chain, cộng ví đã có hồ sơ chia ở kỳ trước, cộng `spvWallet()` | |
| WPT hiện tại | Số dư hiện tại, không phải ảnh chụp | `ledger.balanceOf(wallet)` | |
| Phần dự kiến (VNDB) | Phần của ví | `shareOf(unallocated, balance, totalSupply)` = unallocated nhân balance chia totalSupply, làm tròn xuống (`distribution.service.ts:250`; `distribution-approval.service.ts:630`) | |

##### Card "Duyệt chia"
Chỉ hiện khi `viewerCanApprove`.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng để |
|---|---|---|---|
| Danh sách "Lý do chưa duyệt được" | Các câu: "Đang có kỳ hoạt động "<key>"."; "Quỹ không có phần chưa phân bổ."; "Phần chưa phân bổ X VNDB dưới ngưỡng Y VNDB."; "Tổng cung WPT bằng 0."; "Danh sách người nhận chạm giới hạn quét 5000 ví, không đầy đủ."; với chain không hỗ trợ là câu chain không hỗ trợ | `approveBlockers` (`distribution-approval.service.ts:655-664`) | |
| Nút "Duyệt chia X VNDB" | X = Chưa phân bổ | Bị khoá khi đang chạy, khi còn lý do chặn, hoặc khi không có dữ liệu quỹ | Mở hộp xác nhận |

##### Hộp xác nhận
Dùng cho cả duyệt và duyệt lại, không dùng cho "Tiếp tục chia". `distribution-approval.tsx:48-50`, `:110-143`, `:504-514`.

| Tên trên màn | Nội dung |
|---|---|
| Tiêu đề | "Duyệt chia X VNDB", hoặc "Duyệt lại số thực tế X VNDB" |
| Mô tả, giữ nguyên văn theo QĐ-F | "Kiểm soát viên duyệt tổng số VNDB của kỳ; danh sách và tỷ lệ chỉ là dự kiến. Quyền hưởng cuối cùng chốt theo ảnh chụp trên chuỗi lúc mở kỳ." |
| Cảnh báo đỏ | "Lưu ý: bấm duyệt sẽ chuyển tiền." |
| Nút "Huỷ" | Đóng hộp |
| Nút "Duyệt và chia" | Duyệt: gọi `approveDistribution({expectedAmount})`. Duyệt lại: gọi `reapproveDistribution({periodId, amount: totalAmount})` |

Máy chủ kiểm lại khi duyệt (`approveDistribution`, `:276`):
- Số duyệt phải bằng `unallocatedProfit`; khác thì từ chối "Số trong quỹ đã đổi, xem lại rồi duyệt ...".
- Phải từ ngưỡng trở lên.
- Tổng cung phải lớn hơn 0.
- Không có kỳ hoạt động.
- Danh sách không bị cắt.

Đạt thì làm tiếp:
1. Giữ chỗ OPENING với mã kỳ `<chain>:<ngày UTC>-NN`.
2. Mở kỳ trên chuỗi (`openDistribution`).
3. So số thực tế với số duyệt (`decideApproval`): khớp thì APPROVED, khác thì AMOUNT_CHANGED.
4. Nếu APPROVED: chạy `reconcileChainPeriods`, rồi `runApprovedPeriod(MANUAL)`.

Thông báo kết quả = câu theo outcome cộng message của máy chủ:

| Outcome | Câu hiển thị |
|---|---|
| DISTRIBUTED | "Kỳ đã chia xong." |
| PARTIAL | "Đã chia một phần; bấm Tiếp tục chia để chia nốt." |
| AMOUNT_CHANGED | "Số trên chuỗi khác số đã duyệt; không chia gì, cần duyệt lại số thực tế." |
| VAULT_PENDING | "Đang chốt kỳ vault; chưa gửi lô nào." |
| VAULT_CONFLICT | "Kỳ vault CONFLICT, cần xử lý tay; không gửi lô nào." |
| PERIOD_ENDED | "Kỳ đã hết hạn nhận hoặc đã đóng trên chuỗi." |
| ALREADY_RUNNING | "Một lượt khác đang chạy cho kỳ này; tải lại sau." |

##### Card "Kỳ hoạt động"
Hiện khi chain có kỳ OPENING, OPEN hoặc DISTRIBUTING. Nguồn: `store.findActivePeriod`, bảng `DistributionPeriod`.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu |
|---|---|---|
| Mã kỳ | | `periodKey` |
| Trạng thái | OPENING "Đang mở trên chuỗi"; OPEN "Đã mở"; DISTRIBUTING "Đang chia"; COMPLETED "Hoàn tất"; EXPIRED "Hết hạn nhận"; CLOSED "Đã đóng" | `status` |
| Trạng thái duyệt | APPROVED "Đã duyệt"; AMOUNT_CHANGED "Số đổi, chờ duyệt lại"; null "Chưa có kết luận duyệt" | `approvalStatus` |
| Số đã duyệt | Số được duyệt có hiệu lực (HF-05). Có `approvedAmount`: "X VNDB". `approvalStatus` rỗng mà có `expectedAmount` (kỳ đang so số): "Đang so số: X VNDB". AMOUNT_CHANGED: "Chưa có (lần duyệt X VNDB lệch số trên chuỗi)". Còn lại: "chưa có" | `approvedAmountLabel(period, 'cell')` (`components/pages/distribution-amount-label.ts`), đọc `approvedAmount`, `approvalStatus`, `expectedAmount` |
| Số thực tế trên chuỗi | Số kỳ lấy trên chuỗi; khi OPENING hiện "chưa đọc được" | `totalAmount` (ghi từ `findDistribution` lúc mở) |
| Chốt kỳ vault | PENDING "Đã giữ chỗ"; SENT "Đã gửi, đang đối soát"; DONE "Đã chốt"; CONFLICT "CONFLICT, cần xử lý tay"; null "Chưa chốt" | `vaultCloseStatus` |
| Đã trả | "X VNDB (n hồ sơ)" | tổng `DistributionPayout.amount` có status PAID |
| Còn phải chi / lỗi | outstanding / failed | outstanding = PENDING + SENT + FAILED |
| Ghi chú | Câu do máy chủ dựng | `describeActive().note` (`:528-579`) |
| "Đã gửi lên chuỗi, đang đối soát (mở kỳ tx) (chốt vault tx)." | Khi có giao dịch chưa có kết luận | `pendingOnChain`: OPENING có `openTxHash`, hoặc vault SENT, hoặc có hồ sơ SENT |
| Nút "Duyệt lại số thực tế X VNDB" | Chỉ Kiểm soát viên; khi nextAction REAPPROVE và status khác OPENING | Mở hộp xác nhận > `reapproveDistribution`: số phải bằng `distributionState(id).amount` và bằng `totalAmount`; ghi APPROVED, `approvedAmount`, `approvedBy`, `approvedAt`, `reapprovedFrom = expectedAmount`, rồi chia |
| Nút "Tiếp tục chia" | Chỉ Kiểm soát viên; khi nextAction CONTINUE; **không qua hộp xác nhận** | `continueDistribution`: phục hồi OPENING, kỳ phải APPROVED, `runApprovedPeriod(MANUAL)` |

Giá trị `nextAction` (`describeActive`):

| nextAction | Khi nào |
|---|---|
| CONTINUE | Kỳ OPENING. Hoặc APPROVED mà vault chưa DONE. Hoặc vault CONFLICT nhưng sự kiện chốt trên chuỗi khớp số (HF-04). Hoặc vault DONE mà còn hồ sơ phải chi hay chưa lập hồ sơ nào |
| REAPPROVE | `approvalStatus` là AMOUNT_CHANGED, hoặc null với kỳ không ở OPENING (kỳ cũ chưa từng duyệt) |
| MANUAL_REVIEW | Vault CONFLICT không khớp số. Không có nút; ghi chú "Kỳ vault CONFLICT: cần xử lý tay, khoá chia." |
| NONE | APPROVED, vault DONE, hết hồ sơ phải chi. Không có nút |

##### Card "Lịch sử kỳ chia"
Nguồn: `listDistributionPeriods`, 10 kỳ mỗi trang, theo chain.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu |
|---|---|---|
| Mã kỳ, Trạng thái | Như card Kỳ hoạt động | `periodKey`, `status` |
| Duyệt | Nhãn duyệt; null hiện "Chưa duyệt" | `approvalStatus` |
| Người duyệt | Mã tài khoản, không phải tên | `approvedBy` (`currentActorId`: `DEMO_ACTOR` hoặc tài khoản mẫu) |
| Thời điểm duyệt | | `approvedAt` |
| Số duyệt | Cùng luật với ô "Số đã duyệt" (HF-05); số không kèm đơn vị như cột "Số thực tế", trường hợp còn lại hiện "không có" | `approvedAmountLabel(period, 'table')` |
| Số thực tế | | `totalAmount` |
| Duyệt lại từ | Số cũ; không có hiện "không" | `reapprovedFrom` |
| Nguồn kích hoạt | "Kiểm soát viên" (MANUAL) hoặc "Keeper"; chưa có lượt nào hiện "chưa chạy" | `KeeperRun.triggerSource` của các dòng có tiền tố `<periodKey>#` |
| Nút "Xem hồ sơ" / "Ẩn hồ sơ" | Mở bảng hồ sơ trả từng ví | |
| Phân trang | "Trang x/y (N kỳ)" | `countPeriods` |

##### Bảng "Hồ sơ trả từng ví"
Nguồn: `listDistributionPayouts`, bảng `DistributionPayout`, 10 ví mỗi trang, gồm cả ví được chia 0.

| Tên trên màn | Nguồn dữ liệu |
|---|---|
| Ví | `investorWallet` |
| WPT tại ảnh chụp | `balanceAt` (`balanceOfAt(snapshotId)`) |
| Số chia (VNDB) | `amount`, tính bằng `shareOf(totalAmount, balanceAt, totalSupplyAt)` |
| Trạng thái | PENDING "Chờ gửi"; SENT "Đã gửi, đang đối soát"; PAID "Đã trả"; FAILED "Lỗi, chờ chia lại"; EXPIRED "Hết hạn" |
| Giao dịch | `txHash`; null hiện "không có" (hồ sơ phần 0 được ghi PAID mà không có giao dịch) |

##### Bảng "Lịch chạy (20 lượt gần nhất)"
Nguồn: `listDistributionRuns({limit:20})`, bảng `KeeperRun` với `jobName='distribution-trigger'`.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu |
|---|---|---|
| Kỳ | Mã kỳ tách từ `<periodKey>#<n>`; khoá `idle#...` hiện "vòng rỗng" | `KeeperRun.periodKey` |
| Vòng | Số vòng của kỳ; vòng rỗng là 0 | |
| Nguồn | "Kiểm soát viên" hoặc "Keeper" | `triggerSource` |
| Kết quả | Hiện mã thô RUNNING, SUCCESS, FAILED | `status` |
| Bắt đầu | | `startedAt` |
| Lỗi | Chỉ có khi FAILED (lõi chia trả lỗi, VAULT_CONFLICT, kỳ treo, quỹ hụt) | `error` |


**Lệch** (tra mã ở Phụ lục C)

- **L-19.** **Dự kiến tính trên phần chưa phân bổ, không phải trên kỳ đang chạy.** `shareOf(unallocated, ...)` ở `distribution-approval.service.ts:630`. Khi Chưa phân bổ bằng 0, hoặc khi đã có kỳ hoạt động vừa lấy hết tiền, mọi dòng "Phần dự kiến" hiện 0 trong khi kỳ vẫn đang chia. Card không có câu nào giải thích (`distribution-approval.tsx:440-464`).
- **L-85.** **"Phần dư làm tròn" thật ra gồm cả phần của ví ngoài danh sách.** Mẫu số là tổng cung hiện tại, còn danh sách lấy từ cơ sở dữ liệu, có thể sót ví chỉ nhận WPT bằng chuyển trực tiếp (`distribution.service.ts:331`).
- **L-21.** **Lịch chạy không lọc theo chain.** `listDistributionRuns({ limit: runLimit })` không có tham số chain (`distribution-approval.service.ts:805`, `distribution-trigger.service.ts:790`), nên bảng trộn lượt của mọi chain. Vòng rỗng (khoá `idle#...`) không mang chain.
- **L-21.** **Bảng lịch chạy che mất lý do của lượt thành công.**
   - Cột "Kết quả" hiện mã thô RUNNING/SUCCESS/FAILED, không dịch (`distribution-approval.tsx:338`).
   - Cột "Lỗi" chỉ có nội dung khi FAILED (`closeRun`, `distribution-trigger.service.ts:429-439`), nên các lượt SUCCESS mà không chia gì để trống: AWAITING_APPROVAL, VAULT_PENDING, BELOW_MIN_NEW_BALANCE.
   - Lượt AWAITING_APPROVAL gắn với một kỳ vẫn hiện "vòng rỗng", vì khoá là `idle#` (`:682`).
- **L-22.** **Kết quả PARTIAL và VAULT_PENDING hiện như lỗi.** Mọi outcome khác DISTRIBUTED đều được hiện với `role="alert"` màu đỏ (`distribution-approval.tsx:384`), kể cả hai trường hợp bình thường này.
- **L-23.** **"Tiếp tục chia" chuyển tiền mà không qua hộp xác nhận** (`:496`). Hộp xác nhận chỉ dùng cho duyệt và duyệt lại.
- **L-24.** **Giao dịch viên chỉ xem:** không có card "Duyệt chia", không có nút trong card Kỳ hoạt động. Nhưng:
   - Ghi chú vẫn bảo người xem làm việc họ không làm được, ví dụ "Tiếp tục để phục hồi.", "Duyệt lại số thực tế để chia." (`describeActive`, `:541`, `:555`).
   - Câu "nút duyệt bị khoá" vẫn hiện với Giao dịch viên (`distribution-approval.tsx:449`).
   - Màn không có câu nói rõ vai này chỉ xem; chỉ nhãn menu nói điều đó.
- **L-86.** **Cổng trang là `reconcile:read`, không có `distribution:read`** (`page.tsx:8`).
- **L-87.** **Chain không hỗ trợ:** Kiểm soát viên vẫn thấy card "Duyệt chia" với nút "Duyệt chia 0 VNDB" bị khoá (`:468-482`; khối này nằm ngoài nhánh `supported`).
- **L-25.** **nextAction NONE có thể làm kẹt chain.** Nếu một kỳ còn ở OPEN/DISTRIBUTING mà hết hồ sơ phải chi (ví dụ lượt trước dừng trước bước ghi COMPLETED), kỳ vẫn giữ chỗ hoạt động và chặn duyệt kỳ mới, nhưng màn không có nút nào (`distribution-approval.service.ts:576-578`).
- **L-25.** **MANUAL_REVIEW** (vault CONFLICT không khớp số): màn không có đường xử lý; phải xử lý tay ngoài app.
- **L-88.** **"Còn phải chi / lỗi" hiện 0 / 0 trước khi vault DONE**, vì hồ sơ chỉ được lập sau khi chốt vault, trong khi nextAction vẫn là CONTINUE.
- **L-89.** **"Người duyệt" là mã tài khoản thô**, không phải tên hay vai (`:298`). `approvedAt` của lần duyệt đầu là thời điểm giữ chỗ, không phải lúc so số xong.


#### 3.5.3. `/config` Giá và phát hành

Menu Giao dịch viên và Kiểm soát viên: "Giá và phát hành" (H), đặt sau "Vault thanh toán SPV" (FE-07).

**Thông tin chung**
- **Vai:** cổng trang `assertCan('ops:read')` (`app/(ops)/config/page.tsx`), cả hai vai vận hành xem. Khối "Đổi giá" chỉ hiện khi `canEdit` = `treasury:manage` VÀ cờ cấu hình của vai (`lib/rbac/config-role.ts`), tức chỉ Giao dịch viên. Kiểm soát viên giám sát qua lịch sử và sổ kiểm toán, không tự đặt.
- **Chain:** mọi chain; giá trên hợp đồng chỉ có ở chain có OrderSettlement (hardhat-local, evm).
- **Trạng thái:** **Dùng được**.
- **Action khi mở:** đúng 1 action, `getPriceConfigOverviewAction({chain})` > `getPriceConfigOverview` (`lib/bank/config.service.ts:481`). Kiểm quyền bằng `assertCan`, nên mở màn **không** ghi sổ kiểm toán. Bốn khối có kết quả riêng; lời đọc chuỗi chạy song song. Đo lại ở FE-07: 1 action cho cả hai vai.
- **Action khi tương tác:** `setIssuePriceAction` khi xác nhận đổi giá; xong thì tải lại bằng chính action mở màn.

**Bố cục** (FE-UX-02b): tiêu đề và ô chọn token cùng hàng; từ 1100 px hai cột: trái là thẻ "Giá phát hành" (ô vàng "Giá áp dụng cho lệnh mới" đầu thẻ) và thẻ "Đổi giá", phải là thẻ "Tình trạng phát hành" (ô xanh đậm "Tổng cung trên chuỗi" đầu thẻ); thẻ "Lịch sử đổi giá" trải hết chiều ngang. Mỗi tiêu đề thẻ có biểu tượng; cảnh báo lệch giá, vượt trần là hộp vàng; kết quả đổi giá là hộp xanh lá, vàng hoặc đỏ.

**Khối "Giá phát hành"** (`getIssuePrice`, `lib/bank/config.service.ts:118`)

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu |
|---|---|---|
| Giá áp dụng cho lệnh mới (trên hợp đồng) | Giá lệnh mới sẽ được chốt | Chain có OrderSettlement: `quotePurchase(1n)` (`OrderSettlement.price`); chain khác: giá đã cấu hình. Quy tắc chọn nguồn chung với màn khách hàng (`settlesAtOnChainPrice`, `lib/bank/issue-price.ts:29`) |
| Giá đã cấu hình | Giá trong database | SystemConfig `wpt.issue_price_vnd.<chain>`, trống thì mặc định trong mã |
| Đặt gần nhất | Vai và thời điểm | `SystemConfig.updatedBy`, `updatedAt`; chưa có dòng thì "Chưa ai đặt, đang dùng giá mặc định của dự án" |
| Ngưỡng cảnh báo đổi giá | Hệ số | SystemConfig `wpt.price_change_threshold`, mặc định 2 |
| Cảnh báo vàng "Giá trên hợp đồng khác giá đã cấu hình" | Hai nơi lệch, ví dụ lần đổi giá chưa có xác nhận rồi chuỗi xác nhận sau | Hướng dẫn: Giao dịch viên đặt lại đúng giá mong muốn để hai nơi khớp |

**Khối "Đổi giá"** (chỉ Giao dịch viên): ô "Giá mới (VNDB cho 1 WPT)", ô "Lý do" (bắt buộc, 5 tới 200 ký tự), nút chính "Đổi giá". Còn lệnh đang xử lý thì nút khoá kèm số lệnh theo trạng thái.
1. Hộp xác nhận: "Đổi giá phát hành từ X sang Y VNDB. Áp dụng ngay cho mọi lệnh mới."
2. Máy chủ báo vượt ngưỡng (`fieldErrors.confirmLargeChange`) thì hộp thứ hai nêu mức lệch, nút "Vẫn đổi giá" khoá tới khi đánh dấu "Tôi đã kiểm số chữ số", rồi gửi lại với `confirmLargeChange: true`.

**Các bước khi đổi giá** (`setIssuePrice`, `lib/bank/config.service.ts:163`):
1. Kiểm dữ liệu: giá nguyên dương, lý do 5 tới 200 ký tự (`VALIDATION`).
2. Quyền: `treasury:manage` rồi cờ cấu hình của vai; bị chặn thì AuditLog DENIED.
3. Đếm lệnh Đã đặt, Đang kiểm tra, Đang quyết toán trên chain (`countInFlightOrders`, `:351`). Còn lệnh thì trả `REQUEST_STATE` kèm số lệnh theo trạng thái, hướng dẫn xử lý ở `/transactions`; AuditLog FAILURE; không gửi giao dịch.
4. Kiểm ngưỡng so với giá đã cấu hình.
5. Gửi `OrderSettlement.setPrice` rồi chờ biên nhận theo chain (`settle`, `:361`; chờ ném lỗi coi như chưa có biên nhận).
   - CONFIRMED: ghi SystemConfig và `SystemConfigHistory` với lý do dạng "lý do; tx 0x...", AuditLog SUCCESS.
   - FAILED: database không đổi, AuditLog FAILURE, lỗi `LEDGER`.
   - Chưa có biên nhận: database không đổi, AuditLog FAILURE "đã gửi, chưa có xác nhận", lỗi `LEDGER`: "Giao dịch đổi giá đã gửi nhưng chưa có xác nhận. Nếu chuỗi xác nhận sau, màn sẽ hiện cảnh báo lệch giá; khi đó đặt lại cùng giá để ghi nhận."
   - Ghi database lỗi sau CONFIRMED: gửi lại giá cũ xuống chuỗi và chờ biên nhận của giao dịch hoàn nguyên; báo rõ nếu hoàn nguyên chưa xác nhận.

**Khối "Tình trạng phát hành"** (`readIssuanceOverview`, `:455`; không qua `getIssuanceStatus` vì hàm đó ghi sổ mỗi lần đọc)

| Tên trên màn | Nguồn dữ liệu |
|---|---|
| Trần phát hành (bảng dự án) | `Project.totalSupply` của dự án đầu tiên trên chain |
| Tổng cung trên chuỗi | `tokenInfo().totalSupply` |
| Còn được phát hành | Trần trừ tổng cung, không âm (`remainingIssuanceCap`) |
| Mốc phát hành lần đầu | `Project.issuedAt` |
| Ví thanh toán SPV | `spvWallet()` trên chuỗi, rút gọn, có nút "Sao chép" |
| Cảnh báo vàng tổng cung vượt trần | `supply > cap`: cần đối soát trước khi phát hành thêm |

**Khối "Lịch sử đổi giá"**: 20 dòng mới nhất của `SystemConfigHistory` khoá `wpt.issue_price_vnd.<chain>`: Thời điểm, Vai, Giá cũ, Giá mới (căn phải), Lý do, Mã giao dịch (tách từ đuôi lý do bằng `splitHistoryReason`, `:440`; có trình duyệt khối thì là liên kết). Rỗng: "Chưa có lần đổi giá nào. Giá đang dùng là giá mặc định của dự án."

**Lệch** (tra mã ở Phụ lục C)

- Không có lệch mới. Kẽ hở đã biết: lệnh đặt đúng lúc giữa bước đếm lệnh đang xử lý và lúc chuỗi xác nhận giá mới sẽ bị hợp đồng từ chối (`PriceMismatch`) và về Thất bại thật; không mất tiền (ghi trong `docs/CHECKPOINT_FE07.md`).

### 3.6. Màn chỗ trống và màn tra cứu

#### 3.6.1. `/kyc` Nhà đầu tư và KYC

**Thông tin chung**
- **Vai:** Giao dịch viên và Kiểm soát viên. Không có trong menu.
- **Trạng thái:** **Chỗ trống**, ghi "Phase 4", không có mã task (`components/pages/kyc.tsx:18`). Sau tiêu đề có ghi chú "(đang hiển thị dữ liệu mẫu)" (FIX-05).
- **Nghiệp vụ:** KYC/whitelist.
- **Action:** không có.
- **Bố cục (FE-UX-06a):** tiêu đề và ghi chú dữ liệu mẫu bên trái, nút "Làm mới" (khoá) và chú thích "Chưa hỗ trợ trong PoC" bên phải. Bốn ô số liệu một hàng từ 1100 px (hai cột từ 640 px): Tổng nhà đầu tư ô xanh đậm, Chờ duyệt KYC ô vàng, hai ô còn lại ô thường. Một thẻ gồm ô tìm có biểu tượng kính lúp, hai nhóm nút lọc dạng viên nang (nút đang chọn màu chủ đạo), bảng chỉ có hàng tiêu đề, khối trống có biểu tượng, dòng "Hiển thị…" và hai nút phân trang khoá. Nút lọc dùng chung ở `components/ops/filter-button.tsx`.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Tổng nhà đầu tư / Đã whitelist / Chờ duyệt KYC / Đang đóng băng | Thẻ số liệu | hằng "0" | Không có dữ liệu |
| Tìm theo tên, CCCD hoặc địa chỉ ví... | Ô tìm kiếm | chỉ trạng thái máy khách | Không lọc gì |
| Cấp KYC (Tất cả, Level 1, Level 2, VIP); Trạng thái (Tất cả, Hoạt động, Chờ duyệt, Đóng băng) | Nút lọc | trạng thái máy khách | Không lọc gì |
| Cột: Nhà đầu tư, CCCD, Cấp KYC, Khẩu vị RR, Địa chỉ ví, WPT nắm giữ, Trạng thái, Đăng ký | Tiêu đề bảng rỗng | | Câu hướng dẫn trỏ sang /mint |
| Làm mới; Trang trước / Trang sau | | không có xử lý; cả ba nút khoá; nút Làm mới có chú thích "Chưa hỗ trợ trong PoC" (FE-UX-06a) | |


#### 3.6.2. `/assets` Dự án điện gió

**Thông tin chung**
- **Vai:** Giao dịch viên và Kiểm soát viên. Không có trong menu.
- **Trạng thái:** **Chỗ trống**, dữ liệu mẫu `MOCK_PROJECTS`. Sau tiêu đề có ghi chú "(đang hiển thị dữ liệu mẫu)" (FIX-05).
- **Nghiệp vụ:** Danh mục dự án.
- **Action:** không có.
- **Bố cục (FE-UX-06a):** tiêu đề và ghi chú dữ liệu mẫu bên trái; bên phải nút "Làm mới", nút "Thêm dự án" (cả hai khoá, menu không mở) và chú thích "Chưa hỗ trợ trong PoC". Bốn ô số liệu có biểu tượng, một hàng từ 1100 px (hai cột từ 640 px): WPT đã phát hành ô xanh đậm, Sản lượng luỹ kế ô xanh lá, hai ô còn lại ô thường; đơn vị MW, MWh chữ nhỏ sau số. Một thẻ gồm hai nhóm nút lọc dạng viên nang và "{n} kết quả", bảng 8 cột (cuộn ngang trên màn hẹp), khối trống có biểu tượng khi lọc không ra dự án, dòng "Hiển thị…". Gợi ý vùng trong menu và dòng hệ số công suất dùng dấu phẩy, dấu hai chấm thay chấm giữa và gạch dài.

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Làm mới; Thêm dự án (3 loại vùng) | | không có xử lý; hai nút khoá, chú thích "Chưa hỗ trợ trong PoC" (FE-UX-06a) | |
| Dự án điện gió, Tổng công suất đặt, WPT đã phát hành, Sản lượng luỹ kế | Thẻ số liệu | mock | |
| Vùng (Tất cả; Trên bờ Cao nguyên; Trên bờ Ven biển; Gần bờ); Trạng thái (Đang phát điện, Chạy thử nghiệm thu, Bảo trì) | Nút lọc | lọc trên mock | |
| Cột: Mã & Tên dự án, Vùng, Công suất, WPT phát hành, Sản lượng luỹ kế, Trạng thái, Vận hành từ, TX Hash | | mock; TX Hash dựng liên kết explorer theo chain đang chọn | Mã tx là giả |


#### 3.6.3. `/audit` Sổ kiểm toán

**Thông tin chung**
- **Vai:** Giao dịch viên và Kiểm soát viên (`ops:read` cộng `audit:read`). Không có trong menu.
- **Trạng thái:** **Dùng được**. Chỉ đọc, 100 dòng mới nhất, không lọc, không phân trang.
- **Nghiệp vụ:** Kiểm toán.
- **Action khi mở:** gọi thẳng `listAuditLog(100)` từ Server Component (`app/(ops)/audit/page.tsx:15`, `lib/bank/audit.service.ts`).
- **Bố cục (FE-UX-06b):** tiêu đề; một thẻ "Bản ghi gần nhất" có biểu tượng tiêu đề: bảng 6 cột (cuộn ngang trên màn hẹp), rỗng là khối trống có biểu tượng, lỗi đọc sổ là hộp thông báo đỏ. Bảng nằm ở `components/audit/audit-table.tsx` (tách để kiểm bằng dữ liệu giả; không đổi logic).

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Thời điểm | | `AuditLog.createdAt` | |
| Vai trò | | `actorRole` | |
| Hành động | ví dụ `order:draft`, `order:approve`, `token:mint`, `token:burn`, `demo:mint-payment`, `order:intervene`, `investor:whitelist` | `action` | |
| Đối tượng | Luôn cắt còn 10 ký tự rồi thêm dấu "…"; trống là "–" (U+2013) | `target` | |
| Kết quả (badge) | ALLOWED, SUCCESS: nhãn xanh lá; DENIED, FAILURE: nhãn đỏ (FE-UX-06b) | `outcome` | |
| Chi tiết | Cắt một dòng; rê chuột thấy đủ câu (FE-UX-06b); trống là "–" | `detail` | |


**Lệch** (tra mã ở Phụ lục C)

- **L-26.** Câu khi trống còn ghi "Thử phát hành token ở trang /mint" (`audit/page.tsx:40`, khối trống), đã lỗi thời từ FE-22.
- **L-90.** Không hiện cột chain.
- **L-01.** Sổ bị lấp bởi các dòng ALLOWED của phép đọc (xem /draft, /mint), nên 100 dòng mới nhất dễ không còn thao tác thật.


#### 3.6.4. `/reconciliation` Đối soát doanh thu điện

**Thông tin chung**
- **Vai:** Giao dịch viên và Kiểm soát viên. Không có trong menu.
- **Trạng thái:** **Chỗ trống**, ghi "Phase 3", không có mã task. Sau tiêu đề có ghi chú "(đang hiển thị dữ liệu mẫu)" (FIX-05).
- **Nghiệp vụ:** Đối soát.
- **Action:** không có.
- **Bố cục (FE-UX-06a):** tiêu đề và ghi chú dữ liệu mẫu bên trái, nút "Làm mới dữ liệu" (khoá) và chú thích "Chưa hỗ trợ trong PoC" bên phải. Ba thẻ nguồn một hàng từ 640 px, biểu tượng trong vòng tròn. Ba ô số liệu một hàng từ 640 px: Kỳ đã đối soát khớp ô xanh đậm, Sản lượng đã đối soát ô thường (đơn vị MWh chữ nhỏ), Kỳ lệch chờ xử lý ô vàng khi có kỳ lệch, không thì ô thường. Một thẻ gồm nhóm nút lọc Dự án dạng viên nang, bảng chỉ có hàng tiêu đề, khối trống có biểu tượng, dòng "Hiển thị…".

| Tên trên màn | Ý nghĩa | Nguồn dữ liệu | Dùng ở đâu / để làm gì |
|---|---|---|---|
| Làm mới dữ liệu | | không có xử lý; nút khoá, chú thích "Chưa hỗ trợ trong PoC" (FE-UX-06a) | |
| SCADA nhà máy / Hoá đơn EVN / On-chain | Thẻ mô tả 3 nguồn số liệu | hằng | |
| Kỳ đã đối soát khớp (6) / Sản lượng đã đối soát / Kỳ lệch chờ xử lý (0) | Thẻ số liệu | `MOCK_WIND_STATS` | |
| Dự án (Tất cả và các dự án mẫu) | Nút lọc | mock | Không lọc gì |
| Cột: Kỳ, Dự án, SCADA (MWh), EVN (MWh), On-chain (MWh), Lệch, Kết quả | Bảng luôn rỗng | `periods = []` | |


**Lệch** (tra mã ở Phụ lục C)

- **L-27.** Thẻ "Kỳ đã đối soát khớp" báo 6 kỳ trong khi bảng báo 0 kỳ (`components/pages/reconciliation.tsx:45,81-104`).


---

### 3.7. Trang giới thiệu `/gioi-thieu` (FE-UX-07a)

Trang công khai giới thiệu dự án theo bản chốt UI/UX (`docs/prototypes/20261101_ui_ux_ban_chot/index.html`). Ai cũng mở được, không cần chọn vai, không có thanh bên và không có màn chặn vai (nhóm route `app/(public)`, ngoại lệ duy nhất của quy tắc "mọi trang nằm trong một khu vực có cổng"). Mở trang không gọi server action nào: số liệu đọc lúc dựng ở máy chủ từ hằng. Mã: `components/landing/`.

**Lối vào:** liên kết "Giới thiệu dự án" ở đáy thanh bên Nhà đầu tư (mục 3.0). Ba vai còn lại mở bằng đường dẫn.

**Bố cục** (từ trên xuống): thanh trên; màn đầu nền xanh ngọc đậm có cảnh tua-bin, tiêu đề "Nền tảng Token hoá dự án điện gió, đầu tư bền vững, lợi tức dài hạn", câu dẫn, khung video, hai nút; sáu ô số liệu chồng lên đáy màn đầu; "Gió hoá dòng tiền trong năm chặng" (Gió, Điện, Doanh thu, Quỹ chia, Lợi tức); "Ba dự án điện gió"; "Một nền tảng, bốn vai"; "Minh bạch và kiểm soát như ngân hàng"; khối kết "Sẵn sàng xem thử hệ thống?"; chân trang. Màn từ 1100 px sáu ô số liệu một hàng; hẹp hơn 760 px mọi lưới một cột (ô số liệu hai cột), năm chặng xếp dọc ảnh bên trái chữ bên phải.

| Trường | Hiển thị | Nguồn |
|---|---|---|
| Dự án điện gió | Số dự án; phụ "Gần bờ và ven biển"; kèm "unverified" | Số phần tử `MOCK_PROJECTS` (`lib/mock-data.ts`) |
| Công suất đặt | MW, một chữ số thập phân; phụ "{tổng tua-bin} tua-bin"; kèm "unverified" | `MOCK_WIND_STATS.totalCapacityMw`; tổng `turbines` của `MOCK_PROJECTS` |
| Sản lượng luỹ kế | MWh; phụ "Nguồn EnergyOracle"; kèm "unverified" | `MOCK_WIND_STATS.cumulativeGenerationMwh` |
| WPT đã phát hành | Số token; phụ "Token quyền hưởng"; kèm "unverified" | `MOCK_WIND_STATS.wptIssued` |
| Lợi tức đã chia | Tỷ, một chữ số thập phân; phụ "VND, {số kỳ} kỳ"; kèm "unverified". Hiện 5,8 tỷ, 6 kỳ, khớp `/assets` (bản chốt vẽ tay 86,4 tỷ) | `MOCK_WIND_STATS.profitDistributedVndBn`, `distributionPeriods` |
| Lợi tức mục tiêu | %/năm; phụ "Theo điều khoản phát hành"; kèm "unverified" (dừng chuột: "Hằng mặc định, chưa đọc cấu hình đang hiệu lực") | `WPT_ANNUAL_YIELD_PERCENT` (`lib/config/issue-terms.ts`), không đọc `SystemConfig` |
| Thẻ dự án (3 thẻ) | Nhãn góc "ON-CHAIN, {mã token}" hoặc "DỮ LIỆU MẪU, {mã token}"; tên; vùng và trạng thái; Công suất đặt, Tua-bin, Hệ số công suất. Hai dự án chưa lên chuỗi kèm "unverified". Thẻ không bấm được | `MOCK_PROJECTS`, `REGION_LABELS`, `PROJECT_STATUS_LABELS` |

**Nút vào hệ thống:** mỗi nút là một form gọi `setChannel` (`app/actions/session.ts`): đặt cookie khu vực và vai rồi chuyển tới trang đầu của khu vực.

| Nút | Vào khu vực | Trang đích |
|---|---|---|
| "Vào hệ thống" (thanh trên), "Vào Bảng điều khiển" (khối kết), "Vào khu vận hành" (thẻ Giao dịch viên) | Giao dịch viên | `/` |
| "Tôi là nhà đầu tư" (màn đầu), "Vào khu nhà đầu tư" (thẻ Nhà đầu tư, khối kết) | Nhà đầu tư | `/portfolio` |
| "Vào khu người bán" (thẻ Người bán) | Người bán | `/seller` |
| "Vào khu kiểm soát" (thẻ Kiểm soát viên) | Kiểm soát viên | `/` |

"Khám phá dự án" chỉ cuộn tới khối "Ba dự án điện gió". Bấm chỗ nào trong thẻ vai cũng như bấm nút của thẻ.

**Thanh trên:** viên nang nổi, cùng mép khung nội dung (rộng tối đa 1200 px, cách mép màn 24 px mỗi bên). Trái là logo BIDV (bấm về đầu trang); giữa (từ 760 px) bốn liên kết "Dự án", "Cách hoạt động", "Dành cho bạn", "Minh bạch" cuộn tới khối tương ứng; phải là nút Sáng Tối và nút "Vào hệ thống" (dưới 760 px chỉ còn biểu tượng). Cuộn xuống quá 160 px thì thanh trượt lên và ẩn; cuộn lên từ 6 px trở lên (tính từ điểm đổi chiều cuộn gần nhất, nên cuộn chậm vẫn có tác dụng) thì hiện lại; dưới 160 px luôn hiện. Tab vào thanh đang ẩn thì thanh hiện.

**Nút về đầu trang:** nút tròn 40 px có mũi tên lên, góc trên bên phải ngay dưới thanh trên. Chỉ hiện khi đã cuộn quá 80% chiều cao cửa sổ; lúc ẩn không bấm được và không nhận Tab. Lúc nghỉ mờ, nhìn xuyên thấy chữ bên dưới; rê chuột hoặc Tab vào thì rõ. Màn từ 1304 px nút nằm trong lề phải, không che nội dung; màn hẹp hơn nút đè lên mép nội dung. Bấm thì trang cuộn mượt ngược lên đầu trong khoảng nửa giây tới một giây, cuộn tay hoặc bấm chuột giữa chừng thì dừng (FE-UX-08; giảm chuyển động thì nhảy ngay), và tiêu điểm về logo.

**Video:** video tạm, mã ở một hằng duy nhất `LANDING_VIDEO_ID` (`components/landing/landing-data.ts`), sẽ thay bằng video chính thức. Bình thường video tự phát, tắt tiếng, lặp lại, nhúng qua `youtube-nocookie.com`; chú thích dưới khung "Video tạm để thử giao diện, sẽ thay bằng video chính thức. Đang tắt tiếng, bấm biểu tượng loa để nghe.". Khi bật giảm chuyển động: khung là ảnh nền có nút phát, trang không tải gì từ YouTube cho tới khi bấm nút. Liên kết "Không xem được? Mở trên YouTube" mở tab mới.

**Chuyển động** (chỉ bằng CSS): cánh tua-bin quay, đường gió chạy, quầng sáng sau khung video, vòng sóng quanh nút phát, chấm chạy dọc đường ray năm chặng, gợi ý cuộn ở đáy màn đầu, cảnh trời trôi chậm khi cuộn (trình duyệt hỗ trợ). Bật giảm chuyển động thì dừng hết. Hiệu ứng số lăn, hiện dần khi cuộn làm ở FE-UX-08.

**Ảnh 3D** ở các chặng, thẻ vai, thẻ minh bạch là ảnh tạm (Microsoft Fluent UI Emoji, MIT, `public/landing/3d/LICENSE.txt`), sẽ thay bằng bộ ảnh chính thức.

## Phụ lục A. Trạng thái và nhãn

Cột `status` trong database là `String`, không phải enum Postgres. Chốt chặn giá trị nằm trong mã (`assertStatus`), nên thêm trạng thái mới phải sửa hằng số ở tệp nguồn ghi dưới đây.

### A.1. Lệnh mua bán (`PurchaseOrder.status`, `lib/store/order.store.port.ts:36`)

| Mã | Nghĩa | Kết thúc | Ghi chú |
|---|---|---|---|
| PLACED | Đã đặt, chưa kiểm | Không | Sang CHECKING hoặc EXPIRED. Giao dịch viên chưa can thiệp được (L-14) |
| CHECKING | Đang kiểm số dư VNDB, uỷ quyền, tồn WPT của vault; chưa gửi giao dịch | Không | Sang EXECUTING hoặc REJECTED. Can thiệp được: gửi tiếp |
| EXECUTING | Đã chiếm quyền gửi giao dịch, có thể đã tốn phí | Không | Sang COMPLETED, FAILED, hoặc về CHECKING khi phục hồi. Có mã giao dịch: chỉ đối soát. Mất mã: máy chủ có đường phục hồi, giao diện chưa có nút (L-14) |
| COMPLETED | Đã chuyển VNDB và WPT trong cùng một giao dịch | Có | |
| REJECTED | Bị từ chối trước khi gửi chuỗi | Có | |
| FAILED | Chuỗi từ chối giao dịch | Có | |
| EXPIRED | Hết hạn khi còn ở PLACED | Có | |

Không có trạng thái "đã trả tiền chưa nhận token": hai chiều chuyển nằm trong một giao dịch (`ILedgerPort.executePurchase`). Chiều lệnh `side`: BUY, SELL, chung bảng và chung bảy trạng thái.

Năm bước hiển thị (`lib/bank/settlement-steps.ts:47`): Tạo lệnh, Kiểm tra, Đối chiếu số dư, Quyết toán, Hoàn tất. Mốc giờ: CHECKING ghi `checkingAt`, EXECUTING ghi `reconciledAt`, COMPLETED ghi `completedAt`; `settlingAt` ghi khi gắn mã giao dịch.

### A.2. Yêu cầu phát hành, huỷ (`TokenRequest.status`, `lib/store/token-request.store.port.ts:44`)

| Mã | Nghĩa | Chuyển tiếp |
|---|---|---|
| PENDING | Giao dịch viên đã lập, chờ duyệt | sang EXECUTING (chấp nhận) hoặc REJECTED |
| EXECUTING | Kiểm soát viên đã chấp nhận, đang gửi chuỗi; hoặc đã gửi mà chưa có biên nhận (HF-05), chờ bấm Đối soát | sang COMPLETED hoặc FAILED, chỉ theo biên nhận thật |
| COMPLETED | Chuỗi đã thực hiện (biên nhận CONFIRMED) | Kết thúc |
| REJECTED | Kiểm soát viên từ chối | Kết thúc |
| FAILED | Chuỗi từ chối | Kết thúc |

### A.3. Lệnh rút của Người bán (`WithdrawRequest.status`, `lib/store/vault.store.port.ts:64`)

| Mã | Nghĩa | Kết thúc |
|---|---|---|
| SENDING | Đã tạo bản ghi, đang gửi; không chắc đã gửi thì giữ nguyên chờ đối soát, không gửi lại | Không |
| SENT | Đã gửi, chờ biên nhận | Không (màn đang hiện màu đỏ như lỗi) |
| COMPLETED | Có biên nhận thành công, có sự kiện `Withdrawn` | Có |
| FAILED | Chuỗi từ chối | Có |
| NEEDS_REVIEW | Đối soát không kết luận được, Kiểm soát viên chốt tay ở `/vault` | Không |
| PAYOUT_SENDING, PAYOUT_SENT | "Đang đặt ví nhận": lệnh đang gửi hoặc chờ biên nhận giao dịch đặt ví nhận (FIX-01) | Không |
| PAYOUT_SET | "Đã đặt ví nhận, chờ gửi rút": Người bán bấm "Gửi lệnh rút" hoặc "Huỷ" | Không |
| PAYOUT_REVIEW | "Cần xem xét (đặt ví nhận)": chưa rút tiền; Kiểm soát viên chỉ đánh dấu thất bại được | Không |

Khoá vận hành vault (`VaultOperationLock.kind`): CONFIG (một lần lưu cấu hình), WITHDRAW (một lệnh rút đang dở). Mỗi chain một khoá.

Chế độ khoá của vault: UNSET (khoá toàn bộ), FIXED (khoá một số cố định), PERCENT (khoá theo tỷ lệ, phần vạn). Chi tiết cách tính ở mục 1.7.

### A.3b. Lệnh rút VNDB của Nhà đầu tư (`PaymentWithdrawRequest.status`, `lib/store/payment-withdraw.store.port.ts`, FE-23)

| Mã | Nhãn | Nghĩa | Kết thúc |
|---|---|---|---|
| CREATED | Chờ gửi | Máy chủ đã kiểm và tạo lệnh, chưa trả giao dịch | Không |
| SENDING | Chờ ký trong ví | Đã trả giao dịch cho ví (đúng một lần) | Không (quá 30 phút không thấy giao dịch thì Hết hạn) |
| SUBMITTED | Đã gửi, chờ xác nhận | Trình duyệt đã báo mã | Không |
| COMPLETED | Hoàn tất | Có bằng chứng trên chuỗi, mã lưu ở `completedTxHash` | Có |
| FAILED | Thất bại | Giao dịch thất bại hoặc không khớp, quét theo nhãn không thấy | Có (quét lại 24 giờ) |
| CANCELLED | Đã huỷ | Nhà đầu tư huỷ, hoặc trình duyệt báo từ chối ký | Có (quét lại 24 giờ nếu đã từng gửi) |
| EXPIRED | Hết hạn | Quá 30 phút từ lúc gửi tới ví, không thấy giao dịch | Có (quét lại 24 giờ) |

### A.4. Chia lợi nhuận (`lib/store/distribution.store.port.ts`)

**Kỳ chia** (`DistributionPeriod.status`, dòng 36):

| Mã | Nghĩa | Kỳ hoạt động |
|---|---|---|
| OPENING | Đang mở kỳ trên chuỗi | Có |
| OPEN | Đã mở, chờ duyệt hoặc chờ chốt vault | Có |
| DISTRIBUTING | Đang gửi lô chia | Có |
| COMPLETED | Đã chia hết | Không |
| EXPIRED | Hết hạn nhận trên chuỗi | Không |
| CLOSED | Đã đóng trên chuỗi | Không |

Mỗi chain tối đa một kỳ hoạt động (cột `activeChain`). Kỳ không có trạng thái FAILED: lỗi nằm ở từng hồ sơ trả.

**Kết luận duyệt** (`approvalStatus`): APPROVED; AMOUNT_CHANGED (số trên chuỗi khác số đã duyệt, phải duyệt lại).

**Chốt kỳ vault** (`vaultCloseStatus`, dòng 95): rỗng, sang PENDING (giữ chỗ mã kỳ), sang SENT, sang DONE (sự kiện `PeriodClosed` khớp số). PENDING hoặc SENT có thể sang CONFLICT (mã kỳ đã bị chốt bằng số khác). Từ HF-04: CONFLICT sang DONE chỉ khi đối soát lại bằng biên nhận thấy đúng số.

**Hồ sơ trả từng ví** (`DistributionPayout.status`): PENDING, SENT, PAID, FAILED, EXPIRED.

**Kết cục một lượt chia** (`lib/bank/distribution-trigger.service.ts:119` và `:447`):

| Mã | Nghĩa | Màn đang hiện |
|---|---|---|
| NO_NEW_FUNDS | Không có phần chưa phân bổ, không có kỳ dở | |
| BELOW_MIN_NEW_BALANCE | Có tiền mới nhưng dưới ngưỡng `distribution.min_new_balance` | Lịch chạy để trống cột lỗi (L-21) |
| ALREADY_RUNNING | Lượt khác đang giữ đúng kỳ và vòng này | |
| AWAITING_APPROVAL | Cần Kiểm soát viên duyệt hoặc duyệt lại | Lịch chạy ghi "vòng rỗng" (L-21) |
| VAULT_PENDING | Chốt kỳ vault chưa xong, lượt sau đối soát | Màu đỏ như lỗi (L-22) |
| VAULT_CONFLICT | Kỳ vault CONFLICT, khoá chia, xử lý tay | |
| DISTRIBUTED | Đã chia, kỳ hoàn tất | |
| PARTIAL | Đã chia một phần, lượt sau chia tiếp | Màu đỏ như lỗi (L-22) |
| PERIOD_ENDED | Kỳ đã hết hạn hoặc đóng trên chuỗi | |
| AMOUNT_CHANGED | (chỉ khi duyệt) Số trên chuỗi khác số duyệt | |

**Việc tiếp theo của kỳ hoạt động** (`nextAction`, `distribution-approval.service.ts:113`): REAPPROVE, CONTINUE, MANUAL_REVIEW, NONE. NONE và MANUAL_REVIEW chưa có đường xử lý trên màn (L-25).

**Lượt chạy keeper** (`KeeperRun.status`): RUNNING, SUCCESS, FAILED.

### A.5. Khác

| Nhóm | Giá trị | Nguồn |
|---|---|---|
| Dự án (`Project.status`) | DRAFT, ISSUED, CLOSED | `lib/store/project.store.port.ts:28` |
| Giao dịch chuỗi (`TxStatus`) | PENDING, CONFIRMED, FAILED | `packages/shared/src/types.ts:17` |
| Kết cục sổ kiểm toán (`AuditOutcome`) | ALLOWED, DENIED (kiểm quyền); SUCCESS, FAILURE (kết quả thao tác) | `app/prisma/schema.prisma` |
| Tài khoản (`AccountStatus`) | ACTIVE, LOCKED. Chưa được kiểm khi đặt lệnh (L-06) | `lib/bank/account-profile.service.ts:13` |
| Định danh (`IdentityStatus`) | APPROVED, PENDING, REJECTED. Dữ liệu mẫu viết cứng | như trên, dòng 14 |
| AML (`AmlStatus`) | CLEARED, REVIEW, FLAGGED. Dữ liệu mẫu viết cứng | như trên, dòng 16 |

---

## Phụ lục B. Tham số cấu hình (SystemConfig)

Khoá khai ở `CONFIG_KEYS` (`lib/config/issue-terms.ts:95`). Bảng chưa có dòng thì dùng giá trị mặc định trong mã. Giá phát hành sửa ở màn `/config` (FE-07, mục 3.5.3); các tham số còn lại chưa có màn (nợ kỹ thuật "màn tham số hệ thống"), người vận hành sửa bằng script hoặc SQL.

| Khoá | Ý nghĩa | Mặc định | Màn hiển thị hoặc dùng |
|---|---|---|---|
| `wpt.issue_price_vnd.<chain>` | Giá phát hành 1 WPT ĐÃ CẤU HÌNH theo từng chain; đổi ở `/config`, có lịch sử `SystemConfigHistory` (lý do kèm mã giao dịch) | 100.000 VNDB (`token-parameters.json`) | `/config`, kiểm ngưỡng đổi giá; màn khách hàng chỉ dùng trên chain không có OrderSettlement (chain có OrderSettlement hiện `OrderSettlement.price`, FE-07) |
| `wpt.price_change_threshold` | Ngưỡng cảnh báo đổi giá, hệ số (số lần lệch so với giá đã cấu hình) | 2 | `/config`: vượt ngưỡng thì hộp xác nhận thứ hai |
| `wpt.remaining_lifetime_years` | Tuổi thọ còn lại của dự án, năm | 15 | `/tokens/[symbol]`, `/trade` |
| `wpt.annual_yield_percent` | Lợi tức dự kiến mỗi năm, phần trăm | 5,8 | `/tokens/[symbol]`, `/trade` |
| `wpt.trading_fee_percent` | Phí giao dịch, phần trăm | 0 | Chỉ hiển thị, không trừ khi đặt lệnh |
| `order.permit_ttl_seconds` | Thời hạn chữ ký permit khi đặt lệnh trên EVM | 1.800 giây | `/trade` |
| `order.permit_min_remaining_seconds` | Thời gian còn lại tối thiểu của chữ ký khi đặt và trước khi gửi | 120 giây | `/trade`, tiến trình quyết toán |
| `distribution.batch_size` | Số ví mỗi lô chia | 50 (tối đa 500) | Tiến trình chia |
| `distribution.max_batches_per_run` | Số lô tối đa mỗi lượt | 5 (tối đa 100) | Tiến trình chia |
| `distribution.min_new_balance` | Mức tiền mới tối thiểu để coi là có tiền chia | 1.000 VNDB | `/distribution` (Quỹ chia) |
| `distribution.stuck_after_runs` | Số vòng tối đa trước khi coi kỳ là treo | 3 | Tiến trình chia |
| `distribution.dust_wallet` | Ví nhận phần dư làm tròn | không | Tiến trình chia |
| `distribution.last_settled_balance` | Số dư ví lợi nhuận đã xử lý xong, mốc để nhận ra tiền mới | không | Tiến trình chia tự ghi |
| `vault.default_percent_bps` | Tỷ lệ PERCENT điền sẵn khi vault UNSET, phần vạn | 2.000 (20%) | `/vault` |
| `custody.fireblocks.enabled` | Công tắc Lưu ký Fireblocks cho Mint, Burn của lập duyệt (IN-04); có lịch sử `SystemConfigHistory` | tắt (chưa có dòng) | Công tắc ở đáy menu Giao dịch viên, Kiểm soát viên (mục 3.0). Cấu hình Fireblocks (khoá API, khoá riêng, vault, bảng `FIREBLOCKS_CHAIN_ASSETS`, `FIREBLOCKS_HASH_WAIT_MS`) ở biến môi trường, không ở bảng này |
| `demo.payment_mint_max_vnd` | Số VNDB tối đa một lần nạp PoC | 1.000.000.000 | `/demo-payment`. Bật tắt bằng biến môi trường `ENABLE_DEMO_PAYMENT_MINT`, không bằng khoá này |

Ba khoá `seller.withdraw_limit_mode`, `seller.withdraw_limit_value`, `seller.withdraw_fee_vnd` của FE-21 đã bị gỡ ở BE-13 (QĐ-H). Dòng cũ trong database để yên, không mã nào đọc.

---

## Phụ lục C. Danh sách lệch cần đưa vào task

Mức: **Cao** (có thể làm sai số tiền, sai trạng thái, hoặc kẹt nghiệp vụ), **Vừa** (người dùng hiểu sai, phải xử lý tay), **Thấp** (chữ, nhãn, hiển thị). Cột "Đề xuất" là task nên nhận lệch; mã task mới là đề xuất, chờ Sếp chốt.

### C.1. Lệch chính

| Mã | Màn | Nội dung | Mức | Đề xuất |
|---|---|---|---|---|
| L-01 | Nhiều màn | Phép đọc dùng `authorize()` nên ghi `AuditLog` mỗi lần: `/portfolio` 3 dòng mỗi lần mở, `/orders` 1 dòng mỗi phím gõ, `/trade` 1 dòng mỗi 3 giây, `/draft`, `/approvals`, `/mint`, `/vault`. Sổ bị lấp, nên `/orders/[id]` (quét 500 dòng) và `/audit` (100 dòng) mất nhật ký thật | Cao | PERF-01 hoặc task riêng: đổi phép đọc sang `assertCan()` |
| L-03 | `/portfolio` | Trên mock vẫn đòi ví trình duyệt, trong khi `/trade`, `/orders`, `/tokens/[symbol]` dùng ví hồ sơ | Vừa | FE-04 |
| L-04 | `/trade` | Ô chọn Token không có tác dụng; máy chủ luôn lấy dự án đầu tiên | Vừa | Khi có dự án thứ hai trên cùng chain |
| L-05 | `/trade` | Huy hiệu "Trạng thái giao dịch" bỏ qua `Project.status`; dự án CLOSED vẫn hiện "Đang mở" trong khi điều kiện 4 trượt | Vừa | SC-04 |
| L-06 | `/trade`, `/account` | Đặt lệnh không kiểm `AccountStatus` (ACTIVE, LOCKED) và hạn mức ngày; `dailyTransactionLimitVnd` chỉ hiển thị | Vừa | AU-01 |
| L-08 | `/seller`, `/seller/withdraw` | Chú thích chế độ PERCENT in cả "thu ròng" lẫn "phần khoá kỳ gần nhất" mà không nói số nào đang áp; trước kỳ đầu khoá theo thu ròng, sau đó theo lợi nhuận đã chia kỳ trước | Vừa | FE-28 (đề xuất) |
| L-09 | `/seller` | Nhãn "Hạn mức còn rút được" là chữ của mô hình FE-21 đã gỡ; giá trị thật là `withdrawable()` của vault | Thấp | FE-28 (đề xuất) |
| L-11 | `/draft` | Ngày hiệu lực chỉ được lưu; duyệt là thực hiện ngay, không so ngày | Vừa | Chờ Sếp chốt: bỏ trường hay ràng buộc |
| L-14 | `/transactions` | Lệnh EXECUTING mất mã giao dịch chỉ hiện "Cần đối soát tay" dù máy chủ có `recoverExecutingWithoutTx`; lệnh PLACED không can thiệp được | Vừa | Task mới (cùng nhóm BE-17) |
| L-15 | `/approvals/[id]` | Không có hộp xác nhận trước "Chấp nhận" (gửi chuỗi ngay); yêu cầu EXECUTING kẹt không có nút xử lý (từ IN-04 gồm cả yêu cầu qua Fireblocks chưa rõ, không khớp) | Vừa | Task mới: xử lý yêu cầu phát hành kẹt (đóng tay có lý do) |
| L-16 | `/vault` | Mở màn gọi 3 action nối tiếp, ghi 3 dòng sổ | Vừa | PERF-01 |
| L-17 | `/vault` | `closePeriod` áp tỷ lệ chờ mà không phát `PercentRateSet`, nên "Lịch sử cấu hình" thiếu dòng cho lần áp này | Thấp | Ghi nhận; sửa hợp đồng khi có đợt nâng cấp |
| L-18 | `/vault`, `/seller/withdraw` | Giao dịch viên bấm được "Đối soát lệnh rút"; sổ ghi `vault:reconcile` dưới vai TELLER và `vault:read` dưới vai SELLER dù hai vai không có quyền đó | Vừa | Task phân quyền (đề xuất gộp vào PERF-01 khi sửa L-01) |
| L-19 | `/distribution` | "Dự kiến" tính trên phần chưa phân bổ, không phải kỳ đang chạy; đã có kỳ lấy hết tiền thì mọi dòng hiện 0 | Vừa | FE-09 |
| L-21 | `/distribution` | Lịch chạy không lọc theo chain, kết quả là mã thô, lượt SUCCESS không chia gì để trống lý do, lượt AWAITING_APPROVAL ghi "vòng rỗng" | Vừa | FE-09 |
| L-22 | `/distribution` | PARTIAL và VAULT_PENDING là kết cục bình thường nhưng hiện màu đỏ như lỗi | Thấp | FE-09 |
| L-23 | `/distribution` | "Tiếp tục chia" chuyển tiền không qua hộp xác nhận | Vừa | FE-09 |
| L-24 | `/distribution` | Giao dịch viên (chỉ xem) vẫn đọc ghi chú bảo "Tiếp tục để phục hồi", "Duyệt lại số thực tế"; không có câu nói rõ vai chỉ xem | Thấp | FE-09 |
| L-25 | `/distribution` | `nextAction` NONE có thể giữ chỗ kỳ hoạt động mãi và chặn kỳ mới; MANUAL_REVIEW (vault CONFLICT khác số) không có đường xử lý trên màn | Cao | Task mới: xử lý kỳ kẹt |
| L-26 | `/`, `/audit` | Nút "Phát hành WPT" ở Bảng điều khiển dẫn tới `/mint`; câu trống ở `/audit` vẫn bảo thử phát hành ở `/mint`. Từ FE-22 phát hành chính thức là `/draft` | Thấp | FE-28 (đề xuất) |
| L-27 | `/reconciliation` | Thẻ báo 6 kỳ khớp trong khi bảng 0 kỳ | Thấp | Khi làm màn đối soát thật |
| L-28 | `/demo-payment` | Chú thích cờ `ENABLE_DEMO_PAYMENT_MINT` ghi "mặc định tắt" ở `permissions.ts:437`, thực tế mặc định bật | Thấp | FE-28 (đề xuất) |
| L-92 | Lịch sử sự kiện EVM | Indexer giữ sự kiện đã đủ 12 block xác nhận; reorg sâu hơn mốc này có thể để lại sự kiện của nhánh bị bỏ trong cache | Cao | Dựng lại Indexer theo `DEPLOYMENT.md`; chỉ thực hiện khi Sếp quyết |
| L-93 | `/vault`, `/distribution`, `/seller/withdraw` | Lần mở đầu sau khi triển khai hoặc dựng lại có thể chậm trong lúc Indexer bắt kịp; kết quả vẫn đủ vì phần chưa lưu được đọc trực tiếp | Vừa | Làm nóng bằng cách mở `/vault` ba lần; về sau bổ sung đồng bộ theo lịch |

### C.2. Lệch nhỏ theo từng màn

Gom vào một đợt dọn giao diện (đề xuất mã FE-28) trừ khi ghi khác ở Phần 3.

| Mã | Màn | Nội dung |
|---|---|---|
| L-30 | `/portfolio` | Huy hiệu ghi "đã KYC" nhưng thực chất đọc danh sách được phép on-chain, không đọc hồ sơ định danh (`components/investor/asset-holdings.tsx:59`). |
| L-31 | `/portfolio` | Cột "Nghiệp vụ" và "Trạng thái" hiện mã tiếng Anh thô (`components/investor/transaction-table.tsx:39` và `:51`). |
| L-32 | `/portfolio` | Câu trạng thái rỗng "sau khi ngân hàng phát hành WPT về ví này" (`components/investor/transaction-history-box.tsx:94`) bỏ sót trường hợp ví có giao dịch mua hoặc bán. |
| L-33 | `/portfolio` | Liên kết ghi "Ví của tôi" trong khi menu gọi là "Kết nối ví" (`components/investor/asset-summary.tsx:97`). |
| L-34 | `/trade` | Định danh, AML và hạng rủi ro lấy từ hồ sơ mẫu viết cứng (`lib/bank/account-profile.service.ts:55-114`), không lấy từ DB. |
| L-35 | `/trade` | "Phí giao dịch" chỉ để hiển thị; không có phép trừ phí nào trong `placeOrder`. |
| L-36 | `/trade` | Chiều bán dùng cùng đơn giá `quotePurchase` với chiều mua. |
| L-37 | `/trade` | Trần khi bán chỉ xét số WPT đang giữ; thanh khoản VNDB của vault chỉ lộ ra ở điều kiện "Rủi ro". |
| L-38 | `/orders` | Gõ dở một mã lệnh (chưa đủ UUID) làm server trả "Dữ liệu không hợp lệ.", và câu này thay chỗ bảng (`components/pages/investor-orders.tsx:134` và `:164-165`). |
| L-39 | `/orders` | Mỗi lần chỉ tải tối đa 200 lệnh (`components/trading/gates.ts:130`), không có phân trang. |
| L-40 | `/orders/[id]` | Nhật ký chỉ quét 500 dòng `AuditLog` mới nhất (`lib/bank/trade.service.ts:424-425`, có ghi chú `ponytail`). |
| L-41 | `/orders/[id]` | Các lần đặt lệnh bị từ chối trước khi tạo bản ghi không có mã lệnh trong `detail` (`lib/bank/purchase.service.ts:238-245`), nên không xuất hiện ở đây. |
| L-42 | `/orders/[id]` | Nhật ký hiện mã thô `action`, `actorRole` và `outcome` (ví dụ `order:auto-execute`, `INVESTOR`, `SUCCESS`) (`components/trading/order-detail-content.tsx:96-98`). |
| L-43 | `/orders/[id]` | Bước quyết toán tự động ghi `actorRole` là INVESTOR, dù tx do ví ngân hàng ký. |
| L-44 | `/orders/[id]` | "Mã giao dịch" không có liên kết sang trình khám phá khối và không ghi "mô phỏng" như màn /trade. |
| L-45 | `/tokens/[symbol]` | Thẻ "Thông tin token" mang nhãn on-chain (`components/pages/investor-token-detail.tsx:198`), nhưng Tuổi thọ, Lợi tức, Phí (`:206-212`) đọc từ SystemConfig, không đọc từ chuỗi. |
| L-46 | `/tokens/[symbol]` | Trang tra dự án trong `MOCK_PROJECTS` viết cứng (`app/(investor)/tokens/[symbol]/page.tsx:22`), không tra bảng `Project` mà /trade dùng. |
| L-47 | `/tokens/[symbol]` | Khi dự án đã lên chuỗi nhưng `getPortfolioAction` lỗi hoặc chưa trả về, thẻ thông tin token hiện dòng mẫu "WPT dự kiến phát hành" (`:214-233`) mà không báo là đang tải hay đã lỗi. |
| L-50 | `/seller` | Bảng Tồn kho lặp một dòng cho mỗi `Project`, nhưng mọi dòng đọc chung một `tokenInfo()` và `balanceOf` của chain. |
| L-51 | `/seller` | Định nghĩa "Chưa phân phối" ghi "ví thanh toán của Người bán", thực chất là số dư WPT của vault SPV. |
| L-52 | `/seller` | `payoutWallet` và `withdrawalsPaused` có trong dữ liệu trả về nhưng màn này không hiển thị. |
| L-53 | `/seller/transactions` | Cột "Bước hiện tại" hiện mục đích rút cho lệnh rút (`seller-transactions.tsx:172,192`), không phải một bước. |
| L-54 | `/seller/transactions` | `STEP_LABELS` mô tả luồng mua ("4. Đã giao token") nhưng áp cả cho lệnh Bán (`seller-transactions.tsx:41-49`). |
| L-55 | `/seller/transactions` | Placeholder chỉ nói "Mã lệnh hoặc ví nhà đầu tư" (`seller-transactions.tsx:132`), trong khi server còn tìm theo ví nhận và txHash của lệnh rút. |
| L-56 | `/seller/transactions` | Sổ vượt 500 dòng thì `total` và phân trang thiếu dòng cũ (`seller.service.ts:35-36`). |
| L-57 | `/seller/transactions` | Lệnh rút có `txHash` nhưng bảng này không hiện cột mã giao dịch. |
| L-58 | `/seller/withdraw` | Lệnh về SENT (đã gửi, chờ biên nhận) vẫn hiện bằng giọng lỗi màu đỏ (`seller-withdraw.tsx:144-149`). |
| L-59 | `/seller/withdraw` | Đối soát chỉ quét 20 lệnh SENDING/SENT (`withdraw.service.ts:412`). |
| L-60 | `/seller/withdraw` | Màn tính "Số tiền nhận được" trên chuỗi chưa trim (`seller-withdraw.tsx:98`), còn server trim. |
| L-61 | `/seller/withdraw` | Số dư và "Phần được rút" là ảnh chụp lúc mở màn; giới hạn thật đọc lại trên chuỗi khi gửi, nên màn có thể nhận số mà máy chủ từ chối. |
| L-62 | `/wallet` | Breadcrumb là "Nhà đầu tư > Ví của tôi" (`app/(wallet)/wallet/page.tsx:16`), nhưng Người bán cũng vào được trang này. |
| L-63 | `/wallet` | Mọi câu chữ đều nói về nhà đầu tư, ví dụ "Ví ở trang này chỉ dùng cho thao tác của nhà đầu tư" (`wallet-connect.tsx:254`). |
| L-64 | `/wallet` | Kết nối ví ở `/wallet` không ghi vào hồ sơ; ví do Giao dịch viên gắn ở `/wallet-binding`. |
| L-65 | `/wallet` | Câu "Số WPT đang giữ xem ở trang Tổng quan" sai với Người bán: Tổng quan của Người bán hiện số của vault (`wallet-status-card.tsx:95`). |
| L-69 | `/` | Tiêu đề, breadcrumb "Tổng quan" khác mục menu "Bảng điều khiển" (UIUX-02 QĐ-10 chủ ý giữ; thiết kế lại sau FIX-04). |
| L-71 | `/draft` | Vault không hiện trên màn: khi chưa có ví SPV, người lập phải nhập tay ví đích, địa chỉ vault mà R6 bắt buộc chỉ lộ ra trong câu lỗi (`draft.tsx:419-438`). |
| L-72 | `/draft` | Nhãn "Mã hoặc ký hiệu token" gây hiểu nhầm: hệ thống chỉ tra theo `tokenSymbol`. |
| L-73 | `/draft` | "Mã người bán" là hằng NB001, không đọc từ dữ liệu dự án (`S:729-732`). |
| L-74 | `/approvals` | Thẻ số liệu chỉ đếm theo chain đang chọn. |
| L-75 | `/transactions` | Nguồn cung chỉ tính cho dự án đầu tiên của chain (`ops-transactions.service.ts:117`). |
| L-76 | `/transactions/[id]` | Không có nút can thiệp ở màn chi tiết; can thiệp chỉ làm được ở danh sách. |
| L-77 | `/demo-payment` | Lịch sử nạp có thể thiếu: lần nạp cũ hơn 200 giao dịch không hiện (`lib/bank/demo-payment.service.ts:178-180`). |
| L-78 | `/mint` | Cột Thời điểm chỉ hiện giờ, không có ngày (`components/mint/txn-history-table.tsx:29`). |
| L-79 | `/mint` | Đây là nơi duy nhất làm KYC/whitelist; trang `/kyc` là chỗ trống. |
| L-80 | `/vault` | Tên quyền đúng là `vault:configure`, không có `vault:config`; tài liệu nào ghi `vault:config` là ghi sai (`permissions.ts:212`). |
| L-81 | `/vault` | Giao dịch viên thấy toàn bộ form cấu hình nhưng bị khoá, nút lưu ẩn (`vault-status.tsx:119`, `:175`). |
| L-83 | `/vault` | "Khoá cố định" vẫn hiện số cũ khi đang ở chế độ PERCENT, dễ hiểu nhầm là đang áp (`:428`). |
| L-84 | `/vault` | Card "Lệnh rút cần xem xét" không tải lại khi lưu cấu hình (`vault-status.tsx:539-544`). |
| L-85 | `/distribution` | "Phần dư làm tròn" gồm cả phần của ví ngoài danh sách: mẫu số là tổng cung, danh sách lấy từ database (`distribution.service.ts:331`). |
| L-86 | `/distribution` | Cổng trang là `reconcile:read`, không có `distribution:read` (`page.tsx:8`). |
| L-87 | `/distribution` | Chain không hỗ trợ: Kiểm soát viên vẫn thấy card "Duyệt chia" với nút "Duyệt chia 0 VNDB" bị khoá. |
| L-88 | `/distribution` | "Còn phải chi / lỗi" hiện 0 / 0 trước khi vault DONE, vì hồ sơ chỉ được lập sau khi chốt vault, trong khi nextAction vẫn là CONTINUE. |
| L-89 | `/distribution` | "Người duyệt" là mã tài khoản thô, không phải tên hay vai (`:298`). |
| L-90 | `/audit` | Không hiện cột chain. |

---

## Lịch sử cập nhật

| Ngày | Commit | Người | Nội dung |
|---|---|---|---|
| 21/10/2026 | `24f3b7c` | Giám sát (Claude) | Bản đầu: Phần 1 tới Phần 3, Phụ lục A, B, C. Dựng từ đọc mã và kết quả OP-05 trên Sepolia |
| 22/10/2026 | `8359009` | Dev (Claude) | HF-05: tệp vào repo. Sửa L-13 (giao dịch phát hành, huỷ chưa có biên nhận giữ Đang thực hiện; nút Đối soát ở `/approvals/[id]`), L-20 (`/distribution` hiện số đã duyệt `approvedAmount`), L-91 (lệnh mua bán chưa có biên nhận, tra chuỗi chưa thấy `OrderSettled`: giữ Đang quyết toán, không ghi Thất bại; áp cả gửi lần đầu và đối soát ở `/transactions`). Sửa mục 3.4.4, 3.5.2, Phần 2, Phụ lục A.2, C |
| 23/10/2026 | `61cdbae` | Dev (Claude) | FE-07: màn `/config` "Giá và phát hành" (mục 3.5.3 mới); đổi giá chờ xác nhận chuỗi, chặn khi còn lệnh đang xử lý, lý do bắt buộc. Sửa L-02 (một nguồn giá cho màn khách hàng: `/portfolio`, `/trade`, `/seller`, `/seller/withdraw`, `/tokens/[symbol]`). Sửa Phần 1 mục 1.4, 1.6; Phần 2; Phần 3 mục 3.1, 3.2, 3.5.3; Phụ lục B, C |
| 24/10/2026 | `feat/in-01-indexer` | Codex | IN-01: thêm Indexer làm nguồn lịch sử vault và danh sách ví WPT; ghi giới hạn reorg sâu và thời gian bắt kịp lần đầu ở L-92, L-93 |
| 26/10/2026 | `ea9fe5f` | Dev (Claude) | UIUX-01: ô số có dấu chấm hàng nghìn (`/draft`, `/mint`, `/vault`, `/seller/withdraw`); thẻ Lịch sử phê duyệt, cột Chain, câu từ chối có vai ở bảng yêu cầu; cấu hình vault theo một chế độ và câu hiệu lực; khối Trạng thái hiện tại của `/vault` còn 11 trường, có Ngày cấu hình có hiệu lực; "Ví thanh toán" ở `/account` theo chain; nhãn "Địa chỉ vault" ở `/seller`; nhãn bản thử ở menu, `/demo-payment`, `/recall` và tài liệu này thống nhất là "PoC". Sửa phần ví mẫu của L-10, bỏ L-82 (trường "Kỳ gần nhất" không còn trên màn). Sửa Phần 1 mục 1.5, 1.7, 1.9; Phần 2; Phần 3 mục 3.2.1, 3.2.3, 3.3.2, 3.4.2, 3.4.3, 3.4.7, 3.5.1; Phụ lục B, C |
| 27/10/2026 | `9d87e22` | Dev (Claude) | FIX-01: định danh ví do ngân hàng làm ở màn mới `/wallet-binding` (mục 3.4.9, nhóm menu thu gọn "Nghiệp vụ ẩn" cùng "Nạp VNDB"); bảng `WalletBinding` thay `ProfileWallet`; dữ liệu tài khoản và lệnh của khách hàng chỉ phục vụ ví đã gắn, ví khác báo "Ví chưa được định danh"; `/account` bỏ khối tự nhập ví, ô "Ví thanh toán" có nhãn định danh; Người bán chọn ví nhận ở `/seller/withdraw` (thêm bước đặt ví nhận, trạng thái PAYOUT_*); `/vault` bỏ ô ví nhận. Sửa L-10, L-66, L-67, L-68; cập nhật L-64, L-79. Sửa Phần 1 mục 1.3, 1.7; Phần 2; Phần 3 quy ước chung, mục 3.1.2, 3.2.3, 3.3.1, 3.3.2, 3.4.7, 3.4.8, 3.4.9 (mới), 3.5.1; Phụ lục C |
| 28/10/2026 | `017ec56` | Dev (Claude) | FE-23: màn `/withdraw` Rút VNDB dùng được (mục 3.1.6 viết lại): Nhà đầu tư chuyển VNDB từ ví đã định danh sang ví nhận đã whitelist, ví trình duyệt ký và trả gas, máy chủ kiểm bằng chứng trên chuỗi theo nhãn lệnh; quyền `payment:withdraw`; bảng `PaymentWithdrawRequest`. Bỏ L-48, L-49 (trang chờ đã thay). Sửa Phần 1 mục 1.9; Phần 2; Phần 3 mục 3.1.6; Phụ lục A (A.3b mới), C |
| 29/10/2026 | `90995a1` | Dev (Claude) | FIX-02: Nhà đầu tư mặc định chỉ mua (cờ `ENABLE_INVESTOR_SELL`, máy chủ chặn lệnh bán mới, `/trade` không hiện nút Bán); bỏ điều kiện "Không có yêu cầu Mint khác đang chờ", lập được nhiều yêu cầu Mint cùng token; khối cảnh báo vàng ở `/approvals/[id]` khoá nút Chấp nhận khi số liệu token không đủ; Burn "Toàn bộ nguồn cung" tự điền tổng cung, ô chỉ đọc, máy chủ kiểm "Số lượng bằng tổng cung". Bỏ L-12 (điều kiện gây kẹt đã gỡ); L-15 đổi đề xuất. Sửa Phần 1 mục 1.4, 1.6; Phần 2; Phần 3 mục 3.1.2, 3.4.2, 3.4.4; Phụ lục C |
| 29/10/2026 | `d2cf384` | Dev (Claude) | IN-04: ký Mint, Burn của lập duyệt qua Fireblocks (Vault Account) khi công tắc "Lưu ký Fireblocks" bật cho chain trong bảng `FIREBLOCKS_CHAIN_ASSETS`; công tắc ở đáy menu Giao dịch viên, Kiểm soát viên (quyền `custody:toggle`, `SystemConfig` khoá `custody.fireblocks.enabled`); dòng "Thực hiện qua" và đối soát qua Fireblocks ở `/approvals/[id]`; màn chặn vai có nút "Về trang của vai hiện tại". Không dùng TAP; chỉ Mint, Burn. Cập nhật L-15. Sửa Phần 1 mục 1.1, 1.4; Phần 2; Phần 3 mục 3.0 (mới, trỏ runbook `docs/RUNBOOK_FIREBLOCKS.md`), 3.4.4; Phụ lục B, C |
| 02/11/2026 | `a69369f` | Dev (Claude) | UIUX-02: ô chọn token có gõ lọc ở đầu 10 màn nghiệp vụ (chỉ hiển thị; dòng TCC "(chưa hỗ trợ)" khoá), `/trade` dùng chung ô này thay ô Token cũ; bỏ dòng mô tả dưới tiêu đề ở mọi màn, câu mô tả chuyển thành gợi ý khi dừng chuột trên menu (5 màn ngoài menu: trên tiêu đề); tiêu đề màn `/` đổi thành "Tổng quan", menu giữ "Bảng điều khiển". Cập nhật L-69. Sửa Phần 1 mục 1.1; Phần 3 mục 3.0, 3.2.1, 3.4.1, 3.5.1, 3.5.2; Phụ lục C |
| 02/11/2026 | `8a69922` | Dev (Claude) | FIX-03: chuỗi hiển thị do `lib/` dựng (câu lỗi, câu từ chối, dòng sổ kiểm toán mới) không còn gạch dài, chấm giữa, mũi tên; câu giá và chia lợi nhuận có số dấu chấm hàng nghìn, đơn vị VNDB; ô trống hiện gạch ngắn; số mẫu "Lợi tức đã chia" ở `/` là 5,8 tỷ. Không đổi hành vi. Sửa Phần 3 quy ước chung |
| 02/11/2026 | `9a05b09` | Dev (Claude) | FIX-04: `/portfolio` hiện số dư VNDB (đọc `paymentBalanceOf` cùng lô) và tên dự án thật từ bảng dự án; hai hộp dùng chung một lời gọi `getTokenSummaryAction`; `/seller` hiện lệnh bán trong ngày; số liệu chưa có nguồn thật ở `/portfolio`, `/tokens/[symbol]`, `/account` kèm ghi chú "unverified" thay nhãn "dữ liệu mẫu". Bỏ L-07, L-29. Sửa Phần 2; Phần 3 quy ước chung, mục 3.1.1, 3.1.5, 3.2.1, 3.3.2; Phụ lục C |
| 02/11/2026 | `07b5255` | Dev (Claude) | FIX-05: màn Tổng quan (`/`) dùng số thật theo chain qua một action chỉ đọc `getOpsOverviewAction` (dự án đã phát hành, tổng cung, nhà đầu tư đã định danh, lợi tức đã chia, biểu đồ lợi tức theo kỳ); sản lượng và TCC là mẫu kèm "unverified"; bỏ ô nhà đầu tư whitelisted, phân bổ WPT theo dự án, thẻ dự án mẫu. `/assets`, `/kyc`, `/reconciliation` ghi "(đang hiển thị dữ liệu mẫu)" sau tiêu đề. Bỏ L-70. Sửa Phần 2; Phần 3 quy ước chung, mục 3.4.1, 3.6.1, 3.6.2, 3.6.4; Phụ lục C |
| 03/11/2026 | `f5937b0` | Dev (Claude) | FE-UX-01a: nền giao diện theo bản chốt UI/UX: token màu Sáng, Tối (xanh ngọc, vàng), font Roboto và Roboto Condensed (sửa lỗi hiện font có chân), mặc định Sáng; thay `font-mono` ở 160 dòng (mã kỹ thuật dùng Roboto Condensed, số dùng chữ số đều cột); bo góc thẻ, hộp thoại, nút, menu thả xuống, tiêu đề bảng. Không đổi bố cục, câu chữ hay dữ liệu của màn. Sửa Phần 3 quy ước chung |
| 03/11/2026 | `77651b0` | Dev (Claude) | FE-UX-01b: khung giao diện theo bản chốt: thanh bên thẻ nổi 270 px, thu gọn 88 px nhớ trong trình duyệt, logo mới, ô Vai trò ở đầu và ô Chain ở đáy thanh bên; thanh đầu chỉ còn tên màn, nút Kết nối ví vàng, nút Sáng Tối (bỏ dòng breadcrumb); dưới 1100 px thanh bên là ngăn kéo mở bằng nút menu; công tắc Lưu ký theo màu chính. Màu thương hiệu mới ở `lib/brand.ts`. Không đổi menu, quyền, dữ liệu. Sửa Phần 3 quy ước chung, mục 3.0 |
| 04/11/2026 | `79ac7d2` | Dev (Claude) | FE-UX-01c: chuyển động nhẹ chỉ bằng CSS: nền trôi ba quầng sáng, nội dung hiện dần khi vào màn, đường sáng mép dưới thanh đầu, vòng sáng số việc chờ khác 0, hiệu ứng rê chuột ở biểu tượng menu, nút Sáng Tối, nút chính; tắt hết khi hệ điều hành bật giảm chuyển động. Không đổi dữ liệu, thao tác. Sửa Phần 3 mục 3.0 |
| 04/11/2026 | nhánh `feat/fe-ux-02a-van-hanh` | Dev (Claude) | FE-UX-02a: thành phần màn dùng chung (ô số liệu bốn sắc, nhãn trạng thái tô màu theo nhóm, hộp thông báo, khung rỗng, đang tải, lỗi, ô nhập, thẻ chặn) và vẽ lại 5 màn Vận hành `/`, `/transactions`, `/transactions/[id]` (dùng chung `/orders/[id]`), `/demo-payment`, `/wallet-binding`. Không đổi chữ (trừ dấu chấm giữa, gạch dài ở hai chỗ), dữ liệu, thao tác. Sửa Phần 3 mục 3.0, 3.4.1, 3.4.5, 3.4.6, 3.4.7, 3.4.9, số dòng ở L-14, L-26, L-42, L-69 |
| 04/11/2026 | nhánh `feat/fe-ux-02b-van-hanh` | Dev (Claude) | FE-UX-02b: vẽ lại `/draft`, `/config`, `/recall` bằng thành phần dùng chung của FE-UX-02a (ô số liệu, hộp thông báo, khung rỗng, nhãn trạng thái tô màu, bước thu hồi dạng chấm tròn); nhãn trạng thái yêu cầu token tô màu cả ở `/approvals`. Không đổi chữ (trừ gạch dài ở câu gợi ví thanh toán và ô trống), dữ liệu, thao tác. Sửa Phần 3 mục 3.0 (ô chọn token, đoạn Thu hồi token), 3.4.2, 3.5.3, số dòng ở L-71 |
| 04/11/2026 | nhánh `feat/fe-ux-03a-kiem-soat` | Dev (Claude) | FE-UX-03a: vẽ lại `/approvals`, `/approvals/[id]` bằng thành phần dùng chung (ô số liệu, hộp thông báo, khung rỗng và đang tải, nhật ký dạng dòng thời gian); tách khối hành động sang `approval-actions.tsx`; xoá `maker-checker/stat-card.tsx`. Không đổi chữ (trừ gạch dài ở gợi ý lý do từ chối và ô thiếu, dấu chấm giữa ở nhật ký), dữ liệu, thao tác, điều kiện khoá. Sửa Phần 3 mục 3.4.3, 3.4.4 |
| 06/11/2026 | nhánh `feat/fe-ux-07a-gioi-thieu` | Dev (Claude) | FE-UX-07a: trang giới thiệu công khai `/gioi-thieu` (mục 3.7 mới): không cần vai, không thanh bên, mở trang không gọi action; số liệu là hằng mẫu kèm "unverified"; nút vào bốn khu vực qua `setChannel`; thanh trên ẩn khi cuộn xuống, hiện khi cuộn lên; nút về đầu trang; video tạm không tải khi giảm chuyển động. Liên kết "Giới thiệu dự án" ở đáy thanh bên Nhà đầu tư. Sửa Phần 2 mục 2.1, 2.2; Phần 3 mục 3.0, 3.7 (mới) |
| 07/11/2026 | nhánh `feat/fe-ux-07b-thanh-dau` | Dev (Claude) | FE-UX-07b: thanh đầu theo bản chốt: trong suốt ở đầu trang, cuộn qua tiêu đề thì nền xanh tối, tên màn chữ trắng, đường sáng mép dưới hiện dần; cao 44 px, cùng mép nội dung; nút ví và nút Sáng Tối 30 px; logo nhỏ dưới 1100 px. Nhãn chain `hardhat-local` hiển thị "Private Chain" (chỉ đổi chữ). Sửa Phần 3 mục 3.0 |
| 08/11/2026 | nhánh `feat/fe-ux-08-chuyen-dong` | Dev (Claude) | FE-UX-08: nội dung dưới mép màn hiện dần khi cuộn; sáu ô số liệu trang giới thiệu có số lăn; tiêu đề màn mờ dần khi cuộn; chuyển trang mờ nội dung cũ; nút về đầu trang cuộn mượt ngược lên, cuộn tay để dừng; gợi ý cuộn của trang giới thiệu dời lên trên hàng ô số liệu. Tôn trọng cài đặt giảm chuyển động. Sửa Phần 2 mục 2.2 (dòng `/gioi-thieu`); Phần 3 mục 3.0, 3.7 |
