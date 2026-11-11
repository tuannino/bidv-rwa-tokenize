# FE-UX-09 — Banner đầu trang

| | |
|---|---|
| Nhánh | `fe-ux-09-banner-header`, từ `origin/dev` tại `fc492a3` |
| Spec | `.kiro/specs/fe-ux-09-banner-header/requirements.md` |
| Tiến độ | Owner duyệt ảnh/video và yêu cầu push, tạo PR ngày 11/11/2026 |

## 0. Tóm tắt nghiệm thu

| # | Điều kiện | Trạng thái | Bằng chứng |
|---|---|---|---|
| 1 | Banner chung, tiêu đề ở dưới, không tràn, mép ảnh hoà nền | ✅ | mục 1, 3.1 |
| 2 | Nút ví/theme/menu và cuộn thanh đầu | ✅ | mục 3.1 |
| 3 | Kéo có giới hạn, trả về, reduced motion | ✅ | mục 3.1 |
| 4 | Ảnh/video review, chỉ push sau Owner duyệt | ✅ | mục 2, 3.1 |

Kết luận: 4 ✅ · 0 🔶 · 0 ❌.

Việc cần Owner quyết: không có trước khi mở PR; Owner quyết định merge.

## 1. Thay đổi
Ảnh Owner cung cấp chuyển WebP và phủ toàn chiều rộng, giữ tỷ lệ. Mép trên cách 12px; mờ viền 8px, gradient 75–100% chỉ trên ảnh. Tiêu đề dưới banner. Credit “PoC by AIIC, KDV&TT, SPBL, PC, QLRRHD&TT”, left 60%, bottom 5px, #CC9900, đậm nghiêng; không bị gradient làm mờ.

Wheel/kéo chuột trong vùng banner tại đỉnh cho phép kéo tối đa 100px; thả trả về trong 1000ms. Bỏ qua control/vùng cuộn lồng nhau, giữ native touch scrolling; reduced motion tắt hiệu ứng. Không thêm dependency, không đổi backend.

## 2. Owner duyệt
Owner đã xem ảnh và video cuộn lên đầu/kéo nhả, sau đó chỉ định “duyệt,push và tạo PR đi”. Bản đã duyệt dùng dữ liệu mock local. Ảnh/video tại thư mục local `fe-ux-09` trong vùng visualizations của chat: `banner-final-light.png`, `banner-final-scroll.webm`.

## 3. Kiểm chứng

### 3.1. Đầu ra thật
Xem các mục trong `CHECKPOINT_FE_UX_09_DETAIL.md`: build cuối, e2e banner cuối, kiểm hồi quy shell/thanh đầu/chuyển động và bộ kiểm mặc định trước khi nộp PR.

### 3.2. Giới hạn
Kiểm ở Chromium local/mock, chưa deploy production. Mobile giữ native touch scrolling; kéo đàn hồi riêng áp cho wheel/chuột. Lint có cảnh báo có sẵn ở `test/helpers/fake-fireblocks.ts`.
