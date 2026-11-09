# FE-UX-07c: Làm mịn trang giới thiệu (ảnh dự án, ảnh vai, footer)

| | |
|---|---|
| Nhánh | `feat/fe-ux-07c-lam-min-gioi-thieu` từ **`dev`** mới nhất (giao diện mới đã lên `dev` @ `c17ec1c` ngày 08/11; `release/ui-v2` không nhận thêm PR) |
| PR | Một PR, **base `dev`** (Sếp chốt 09/11: merge thẳng `dev`). Không tự merge. Merge vào `dev` là Workers Builds dựng lại production |
| Loại | Frontend, làm nhanh. Mã chỉ sửa `app/src/components/landing/landing-page.tsx` (Sếp chốt). Thêm 7 tệp ảnh (mục 3). Sửa đúng một khối kiểm của test có sẵn `app/test/fe-ux-07a.test.ts` vì số ảnh 3D đổi từ 13 thành 9 (QĐ-2) |
| Mức kiểm thử | **A thu hẹp** (mục 5): unit, build, e2e của trang giới thiệu. Không chạy bộ đầy đủ, không Hardhat |
| Nguồn | Sếp yêu cầu 09/11, bốn ý: (1) thay 3 ảnh vào ba dự án ở mục "Ba dự án điện gió"; (2) thay 4 ảnh còn lại vào bốn vai ở mục "Một nền tảng, bốn vai"; (3) bỏ dòng "Hình minh hoạ và video là tạm, sẽ thay bằng tài liệu chính thức."; (4) thêm footer như ảnh mẫu (logo BIDV và chữ). Ảnh gốc Sếp gửi (`images.zip`); Supervisor đã chuyển sang WebP, gửi kèm spec ở `app/public/landing/photos/` |

## 1. Mục tiêu

Trang `/gioi-thieu` dùng ảnh thật cho ba dự án và bốn vai thay cho cảnh tua-bin vẽ và biểu tượng 3D, bỏ câu báo ảnh tạm, có dải footer BIDV ở cuối trang như ảnh mẫu. Không đổi chữ, số, liên kết, form, hành vi nào khác.

## 2. Quyết định (QĐ)

- **QĐ-1. Ảnh ba dự án.** Ghép theo `id` của `MOCK_PROJECTS` (không theo thứ tự), bằng một hằng trong `landing-page.tsx`:

  | `project.id` | Tệp |
  |---|---|
  | `WIND-AVN-01` (Điện gió An Viên) | `/landing/photos/dien-gio-an-vien.webp` |
  | `WIND-PQY-02` (Điện gió Phú Quý) | `/landing/photos/dien-gio-phu-quy.webp` |
  | `WIND-NTH-03` (Điện gió Ninh Thuận) | `/landing/photos/dien-gio-ninh-thuan.webp` |

  - Thay phần ảnh nền thẻ (`TurbineScene` trong khối `h-[190px]`, `landing-page.tsx:237-242`) bằng `<img>` phủ kín khối: `object-cover`, cùng chiều cao 190 px, góc bo theo thẻ (thẻ đã `overflow-hidden`). Giữ hiệu ứng trôi ngang khi cuộn (`styles.pic`, `landing.module.css`) trên lớp bọc ảnh; lớp bọc rộng hơn khối mỗi bên 24 px (`-inset-x-6`) để khi trôi ±18 px không lộ mép.
  - Giữ nhãn `ON-CHAIN, WPT` / `DỮ LIỆU MẪU, ...` (`Badge` góc trên trái), tên, vùng, ba dòng số liệu, `data-reveal="lift"` của `article`.
  - Bỏ hằng `PROJECT_PICS` và mọi lớp, prop chỉ nó dùng. `id` lạ (không có trong bảng) thì không có ảnh: giữ khối 190 px nền `tile-hl` (không lỗi, không ảnh vỡ).
- **QĐ-2. Ảnh bốn vai.** Ghép theo `role.channel` (không sửa `landing-data.ts`):

  | `channel` | Vai | Tệp |
  |---|---|---|
  | `investor` | Nhà đầu tư | `/landing/photos/nha-dau-tu.webp` |
  | `seller` | Người bán (chủ dự án) | `/landing/photos/chu-du-an.webp` |
  | `teller` | Giao dịch viên | `/landing/photos/giao-dich-vien.webp` |
  | `controller` | Kiểm soát viên | `/landing/photos/kiem-soat-vien.webp` |

  - Thay biểu tượng 3D 64 px (`Img3d name={role.image}`, `landing-page.tsx:291`) bằng ảnh bìa ở đầu thẻ: rộng đủ thẻ (tràn qua đệm `p-6` bằng `-mx-6 -mt-6`), cao 150 px, `object-cover`, bo hai góc trên theo thẻ (`rounded-t-[28px]`). Chip mã vai (`role.code`) đặt nổi trên ảnh, góc trên phải. Hiệu ứng rê chuột: ảnh phóng nhẹ (`group-hover:scale-[1.04]`, `transition-transform duration-700`), thay cho nghiêng biểu tượng.
  - Giữ `EnterChannelForm`, nút `submit` phủ thẻ (`after:absolute after:inset-0`), chữ, `data-reveal="lift"` của lưới. Ảnh không được nằm trên lớp bấm (không `z-index` cao hơn nút; kiểm ở e2e ca 4 của 07a có sẵn).
  - `Img3d` vẫn dùng cho năm chặng và bốn ô minh bạch: giữ hàm. Số ảnh 3D trên trang còn 9 (5 + 4).
