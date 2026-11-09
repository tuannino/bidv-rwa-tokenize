# FE-UX-07c: các bước

1. Nhánh `feat/fe-ux-07c-lam-min-gioi-thieu` từ `origin/dev` mới nhất. Đo JS gzip `/gioi-thieu` trên bản build `dev` (cách `fe-ux-07a-gioi-thieu.spec.ts` ca 5); chụp ảnh trước (mục dự án, mục vai, footer; 1440 và 390 px; Sáng, Tối).
2. Commit riêng: chép 7 tệp `app/public/landing/photos/*.webp` NGUYÊN như Supervisor gửi (kiểm `sha256sum -c photos.sha256` gửi kèm trong thư mục spec đạt, ghi vào checkpoint; không commit tệp `photos.sha256`).
3. Commit riêng: `landing-page.tsx` theo QĐ-1 đến QĐ-6; `fe-ux-07a.test.ts` đổi đúng ca ảnh 3D (13 thành 9); `fe-ux-07c.test.ts` (design mục 2). Chạy kiểm thử requirements mục 5, lưu log.
4. Lệnh kiểm. Kỳ vọng: 4a đúng như ghi; 4b, 4c rỗng.

   a. Danh sách trắng và test có sẵn:

   ```bash
   git diff --name-only --diff-filter=d origin/dev...HEAD \
     | grep -vE '^(app/src/components/landing/landing-page\.tsx|app/public/landing/photos/(dien-gio-an-vien|dien-gio-phu-quy|dien-gio-ninh-thuan|nha-dau-tu|chu-du-an|giao-dich-vien|kiem-soat-vien)\.webp|app/test/fe-ux-07a\.test\.ts|app/test/fe-ux-07c\.test\.ts|docs/fe-ux-07c-lam-min-gioi-thieu/(requirements|design|tasks)\.md|docs/CHECKPOINT_FEUX07C\.md|\.kiro/task-status\.json)$'
   git diff --name-only --diff-filter=D origin/dev...HEAD
   git diff origin/dev...HEAD -U0 -- app/test/fe-ux-07a.test.ts | grep '^[-+][^-+]'
   ```

   Hai lệnh đầu rỗng. Lệnh ba chỉ in các dòng của ca ảnh 3D (số 13 thành 9, tên ca).

   b. Mã màu trong phần thêm của `landing-page.tsx`:

   ```bash
   git diff origin/dev...HEAD -U0 -- app/src/components/landing/landing-page.tsx | grep '^+[^+]' | rg -n '#[0-9a-fA-F]{3,8}\b|rgba?\(|\b(bg|text|border)-(white|black|[a-z]+-[0-9]{2,3})\b'
   ```

   c. Ký tự cấm ở dòng thêm mới:

   ```bash
   export LC_ALL=C
   git diff origin/dev...HEAD -U0 -- app/src app/test | grep '^+[^+]' | rg -n '[\x{00B7}\x{2014}\x{2192}\x{00D7}]|-\x3e'
   ```

5. Đo lại JS gzip `/gioi-thieu`; chụp ảnh sau cùng chỗ, cùng trạng thái, đặt cạnh ảnh trước.
6. Viết `docs/CHECKPOINT_FEUX07C.md` theo `docs/CHECKPOINT_TEMPLATE.md` (mục 0 đủ 14 điều kiện; `node scripts/check-checkpoint.mjs docs/CHECKPOINT_FEUX07C.md docs/fe-ux-07c-lam-min-gioi-thieu/requirements.md`); `.kiro/task-status.json` (`FE-UX-07c` vào `inProgress` khi chạy kiểm, rồi `done`).
7. Mở PR **base `dev`**, tiêu đề `FE-UX-07c: Làm mịn trang giới thiệu (ảnh dự án, ảnh vai, footer)`, gửi Supervisor log, số đo, ảnh, kết quả bước 4. Không tự merge. Nhắc Sếp: merge là production dựng lại; trước khi merge chép Version ID đang chạy (`npx wrangler deployments status --name bidv-rwa-tokenize`) để quay về nếu cần.
