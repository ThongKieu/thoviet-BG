# Rà soát UX/UI — 27/12/2026

## Giao diện mới

Đã bổ sung bộ giao diện xanh đậm và xanh chanh trong `public/theme.css`: menu bên trái có độ tương phản cao, khối tiêu đề có minh họa hồ sơ, thẻ tổng hợp nổi bật, bảng và thư viện mẫu được trình bày lại. Biểu mẫu, hộp thoại và cài đặt dùng cùng màu sắc, khoảng cách và kiểu chữ. Trên điện thoại, năm mục điều hướng nằm cố định bên dưới; thanh lưu nằm phía trên menu và không chồng lên nhau.

Ảnh giao diện mới dùng dữ liệu minh họa, tách khỏi hồ sơ thật: [máy tính](ux/redesign-desktop.png), [điện thoại](ux/redesign-mobile.png), [danh sách trên điện thoại](ux/redesign-mobile-list.png), [biểu mẫu](ux/redesign-editor.png), [thư viện mẫu](ux/redesign-templates.png). Đã kiểm tra lại 24 bài kiểm tra mã/API và 40 tổ hợp giao diện, lưu khi đang nhập, lưu bằng phím tắt và xuất Excel/Word. Không thêm thư viện hoặc yêu cầu tải font từ bên ngoài.

Đã kiểm tra giao diện và luồng thao tác trên Chrome thật bằng Playwright, với dữ liệu giả trong thư mục tạm riêng. Không khôi phục, sửa hoặc xóa dữ liệu đang dùng trong `data/database.json`.

## Những điểm đã sửa

| Vấn đề | Điều chỉnh |
| --- | --- |
| Điện thoại phải kéo ngang để đọc danh sách và sửa hạng mục | Danh sách và hạng mục chuyển thành thẻ có nhãn từng trường ở màn hình nhỏ. |
| Thanh điều hướng điện thoại che mất các mục cuối | Hiện đủ năm mục điều hướng, có cả biểu tượng và tên. |
| Bộ lọc chiếm phần lớn màn hình trước khi thấy hồ sơ | Bộ lọc thời gian/sắp xếp thu gọn khi mở danh sách trên điện thoại; mở khi đang lọc ngày. |
| Nút lưu ở đầu biểu mẫu dài | Thêm thanh lưu cố định cuối màn hình và Ctrl/⌘+S. |
| Gõ tiếp trong khi lưu có thể bị phản hồi server ghi đè | Giữ các thay đổi mới, cập nhật phiên bản và báo còn nội dung cần lưu. Chặn xuất nếu nội dung mới vẫn chưa lưu. |
| Nút xuất/lưu mới xuất hiện sau khi render có thể bị bấm khi thao tác trước chưa xong | Đồng bộ trạng thái khóa nút tới khi xử lý hoàn tất; thông báo trạng thái bận qua ARIA. |
| Danh sách trống không hướng dẫn bước tiếp theo | Phân biệt chưa có hồ sơ với không khớp bộ lọc, có nút tạo hoặc xóa bộ lọc. |
| Khó nhận biết trang hiện tại bằng công cụ hỗ trợ | Thêm `aria-current`, tên hộp thoại và liên kết đến nội dung chính. |
| Chữ phụ nhạt, nút biểu tượng nhỏ, nhiều thông báo chồng nhau | Tăng tương phản chữ phụ, vùng bấm 44 px, hạn chế số thông báo đồng thời. Cỡ chữ nhập liệu trên điện thoại là 16 px. |
| Thông báo luôn nói dữ liệu nằm trên máy người dùng | Hiển thị đúng chế độ máy cá nhân hoặc server. |
| Khôi phục JSON ghi 128 MB nhưng server thực tế chặn ở 8 MB | Sửa giới hạn theo thao tác, giữ 8 MB cho API thông thường và 128 MB cho khôi phục. |

## Kiểm tra đã chạy

- `npm test`: **24/24 đạt**, gồm tính tiền, form, liên kết hồ sơ, khôi phục, bảo vệ mật khẩu và lưu dữ liệu/tài liệu ở thư mục đã cấu hình.
- **40 tổ hợp giao diện**: danh sách và biểu mẫu báo giá, danh sách và biểu mẫu báo cáo, danh sách và biểu mẫu hợp đồng, mẫu tài liệu, cài đặt; mỗi màn hình ở 320, 390, 768, 1024, 1440 px. Không tràn ngang toàn trang ở các màn hình này. Bảng trên tablet/desktop có thể cuộn trong vùng riêng khi cần.
- Tạo báo giá, sửa khách hàng, lưu trong khi nhập tiếp, lưu lại và đối chiếu nội dung đã ghi qua API.
- Tạo/sửa báo cáo, lưu bằng phím tắt và tải Excel; tạo/sửa hợp đồng, tải Word.
- Không ghi nhận lỗi JavaScript trong các luồng trình duyệt đã chạy.
- Tệp giao diện được kiểm tra cú pháp ESM bằng esbuild. `compose.yaml` được kiểm tra cú pháp YAML.

Ảnh dùng dữ liệu minh họa: [máy tính](ux/desktop.png), [điện thoại](ux/mobile.png), [biểu mẫu](ux/mobile-editor.png), [hạng mục](ux/mobile-items.png).

## Triển khai và phần còn lại

Đã thêm Docker, LibreOffice/font, Caddy HTTPS, mật khẩu truy cập, volume cho dữ liệu và tài liệu, biến môi trường cho server, cùng script tạo gói triển khai theo danh sách tệp cho phép. Xem [hướng dẫn](../HUONG_DAN_DEPLOY.md).

Chưa build/chạy Docker vì máy kiểm tra không có Docker, chưa cấp chứng chỉ HTTPS hoặc deploy lên tài khoản server thật. PDF trên Linux cần kiểm tra bố cục sau khi deploy. Kiểm tra Chrome desktop với viewport nhỏ chưa thay thế việc kiểm tra trực tiếp Safari/iPhone hay Android.

Nếu mở rộng cho nhiều nhóm hoặc cần phân quyền, bước tiếp theo là tài khoản riêng và cơ sở dữ liệu phù hợp. Bản hiện tại dùng một tài khoản chung, một tiến trình Node và JSON; đã giữ cơ chế kiểm tra phiên bản để phát hiện sửa cùng hồ sơ. Không chạy nhiều tiến trình cùng ghi dữ liệu.
