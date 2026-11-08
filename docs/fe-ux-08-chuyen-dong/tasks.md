# FE-UX-08: các bước

1. Tạo nhánh `feat/fe-ux-08-chuyen-dong` từ `release/ui-v2` mới nhất. Đọc hai tài liệu Next về View Transitions (requirements QĐ-6) trước khi viết mã. Nếu PR khác merge trong lúc làm: rebase lên head mới, làm lại bước 2 từ merge-base mới và chạy lại toàn bộ kiểm thử requirements mục 5.
2. Đo mốc (script `tools/20261104_do_moc_measure.js`, chạy ngoài repo, trên tiến trình mock KHÁC tiến trình chụp ảnh, mới khởi động với đủ `webServer.env`), cùng công thức chuẩn bị dữ liệu như các task trước (`E2E_BASE_URL=http://localhost:<cổng> npx playwright test e2e/ops-transactions.spec.ts`, rồi xác nhận `metrics.json` đủ dòng `DYN:`). Số đo: số action 28 đường dẫn, JS gzip, JS theo byte so bản build mốc riêng (gồm `/gioi-thieu`), CSS gzip theo cách 01c, ba số lỗi. Ghi toạ độ gợi ý cuộn, hàng ô, hàng nút ở 5 bề rộng (QĐ-7) trước khi sửa. Ảnh trước: `/gioi-thieu` 390 px đáy màn đầu.
3. Commit riêng: `motion-math.ts` và unit nhóm 2.
4. Commit riêng: gợi ý cuộn (QĐ-7) và nút về đầu trang (QĐ-5); e2e ca 1, 2; chạy `fe-ux-07a-gioi-thieu` (e2e).
5. Commit riêng: hiện dần (QĐ-1, QĐ-2), số lăn (QĐ-3); unit nhóm 3, 4; e2e ca 3, 4; chạy `fe-ux-07a-gioi-thieu`, `fe-ux-02a-van-hanh`, `fe-ux-04a-tong-quan-ndt`, `fe-ux-04b-giao-dich`, `fe-ux-04d-rut-vndb`, `fe-ux-05a-nguoi-ban`, `fe-ux-05b-tai-khoan`, `fe-ux-05c-rut-nguoi-ban`, `fe-ux-06a-man-mau`, `fe-ux-06b-phat-hanh-kiem-toan` (e2e).
6. Commit riêng: tiêu đề màn (QĐ-4) và chuyển trang (QĐ-6); unit nhóm 1; e2e ca 5, 6, 7; chạy `fe-ux-01b-khung`, `fe-ux-01c-chuyen-dong`, `fe-ux-07b-thanh-dau`, `uiux-02-dau-man` (e2e). Chạy `npm run cf:build` ngay sau commit này (sớm, để biết cờ thử nghiệm có hợp với OpenNext không). Nếu rủi ro QĐ-6 xảy ra: dừng phần QĐ-6, gửi Supervisor log và phương án thay thế theo QĐ-6, chờ quyết định; KHÔNG gỡ chuyển trang rồi mở PR hoàn thành.
7. Chạy kiểm thử đúng requirements mục 5 (gồm `cf:build` và kiểm tay bản dựng OpenNext), lưu log. Rồi các lệnh kiểm (chạy được trên macOS và Linux, bash và zsh; tệp tạm tên riêng). Kỳ vọng: 7a đúng như ghi; 7b, 7c, 7e rỗng; 7d chỉ in mảnh chữ có dấu của chú thích được viết lại (nếu có); checkpoint giải thích từng dòng, dòng khác là lỗi.

   a. Danh sách trắng:

   ```bash
   git diff --name-only --diff-filter=d origin/release/ui-v2...HEAD \
     | grep -vE '^(app/src/components/motion/(motion-math\.ts|landing-motion\.ts|reveal-on-scroll\.tsx|rolling-value\.tsx)|app/src/components/layout/header\.tsx|app/src/components/landing/(landing-page|landing-chrome)\.tsx|app/src/components/landing/landing\.module\.css|app/src/app/globals\.css|app/next\.config\.ts|app/e2e/fe-ux-08-chuyen-dong\.spec\.ts|app/test/fe-ux-08\.test\.ts|docs/fe-ux-08-chuyen-dong/(requirements|design|tasks)\.md|docs/CHECKPOINT_FEUX08(_DETAIL)?\.md|docs/USER_GUIDE\.md|docs/tech-report\.md|\.kiro/task-status\.json)$'
   git diff --name-only --diff-filter=D origin/release/ui-v2...HEAD
   git diff origin/release/ui-v2...HEAD --numstat -- app/next.config.ts app/src/app/globals.css
   git diff origin/release/ui-v2...HEAD -U0 -- app/next.config.ts | grep '^[-+][^-+]'
   ```

   Dòng thứ ba: `next.config.ts` đúng `1	0`; `globals.css` 0 dòng xoá. Dòng thứ tư: đúng một dòng `+    viewTransition: true,`.

   b. Màu cứng và `*-destructive`:

   ```bash
   rg -n '\b(bg|text|border|ring|fill|stroke|from|to|via)-(white|black|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3})\b|#[0-9a-fA-F]{3,8}\b|rgba?\(|-destructive\b' \
     app/src/components/motion app/src/components/landing/landing-chrome.tsx
   git diff origin/release/ui-v2...HEAD -U0 -- app/src/app/globals.css app/src/components/landing/landing.module.css app/src/components/landing/landing-page.tsx app/src/components/layout/header.tsx \
     | grep '^+[^+]' | rg -n '#[0-9a-fA-F]{3,8}\b|rgba?\('
   ```

   c. Ký tự cấm ở dòng thêm mới:

   ```bash
   export LC_ALL=C
   D() { git diff origin/release/ui-v2...HEAD -U0 -- app/src app/next.config.ts app/test/fe-ux-08.test.ts app/e2e/fe-ux-08-chuyen-dong.spec.ts; }
   D | grep '^-[^-]' | cut -c2- | sed 's/^[[:space:]]*//' | sort -u > /tmp/feux08-del.txt
   D | grep '^+[^+]' | cut -c2- | sed 's/^[[:space:]]*//' | sort -u > /tmp/feux08-add.txt
   comm -13 /tmp/feux08-del.txt /tmp/feux08-add.txt | rg -n '[\x{00B7}\x{2014}\x{2192}\x{00D7}]|-\x3e'
   ```

   d. Chuỗi bị đổi hoặc mất (đọc; bỏ dòng chú thích):

   ```bash
   export LC_ALL=C
   ext() { rg -v '^(\*|//|/\*|\{/\*)' "$1" | rg -oN --no-filename "[^<>'\"\`{}]*[À-ỹ][^<>'\"\`{}]*" | sed 's/^[[:space:]]*//; s/[[:space:]]*$//' | sort -u; }
   comm -23 <(ext /tmp/feux08-del.txt) <(ext /tmp/feux08-add.txt)
   ```

   e. Ký tự cấm còn trong tệp cuối (bỏ dòng chú thích):

   ```bash
   rg -n '[\x{00B7}\x{2014}\x{2192}\x{00D7}]|-\x3e' app/src/components/motion app/src/components/landing/landing-chrome.tsx app/test/fe-ux-08.test.ts app/e2e/fe-ux-08-chuyen-dong.spec.ts | rg -v '^[^:]+:[0-9]+:\s*(\*|//|/\*|\{/\*)'
   ```

