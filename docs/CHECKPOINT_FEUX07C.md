# Báo cáo bàn giao: FE-UX-07c làm mịn trang giới thiệu (ảnh dự án, ảnh vai, footer)

| | |
|---|---|
| Mã task | FE-UX-07c |
| Phạm vi | **Frontend**: mã chỉ sửa `app/src/components/landing/landing-page.tsx`; thêm 7 ảnh `app/public/landing/photos/*.webp` (chép nguyên tệp Supervisor gửi); test có sẵn `fe-ux-07a.test.ts` đổi đúng ca ảnh 3D (13 thành 9); test mới `fe-ux-07c.test.ts`. Không gói npm mới |
| Nhánh | `feat/fe-ux-07c-lam-min-gioi-thieu`, tạo từ `dev` @ `c17ec1c` (giao diện mới đã lên `dev`) |
| Spec | `docs/fe-ux-07c-lam-min-gioi-thieu/{requirements,design,tasks}.md` (chép nguyên, `accd559`) |
| Commit | spec, task-status `accd559`; 7 ảnh `d10f36d`; mã và test `8d8355e`; nhóm 4 viết ký tự cấm bằng escape `0166129`; tài liệu: commit cuối trên nhánh |
| Tiến độ | Xong. Một PR, **base `dev`**, chờ Supervisor nghiệm thu; Claude Code **không** merge. Merge vào `dev` là Workers Builds dựng lại production |

## 0. Tóm tắt nghiệm thu

### 0.1 Đối chiếu điều kiện hoàn thành

| # | Điều kiện (rút gọn từ `requirements.md` mục 4) | | Bằng chứng |
|---|---|---|---|
| 1 | Ba thẻ dự án đúng ảnh theo `id`, phủ kín 190 px, không lộ mép khi trôi; nhãn, tên, số liệu giữ | ✅ | mục 1.3 nhóm 1, 2.1, 3 (ảnh) |
| 2 | Bốn thẻ vai đúng ảnh theo `channel`, ảnh bìa 150 px, chip mã vai trên ảnh; bấm chỗ nào trên thẻ cũng vào đúng khu | ✅ | mục 1.3 nhóm 2, 1.5, 2.2 |
| 3 | Ảnh mới đúng QĐ-3 (`alt=""`, `width`, `height` khớp tệp, `lazy`, `async`), tệp có thật | ✅ | mục 1.3 nhóm 1, 2 (đọc kích thước thật từ phần đầu WebP) |
| 4 | Câu "Hình minh hoạ và video là tạm..." không còn; câu PoC và "BIDV RWA" còn | ✅ | mục 1.3 nhóm 3, 1.4 (D2) |
| 5 | Dải footer đúng QĐ-5 (tràn ngang, `--lp-deep`, logo trắng có bông mai cao 28 px, đúng chữ bản quyền, không trùng `id`) | ✅ | mục 1.3 nhóm 3, 1.5, 1.4 (D3) |
| 6 | Sáng và Tối đều đọc rõ (logo, chữ footer, chip trên ảnh) | ✅ | mục 3, 1.5 (màu logo cả hai giao diện) |
| 7 | 1440, 1100, 760, 390 px không cuộn ngang; footer dưới 760 px xuống dòng gọn | ✅ | mục 1.5 |
| 8 | `PROJECT_PICS` và mã không dùng đã xoá; `Img3d` còn đúng 9 chỗ | ✅ | mục 2.3, 1.3 nhóm 2, 4 |
| 9 | Không đổi gì ngoài QĐ-6 (đọc diff; lệnh tasks bước 4) | ✅ | mục 2, 4 (4a) |
| 10 | Không mã màu trong `landing-page.tsx`; không ký tự cấm ở dòng thêm mới | ✅ | mục 4 (4b, 4c), 1.3 nhóm 4 |
| 11 | JS `/gioi-thieu` trong trần QĐ-7; 0 lỗi console mới, 0 `pageerror` mới, 0 hydrate | ✅ | mục 1.6, 1.2, 1.5 |
| 12 | Ảnh trước và sau: dự án, vai, footer ở 1440 và 390 px, Sáng và Tối | ✅ | mục 3 |
| 13 | `fe-ux-07c.test.ts` đủ 4 nhóm; kiểm thử mục 5 xanh, có log | ✅ | mục 1.1, 1.2, 1.3 |
| 14 | `fe-ux-07a.test.ts` chỉ đổi đúng ca ảnh 3D (13 thành 9) | ✅ | mục 4 (4a lệnh 3) |

