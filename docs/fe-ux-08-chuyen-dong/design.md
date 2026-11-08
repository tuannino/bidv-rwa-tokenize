# FE-UX-08: thiết kế

## 1. Hiện trạng (`release/ui-v2` @ `373d7aa`)

| Phần | Hiện tại | Bản chốt | FE-UX-08 |
|---|---|---|---|
| Vào màn có khung | `rise` 0,5 s trên `[data-page-enter]` (`globals.css:232-264`) | Từng khối con của `main.content` vào theo kiểu, trễ theo vị trí (`ui.js:259-325`) | Giữ `rise` cho phần đang thấy; khối dưới mép hiện dần khi cuộn tới (QĐ-1) |
| `/gioi-thieu` khi cuộn | Không có hiện dần; thị sai trời, ảnh thẻ (`landing.module.css:126-145`) | `data-reveal` trên tiêu đề, thẻ, ô (`index.html:172-223`) | `data-reveal` trên khối (QĐ-2), giữ thị sai |
| Ô số liệu `/gioi-thieu` | Số tĩnh | Số lăn kiểu đồng hồ đo (`ui.js:269-280`) | Số lăn, `textContent` luôn đúng (QĐ-3) |
| Tiêu đề màn | Đứng yên | Mờ, nâng, thu nhỏ, nhoè theo `--hp` (`shell.css:357`) | Mờ, nâng, thu nhỏ; không nhoè; chỉ `h1` (QĐ-4) |
| Đổi trang | Thay ngay, nội dung mới `rise` | `@view-transition` cả trang, cũ trượt trái mờ 0,28 s, mới trượt vào 0,55 s, thanh bên và thanh đầu đặt tên riêng (`c.css:517-523`) | Chỉ nội dung cũ mờ 0,18 s, mới giữ `rise`; không chụp cả trang (QĐ-6) |
| Về đầu trang | `scrollTo` mượt gốc, nhìn như nhảy | Không có | Hoạt ảnh tự viết 0,5 đến 1 s, huỷ khi cuộn tay (QĐ-5) |
| Gợi ý cuộn | Bị ô số liệu đè, lộ giữa ô 3 và 4 | Nằm trên hàng ô | Dời lên trên hàng ô (QĐ-7) |

## 2. Cấu trúc

```
components/motion/
  motion-math.ts       hàm thuần: isBelowFold, revealDelay, revealKind, shouldRoll, rollCells,
                       scrollDuration, easeInOutCubic, tweenTop
  landing-motion.ts    (tuỳ chọn, QĐ-9) nhận shouldRoll, rollCells, scrollDuration, easeInOutCubic,
                       tweenTop nếu tách khỏi motion-math.ts
  reveal-on-scroll.tsx 'use client'; RevealOnScroll({ scope }): null
                       useEffect: reduce thì thoát; tìm gốc = document.querySelector(scope);
                       đích = gốc.querySelectorAll(bộ chọn) lọc ngoài cùng, không id, có khung hình;
                       đích dưới mép: data-reveal-state="pending", observe;
                       callback: sắp, tính --rd, data-reveal-state="in", unobserve;
                       animationend: "done"; cleanup: disconnect, gỡ trình nghe
  rolling-value.tsx    'use client'; RollingValue({ text }): <span data-rolling> ...cells </span>
                       useEffect: tìm ô cha [data-kpi]; quyết định shouldRoll; chạy ready rồi run;
                       đủ transitionend của mọi chữ số (translate, ::before) thì gỡ data-roll
```