8. Đo lại (cùng cách bước 2); chụp ảnh và quay đúng requirements mục 4 trên tiến trình mock mới khởi động từ bản build nhánh.
9. Viết `docs/CHECKPOINT_FEUX08.md` theo `docs/CHECKPOINT_TEMPLATE.md` (mục 0 đủ 14 điều kiện của requirements mục 4; `node scripts/check-checkpoint.mjs docs/CHECKPOINT_FEUX08.md docs/fe-ux-08-chuyen-dong/requirements.md`), gồm bảng byte trước và sau, số chunk JS của `/`, `/portfolio`, `/gioi-thieu` trước và sau (QĐ-9), bảng toạ độ gợi ý cuộn trước và sau, danh sách màn có đích hiện dần dưới mép ở 1440 và 390 px (đếm số đích), số ms hydrate `/gioi-thieu` đo ở ca 3; cập nhật `docs/USER_GUIDE.md` (requirements mục 3), `.kiro/task-status.json` (FE-UX-08 `inProgress` khi chạy kiểm rồi hoàn thành, CHỈ hoàn thành khi đủ 14 điều kiện, gồm chuyển trang chạy thật; PR merge sau gộp sao cho mỗi mã ở đúng một danh sách).
10. Mở PR base `release/ui-v2`, tiêu đề `FE-UX-08: Chuyển động hoàn thiện, số lăn, chuyển trang, về đầu trang`, gửi Supervisor báo cáo kèm log, số đo, ảnh, đoạn quay, kết quả bước 7. Không tự merge.