**Kết luận:** 14 ✅, 0 🔶, 0 ❌. JS gzip `/gioi-thieu` 399.151 B trước và sau (+0 B, 17 tệp script cả hai; trần +0,3 KB).
Bộ kiểm `arch markers checkpoint app build` đạt (1.868 unit); e2e `fe-ux-07a-gioi-thieu`, `fe-ux-08-chuyen-dong` 13/13 đạt.
Ba điểm gây lỗi của Supervisor đều làm `fe-ux-07c.test.ts` đỏ (mục 1.4). Mức rủi ro: thấp (chỉ trang công khai, chỉ markup
dựng ở server, không đổi quyền, dữ liệu, action, liên kết).

### 0.2 Việc cần Owner quyết

- Không có. Nhắc lại: merge PR này là production dựng lại; trước khi merge Sếp chép Version ID đang chạy
  (`npx wrangler deployments status --name bidv-rwa-tokenize`). Hướng dẫn phát hành 08/11 có dòng "48 giờ sau phát hành không
  merge PR nào khác vào `dev`"; Sếp đã chốt 09/11 merge thẳng `dev` cho task này, giờ merge do Sếp quyết.

---

## 1. Kiểm thử (requirements mục 5, phần dev)

### 1.1 Bộ kiểm

`FE-UX-07c` ở `inProgress` khi chạy; Postgres bật; trên `8d8355e`, 03:51:36Z đến 03:53:39Z (09/11/2026, UTC).

```text
$ TEST_DATABASE_URL=postgresql://bidv:bidv@127.0.0.1:5432/bidv_rwa bash scripts/run-local-all.sh arch markers checkpoint app build
  PASS: 20   FAIL: 0   WARN: 3          (luật kiến trúc; 3 cảnh báo có từ trước)
  => PASS: LỚP 3 - ĐIỂM CẮM (marker)
  => PASS: LỚP 3 - KHUÔN CHECKPOINT     (lúc chạy chưa có tệp này; kiểm riêng ở 1.7)
  => PASS: APP - TYPECHECK
  => PASS: APP - LINT
 Test Files  94 passed | 11 skipped (105)
      Tests  1868 passed | 74 skipped (1942)
  => PASS: APP - VITEST
  => PASS: APP - BUILD BẢN PHÁT HÀNH
  => ĐẠT các phần đã chạy: arch markers checkpoint app build
EXIT=0
```

Lượt đầu (03:49Z) đỏ 65 ca ở 14 tệp Postgres (`connect ECONNREFUSED 127.0.0.1:5432`): container khởi động lại, Postgres chưa
bật. Bật Postgres rồi chạy lại như trên. Commit `0166129` sau lượt này chỉ đổi cách viết một biểu thức chính quy trong
`fe-ux-07c.test.ts` (ký tự thật thành escape); chạy lại `fe-ux-07c.test.ts` 4/4 đạt. Log gửi kèm, không commit.

### 1.2 E2E trang giới thiệu (project mock)

Máy chủ mock mới từ bản build ở 1.1, đủ biến `webServer.env`:

```text
$ E2E_BASE_URL=http://localhost:3721 npx playwright test e2e/fe-ux-07a-gioi-thieu.spec.ts e2e/fe-ux-08-chuyen-dong.spec.ts --project=mock
  13 passed (4.8m)
```

Gồm `fe-ux-07a` ca 4 (bấm thẻ vai vào đúng khu), ca 5 (không cuộn ngang, 0 lỗi console và `pageerror` ở 1440, 1100, 390 px Sáng,
Tối, JS `/gioi-thieu` không vượt `/account`), `fe-ux-08` ca 3, 4 (số lăn, hiện dần trên các thẻ đã đổi), ca 7 (0 lỗi, 0 hydrate).

### 1.3 Unit `fe-ux-07c.test.ts` (4 nhóm, 4 ca)

1. Ảnh dự án: trong `id="du-an"`, ba `article` theo thứ tự `MOCK_PROJECTS`, mỗi cái đúng một `<img>`: `src` theo bảng QĐ-1, `alt=""`,
   `loading="lazy"`, `decoding="async"`, `width`, `height` đúng bảng; kích thước thật đọc từ phần đầu tệp WebP (`VP8 `, `VP8L`,
   `VP8X`) bằng `width`, `height`; không còn `<svg viewBox="0 0 800 300">` của `TurbineScene`.
2. Ảnh vai: trong `id="vai-tro"`, bốn `form` theo thứ tự `LANDING_ROLES`, mỗi cái một `<img>` theo bảng QĐ-2, cùng thuộc tính
   và kích thước tệp; không `/landing/3d/`; còn chữ `role.code`. Toàn trang đúng 9 ảnh `/landing/3d/`.
