# Chuyển Thợ Việt sang máy khác

## Dùng gói chuyển máy đầy đủ

1. Chép gói `thoviet-BG-transfer-....zip` riêng sang máy đích, rồi giải nén toàn bộ. Không chạy trực tiếp trong ZIP.
2. Cài Node.js 22 trở lên nếu máy chưa có. Không cần `npm install`.
3. Mở thư mục `ThoViet_Local_JS`, nhấp đúp `Chay_ThoViet.cmd` trên Windows; trên macOS/Linux chạy `sh start.sh`.
4. Trình duyệt mở tại `http://127.0.0.1:8765`. Nếu chưa tự mở, nhập địa chỉ đó vào trình duyệt. Giữ cửa sổ chạy mở khi làm việc.
5. Kiểm tra báo giá, khách quen, địa chỉ thi công, lịch vệ sinh định kỳ và nhà cung cấp. Ảnh CCCD nằm cùng hồ sơ nếu đã được lưu trước khi đóng gói.
6. Nếu cần xuất PDF trực tiếp, cài LibreOffice trên máy đích và kiểm tra lại đường dẫn trong **Cài đặt & dữ liệu**. Vẫn xuất được Excel/Word khi chưa có LibreOffice.

Gói chuyển máy giữ nguyên dữ liệu tại thời điểm đóng gói, gồm `data/database.json`, `data/backups`, `data/forms`, `data/supplier-images` nếu có và `exports`. Không kèm mật khẩu/cấu hình `.env` của máy nguồn.

## Chỉ chuyển dữ liệu sang bản ứng dụng đã có

1. Đóng ứng dụng trên máy đích và sao lưu thư mục `data`, `exports` hiện có trước khi thay dữ liệu.
2. Giải nén gói `thoviet-BG-data-....zip`, rồi chép hai thư mục `data`, `exports` vào thư mục ứng dụng trên máy đích. Dữ liệu trong gói sẽ thay dữ liệu cùng tên.
3. Mở lại ứng dụng và kiểm tra hồ sơ. Giữ nguyên toàn bộ `data`, gồm các thư mục ảnh và mẫu, không chỉ riêng `database.json`.

Có thể dùng **Sao lưu JSON → Khôi phục JSON** nếu chỉ chuyển hồ sơ và mẫu/ảnh đi kèm. Tệp JSON không chứa các tài liệu đã xuất trong `exports`.

## Tiếp tục làm việc trên hai máy

Dữ liệu không tự đồng bộ giữa các máy. Chọn một bản làm việc chính và chuyển lại gói dữ liệu hoặc JSON mới nhất khi đổi máy để tránh nhầm phiên bản.