- `RevealOnScroll` và `RollingValue` trao đổi qua DOM, không qua context. Ô dưới mép: `RollingValue` theo dõi thuộc tính `data-reveal-state` của ô cha (`[data-kpi]`) bằng `MutationObserver` (chỉ thuộc tính đó, ngắt khi xong) và bắt đầu lăn sau khi nó thành `in`, chờ đúng `--rd` của ô (như QĐ-3). Ô trong khung nhìn lúc hydrate: theo QĐ-3 (đọc `getAnimations()`, không chờ `animationstart` vì sự kiện có thể đã qua). Ô đã hiện lúc hydrate (`opacity` tối thiểu 0,05 và trong khung nhìn): không lăn. Ô chuyển thẳng `pending` sang `done` (do `focusin`, QĐ-1): không lăn, ngắt `MutationObserver`.
- Kết thúc lăn: `RollingValue` đếm `transitionend` theo từng `span[data-digit]` (lọc `propertyName === 'translate'`, `pseudoElement === '::before'`), gỡ `data-roll` khi đủ số chữ số; hẹn giờ an toàn tính từ lúc gắn `run` bằng `1100 + 70 * (số chữ số - 1) + 300` ms.
- Bộ chọn đích trong khung: `[data-kpi], [data-slot="card"]`; ở `/gioi-thieu`: `[data-reveal]`. Truyền qua prop `targets` hoặc suy từ `scope`, dev chọn, ghi checkpoint.
- `header.tsx`:

```
ShellMain:
  <main inert={open} ...>          (header có lớp [view-transition-name:shell-header], QĐ-6)
    <ViewTransition key={pathname} enter="none" exit="page-out" update="none" default="none">
      <div data-page-enter>{children}</div>
    </ViewTransition>
    <RevealOnScroll key={pathname} scope="[data-page-enter]" />
  </main>

Header effect (07b): tick() ghi --hp lên header VÀ lên titleEl (h1 đầu tiên trong main),
  titleEl.toggleAttribute('data-title-fade', true) lúc gắn; cleanup gỡ thuộc tính và --hp
```

- `globals.css`, khối mới cuối tệp (chỉ thêm):

```
/* FE-UX-08 */
[data-reveal-state="pending"] { opacity: 0; }
[data-reveal-state="in"][data-reveal-kind="lift"]  { animation: reveal-lift .8s var(--ease-wind) var(--rd, 0s) both; }
[data-reveal-state="in"][data-reveal-kind="gust"]  { animation: reveal-gust .8s var(--ease-wind) var(--rd, 0s) both; }
[data-reveal-state="in"][data-reveal-kind="title"] { animation: reveal-title .7s var(--ease-wind) var(--rd, 0s) both; }
  (`data-reveal-kind` do RevealOnScroll gắn theo revealKind; tên thuộc tính tuỳ dev, ghi checkpoint)
@keyframes reveal-lift  { from { opacity: 0; translate: 0 22px; } }
@keyframes reveal-gust  { from { opacity: 0; translate: -24px 0; } }
@keyframes reveal-title { from { opacity: 0; translate: 0 16px; } }
[data-title-fade] { opacity: calc(1 - var(--hp, 0) * 1.15); translate: 0 calc(var(--hp, 0) * -16px);
  scale: calc(1 - var(--hp, 0) * .06); transform-origin: left center; }
/* kiểu ô chữ số CHỈ khi có data-roll; lúc thường là chữ thường */
[data-rolling][data-roll] [data-digit] { position: relative; display: inline-block; overflow: hidden; height: 1lh;
  vertical-align: bottom (hoặc giá trị dev đo được giữ đúng đường chân chữ); -webkit-text-fill-color: transparent; }
[data-rolling][data-roll] [data-digit]::before { content: "0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9\A 0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9";
  content: "0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9\A 0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9" / ""; white-space: pre; -webkit-text-fill-color: currentColor;
  position: absolute; inset: 0 0 auto 0; translate: 0 0; }
[data-rolling][data-roll="run"] [data-digit]::before { translate: 0 calc(var(--d) * -1lh - 10lh);
  transition: translate 1.1s var(--ease-wind) var(--od, 0ms); }
:root { view-transition-name: none; }
::view-transition-old(.page-out) { animation: page-out .18s ease-in both; }
::view-transition-group(shell-header) { z-index: 2; animation-duration: .18s; }
::view-transition-old(shell-header), ::view-transition-new(shell-header) { animation-duration: .18s; }
@keyframes page-out { to { opacity: 0; translate: 0 -8px; } }
@media (prefers-reduced-motion: reduce) {
  [data-reveal-state] { opacity: 1 !important; translate: none !important; }
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
}
```

  Khối trên là phác thảo, dev được đổi tên, cách viết, miễn giữ hành vi QĐ. Cột số phải đúng màu chữ của giá trị; chứng minh bằng ảnh giữa lúc lăn ở cả bốn sắc ô (`hl`, `leaf`, `gold`, `au`) và ô mặc định, Sáng và Tối. `1lh` cần Chrome 109+, Safari 16.4+, Firefox 120+; nếu dùng `em` thì ghi checkpoint. `--od` (trễ từng cột) đặt bằng `style` trên `span` chữ số lúc chạy.