3. Footer: không còn câu ảnh tạm; còn "bản thử nghiệm (PoC)", "BIDV RWA"; trong `<footer>` có đúng chữ bản quyền,
   `role="img" aria-label="BIDV"`, `<use href="#bidv-flower"`, `bg-(--lp-deep)`, không `<symbol`; toàn trang đúng một
   `<symbol id="bidv-flower"`.
4. Mã nguồn: `landing-page.tsx` không `PROJECT_PICS`, không `#hex`, `rgb(`, không ký tự cấm (viết bằng escape; đã thử chèn
   ký tự chấm giữa vào tệp thì ca đỏ).

`fe-ux-07a.test.ts` 24 ca, `fe-ux-08.test.ts` 23 ca đạt cùng bản.

### 1.4 Gây lỗi có chủ đích (ba điểm của Supervisor)

Sửa mã đã commit, chạy `npx vitest run test/fe-ux-07c.test.ts`, trả lại bằng `git checkout`:

| Điểm | Sửa | Đỏ ở |
|---|---|---|
| D1 | ảnh Phú Quý dùng tệp An Viên | nhóm 1 |
| D2 | trả lại câu "Hình minh hoạ và video là tạm..." | nhóm 3 |
| D3 | logo footer `variant="inline"` | nhóm 3 (khai báo `<symbol>` lần hai trong footer) |

### 1.5 Kiểm thêm trên trình duyệt (script ngoài repo, máy chủ mock mới)

- Bốn bề rộng 1440, 1100, 760, 390 px, Sáng và Tối: cuộn ngang 0; logo footer cao 28 px, màu chữ `rgb(255, 255, 255)`; một
  `symbol#bidv-flower`; footer xuống dòng chỉ ở 390 px (từ 760 px trở lên logo và chữ cùng hàng); 0 lỗi console, 0 `pageerror`.
- Bấm vào điểm giữa ảnh của bốn thẻ vai ở 1440 và 390 px: phần tử tại điểm đó là `BUTTON` (lớp phủ của nút submit, ảnh không
  che); sau khi bấm vào đúng `CHANNEL_HOME`: Nhà đầu tư `/portfolio`, Người bán `/seller`, Giao dịch viên và Kiểm soát viên `/`.

### 1.6 JS `/gioi-thieu`

Cộng gzip (zlib mặc định) mọi phản hồi script khi mở trang, 1440 Sáng, cùng cách `fe-ux-07a` ca 5:

| Bản build | JS gzip | Số tệp script |
|---|---|---|
| `dev` @ `c17ec1c` (mốc) | 399.151 B | 17 |
| `8d8355e` (sau) | 399.151 B | 17 |

Chênh 0 B (trần +0,3 KB): thay đổi chỉ là markup dựng ở server. Bảy ảnh tổng 235.702 B, đều `loading="lazy"`; không thêm
`<link rel="preload">`.

### 1.7 Khuôn checkpoint

```text
$ node scripts/check-checkpoint.mjs docs/CHECKPOINT_FEUX07C.md docs/fe-ux-07c-lam-min-gioi-thieu/requirements.md
ĐẠT     docs/CHECKPOINT_FEUX07C.md
  mục 0: 31/60 dòng, bảng đối chiếu 14 dòng / 14 điều kiện, 14 ✅ 0 🔶 0 ❌, cả tệp 205/800 dòng
$ bash scripts/run-local-all.sh checkpoint          (FE-UX-07c còn ở inProgress)
ĐẠT     FE-UX-07c, docs/CHECKPOINT_FEUX07C.md
  => PASS: LỚP 3 - KHUÔN CHECKPOINT
```

---

## 2. Thay đổi (`landing-page.tsx`)

### 2.1 Ba dự án (QĐ-1)

`PROJECT_PHOTOS` ghép theo `project.id` (bảng QĐ-1, kích thước đúng tệp). Khối ảnh `tile-hl relative h-[190px] overflow-hidden`;
có ảnh thì lớp bọc `styles.pic` `absolute inset-y-0 -inset-x-6` (rộng hơn khối 24 px mỗi bên, trôi ±18 px không lộ mép) chứa
`Photo` `size-full object-cover`. `id` lạ: không ảnh, giữ khối 190 px nền `tile-hl`. Nhãn `Badge`, tên, vùng, ba dòng số liệu,
`data-reveal="lift"` giữ nguyên.

### 2.2 Bốn vai (QĐ-2)

