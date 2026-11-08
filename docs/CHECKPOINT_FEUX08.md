# Báo cáo bàn giao: FE-UX-08 chuyển động hoàn thiện, số lăn, chuyển trang, về đầu trang

| | |
|---|---|
| Mã task | FE-UX-08 |
| Phạm vi | **Frontend**: `components/motion/{motion-math,landing-motion}.ts`, `reveal-on-scroll.tsx`, `rolling-value.tsx` (mới); `layout/header.tsx` (QĐ-1, QĐ-4, QĐ-6); `landing/{landing-page,landing-chrome}.tsx`, `landing.module.css`; khối FE-UX-08 cuối `globals.css` (103 dòng thêm, 0 xoá); một dòng cờ `viewTransition: true` ở `next.config.ts`. Ngoài danh sách trắng, Sếp đã duyệt: `layout/hover-hint.tsx` (mục 4, DEV-2). Không `lib/**`, `packages/**`, `components/ui/*`, tệp trang; không gói npm mới |
| Nhánh | `feat/fe-ux-08-chuyen-dong`, tạo từ `release/ui-v2` @ `373d7aa` (đã gồm FE-UX-07b). `git fetch` trước khi mở PR: `origin/release/ui-v2` vẫn `373d7aa`, không phải rebase |
| Spec | `docs/fe-ux-08-chuyen-dong/{requirements,design,tasks}.md` (chép nguyên, `0046417`) |
| Commit | hàm thuần, unit nhóm 2 `e775b94`; gợi ý cuộn, về đầu trang, e2e ca 1, 2 `131f1b5`; hiện dần, số lăn, unit 3, 4, e2e ca 3, 4 `657c15c`; tiêu đề màn, chuyển trang có tên, unit 1, e2e ca 5 đến 7 `164501f`; UserGuide `b91f0a2`; sửa bong bóng gợi ý menu làm bỏ chuyển trang `0992e68`; tài liệu: commit cuối trên nhánh |
| Tiến độ | Xong. Một PR, base `release/ui-v2`, chờ Supervisor nghiệm thu; Claude Code **không** merge |

## 0. Tóm tắt nghiệm thu

### 0.1 Đối chiếu điều kiện hoàn thành

| # | Điều kiện (rút gọn từ `requirements.md` mục 4) | | Bằng chứng |
|---|---|---|---|
| 1 | Hiện dần đúng QĐ-1 (chỉ ẩn đích dưới mép, một observer mỗi vùng, kiểu vào chạy thật, `done`, Tab, giảm chuyển động) | ✅ | mục 1.2 ca 4, 2.1, 3.3, 1.4 (M1) |
| 2 | `/gioi-thieu` đúng QĐ-2 (`data-reveal` đúng khối, không trên `section` có `id`; hàng ô có kiểu vào CSS trước hydrate) | ✅ | mục 1.3 nhóm 4, 2.2 |
| 3 | Số lăn đúng QĐ-3 (sáu giá trị, `textContent` đúng mọi khung, cột tới dòng `10 + chữ số`, hai `content` 20 dòng, gỡ `data-roll` sau chữ số cuối, `shouldRoll`) | ✅ | mục 1.2 ca 3, 1.3 nhóm 1, 3, 1.4 (M3, M4a, M4b, M5), 1.7 |
| 4 | Tiêu đề màn đúng QĐ-4 (một `h1` `data-title-fade`, mờ hết ở `--hp` 1, không `blur`, nút không mờ) | ✅ | mục 1.2 ca 5, 5 (ảnh `/vault`), 4 DEV-11 |
| 5 | Về đầu trang đúng QĐ-5 (tối thiểu 10 vị trí giảm dần, trong trần, dừng khi cuộn hoặc `pointerdown`, giảm chuyển động tức thì, tiêu điểm logo) | ✅ | mục 1.2 ca 2, 1.4 (M2a, M2b), 5 (đoạn quay) |
| 6 | Chuyển trang đúng QĐ-6 (cờ một dòng, nội dung cũ 0,18 s, không chụp cả trang, thanh đầu chụp riêng, `rise` một lần, giảm chuyển động; `cf:build` và OpenNext đúng) | ✅ | mục 1.2 ca 6, 1.5, 4 DEV-1, 1.4 (M7) |
| 7 | Gợi ý cuộn đúng QĐ-7 ở 1440, 1100, 760, 759, 390 px (bảng toạ độ trước, sau) | ✅ | mục 3.1, 1.2 ca 1, 1.4 (M6) |
| 8 | Logic, chữ, số giữ (QĐ-8); `Kpi` không sửa; không sửa test có sẵn | ✅ | mục 6 (7a1, 7a2, 7d), 2.4 |
| 9 | JS, CSS trong trần QĐ-9; 28 đường dẫn không tăng lỗi, hydrate; số action không đổi | ✅ | mục 3.2, 3.3, 3.4 |
| 10 | Không mã màu mới; không ký tự cấm ở dòng thêm mới (7c, 7e) | ✅ | mục 6 (7b1, 7b2, 7c, 7e), 1.3 nhóm 1 |
| 11 | Ảnh và đoạn quay đúng danh sách, chụp trên tiến trình mock mới từ bản build nhánh | ✅ | mục 5 |
| 12 | `fe-ux-08-chuyen-dong.spec.ts` đủ 7 ca, `fe-ux-08.test.ts` đủ 4 nhóm, xanh | ✅ | mục 1.2, 1.3 |
| 13 | Kiểm thử mục 5 kèm log (e2e mock đầy đủ xanh, `cf:build`, kiểm tay OpenNext); lệnh bước 7 đúng | ✅ | mục 1.1, 1.5, 6; rủi ro thời gian 07a ca 2 ở 0.2 |
| 14 | Không mã dư thừa (gồm nhánh `behavior: 'smooth'` cũ); không gói npm mới | ✅ | mục 2.3, 1.3 nhóm 1 |