- `landing.module.css`: `.hint` đổi `bottom` (QĐ-7); thêm `.kpiIn:not([data-reveal-state])` (QĐ-2) với `animation: kpi-in .8s var(--ease-wind) calc(.45s + var(--i) * .07s) both`, `--i` đặt bằng `style` tĩnh ở máy chủ (0 đến 5).
- `landing-chrome.tsx`: `toTop` dùng `scrollDuration`, `tweenTop`; ref giữ `frame` và hàm huỷ; effect cleanup gọi huỷ.

## 3. Kiểm thử mới

`app/test/fe-ux-08.test.ts` (môi trường `node`; `renderToStaticMarkup`, `createElement`; viết ký tự cấm bằng escape `\u00b7`, `\u2014`, `\u2192`):

1. **Mã nguồn:**
   - `next.config.ts` có `viewTransition: true` nằm trong khối `experimental`.
   - `header.tsx` nhập `ViewTransition` từ `react`, có `exit="page-out"`, `enter="none"`, `key={pathname}`, `<RevealOnScroll`, `data-title-fade`, `shell-header`; vẫn có `setProperty("--hp"`, `inert={open}`, `data-page-enter`, `data-horizon`. Mọi so khớp chuỗi trong mã nguồn dùng regex chấp nhận cả hai kiểu nháy (`["']`): `header.tsx` dùng nháy kép, tệp `landing/*` dùng nháy đơn.
   - `landing-chrome.tsx` không còn `behavior: 'smooth'` (cả nháy đơn và kép), có `behavior: 'instant'`, có `addEventListener` và `removeEventListener` cho đủ `wheel`, `touchstart`, `pointerdown`, `keydown`, có `cancelAnimationFrame(`.
   - `reveal-on-scroll.tsx` có `addEventListener('focusin'` và `removeEventListener('focusin'`; `rolling-value.tsx` có `transitionend`, so `propertyName` với `translate` và `pseudoElement` với `::before`.
   - `globals.css` có đúng hai khai báo `content` trong luật `::before` của cột số và CẢ HAI chứa đủ chuỗi "0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9\A 0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9" (20 dòng; so khớp chuỗi đầy đủ, không đếm thô); có `:root` với `view-transition-name: none`, có `::view-transition-old(.page-out)`, có `@keyframes reveal-lift`, `reveal-gust`, `reveal-title`, có `::view-transition-group(shell-header)` chứa `z-index: 2`, có khối giảm chuyển động chứa `::view-transition-old(*)` và `[data-reveal-state]`; các keyframes FE-UX-08 không chứa `transform` hay `filter`.
   - `reveal-on-scroll.tsx`, `rolling-value.tsx`, `landing-chrome.tsx` không `useState(` mới cho hoạt ảnh (đếm `useState(` của `landing-chrome.tsx` bằng đúng số ở merge-base: 2), không `addEventListener('scroll'` trong `reveal-on-scroll.tsx`, `rolling-value.tsx`.
   - Không mã màu (`#hex`, `rgb(`, lớp màu Tailwind cứng) trong ba tệp mới.
