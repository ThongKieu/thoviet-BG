# Kiểm tra bản JavaScript 2.0

Ngày kiểm tra: 11/12/2026. Các hồ sơ kiểm tra là dữ liệu giả; dữ liệu khởi tạo được để trống khi bàn giao.

## Đã kiểm tra

- 13 bài kiểm tra JavaScript đạt bằng Node test runner: tính tổng 22.222.222 đồng, làm tròn tiền, phương án nén thử xì, VAT thiếu, hợp đồng cần đồng bộ, ngày sai, đơn giá lẻ, tổng báo cáo, điều kiện xuất/chốt, mẫu nguồn, Excel/Word, API và chuyển JSON cũ.
- Năm tệp gốc giữ nguyên byte theo SHA-256. Excel báo giá xuất chỉ có một trang công khai A:G, giữ hình ảnh và có công thức kèm giá trị lưu.
- Word hợp đồng lấy đúng phạm vi/bảng giá; các đoạn cố định ngoài vùng được điền đã được so sánh với XML nguồn. Số dài trong ô được điều chỉnh cách hiển thị để tránh tách các chữ số; phạm vi dùng định dạng danh sách của mẫu.
- Đã tạo và xem PDF bằng LibreOffice cho cả ba mẫu báo giá, báo giá 510 có 10 hạng mục, cả hai mẫu hợp đồng và báo cáo ngày gồm hai công trình.
- Báo cáo Word/PDF chứa đủ công việc, tiến độ, chi phí, thu tiền, vướng mắc và kế hoạch ngày mai. Excel báo cáo gồm ba trang Tổng hợp/Công việc/Thu chi; đã mở/chuyển bằng LibreOffice.
- Đã dùng trình duyệt tạo một báo cáo chung, nhập công trình/thợ/tiến độ/thu chi, lưu, xem PDF thật, tìm kiếm không dấu và lọc ngày. Tổng hợp trên màn hình thay đổi đúng theo bộ lọc. Không tràn ngang ở khung desktop đã kiểm tra.
- API kiểm tra cùng ngày mở lại cùng một báo cáo, lưu có kiểm tra phiên bản, bảo vệ hồ sơ có liên kết, sao lưu/khôi phục JSON và tự nâng dữ liệu v1.
- Bản chạy trong `dist/server.cjs` đã gộp thư viện; có bước kiểm tra gói bàn giao độc lập với `node_modules`. Không dùng Python để chạy ứng dụng.

## Giới hạn

Chưa thử trực tiếp trên máy Windows/WPS của anh/chị. Đã kiểm tra cấu trúc OOXML và xuất PDF bằng LibreOffice trong môi trường kiểm tra. Bản chạy yêu cầu Node.js 22 trở lên; PDF yêu cầu LibreOffice.

Font của máy, nội dung dài và bộ Office có thể làm thay đổi số trang/ngắt dòng. Hình dấu đỏ của các mẫu báo giá vẫn ở vị trí nguồn, bao gồm vùng chồng lên đầu trang. Nên xem PDF trước khi sử dụng.

## Chạy lại kiểm tra mã nguồn

```text
npm ci
npm test
npm run build
```

Các kiểm tra API dùng thư mục tạm, không thay dữ liệu đang dùng trong `data/database.json`. Để sử dụng thông thường, chỉ mở `Chay_ThoViet.cmd`; không cần cài gói npm.