**Kết luận:** 14 ✅, 0 🔶, 0 ❌. CI của PR: job C hai lượt đầu đỏ ở chính ca 3 (Chromium trên CI bắn `transitionend`
`elapsedTime` 0 làm gỡ `data-roll` sớm); đã sửa tận gốc ở `rolling-value.tsx`, có bước hồi quy (mục 1.7, DEV-13). Đo trên bản build cuối `0992e68` so mốc `373d7aa`: action khớp 28/28; `hydration`,
`consoleErrors`, `pageErrors` 0 ở cả 28 đường dẫn, mốc lẫn sau. JS gzip trang có khung +1.184 đến +1.234 B (trần 2.048 B),
`/gioi-thieu` +1.802 B (trần 2.560 B), số tệp script mọi trang không đổi (mục 3.2). CSS dùng chung gzip +512 B, CSS riêng
`/gioi-thieu` +86 B (trần chung 1.536 B), mục 3.3. Bộ kiểm lần 3 xanh (181 e2e, 1.849 unit); hai lần đầu đỏ ở ca có sẵn
`fe-ux-07a` ca 2 vì quá 60 giây, phân tích ở mục 1.1. Chín điểm gây lỗi đều làm test đỏ (mục 1.4). Mức rủi ro: thấp
(chỉ trình bày; không đổi quyền, dữ liệu, action), trừ cờ thử nghiệm `viewTransition` (mục 4 DEV-1).

UserGuide: "Chốt tại"; mục 3.0 (câu hiện dần và giảm chuyển động), 3.7 (câu "Về đầu trang"), dòng `/gioi-thieu`, dòng lịch sử
08/11/2026. task-status: FE-UX-08 `inProgress` khi chạy kiểm, rồi `done`. `docs/tech-report.md` không đổi (marker không dời).

### 0.2 Việc cần Owner quyết

- **`fe-ux-07a-gioi-thieu` ca 2 sát trần 60 giây khi bật trace.** Có từ trước: trên mốc `373d7aa` ca này mất 55,7 s khi bật trace
  (39,7 s khi tắt). Sau FE-UX-08 là 43,6 s khi tắt trace, 57,4 s đến quá 60 s khi bật (2 trong 3 lượt bộ đầy đủ đỏ). Không sửa test
  có sẵn. Đề xuất task riêng: giảm số bước bánh xe của ca đó hoặc đặt `test.setTimeout` riêng. Chi tiết mục 1.1.
- **Lỗi `pageerror` "e is not defined" trên bản OpenNext có từ trước** (đoạn script dựng sẵn của next-themes bị wrangler rút gọn),
  có cả ở mốc `373d7aa`, cùng vị trí `/gioi-thieu:1:3466`. Ngoài phạm vi; đề xuất task riêng. Chi tiết mục 1.5.

---

## 1. Kiểm thử (requirements mục 5, phần dev)

### 1.1 Lệnh và kết quả

`FE-UX-08` ở `inProgress` khi chạy. Chạy khi cổng e2e trống (máy chủ mới), Postgres bật, trên HEAD `0992e68`, 13:50:26Z đến
14:04:36Z (08/11/2026, UTC).

```text
$ TEST_DATABASE_URL=postgresql://bidv:bidv@127.0.0.1:5432/bidv_rwa bash scripts/run-local-all.sh arch markers checkpoint app build e2e
  PASS: 20   FAIL: 0   WARN: 3          (luật kiến trúc; 3 cảnh báo có từ trước, không thuộc tệp của task)
  => PASS: LỚP 3 - ĐIỂM CẮM (marker)
  => PASS: LỚP 3 - KHUÔN CHECKPOINT     (BỎ QUA: lúc chạy chưa có tệp này; kiểm riêng ở 1.6)
  => PASS: APP - TYPECHECK
  => PASS: APP - LINT
 Test Files  92 passed | 11 skipped (103)
      Tests  1849 passed | 74 skipped (1923)
  => PASS: APP - VITEST
  => PASS: APP - BUILD BẢN PHÁT HÀNH
  181 passed (12.2m)
  => PASS: APP - E2E (PLAYWRIGHT)
  => ĐẠT các phần đã chạy: arch markers checkpoint app build e2e
EXIT=0
```