2. **Hàm thuần:**
   - `isBelowFold`: `top` bằng `viewportHeight` là `true`, nhỏ hơn 1 px là `false`, âm là `false`.
   - `revealDelay`: đích đầu đợt ở `left` 0 là 0,06; trần 0,6 khi `top - t0` lớn; tăng theo `left` và `index`.
   - `revealKind`: `declared` hợp lệ thì trả đúng; `declared` lạ hoặc rỗng thì `gust` nếu `isKpi`, không thì `lift`.
   - `shouldRoll`: `reduce` luôn `false`; `inView` sai luôn `true` (khi không `reduce`); `inView` đúng thì `opacity` 0 là `true`, 0,05 là `false`, 1 là `false`.
   - `rollCells('412.680')` ra 7 ô, ô 4 là `{ char: '.' }`; `rollCells('148,2')`, `rollCells('3')`, `rollCells('5,8')` đúng.
   - `scrollDuration`: 0 ra 500, 2000 ra 610, 20000 ra 1000, âm ra 500.
   - `easeInOutCubic`: 0 ra 0, 1 ra 1, 0,5 ra 0,5, đơn điệu trên 101 điểm.
   - `tweenTop`: `elapsed` 0 ra `from`, `elapsed` bằng hoặc quá `duration` ra 0 đúng, đơn điệu giảm, không âm.
3. **`RollingValue` dựng ở máy chủ:** với sáu chuỗi của `/gioi-thieu` (tính từ `MOCK_PROJECTS`, `MOCK_WIND_STATS` của `lib/mock-data` và `WPT_ANNUAL_YIELD_PERCENT` qua đúng hàm định dạng `integer`, `oneDecimal` trang đang dùng; nếu hai hàm này đang là hàm cục bộ của `landing-page.tsx` thì xuất chúng ra, ghi checkpoint), `textContent` của markup (bỏ thẻ) bằng đúng chuỗi; mỗi chữ số có `data-digit` và `--d` bằng chữ số; không có `data-roll` ở máy chủ; không lớp `tabular-nums` trong markup; không U+00B7, U+2014, U+2192.
4. **`/gioi-thieu` dựng ở máy chủ (`LandingPage`):** đúng 6 phần tử `[data-kpi]` có `data-reveal="gust"` và chứa `data-rolling`; `section` có `id` không có `data-reveal`; số phần tử `data-reveal="title"` bằng số `SectionHead`; không phần tử nào có `data-reveal-state` (máy chủ không ẩn gì).

`app/e2e/fe-ux-08-chuyen-dong.spec.ts` (chỉ project mock; chờ tải: `networkidle` cộng 1 giây trừ ca 3 ghi khác; đọc kiểu bằng `getComputedStyle`; giá trị chuyển dần đọc bằng `expect.poll`; chặn video như `fe-ux-07a-gioi-thieu.spec.ts`):