- **QĐ-3. Thẻ `<img>` của ảnh mới.** `<img>` thường như `Img3d` (không `next/image`, cùng lý do `landing-page.tsx:59-62`; giữ dòng `eslint-disable-next-line @next/next/no-img-element` có lý do), có `width`, `height` đúng kích thước tệp (bảng mục 3), `alt=""` (ảnh minh hoạ, tên đã có ở `h3`), `loading="lazy"`, `decoding="async"`. Một hàm nhỏ `Photo` trong tệp dùng cho cả hai chỗ là được.
- **QĐ-4. Bỏ câu ảnh tạm.** Xoá `<span>Hình minh hoạ và video là tạm, sẽ thay bằng tài liệu chính thức.</span>` (`landing-page.tsx:365`). Giữ câu "Token hoá quyền hưởng lợi tức dự án điện gió, bản thử nghiệm (PoC)." và chữ lớn "BIDV RWA". Câu dưới video ("Video tạm để thử giao diện...", `hero-video.tsx`) KHÔNG thuộc phạm vi (Sếp chỉ nêu câu footer; tệp ngoài phạm vi).
- **QĐ-5. Dải footer như ảnh mẫu.**
  - Cấu trúc: `<footer>` bỏ khung `FRAME` ở chính nó; bên trong (a) khối cũ giữ nguyên trong một `div` có `FRAME` (chữ lớn, câu PoC), (b) dải mới **tràn hết bề ngang** ở cuối trang: nền `bg-(--lp-deep)` (gần màu mẫu, mẫu đo được khoảng `rgb(0 84 82)`, token gần nhất có sẵn; không mã màu mới), chữ `text-(--tile-hl-ink)`; bên trong một `div` `FRAME` canh giữa, `flex items-center gap-6` (dưới 760 px cho phép xuống dòng, `flex-wrap gap-3`), đệm dọc 18 px.
  - Logo: `BidvLogo variant="compact"` (dùng lại bông mai bằng `<use>`, không khai báo thêm `<symbol id="bidv-flower">`; trang đã có một bản ở thanh trên, khai báo lần hai là trùng `id`). Chỉ giữ chữ BIDV và bông mai: ẩn dòng "RWA Tokenize Platform" và phóng chữ lên cao 28 px bằng lớp trên chính thành phần: `[&>span]:hidden [&>svg]:h-7`. Chữ BIDV màu trắng trên nền xanh: thêm `[&>svg]:text-(--tile-hl-ink)` (bộ chọn con có độ ưu tiên cao hơn lớp `text-(--bidv-word)` của chính `svg`). KHÔNG dùng cách đặt biến `--bidv-word` ở phần tử bọc: `svg` tự đặt biến này bằng `style` nội tuyến (`bidv-logo.tsx:34-35`) nên đặt ở cha không có tác dụng (Supervisor đã thử, chữ vẫn xanh). Không sửa `bidv-logo.tsx`.
  - Chữ, đúng nguyên văn ảnh mẫu: `© 2018 Ngân hàng TMCP Đầu tư và Phát triển Việt Nam`, cỡ 14 px, `font-normal`.
  - Footer không có liên kết, không có `role` thêm; logo giữ `role="img" aria-label="BIDV"` của thành phần.
- **QĐ-6. Không đổi gì khác.** Không đổi thứ tự mục, chữ, số, liên kết, form, `data-reveal`, `RollingValue`, thanh trên, nút về đầu trang, video. Diff `landing-page.tsx` chỉ gồm: hai bảng ảnh, hàm `Photo`, khối ảnh thẻ dự án, khối đầu thẻ vai, xoá câu ảnh tạm, cấu trúc footer, xoá `PROJECT_PICS`.
- **QĐ-7. Hiệu năng.** JS `/gioi-thieu` gzip không tăng quá 0,3 KB (chỉ thêm markup ở server). Bảy ảnh tổng khoảng 236 KB, đều `loading="lazy"` (nằm dưới màn đầu). Không thêm `<link rel="preload">`.

## 3. Phạm vi tệp (danh sách trắng)