Không chạy `evm` (mức B thu hẹp theo mục 5). Lượt này trên `0992e68`, trước bản sửa ở mục 1.7. Log đầy đủ (dòng khoá ký Hardhat #0 trong env máy chủ cục bộ đã che) gửi kèm, không commit.

**Ba lượt bộ đầy đủ và ca `fe-ux-07a` ca 2.** Playwright cấu hình `trace: 'retain-on-failure'`, nên mọi ca ghi trace.

| Lượt | Mã | Kết quả | `fe-ux-07a` ca 2 |
|---|---|---|---|
| 1 (11:09Z) | `b91f0a2` | 179 đạt, 2 đỏ | quá 60 s (1,1 phút); `fe-ux-08` ca 6 đỏ "Transition was skipped" (DEV-2) |
| 2 (13:00Z) | `0992e68` | 180 đạt, 1 đỏ | quá 60 s (1,1 phút) |
| 3 (13:50Z) | `0992e68` | 181 đạt | 57,4 s |

So sánh cùng máy, bộ e2e đầy đủ (lệnh `npx playwright test --project=mock`, có và không `--trace off`):

| Bản build | Trace | `fe-ux-07a` ca 2 |
|---|---|---|
| mốc `373d7aa` | tắt | 39,7 s |
| mốc `373d7aa` | bật | 55,7 s |
| `0992e68` | tắt | 43,6 s (181 đạt) |
| `0992e68` | bật | 57,4 s đến quá 60 s |

Ca này có 465 lần cuộn bánh xe; trace thêm khoảng 40% thời gian cho riêng ca này. Trên mốc ca đã sát trần (55,7 s) khi bật trace;
FE-UX-08 thêm khoảng 4 s (hiện dần, số lăn trên chính trang này). Không sửa test có sẵn (QĐ-8); đưa lên 0.2.

### 1.2 E2E `fe-ux-08-chuyen-dong.spec.ts` (project mock, 7 ca)

Cả 7 ca đạt trong lượt 3 ở 1.1 và trong lượt e2e đầy đủ tắt trace.

| Ca | Kiểm | Kết quả |
|---|---|---|
| 1 | Gợi ý cuộn ở 1440, 1100, 760, 759, 390 px: đáy gợi ý trên đỉnh hàng ô số liệu, đỉnh gợi ý dưới đáy hàng nút màn đầu, không chồng | Đạt |
| 2 | Về đầu trang 1440 x 900: `scrollY` về 0 trong 1.300 ms, tối thiểu 10 giá trị trung gian không tăng, 450 đến 1.100 ms, tiêu điểm logo; huỷ bằng bánh xe và bằng `mouse.down` giữa trang; giảm chuyển động về 0 sau hai khung, không giá trị trung gian | Đạt |
| 3 | Số lăn, không chờ `networkidle`, bộ ghi mỗi khung: `textContent` sáu ô luôn đúng chuỗi cuối (tính từ `lib/mock-data`); cột ở 0 khi `run`, có vị trí giữa cho mọi chữ số, dừng đúng `-(10 + d) * line-height`; gỡ `data-roll` không sớm hơn `run + 70 * (n - 1) + 1.050` ms; cao ô lệch tối đa 1 px. Ba khung nhìn (DEV-3): 1440 x 1300 (ô trong khung lúc hydrate), 1440 x 900 và 390 x 844 (ô dưới mép, cuộn tới). Giảm chuyển động: không mẫu nào có `data-roll`. Hồi quy (1.7): bơm `transitionend` `elapsedTime` 0 30 ms sau `run` của mỗi ô, `data-roll` vẫn chỉ gỡ khi cột dừng thật | Đạt |
| 4 | Hiện dần `/gioi-thieu` 1440 x 900 và `/portfolio` (Nhà đầu tư) 390 x 844: mọi lần `pending` có `top >= innerHeight`; cuộn tới đáy hết `pending`, `in`; có mẫu `opacity` giữa 0,05 và 0,95 cùng `translate` khác 0; Tab vào đích đang chờ thì `done` ngay; không phần tử có `id` nào nhận trạng thái; giảm chuyển động không lần ghi nào | Đạt |
| 5 | `/vault` (Giao dịch viên) 1440 x 900: đúng một `[data-title-fade]` là `main h1`; cuộn 500 px thì `opacity` 0, `--hp` 1, `filter` `none`; cuộn về 0 thì `opacity` 1; đổi sang `/draft` thì `h1` mới nhận thuộc tính | Đạt |
| 6 | Chuyển trang: bọc `startViewTransition` đếm lần gọi; `/` sang `/draft` sang `/transactions` mỗi lần tối thiểu một lần gọi, `::view-transition-old(` có thời lượng tối đa 200 ms, không hoạt ảnh trên `root`; từ `/vault` đã cuộn có `::view-transition-group(shell-header)`; bước rê chuột giữ bong bóng gợi ý menu 3,5 s rồi đổi trang vẫn không bị bỏ (DEV-2); giảm chuyển động không hoạt ảnh nào thời lượng lớn hơn 0 | Đạt |
| 7 | Sáu màn ở hai bề rộng, mở, cuộn tới đáy, về đầu: 0 lỗi console, 0 `pageerror`, 0 thông điệp hydrate | Đạt |

Mốc hydrate ca 3 in trong log (lượt 3): `1440x1300: hydrate 423 ms`, `1440x900: 409 ms`, `390x844: 298 ms`; cả ba lần `opacity`
sáu ô ở mốc đó đều 0,00 (kiểu vào CSS còn trong thời gian trễ), nên nhánh "có ô chưa hiện thì phải có `run`" là nhánh được kiểm.

### 1.3 Unit `fe-ux-08.test.ts` (4 nhóm, 23 ca)

Nhóm 1 mã nguồn (6 ca): cờ `viewTransition` trong khối `experimental`; `header.tsx` có `ViewTransition` từ `react` với
`name="page-content"`, `share="page-out"`, `exit="page-out"`, `RevealOnScroll`, `data-title-fade`, giữ phần 07b; `landing-chrome.tsx`
không còn `behavior: 'smooth'`, mỗi khung `instant`, `STOP_EVENTS` đủ bốn loại, huỷ khung chờ; `focusin` và gỡ; lọc `transitionend`
theo `translate` của `::before`; hai khai báo `content` đủ 20 dòng; `z-index: 2` của nhóm `shell-header`; keyframes chỉ `opacity`,
`translate`; không mã màu. Nhóm 2 hàm thuần (8 ca: `isBelowFold`, `revealDelay`, `revealKind`, `shouldRoll`, `rollCells`,
`scrollDuration`, `easeInOutCubic`, `tweenTop`), nhập từ đúng tệp chứa. Nhóm 3 `RollingValue` dựng ở máy chủ, 6 chuỗi (6 ca):
`textContent` bằng chuỗi vào, không `data-roll`. Nhóm 4 `/gioi-thieu` dựng ở máy chủ (3 ca): đúng 6 ô `data-reveal="gust"` chứa
số lăn đúng chữ; `section` có `id` không có `data-reveal`; máy chủ không ẩn gì.

```text
$ cd app && npx vitest run test/fe-ux-08.test.ts
 ✓ test/fe-ux-08.test.ts (23 tests)
```

### 1.4 Gây lỗi có chủ đích (requirements mục 5, phần Supervisor)

Script ngoài repo: mỗi lô sửa mã đã commit, build vào `.next-mut`, mở máy chủ mock mới cổng 3600, chạy đúng ca, rồi
`git checkout -- src tsconfig.json` (DEV-12). M3 chỉ chạy unit. M7 thêm cho phần sửa ngoài danh sách trắng.

| Điểm | Sửa | Đỏ ở |
|---|---|---|
| M1 | bỏ điều kiện `isBelowFold` (ẩn cả đích đang thấy) | e2e ca 4 |
| M2a | bước cuộn `behavior: 'instant'` thành `'auto'` | e2e ca 2 |
| M2b | bỏ nhánh giảm chuyển động của `toTop` | e2e ca 2 |
| M3 | `RollingValue` ghi cột chữ số vào DOM | unit nhóm 3 (6 ca), nhóm 4 (ô số liệu đúng chữ) |
| M4a | bỏ `transition` của cột số | e2e ca 3 ("bắt đầu ở 0": cột nhảy thẳng tới đích) |
| M4b | bỏ dòng `translate` của trạng thái `run` | e2e ca 3 ("có vị trí giữa") |
| M5 | gỡ `data-roll` khi chữ số đầu tiên xong | e2e ca 3 ("không gỡ sớm") |
| M6 | `.hint` về `bottom: 18px` | e2e ca 1 |
| M7 | `hover-hint.tsx` về bản mốc | e2e ca 6 ("Transition was skipped") |

### 1.5 `cf:build` và kiểm tay bản dựng OpenNext

```text
$ cd app && npm run cf:build
  OpenNext build complete.
EXIT=0
$ WRANGLER_SEND_METRICS=false npx wrangler dev --local --port 8787 --ip 127.0.0.1 --var USE_MOCK_DB:true
  [wrangler:info] Ready on http://127.0.0.1:8787
```

Không đưa khoá vào lệnh; không có `.env` hay `.dev.vars` cho wrangler (chạy bằng dữ liệu mock). Kiểm bằng script Playwright ngoài
repo, 1440 x 900: mở `/gioi-thieu` (200), bấm "Vào hệ thống" vào `/` (h1 "Tổng quan"), đổi trang hai lần qua thanh bên sang
`/draft` ("Lập lệnh") và `/transactions` ("Giao dịch toàn hệ thống"). Mỗi lần đổi trang có hoạt ảnh chuyển trang:
`::view-transition-old(page-content) 180`, `::view-transition-group(shell-header) 180`, cặp `old`, `new(shell-header) 180`,
`::view-transition-group(root) 0`. Ảnh `opennext_*.png` gửi kèm.

Lỗi duy nhất: `pageerror@/gioi-thieu e is not defined` tại `/gioi-thieu:1:3466` (lần tải đầu; đổi trang sau đó không thêm lỗi).
Chạy cùng script trên `cf:build` của mốc `373d7aa` (worktree riêng, cổng 8788): đúng lỗi đó, cùng vị trí; mốc không có hoạt ảnh
chuyển trang (`vt []`). Lỗi nằm ở đoạn script dựng sẵn trong HTML (next-themes) sau khi wrangler rút gọn, không thuộc tệp của task;
bản `next start` không có lỗi này (mục 3.4, ca 7). Đưa lên 0.2.

### 1.6 Khuôn checkpoint

```text
$ node scripts/check-checkpoint.mjs docs/CHECKPOINT_FEUX08.md docs/fe-ux-08-chuyen-dong/requirements.md
ĐẠT     docs/CHECKPOINT_FEUX08.md
  mục 0: 39/60 dòng, bảng đối chiếu 14 dòng / 14 điều kiện, 14 ✅ 0 🔶 0 ❌, cả tệp 396/800 dòng
```

### 1.7 CI của PR: job C đỏ ở ca 3 và bản sửa

Job "C - phan nang (KHONG chan hop nhat)" chạy `run-local-all.sh build e2e` trên GitHub. Hai lượt đầu (`dea9c66`, `0b79e1b`) đỏ ở đúng
một ca: `fe-ux-08` ca 3, "1440x900 ô 1 không gỡ sớm" (`data-roll` gỡ 40 ms sau `run`, kỳ vọng tối thiểu 1.050 ms). Mọi ca khác
đạt, gồm `fe-ux-07a` ca 2. Trên máy không tái hiện được (8 lượt thường, 8 lượt bật trace, 5 lượt CPU chậm 6 lần). Lượt 2 có nhật
ký theo ô (commit `0b79e1b`, chỉ sửa test):

```text
[1161,"reveal","pending","in"] [1162,"roll",null,"ready"] [1251,"roll","ready","run"]
[1277,"transitionrun","translate::before","0"] [1305,"transitionend","translate::before","0"]
[1305,"roll","run",null] [1335,"transitioncancel","translate::before","0"]
```

Chromium trên CI bắn thêm một `transitionend` (`translate`, `::before`, `elapsedTime` 0) ngay sau khi cột chạy, trong khi chuyển tiếp
1,1 s thật vẫn chạy (bị huỷ sau khi `data-roll` đã gỡ). `RollingValue` tính nó là cột đã dừng. Sửa: `onEnd` bỏ qua sự kiện có
`elapsedTime * 1000 < ROLL_MS - 100` (DEV-13). Bằng chứng:

- Bước hồi quy mới của ca 3 (bơm đúng sự kiện đó 30 ms sau `run`) ĐỎ trên bản build cũ với đúng triệu chứng CI:
  `1440x1300 sự kiện kết thúc giả ô 1 (nhật ký [[556,0,"roll",null,"ready"],[903,0,"roll","ready","run"],[934,0,"transitionend","translate::before","0"],[934,0,"roll","run",null]]) không gỡ sớm`.
- Trên bản build có sửa: `fe-ux-08-chuyen-dong.spec.ts` 7/7 đạt; ca 3 lặp 4 lần đạt; unit `fe-ux-08.test.ts` 23 đạt (nhóm 1 thêm
  một dòng khoá bộ lọc `elapsedTime`); `tsc`, `eslint` sạch.
- Bộ đầy đủ ở 1.1 chạy trước bản sửa; bản sửa chỉ đổi `rolling-value.tsx` (một điều kiện, một hằng), ca 3 và một dòng unit. JS
  `/gioi-thieu` tăng thêm vài chục byte so mục 3.2, chưa đo lại; còn xa trần (+1.802 trên 2.560 B).

---

## 2. Thay đổi

### 2.1 Hiện dần (QĐ-1) và số lăn (QĐ-3)

- `RevealOnScroll({ scope, targets })` (DEV-4): không giao diện; trong effect lấy đích ngoài cùng, bỏ đích có `id`, chỉ gắn
  `data-reveal-state="pending"` cho đích có kích thước và `isBelowFold`; một `IntersectionObserver` (`threshold 0.08`,
  `rootMargin '0px 0px -6% 0px'`) mỗi vùng; đợt giao khung sắp theo `top`, `left`, đặt `--rd` theo `revealDelay`, `in`;
  `animationend` thì `done` và gỡ `--rd`; `focusin` vào đích đang chờ thì `done` ngay; dọn thì trả đích còn chờ về thường.
  Kiểu vào ghi vào `data-reveal-kind` (DEV-7). Giảm chuyển động: không gắn gì.
- `RollingValue({ text })`: mỗi chữ số một `span[data-digit]` chứa đúng chữ số đó (`textContent` luôn đúng); cột vẽ bằng `::before`.
  Ô trong khung lúc hydrate: tìm kiểu vào CSS của ô bằng trễ lớn hơn 0 trong `getAnimations()` (DEV-6), bắt đầu đúng lúc kiểu vào
  bắt đầu. Ô dưới mép: `MutationObserver` chỉ thuộc tính `data-reveal-state`, đợi `in` rồi chờ `--rd`. Đếm `transitionend` của
  `translate` trên `::before` theo từng chữ số; đủ thì gỡ `data-roll`; lưới an toàn `1.100 + 70 * (n - 1) + 300` ms. Không `setState`.
- `globals.css`: `[data-reveal-state="pending"]` ẩn; ba keyframes `reveal-lift`, `reveal-gust`, `reveal-title` chỉ `opacity`,
  `translate`; cột số `height: 1lh` (DEV-10), chữ thật trong suốt, `::before` hai khai báo `content` (bản thứ hai có chữ thay thế
  rỗng), `run` dịch `calc(var(--d) * -1lh - 10lh)` trong 1,1 s `var(--ease-wind)` trễ `var(--od)`.

### 2.2 `/gioi-thieu` (QĐ-2, QĐ-7)

- `data-reveal="title"` trên khối tiêu đề `SectionHead`; `data-reveal="lift"` trên lưới bước, ba thẻ dự án, lưới vai, thẻ tin cậy,
  khối cuối; không trên `section` có `id`. Sáu ô số liệu `data-reveal="gust"` và `--i`, kiểu vào CSS `.kpiIn:not([data-reveal-state])`
  0,8 s trễ `0,45 s + i * 0,07 s` (chạy trước hydrate, không chạy lại vì `RevealOnScroll` gắn thuộc tính thì quy tắc thôi khớp).
- Sáu giá trị qua prop `value` của `Kpi` (`Kpi` không sửa); `integer`, `oneDecimal` được `export` cho unit.
- `.hint` `bottom: calc(36px + 8px)`, từ 760 px `calc(56px + 8px)`; `data-scroll-hint` là móc kiểm thử (ngoại lệ ghi ở danh sách trắng).

### 2.3 Về đầu trang (QĐ-5), tiêu đề màn (QĐ-4), chuyển trang (QĐ-6)

- `toTop`: bỏ `scrollTo({ behavior: 'smooth' })` cũ; vòng `requestAnimationFrame` gọi `tweenTop` và
  `scrollTo({ top, behavior: 'instant' })` (vượt `scroll-behavior: smooth` của `html`); thời lượng `scrollDuration` 500 đến
  1.000 ms; dừng khi `wheel`, `touchstart`, `pointerdown` ngoài nút, `keydown` (`STOP_EVENTS`, DEV-9); tiêu điểm về logo
  `preventScroll`; giảm chuyển động `instant` một lần; gỡ khi rời trang.
- `header.tsx`: trong effect tiến độ của 07b, `h1` đầu tiên trong `main` nhận `data-title-fade` và `--hp` cùng giá trị; đổi trang
  thì gỡ khỏi `h1` cũ. Lớp `[view-transition-name:shell-header]` trên `header`. `ShellMain` bọc `<div data-page-enter>` bằng
  `ViewTransition` có tên (DEV-1) và đặt `RevealOnScroll` cho thẻ, ô của màn vận hành.
- `globals.css`: `:root { view-transition-name: none }`; ảnh cũ `.page-out` mờ 0,18 s `ease-in`, dịch lên 8 px, `z-index: 1`;
  nhóm và ảnh mới `.page-out` không hoạt ảnh (nội dung mới vẫn vào bằng `rise`); nhóm `shell-header` `z-index: 2` 0,18 s;
  giảm chuyển động tắt mọi `::view-transition-*(*)`.
- Không mã dư thừa: không hằng, hàm, import, keyframes nào không dùng (`tsc`, `eslint` xanh ở 1.1; các keyframes mới đều được
  gọi ở khối FE-UX-08); không gói npm mới (7a1 không có `package*.json`).

### 2.4 Logic giữ (QĐ-8)

Không đổi chữ, số, thứ tự, quyền, liên kết của màn nào; số action 28/28 khớp (mục 3.4). `Kpi`, `header-progress.ts`,
`app-layout.tsx`, test và e2e có sẵn không sửa (7a1 chỉ liệt kê `hover-hint.tsx` ngoài danh sách trắng, mục 6).

---

## 3. Số đo

### 3.1 Gợi ý cuộn (QĐ-7)

Đo bằng script Playwright ngoài repo trên bản build mốc và bản build nhánh, `/gioi-thieu` mới tải. Toạ độ theo trang (px).
`khe ô` = đỉnh hàng ô số liệu trừ đáy gợi ý; `khe nút` = đỉnh gợi ý trừ đáy hàng nút màn đầu.

| Bề rộng | Mốc: gợi ý top..bottom | Mốc khe ô | Sau: gợi ý top..bottom | Sau khe ô | Sau khe nút | Chồng mốc / sau |
|---|---|---|---|---|---|---|
| 1440 x 900 | 1.172,2..1.212,2 | -38 | 1.126,2..1.166,2 | 8 | 6 | có / không |
| 1100 x 900 | 1.143,6..1.183,6 | -38 | 1.097,6..1.137,6 | 8 | 6 | có / không |
| 760 x 900 | 938,8..978,8 | -38 | 892,8..932,8 | 8 | 6 | có / không |
| 759 x 900 | 909,1..949,1 | -18 | 883,1..923,1 | 8 | 26 | có / không |
| 390 x 844 | 793..833 | -18 | 767..807 | 8 | 26 | có / không |

### 3.2 JS theo byte (QĐ-9)

`tools/20261104_do_moc_measure.js` (sha256 `6079a0d679000d4c2bbe559d5a3eb90d362bb018243d45c0888f2fad26cdae1c`) cho 28 đường dẫn;
cộng gzip (zlib mặc định) mọi phản hồi script khi mở trang, 1440 Sáng. "Mốc riêng" là bản build `373d7aa` dựng lại trong worktree
riêng ngay trước khi đo "sau"; cột "mốc" là lần đo ở bước 2. Trần: trang có khung +2.048 B, `/gioi-thieu` +2.560 B.

| Trang | Mốc | Mốc riêng | Sau | Chênh so mốc riêng | Số tệp script mốc / sau |
|---|---|---|---|---|---|
| `/` | 572.919 | 572.919 | 574.140 | +1.221 | 20 / 20 |
| `/draft` | 472.109 | 472.108 | 473.298 | +1.190 | 19 / 19 |
| `/transactions` | 553.574 | 553.573 | 554.784 | +1.211 | 20 / 20 |
| `/distribution` | 480.866 | 480.868 | 482.054 | +1.186 | 20 / 20 |
| `/vault` | 470.845 | 470.844 | 472.046 | +1.202 | 19 / 19 |
| `/recall` | 483.307 | 483.302 | 484.497 | +1.195 | 20 / 20 |
| `/config` | 478.690 | 478.689 | 479.881 | +1.192 | 20 / 20 |
| `/wallet-binding` | 464.186 | 464.189 | 465.403 | +1.214 | 19 / 19 |
| `/demo-payment` | 464.854 | 464.853 | 466.069 | +1.216 | 19 / 19 |
| `/mint` | 466.002 | 466.006 | 467.219 | +1.213 | 19 / 19 |
| `/assets` | 488.778 | 488.778 | 489.993 | +1.215 | 21 / 21 |
| `/kyc` | 463.756 | 463.756 | 464.988 | +1.232 | 19 / 19 |
| `/audit` | 457.845 | 457.845 | 459.079 | +1.234 | 19 / 19 |
| `/reconciliation` | 464.773 | 464.773 | 465.991 | +1.218 | 19 / 19 |
| `/transactions/[id]` | 463.889 | 463.889 | 465.093 | +1.204 | 19 / 19 |
| `/approvals` | 467.383 | 467.382 | 468.602 | +1.220 | 19 / 19 |
| `/approvals/[id]` | 467.721 | 467.719 | 468.944 | +1.225 | 19 / 19 |
| `/portfolio` | 469.067 | 469.073 | 470.271 | +1.198 | 19 / 19 |
| `/trade` | 492.749 | 492.749 | 493.936 | +1.187 | 20 / 20 |
| `/orders` | 550.685 | 550.682 | 551.905 | +1.223 | 20 / 20 |
| `/orders/[id]` | 464.624 | 464.625 | 465.837 | +1.212 | 19 / 19 |
| `/withdraw` | 487.004 | 487.004 | 488.209 | +1.205 | 20 / 20 |
| `/tokens/WPT` | 464.294 | 464.299 | 465.515 | +1.216 | 19 / 19 |
| `/wallet` | 468.201 | 468.201 | 469.392 | +1.191 | 19 / 19 |
| `/account` | 459.120 | 459.119 | 460.340 | +1.221 | 19 / 19 |
| `/seller` | 469.275 | 469.275 | 470.466 | +1.191 | 19 / 19 |
| `/seller/transactions` | 550.903 | 550.902 | 552.122 | +1.220 | 20 / 20 |
| `/seller/withdraw` | 480.026 | 480.029 | 481.213 | +1.184 | 20 / 20 |
| `/gioi-thieu` | 397.335 | 397.335 | 399.137 | +1.802 | 17 / 17 |

Số chunk JS theo QĐ-9: `/` 20 / 20, `/portfolio` 19 / 19, `/gioi-thieu` 17 / 17. Ràng buộc 07a giữ: `/gioi-thieu` 399.137 B nhỏ hơn
`/account` 460.340 B (ca có sẵn `fe-ux-07a` đạt ở 1.1). Phần tăng của khung chủ yếu là `RevealOnScroll`, `motion-math.ts` và mã
`ViewTransition` của React khi bật cờ; `landing-motion.ts` tách riêng nên khung không kéo theo hàm chỉ trang giới thiệu dùng (DEV-5).

### 3.3 CSS (QĐ-9)

```text
$ gzip -9c <tệp> | wc -c          (tệp CSS lớn và tệp CSS module của /gioi-thieu trong .next/static/chunks)
  CSS dùng chung:   mốc 21.229 B   sau 21.741 B   (+512)
  CSS /gioi-thieu:  mốc  1.355 B   sau  1.441 B   (+86)
```

Tổng +598 B, trong trần 1.536 B.

Đích hiện dần còn `pending` 800 ms sau `networkidle`, chưa cuộn (script ngoài repo, máy chủ mock mới từ bản build nhánh):
`/gioi-thieu` 20 (1440 x 900) và 18 (390 x 844); `/` 0 và 2; `/draft` 1 và 2; `/approvals` 1 và 2; `/reconciliation` 0 và 2;
`/assets`, `/portfolio`, `/tokens/WPT`, `/account` 0 và 1; 17 đường dẫn còn lại 0 và 0 (màn ngắn, không đích nào dưới mép).

### 3.4 Action, lỗi, hydrate (28 đường dẫn)

Cùng script đo, mốc và sau: `status` 200, số action khớp 28/28 (ví dụ `/draft` 3, `/vault` 3, `/approvals` 3, `/seller/withdraw` 2),
`hydration` 0, `consoleErrors` 0, `pageErrors` 0 ở mọi đường dẫn. Log `measure-moc.log`, `measure-sau.log` gửi kèm.

---

## 4. DEVIATION so với spec

1. **DEV-1 `ViewTransition` có tên (QĐ-6), Sếp duyệt.** Spec mô tả `ViewTransition key={pathname}` không tên với `exit="page-out"`.
   Trên bản dựng thật không có lần gọi `startViewTransition` nào: mỗi trang tự dựng `AppLayout`, nên `ViewTransition` nằm trong
   cây DOM bị xoá cả khối, React không kích hoạt `exit` cho nó. Thêm `name="page-content"` và `share="page-out"` để React ghép cặp
   cũ mới qua hai trang; `enter`, `update`, `default` vẫn `none`; CSS tắt hoạt ảnh nhóm và ảnh mới của `.page-out` nên nội dung mới
   vẫn vào bằng `rise` đúng một lần (`fe-ux-01c-chuyen-dong` có sẵn đạt). Hỏi Sếp, Sếp chọn "Đặt tên ViewTransition".
2. **DEV-2 sửa `components/layout/hover-hint.tsx` (ngoài danh sách trắng), Sếp duyệt.** Khi bong bóng gợi ý menu (Base UI Tooltip,
   rê 3 s) đang mở, lớp phủ chuyển trang che con trỏ, `mouseleave` làm tooltip đóng bằng `flushSync`, và `flushSync` hết hoạt ảnh đóng;
   React thấy việc đồng bộ trước khi xong thì gọi `skipTransition()` ("Transition was skipped"). Sửa: bỏ `mouseleave` khi
   `:active-view-transition` khớp; `pointerdown` (bắt ở `document`) đóng và gỡ tooltip ngay qua `actionsRef` trước khi điều hướng.
   Hành vi gợi ý ngoài lúc chuyển trang giữ nguyên. Có bước kiểm hồi quy ở e2e ca 6 và điểm gây lỗi M7.
3. **DEV-3 khung nhìn ca 3.** Spec ghi 1440 x 900 cho nhánh ô trong khung lúc hydrate; màn đầu `/gioi-thieu` cao 1.212 px nên ở
   1440 x 900 hàng ô nằm dưới mép. Ca 3 chạy 1440 x 1300 cho nhánh trong khung, giữ 1440 x 900 và 390 x 844 (cuộn tới) cho nhánh dưới mép.
4. **DEV-4 prop `targets` của `RevealOnScroll`.** Một thành phần dùng cho hai vùng: `/gioi-thieu` (`[data-reveal]`) và màn vận hành
   (`[data-kpi], [data-slot="card"]`), thay vì cứng bộ chọn trong thành phần.
5. **DEV-5 tách `landing-motion.ts`** (QĐ-9 cho phép): `shouldRoll`, `rollCells`, `scrollDuration`, `easeInOutCubic`, `tweenTop`;
   `motion-math.ts` chỉ còn hàm khung dùng (`isBelowFold`, `revealDelay`, `revealKind`). Unit nhập từ đúng tệp.
6. **DEV-6 nhận kiểu vào của ô bằng trễ lớn hơn 0** trong `getAnimations()` (tên keyframes CSS module bị băm, không so tên được).
7. **DEV-7 `data-reveal-kind`.** `revealKind` ghi kết quả vào thuộc tính riêng, không ghi đè `data-reveal` khai báo ở mã nguồn.
8. **DEV-8 e2e đọc chuỗi lợi suất từ nguồn.** Chuỗi cuối hai ô lợi suất lấy bằng biểu thức chính quy từ `issue-terms.ts` (hằng
   không `export`), các ô khác từ `lib/mock-data` và `integer`, `oneDecimal`; không viết cứng.
9. **DEV-9 mảng `STOP_EVENTS`** cho bốn loại sự kiện dừng (gắn, gỡ cùng một chỗ), thay vì bốn lời gọi riêng.
10. **DEV-10 `1lh`** cho cao cột số và bước dịch, thay vì đọc `line-height` bằng JS: cột luôn khớp dòng chữ ở mọi cỡ chữ.
11. **DEV-11 sai số đã biết của QĐ-4**, như spec: `progressRange` đo `h1` bằng `getBoundingClientRect`, đổi cỡ cửa sổ lúc `--hp`
    lớn hơn 0 thì `range` ngắn đi tối đa khoảng 18 px. Chấp nhận, không sửa `header-progress.ts`.
12. **DEV-12 lớp phủ chuyển trang chặn bấm chuột trong 0,18 s** (hành vi của View Transitions), như spec đã chấp nhận. Lưu ý thêm:
    build với `NEXT_DIST_DIR` khác `.next` làm Next tự sửa `app/tsconfig.json`; script đo và gây lỗi trả lại tệp đó, nhánh không chứa thay đổi nào ở `tsconfig.json`.

13. **DEV-13 lọc `transitionend` theo thời lượng.** Spec lọc theo `propertyName` và `pseudoElement`; thêm điều kiện
    `elapsedTime` không ngắn hơn thời lượng cột quá 100 ms, vì Chromium trên CI bắn sự kiện kết thúc `elapsedTime` 0 khi cột vừa
    chạy (mục 1.7). Lưới an toàn `1.100 + 70 * (n - 1) + 300` ms giữ nguyên.

## 5. Ảnh, đoạn quay (gửi kèm, không commit)

Chụp trên tiến trình mock MỚI khởi động từ bản build nhánh `0992e68` với đủ biến `webServer.env`, `deviceScaleFactor: 2`.

- `/gioi-thieu` 1440: `gioi_thieu_1440_light_so_dang_lan.png`, `gioi_thieu_1440_dark_so_dang_lan.png` (giữa lúc số lăn, Sáng, Tối),
  `gioi_thieu_1440_the_dang_hien.png` (nhóm thẻ dự án đang hiện, `opacity` giữa 0,3 và 0,8), `gioi_thieu_1440_the_xong.png`,
  `gioi_thieu_1440_so_xong.png`.
- Gợi ý cuộn trước, sau: `goi_y_*.png` năm bề rộng gồm 390 px đáy màn đầu (bản mốc ở `moc-anh/`).
- `/vault` (Giao dịch viên) 1440: `vault_1440_hp_0.png`, `vault_1440_hp_05.png`, `vault_1440_hp_1.png`.
- Đoạn quay: `quay_ve_dau_trang.webm` (bấm "Về đầu trang" từ đáy), `quay_doi_trang.webm` (`/` sang `/draft`).
- OpenNext: `opennext_*.png`.

## 6. Lệnh tasks bước 7 và tự đánh giá

Chạy trên HEAD `0992e68` sau `git fetch` (`origin/release/ui-v2` là `373d7aa`):

| Lệnh | Kỳ vọng | Kết quả |
|---|---|---|
| 7a1 tệp ngoài danh sách trắng | rỗng | `app/src/components/layout/hover-hint.tsx` (DEV-2, Sếp duyệt) |
| 7a2 tệp bị xoá | rỗng | rỗng |
| 7a3 `next.config.ts`, `globals.css` | `1 0`, `N 0` | `1 0`, `103 0` |
| 7a4 dòng đổi `next.config.ts` | một dòng | `+    viewTransition: true,` |
| 7b1, 7b2 mã màu | rỗng | rỗng |
| 7c ký tự cấm ở dòng thêm mới | rỗng | rỗng |
| 7d chữ tiếng Việt bị xoá | rỗng | rỗng |
| 7e ký tự cấm ở tệp mới | rỗng | rỗng |

Ba luật kiến trúc: task chỉ chạm giao diện, không gọi chuỗi, không ký, không kiểm quyền mới.

- [x] Mọi call chain qua ILedgerPort (không đổi)
- [x] Mọi ký qua ISigner (không đổi)
- [x] Mọi kiểm quyền qua RBAC (không đổi)

Khuôn checkpoint: đạt (mục 1.6).