`ROLE_PHOTOS: Record<Channel, PhotoFile>` ghép theo `role.channel` (nhập kiểu `Channel` từ `@/lib/session/channel`). Đầu thẻ:
`span` `relative -mx-6 -mt-6 mb-1 block h-[150px] overflow-hidden rounded-t-[28px]` chứa `Photo` `size-full object-cover`, phóng
`group-hover:scale-[1.04]` trong 0,7 s; chip `role.code` `absolute top-3.5 right-3.5 bg-card/90`. Không `z-index`; nút submit
và lớp phủ `after:absolute after:inset-0` đứng sau trong DOM nên nằm trên ảnh (mục 1.5).

### 2.3 Ảnh, mã bỏ (QĐ-3, QĐ-6)

Hàm `Photo` dùng chung: `<img>` thường, `alt=""`, `width`, `height`, `loading="lazy"`, `decoding="async"`, giữ dòng
`eslint-disable-next-line @next/next/no-img-element` có lý do. Xoá `PROJECT_PICS` và tham số `index` của vòng dự án. `TurbineScene`
vẫn dùng ở màn đầu, video và khối cuối nên giữ import. `Img3d` còn hai lời gọi trong vòng lặp năm chặng và bốn ô minh bạch,
dựng ra 9 ảnh (mục 1.3 nhóm 2).

### 2.4 Footer (QĐ-4, QĐ-5)

`<footer className="pt-14">`: (a) `div` `FRAME` giữ chữ lớn "BIDV RWA" và câu PoC, xoá câu ảnh tạm; (b) dải `mt-10 bg-(--lp-deep)
text-(--tile-hl-ink)` tràn ngang, bên trong `FRAME` `flex flex-wrap items-center gap-3 py-[18px]`, từ 760 px `flex-nowrap gap-6`;
`BidvLogo variant="compact"` với `[&>span]:hidden [&>svg]:h-7 [&>svg]:text-(--tile-hl-ink)`; chữ `text-sm font-normal`
"© 2018 Ngân hàng TMCP Đầu tư và Phát triển Việt Nam". Không liên kết, không `role` thêm.

## 3. Ảnh trước và sau (gửi kèm, không commit)

Chụp trên máy chủ mock mới từ bản build tương ứng, `deviceScaleFactor: 2`, `reducedMotion: 'reduce'` (để mục chưa cuộn tới không
bị ẩn chờ hiện dần), chờ ảnh tải xong:

- Trước (`dev` @ `c17ec1c`): `truoc/moc_{du_an,vai_tro,footer}_{1440,390}_{light,dark}.png` (12 ảnh).
- Sau (`8d8355e`): `sau/sau_{du_an,vai_tro,footer}_{1440,390}_{light,dark}.png` (12 ảnh).

## 4. Lệnh tasks bước 4

| Lệnh | Kỳ vọng | Kết quả |
|---|---|---|
| 4a1 tệp ngoài danh sách trắng | rỗng | rỗng |
| 4a2 tệp bị xoá | rỗng | rỗng |
| 4a3 dòng đổi `fe-ux-07a.test.ts` | chỉ ca ảnh 3D | hai cặp dòng: tên ca `13 ảnh 3D` thành `9 ảnh 3D`, `toHaveLength(13)` thành `toHaveLength(9)` |
| 4b mã màu ở dòng thêm `landing-page.tsx` | rỗng | rỗng |
| 4c ký tự cấm ở dòng thêm `app/src`, `app/test` | rỗng | rỗng (sau `0166129`; trước đó bắt được một dòng biểu thức chính quy viết ký tự thật trong `fe-ux-07c.test.ts`, đã sửa) |

`sha256sum -c photos.sha256` (tệp Supervisor gửi kèm spec, không commit): 7/7 `OK`, chạy cả trên thư mục spec và trên tệp đã chép
vào `app/public/landing/photos/`.

## 5. DEVIATION so với spec

- Không có lệch về hành vi. Hai chi tiết lớp khác phác thảo design (được phép, ghi lại): kiểu `PhotoFile` đặt tên riêng cho
  `{ src, width, height }`; chữ footer thêm `font-normal` tường minh như QĐ-5.
- Tên tệp checkpoint theo danh sách trắng (`CHECKPOINT_FEUX07C.md`, chữ C hoa); `run-local-all.sh checkpoint` tìm đúng tệp này (1.7).

## 6. Tự đánh giá

Ba luật kiến trúc: task chỉ chạm markup trang công khai, không gọi chuỗi, không ký, không kiểm quyền mới.

- [x] Mọi call chain qua ILedgerPort (không đổi)
- [x] Mọi ký qua ISigner (không đổi)
- [x] Mọi kiểm quyền qua RBAC (không đổi)

Khuôn checkpoint: đạt (mục 1.7).
