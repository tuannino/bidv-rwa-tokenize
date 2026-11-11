# FE-UX-09 — Banner đầu trang

## Mục tiêu
Tích hợp ảnh Owner cung cấp vào khung ứng dụng, tiêu đề nằm dưới banner; mép ảnh hoà nền và phần phải mờ về trong suốt để nhường các nút.

## Việc cần làm
- Ảnh trang trí dùng chung qua AppLayout, giữ tỷ lệ, điều chỉnh chiều cao khung/ảnh/padding bằng CSS.
- Kéo nhẹ khi ở đầu trang rồi trả về: wheel hoặc kéo chuột trên khoảng trống thanh đầu; tôn trọng reduced motion. Không chiếm thao tác chạm/cuộn native.
- Chụp desktop/mobile để Owner duyệt trước khi push (chỉ định 10/11/2026).

## Tác động
`app-layout.tsx`, `header.tsx`, `top-banner.tsx`, `globals.css`, ảnh WebP và `e2e/top-banner.spec.ts`. Kiểm hồi quy thanh đầu 07b, chuyển động 08 và shell 01b. Không đổi backend hay dữ liệu.

## Mức kiểm chứng
Vừa: typecheck, e2e liên quan và kiểm tra ảnh thực tế. Cuối task chạy bộ mặc định run-local-all một lần.

## Điều kiện hoàn thành
- [ ] Banner dùng chung, tiêu đề ở dưới, không tràn tại 1440/1100/390 px, mép ảnh hoà nền.
- [ ] Nút ví/theme/menu và hành vi cuộn thanh đầu hoạt động.
- [ ] Kéo đầu trang có giới hạn, trả về khi thả; reduced motion tắt hiệu ứng.
- [ ] Có ảnh review và bằng chứng kiểm tra; chưa push khi Owner chưa duyệt.

## Không làm
Không sửa trang giới thiệu, nghiệp vụ, schema, thư viện phụ thuộc hay triển khai production.
