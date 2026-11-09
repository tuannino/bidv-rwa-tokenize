# FE-UX-07c: thiết kế

## 1. Phác thảo (`landing-page.tsx`)

```tsx
/** FE-UX-07c QĐ-1, QĐ-2: ảnh thật của ba dự án (theo id) và bốn vai (theo channel). */
const PROJECT_PHOTOS: Record<string, { src: string; width: number; height: number }> = {
  'WIND-AVN-01': { src: '/landing/photos/dien-gio-an-vien.webp', width: 800, height: 450 },
  'WIND-PQY-02': { src: '/landing/photos/dien-gio-phu-quy.webp', width: 777, height: 539 },
  'WIND-NTH-03': { src: '/landing/photos/dien-gio-ninh-thuan.webp', width: 554, height: 554 },
};
const ROLE_PHOTOS: Record<Channel, { src: string; width: number; height: number }> = {
  investor: { src: '/landing/photos/nha-dau-tu.webp', width: 640, height: 400 },
  seller: { src: '/landing/photos/chu-du-an.webp', width: 547, height: 365 },
  teller: { src: '/landing/photos/giao-dich-vien.webp', width: 640, height: 532 },
  controller: { src: '/landing/photos/kiem-soat-vien.webp', width: 640, height: 480 },
};

function Photo({ photo, className }: { photo: { src: string; width: number; height: number }; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- (cùng lý do Img3d)
  return <img src={photo.src} width={photo.width} height={photo.height} alt="" loading="lazy" decoding="async" className={className} />;
}
```

Thẻ dự án (khối ảnh):

```tsx
<div className="tile-hl relative h-[190px] overflow-hidden">
  {photo && (
    <div className={cn(styles.pic, 'absolute inset-y-0 -inset-x-6')}>
      <Photo photo={photo} className="size-full object-cover" />
    </div>
  )}
</div>
```

Thẻ vai (đầu thẻ):

```tsx
<span className="relative -mx-6 -mt-6 mb-1 block h-[150px] overflow-hidden rounded-t-[28px]">
  <Photo photo={ROLE_PHOTOS[role.channel]} className="size-full object-cover transition-transform duration-700 ease-spring group-hover:scale-[1.04]" />
  <span className="absolute top-3.5 right-3.5 rounded-full bg-card/90 px-2.5 py-1 text-xs font-bold tracking-[.04em] text-primary">{role.code}</span>
</span>
```

Footer:

```tsx
<footer className="pt-14">
  <div className={FRAME}>
    {/* chữ lớn BIDV RWA, câu PoC: giữ nguyên */}
  </div>
  <div className="mt-10 bg-(--lp-deep) text-(--tile-hl-ink)">
    <div className={cn(FRAME, 'flex flex-wrap items-center gap-3 py-[18px] min-[760px]:flex-nowrap min-[760px]:gap-6')}>
      <BidvLogo variant="compact" className="[&>span]:hidden [&>svg]:h-7 [&>svg]:text-(--tile-hl-ink)" />
      <span className="text-sm">© 2018 Ngân hàng TMCP Đầu tư và Phát triển Việt Nam</span>
    </div>
  </div>
</footer>
```

Phác thảo để định hướng; dev được đổi chi tiết lớp nếu đạt QĐ, ghi checkpoint. `Channel` nhập kiểu từ `@/lib/session/channel` (chỉ kiểu). `BidvLogo` đã được nhập ở tệp (thanh trên dùng `variant="inline"`).

## 2. Unit `app/test/fe-ux-07c.test.ts` (môi trường `node`, `renderToStaticMarkup(createElement(LandingPage))` như `fe-ux-07a.test.ts`)

1. **Ảnh dự án:** trong khối `id="du-an"`, ba `article` theo thứ tự `MOCK_PROJECTS`, mỗi cái có đúng một `<img>` với `src` đúng bảng QĐ-1 theo `id`, `alt=""`, `loading="lazy"`, `decoding="async"`, `width`, `height` đúng bảng; tệp có thật dưới `app/public`; kích thước thật của tệp (đọc phần đầu WebP, khối `VP8 `, `VP8L` hoặc `VP8X`) bằng `width`, `height` khai báo. Không còn `TurbineScene` (`<svg` của cảnh) trong ba thẻ.
2. **Ảnh vai:** trong khối `id="vai-tro"`, bốn `form` theo thứ tự `LANDING_ROLES`, mỗi cái có đúng một `<img>` `src` đúng bảng QĐ-2 theo `channel`, cùng các thuộc tính như nhóm 1; không có `/landing/3d/`; chữ `role.code` còn trong form. Toàn trang đúng 9 ảnh `/landing/3d/`.
3. **Footer:** HTML không chứa "Hình minh hoạ và video là tạm"; còn "bản thử nghiệm (PoC)" và "BIDV RWA"; trong `<footer>` có đúng chuỗi `© 2018 Ngân hàng TMCP Đầu tư và Phát triển Việt Nam`, có `role="img" aria-label="BIDV"`, có `<use href="#bidv-flower"`, lớp `bg-(--lp-deep)`; toàn trang đúng một `<symbol id="bidv-flower"`.
4. **Mã nguồn:** `landing-page.tsx` không còn `PROJECT_PICS`; không mã màu (`#hex`, `rgb(`); không U+00B7, U+2014, U+2192 (viết bằng escape trong test).

Không thêm e2e mới: hai tệp e2e có sẵn của trang (`fe-ux-07a-gioi-thieu`, `fe-ux-08-chuyen-dong`) phủ cuộn ngang, bấm vào khu, hiện dần, không lỗi.