| Ca | Kiểm |
|---|---|
| 1 | Gợi ý cuộn `/gioi-thieu` ở 1440, 1100, 760, 759, 390 px (cao 900, 390 cao 844): hộp `[data-scroll-hint]` không giao hộp `[data-kpi]` nào; `kpiRow.top - hint.bottom` tối thiểu 6; `hint.top - ctaRow.bottom` tối thiểu 2 (hàng nút "Khám phá dự án"); `animationName` của `::after` không rỗng và khác `none` |
| 2 | Về đầu trang, 1440 x 900: cuộn xuống đáy bằng `scrollTo({ top, behavior: 'instant' })` (`html:has(.root)` có `scroll-behavior: smooth`), chờ nút hết `inert`, gắn bộ ghi `scrollY` mỗi `requestAnimationFrame` trong trang, bấm: `scrollY` về 0 trong 1300 ms; dãy ghi được có tối thiểu 10 giá trị phân biệt nằm giữa đỉnh và 0, không tăng; thời gian từ bấm tới 0 trong khoảng 450 đến 1100 ms; tiêu điểm là logo (`aria-label` "BIDV RWA Tokenize Platform"). Huỷ: (i) cuộn lại xuống đáy (`instant`), bấm, sau 150 ms `page.mouse.wheel(0, 200)`; 1200 ms sau `scrollY` lớn hơn 0. (ii) Như (i) nhưng thay bánh xe bằng `page.mouse.down()` rồi `up()` tại toạ độ giữa trang (ngoài nút; giả lập bấm kéo thanh cuộn, Playwright không kéo được thanh cuộn gốc); 1200 ms sau `scrollY` lớn hơn 0. (iii) Bấm nút không tự huỷ: lần bấm khởi động vẫn về 0 (đã kiểm ở phần trên). Giảm chuyển động (`reducedMotion: 'reduce'`): bấm, sau hai `requestAnimationFrame` `scrollY` là 0, dãy ghi không có giá trị trung gian |
| 3 | Số lăn, 1440 x 900, KHÔNG chờ `networkidle`: `addInitScript` gắn bộ ghi mỗi `requestAnimationFrame` từ lúc tải tới 3 giây: `textContent` của phần tử giá trị (`[data-kpi] [data-rolling]`) sáu ô và số phần tử `[data-roll="run"]`. Kỳ vọng: mọi mẫu của mỗi ô bằng đúng chuỗi cuối (tính trong test từ `lib/mock-data` và hàm định dạng như unit nhóm 3, không viết cứng; lúc viết spec là `3`, `148,2`, `412.680`, `335.000`, `5,8`, `5,8`); bộ ghi của `addInitScript` dùng `MutationObserver` bắt lần đầu một phần tử trong `[data-rolling]` nhận hoặc rõ ràng không nhận `data-roll` (lấy mốc hydrate bằng lần đầu thấy `data-roll` hoặc, nếu không có, bằng lúc `document.readyState` là `complete` cộng một `requestAnimationFrame`), ghi `performance.now()` và `opacity` tính toán của từng ô ở mốc đó (không thêm thuộc tính đo vào mã chạy thật); nếu có ô có `opacity` dưới 0,05 lúc đó thì phải có tối thiểu một mẫu với `[data-roll="run"]` lớn hơn 0; nếu không có ô nào như vậy (hydrate muộn) thì khẳng định không mẫu nào có `[data-roll]` và in thời điểm hydrate (checkpoint ghi); sau 3 giây không còn `[data-roll]`. Cao hộp `[data-kpi]` và khoảng `span.tabular-nums.bottom - [data-kpi].top` (tính tương đối với ô, để kiểu vào dịch ô không làm sai) từng ô ở một mẫu ngay trước `data-roll`, một mẫu giữa lúc lăn, mẫu cuối lệch nhau tối đa 1 px. Chứng minh cột thật sự lăn (cùng bộ ghi mỗi khung, áp cho mọi ô có `data-roll`): với từng `span[data-digit]` ghi `getComputedStyle(span, '::before').translate` (đổi ra px) và `line-height` của span; ghi thời điểm gắn `run` và thời điểm gỡ `data-roll`. Kỳ vọng: (1) ở mẫu đầu sau `run` vị trí là 0 hoặc gần 0 (lệch dưới nửa dòng); (2) có mẫu giữa mà vị trí nằm hẳn giữa 0 và đích (đích bằng `-(10 + chữ số) * line-height`, lệch 1 px) cho MỌI chữ số; (3) ở mẫu cuối còn `data-roll` vị trí bằng đích lệch 1 px cho mọi chữ số; (4) thời điểm gỡ `data-roll` không sớm hơn `run + 70 * (số chữ số - 1) + 1100 - 50` ms. Đột biến kiểm ở tay Supervisor (requirements mục 5): bỏ `transition` thì (2) đỏ; bỏ dòng `translate` của trạng thái `run` thì (2), (3) đỏ; gỡ `data-roll` khi chữ số đầu tiên xong thì (4) đỏ. 390 x 844: cuộn tới hàng ô cuối, có `[data-roll="run"]` trên ô dưới mép lúc tải. Giảm chuyển động: không mẫu nào có `[data-roll]` |
| 4 | Hiện dần: (a) `/gioi-thieu` 1440 x 900 và (b) `/portfolio` (Nhà đầu tư) 390 x 844. `addInitScript` gắn `MutationObserver` ghi mọi lần một phần tử nhận `data-reveal-state="pending"` kèm `getBoundingClientRect().top` và `innerHeight` lúc đó. Kỳ vọng: mọi lần ghi có `top` tối thiểu bằng `innerHeight` (không ẩn phần tử đang thấy); (a) có tối thiểu 3 lần ghi; (b) nếu trang đủ dài (khẳng định có đích dưới mép), có tối thiểu 1. Cuộn dần tới đáy (bánh xe, nhiều bước), poll tối đa 3 giây: không còn `pending`, `in`; mọi đích đã ghi có `data-reveal-state="done"`, `opacity` 1, `translate` là `none` hoặc `0px`. Trong lúc cuộn, bộ ghi mỗi khung lấy `opacity` và `translate` tính toán của các đích đang `in`: tồn tại tối thiểu một mẫu có `opacity` nằm hẳn giữa 0,05 và 0,95 VÀ `translate` khác `none`, `0px` (kiểu vào thật sự chạy, không chỉ đổi thuộc tính). Bàn phím (c): `/gioi-thieu` 1440 x 900 mới tải, nhấn Tab tới khi tiêu điểm vào một phần tử nằm trong đích đang `pending` (hoặc `focus()` thẳng phần tử bấm được đầu tiên trong đích `pending` đầu tiên): ngay khung sau đích đó `data-reveal-state="done"`, `opacity` 1. Không phần tử nào có `id` từng nhận `data-reveal-state`. Giảm chuyển động: không lần ghi nào |
| 5 | Tiêu đề màn, Giao dịch viên `/vault` 1440 x 900 (như `fe-ux-07b-thanh-dau.spec.ts:5-9`; khẳng định vùng cuộn cuộn được 500 px trước): đúng một phần tử `[data-title-fade]` và nó là `main h1`; đầu trang `opacity` 1; cuộn vùng cuộn 500 px: poll `opacity` của `h1` tới 0 và `--hp` của `header` tới 1; `filter` của `h1` là `none`; nút trong hàng tiêu đề (nếu có) `opacity` 1; cuộn về 0: `opacity` về 1. Đổi trang sang `/draft` bằng thanh bên: vẫn đúng một `[data-title-fade]`, là `h1` của màn mới; `h1` cũ (nếu ca giữ tham chiếu) không còn thuộc tính |
| 6 | Chuyển trang, Giao dịch viên 1440 x 900: `addInitScript` bọc `document.startViewTransition` (nếu có) để đếm lần gọi. Từ `/` bấm thanh bên tới `/draft` rồi `/transactions`: mỗi lần đổi trang có tối thiểu một lần gọi; trong lúc chuyển (`transition.ready` qua bọc), `document.getAnimations()` có hoạt ảnh `pseudoElement` bắt đầu bằng `::view-transition-old(` với thời lượng không quá 200 ms và không có hoạt ảnh nào trên `::view-transition-old(root)` hay `::view-transition-new(root)`; sau khi xong `h1` màn mới hiện, `[data-page-enter]` `opacity` 1. Đổi trang từ trạng thái đã cuộn (`/vault` cuộn 500 px, bấm thanh bên tới `/draft`): trong lúc chuyển `document.getAnimations()` có hoạt ảnh với `pseudoElement` là `::view-transition-group(shell-header)` (hoặc cặp `old`, `new` của nó); `z-index: 2` của nhóm đó kiểm ở unit nhóm 1 (đọc `globals.css`). Nếu trình duyệt kiểm thử không có `startViewTransition`: `test.skip` có lý do (Chromium của Playwright có). Giảm chuyển động: không hoạt ảnh `::view-transition-*` nào có thời lượng lớn hơn 0 |
| 7 | Lỗi: mở `/gioi-thieu`, `/`, `/portfolio`, `/seller`, `/approvals`, `/transactions` (đúng vai) ở 1440 và 390 px, cuộn tới đáy, về đầu: 0 `console` loại `error`, 0 `pageerror`, 0 thông điệp chứa "hydrat" |

Ca 2, 3, 4 ghi mẫu trong trang (`page.evaluate`, `addInitScript`), không lấy mẫu qua nhiều lượt `evaluate` từ Playwright (chậm, lệch khung hình).
