# Quyết định — bản Owner duyệt

- Giữ header và main là con trực tiếp của scroller để bảo toàn sticky, tiến độ cuộn và chuyển trang hiện có.
- Banner trang trí chung qua AppLayout, ảnh WebP giữ tỷ lệ gốc và phủ toàn chiều rộng. Mép trên cách 12px trùng thanh bên; chiều cao khung điều chỉnh bằng CSS, tiêu đề nằm dưới khung.
- Mask chỉ áp lên ảnh qua `::before`: mép mờ 8px và gradient ngang từ 75% đến 100% toàn ảnh. Credit không bị mask.
- Credit: “PoC by AIIC, KDV&TT, SPBL, PC, QLRRHD&TT”, bắt đầu 60% chiều rộng, cách đáy 5px, màu #CC9900 do Owner chỉ định, đậm và nghiêng. Mobile cho xuống dòng.
- Kéo quá đầu trang bằng wheel hoặc kéo chuột trong vùng banner/thanh đầu, tối đa 100px, hệ số cản 0.45. Ngừng wheel 120ms hoặc thả chuột thì trả về trong 1000ms; huỷ khi blur/cancel/cuộn khỏi đỉnh. Không cập nhật React state mỗi frame, không thêm thư viện.
- Bỏ qua control, vùng cuộn lồng nhau; reduced motion tắt hiệu ứng. Giữ touch scrolling native.