| Được sửa, thêm | Ghi chú |
|---|---|
| `app/src/components/landing/landing-page.tsx` | QĐ-1 đến QĐ-6 |
| `app/public/landing/photos/*.webp` (mới, 7 tệp, chép NGUYÊN tệp Supervisor gửi, không nén lại) | `dien-gio-an-vien.webp` 800 x 450; `dien-gio-phu-quy.webp` 777 x 539; `dien-gio-ninh-thuan.webp` 554 x 554; `nha-dau-tu.webp` 640 x 400; `chu-du-an.webp` 547 x 365; `giao-dich-vien.webp` 640 x 532; `kiem-soat-vien.webp` 640 x 480 |
| `app/test/fe-ux-07a.test.ts` | CHỈ ca "13 ảnh 3D có thật trên đĩa" (`:241-255`): đổi 13 thành 9 và tên ca tương ứng; không đổi kiểm khác |
| `app/test/fe-ux-07c.test.ts` (mới) | Design mục 2 |
| `docs/fe-ux-07c-lam-min-gioi-thieu/{requirements,design,tasks}.md`, `docs/CHECKPOINT_FEUX07C.md`, `.kiro/task-status.json` | Theo quy ước repo (`FE-UX-07c` vào `inProgress` rồi `done`) |

Cấm mọi tệp khác, gồm `landing-data.ts`, `landing.module.css`, `hero-video.tsx`, `bidv-logo.tsx`, `globals.css`, `lib/**`, e2e có sẵn, `package*.json`.

## 4. Điều kiện hoàn thành

- [ ] Ba thẻ dự án hiện đúng ảnh theo `id` (QĐ-1), phủ kín 190 px, không lộ mép khi trôi; nhãn, tên, số liệu giữ.
- [ ] Bốn thẻ vai hiện đúng ảnh theo `channel` (QĐ-2), ảnh bìa 150 px, chip mã vai trên ảnh; bấm bất kỳ chỗ nào trên thẻ vẫn vào đúng khu.
- [ ] Mọi ảnh mới đúng QĐ-3 (`alt=""`, `width`, `height` khớp tệp, `lazy`, `async`), tệp có thật trên đĩa.
- [ ] Câu "Hình minh hoạ và video là tạm..." không còn trên trang; câu PoC và chữ "BIDV RWA" còn.
- [ ] Dải footer đúng QĐ-5: tràn ngang, nền `--lp-deep`, logo BIDV trắng có bông mai cao 28 px, đúng nguyên văn chữ bản quyền; không trùng `id="bidv-flower"`.
- [ ] Sáng và Tối đều đọc rõ (logo, chữ footer, chip trên ảnh).
- [ ] 1440, 1100, 760, 390 px: không cuộn ngang; footer dưới 760 px xuống dòng gọn.
- [ ] `PROJECT_PICS` và mã không dùng đã xoá; `Img3d` còn dùng đúng 9 chỗ.
- [ ] Không đổi gì ngoài QĐ-6 (đọc diff; lệnh tasks bước 4).
- [ ] Không mã màu trong `landing-page.tsx` (tasks 4b); không ký tự cấm ở dòng thêm mới (4c).
- [ ] JS `/gioi-thieu` trong trần QĐ-7; 0 lỗi console mới, 0 `pageerror` mới (lỗi `e is not defined` của next-themes có sẵn, ghi riêng), 0 hydrate.
- [ ] Ảnh trước và sau: mục dự án, mục vai, footer ở 1440 và 390 px, Sáng và Tối (gửi kèm, không commit).
- [ ] `fe-ux-07c.test.ts` đủ 4 nhóm (design mục 2) và kiểm thử mục 5 xanh, có log.
- [ ] `fe-ux-07a.test.ts` chỉ đổi đúng ca ảnh 3D (13 thành 9); diff test có sẵn đúng một ca.

## 5. Phạm vi kiểm thử

| Ai | Chạy | Không chạy |
|---|---|---|
| Dev | `bash scripts/run-local-all.sh arch markers checkpoint app build` một lần, lưu log; `npx playwright test e2e/fe-ux-07a-gioi-thieu.spec.ts e2e/fe-ux-08-chuyen-dong.spec.ts --project=mock`; đo JS gzip `/gioi-thieu` trước và sau (cách 07a ca 5) | `contracts`, bộ e2e đầy đủ, `evm` |
| Supervisor | Đọc diff; build; unit `fe-ux-07a`, `fe-ux-07c`, `fe-ux-08`; e2e `fe-ux-07a-gioi-thieu`, `fe-ux-08-chuyen-dong`; gây lỗi có chủ đích 3 điểm (đổi tệp ảnh của Phú Quý sang ảnh An Viên; trả lại câu ảnh tạm; dùng `variant="inline"` cho logo footer); xem ảnh | Bộ đầy đủ |
