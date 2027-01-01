# Thợ Việt Local JS 2.0

Báo giá, hợp đồng và **một báo cáo công việc chung cho cả đội mỗi ngày**. Giao diện và phần xử lý đều dùng JavaScript/Node.js. Dữ liệu JSON nằm ngay trong project. Không cần Python, tài khoản hoặc đưa web lên hosting.

**Gói ứng dụng đầy đủ:** tải [thoviet-BG-full.zip](downloads/thoviet-BG-full.zip). Gói công khai gồm mã nguồn, bản chạy `dist`, mẫu tài liệu và hướng dẫn; không kèm dữ liệu khách hàng, tài khoản ngân hàng, ảnh CCCD, `.env`, `node_modules` hoặc lịch sử Git. Giải nén toàn bộ, cài Node.js 22 trở lên rồi mở `Chay_ThoViet.cmd` trên Windows hoặc chạy `sh start.sh` trên macOS/Linux. Cài thêm LibreOffice nếu cần xuất PDF trực tiếp. Gói ZIP là bản chụp tại thời điểm tạo, không tự cập nhật theo các thay đổi về sau.

**Chuyển máy kèm dữ liệu:** dùng gói chuyển máy riêng có cả `data`, bản sao lưu, ảnh CCCD/mẫu Word đã nhập và `exports`. Hoặc chép hai thư mục `data` và `exports` sang bản ứng dụng mới. Xem [hướng dẫn chuyển máy](HUONG_DAN_CHUYEN_MAY.md).

**Triển khai server miễn phí:** đã có Docker, LibreOffice, HTTPS qua Caddy, mật khẩu truy cập và volume lưu dữ liệu. Xem [hướng dẫn triển khai](HUONG_DAN_DEPLOY.md). Tạo gói để đưa lên server bằng `npm run package:server`; gói không chứa hồ sơ khách hàng hoặc `.env`.

## Chạy trên Windows

1. Giải nén toàn bộ thư mục `ThoViet_Local_JS` vào nơi có quyền ghi, ví dụ `D:\ThoViet_Local_JS`. Không mở trực tiếp trong ZIP.
2. Cài **Node.js 22 trở lên** từ https://nodejs.org/ nếu máy chưa có. Nên chọn bản LTS đang được cung cấp.
3. Để xuất PDF ngay trong web, cài **LibreOffice** từ https://www.libreoffice.org/download/download-libreoffice/. File Excel xuất ra vẫn mở bằng WPS. Chỉ cần cài một lần.
4. Nhấp đúp **Chay_ThoViet.cmd**. Trình duyệt tự mở tại http://127.0.0.1:8765. Giữ cửa sổ chạy mở khi sử dụng.
5. Kết thúc: nhấn Ctrl+C trong cửa sổ chạy. Lần sau mở lại cùng tệp `.cmd`; hồ sơ đã lưu vẫn còn.

Bản bàn giao đã có `dist/server.cjs` gộp sẵn các thư viện JavaScript. **Sử dụng bình thường không cần chạy npm install.** Có thể mở bằng lệnh `node dist/server.cjs` hoặc `npm start`. Trên macOS/Linux: chạy `sh start.sh` sau khi có Node.js và LibreOffice.

Nếu trình duyệt không tự mở, nhập địa chỉ ở bước 4. Nếu cổng đang được dùng, kiểm tra ứng dụng đã mở ở cửa sổ khác chưa. Có thể chạy `node dist/server.cjs --port 8766` và mở cổng 8766.

## Nhập mẫu và tra cứu nhiều tháng

Mở **Mẫu tài liệu → Nhập mẫu từ máy tính**, chọn tệp tối đa 5 MB, đặt tên, bấm **Đọc và kiểm tra mẫu**, kiểm tra kết quả rồi bấm **Lưu mẫu**.

- **XLS/XLSX** lấy bảng đầu tiên có cột Tên sản phẩm, Nội dung hoặc Hạng mục, Số lượng và Đơn giá. Có thể có ĐVT, Ghi chú, VAT. Kiểm tra các dòng bỏ qua và VAT trước khi dùng. Đơn giá thông thường là giá trước VAT, làm tròn đến đồng. Dòng thiếu VAT dùng mặc định 8%. Bảng cần có giá trị số đã lưu cho các công thức. Ứng dụng đọc 1.000 dòng đầu, tối đa 40 hạng mục. Hai phần có tiêu đề số La Mã dùng form bảo trì. Các bảng thông thường khác dùng form 510, nhiều hơn hai phần được gộp. Mẫu nén thử xì gốc dùng riêng ba phương án. Bố cục, hình ảnh và công thức riêng của Excel nguồn không được nhập.
- **DOCX** giữ bố cục Word. Với hợp đồng cũ, dán đoạn chữ cần thay vào ô tương ứng, chẳng hạn tên khách hàng cũ vào ô khach_hang. Toàn bộ vị trí trùng khớp trong từng đoạn sẽ được thay. Hoặc chuẩn bị trong Word bằng mã như `{{so_hd}}`, `{{khach_hang}}`, `{{pham_vi}}`, `{{tong_tien}}`. Danh sách mã nằm trên màn hình nhập. Chỉ nhập file đáng tin cậy. Kiểm tra nội dung cố định, bảng giá cũ, ảnh chữ ký và thông tin khách cũ trước khi gửi. Bảng giá tự tạo của các form Word cài sẵn không tự chèn vào DOCX nhập riêng.
- **Báo giá / Hợp đồng** lọc theo tháng hoặc khoảng ngày lập, kết hợp từ khóa không dấu và trạng thái. Có thể tìm theo số hồ sơ, dịch vụ, khách hàng, điện thoại, địa chỉ hoặc mã số thuế. Chọn thứ tự ngày lập, lần cập nhật hoặc giá trị. Mỗi trang có 25 hồ sơ. Tổng tiền tính trên tất cả kết quả đang lọc trừ bản hủy. Bộ lọc và trang đang xem được giữ khi quay lại trong cùng phiên.
- Bấm **Lưu thay đổi** để lưu hồ sơ có thể chỉnh sửa. Bấm **Xuất** để tạo bản riêng tại `exports/Bao-gia/YYYY/MM`, `exports/Hop-dong/YYYY/MM` hoặc `exports/Bao-cao/YYYY/MM` theo ngày lập. Tên file gồm ngày, số hồ sơ, tên khách nếu có, mã ngắn và phiên bản. File cũ giữ nguyên. Excel tổng hợp nhiều ngày tải qua trình duyệt.

## Báo giá và hợp đồng

Chọn mẫu, điền khách hàng, hạng mục, số lượng, giá, VAT và ghi chú. **Lưu thay đổi → Xem bản in → Xuất tài liệu.**

### Khách hàng quen và lịch sử báo giá

- Vào **Khách quen → Thêm khách quen** để lưu tên, địa chỉ, thông tin liên hệ, pháp nhân và ghi chú nội bộ. Có thể tìm theo tên không dấu, điện thoại, địa chỉ hoặc mã số thuế.
- Nhóm **Địa chỉ thi công** lưu nhiều công trình/khu vực riêng với địa chỉ, người liên hệ và điện thoại tại từng nơi. Địa chỉ này tách riêng với **Địa chỉ khách hàng / trụ sở** và có thể chọn khi lập lịch vệ sinh máy lạnh.
- Trong form khách quen, bấm **Thêm đại diện** hoặc **Thêm tài khoản** để nhập nhiều dòng (tối đa 30 dòng mỗi nhóm). Mỗi đại diện có họ tên và chức vụ; mỗi tài khoản có số tài khoản, ngân hàng/chi nhánh và chủ tài khoản. Chọn **Dùng mặc định** cho thông tin sẽ điền vào báo giá mới. Trong báo giá/hợp đồng có thể chọn lại đại diện và tài khoản cho riêng hồ sơ đó.
- Nhóm **Hồ sơ khách yêu cầu** có ô chọn và ghi chú riêng cho: hợp đồng, biên bản nghiệm thu, đề nghị thanh toán, đề nghị tạm ứng, báo giá cạnh tranh của các đơn vị khác. Đây là thông tin cần chuẩn bị theo yêu cầu khách.
- Mở hồ sơ khách để xem lịch sử báo giá, trạng thái và tổng giá trị chưa gồm bản hủy. Bấm **Tạo báo giá** để điền sẵn thông tin khách; vẫn có thể sửa địa chỉ thi công riêng cho từng báo giá.
- Với báo giá đã có, chọn **Khách hàng quen** trong phần Khách hàng, kiểm tra thông tin rồi bấm **Lưu thay đổi** để liên kết. Nếu khách chưa có trong danh bạ, bấm **Lưu vào khách hàng quen** ngay trong báo giá.
- Sửa danh bạ chỉ áp dụng khi điền báo giá lần sau; nội dung báo giá cũ giữ nguyên. Khách trùng tên có hồ sơ riêng và không tự gộp. Muốn xóa khách còn lịch sử, cần bỏ liên kết trong các báo giá trước.
- Danh bạ và liên kết báo giá lưu cùng `data/database.json`, có trong **Sao lưu JSON** và được giữ khi khôi phục. JSON cũ chưa có danh bạ vẫn đọc được.

### Vệ sinh máy lạnh định kỳ và nhắc hẹn

1. Mở **Khách quen → Vệ sinh máy lạnh định kỳ → Thêm lịch định kỳ**. Khách cần có trong danh bạ; một khách có thể có nhiều lịch theo từng công trình/địa điểm.
2. Chọn khách, rồi trong **Chọn địa chỉ thi công**, chọn một địa chỉ đã lưu ở hồ sơ khách hoặc địa chỉ thi công theo hợp đồng. Hợp đồng xuất hiện khi báo giá gốc đã liên kết với khách đó; hợp đồng đã hủy không được chọn. Có thể nhập địa chỉ riêng. Sau đó nhập số máy, người liên hệ, điện thoại, chu kỳ theo tháng và ngày hẹn tiếp theo. Khi nhập lần vệ sinh gần nhất và chu kỳ, ứng dụng gợi ý ngày hẹn; có thể sửa theo lịch thống nhất với khách.
3. Trước ngày hẹn **7 ngày**, ứng dụng hiện nút **… lịch cần nhắc** ở thanh trên. Bấm để xem lịch cần liên hệ. Lịch quá hạn được đánh dấu riêng và tiếp tục nhắc. Ngày được tính theo giờ Việt Nam; thông tin cập nhật khi mở ứng dụng, khi quay lại trang và mỗi phút khi trang đang hiển thị.
4. Sau khi làm xong, bấm **Đã vệ sinh**, kiểm tra ngày thực hiện và lịch kỳ tiếp theo rồi lưu. Lịch sử thực hiện được giữ; kỳ mới tính từ ngày thực hiện và chu kỳ đã chọn, hoặc theo ngày hẹn bạn chỉnh riêng. Ngày cuối tháng được điều chỉnh về ngày cuối của tháng đích nếu cần.
5. Chọn **Tạm dừng nhắc** trong chi tiết lịch khi khách ngưng dịch vụ. Lịch và lịch sử vẫn được giữ để mở lại sau.

Nhắc hẹn hiển thị trong ứng dụng khi mở hoặc quay lại ứng dụng. Danh sách lịch, lịch sử vệ sinh và liên kết khách hàng được lưu cùng `data/database.json`, có trong sao lưu/khôi phục JSON; bản dữ liệu cũ chưa có lịch vẫn dùng được.

Địa chỉ đã lưu trong lịch giữ nguyên khi địa điểm khách hàng hoặc hợp đồng thay đổi. Muốn cập nhật, mở chi tiết lịch và bấm **Điền lại từ địa chỉ đã chọn**. Gõ sửa địa chỉ trực tiếp sẽ chuyển sang địa chỉ nhập riêng của lịch.

### Nhà cung cấp và ảnh CCCD

- Vào **Khách quen → Nhà cung cấp → Thêm nhà cung cấp** để lưu tên công ty/cửa hàng, địa chỉ, người liên hệ, số điện thoại, mã số thuế nếu có và tình trạng cung cấp hóa đơn VAT. Danh sách tìm được theo tên không dấu, địa chỉ, điện thoại hoặc tài khoản ngân hàng.
- Bấm **Thêm tài khoản** để lưu số tài khoản, ngân hàng/chi nhánh và chủ tài khoản. Có thể lưu nhiều tài khoản và chọn một tài khoản mặc định.
- Với bên không cung cấp hóa đơn VAT, chọn ảnh CCCD **mặt trước/mặt sau** trong hồ sơ. Hỗ trợ JPG, PNG, WebP, tối đa 5 MB mỗi mặt. Có thể xem ảnh, thay ảnh hoặc bỏ từng mặt rồi bấm **Lưu nhà cung cấp**.
- Thông tin nhà cung cấp nằm trong `data/database.json`; ảnh ở `data/supplier-images`, được tải qua ứng dụng và dùng cùng cơ chế đăng nhập hiện có khi chạy trên server. Danh sách không tải nội dung ảnh; ảnh xuất hiện khi mở hồ sơ.
- **Sao lưu JSON** có cả thông tin và nội dung ảnh để khôi phục sang máy khác. Khi sao chép dữ liệu thủ công hoặc khôi phục bản trong `data/backups`, giữ kèm thư mục `data/supplier-images`. Ảnh cũ được giữ để các bản sao lưu trước khi thay/bỏ ảnh vẫn khôi phục được.

| Nội dung | Mẫu / định dạng |
| --- | --- |
| Báo giá chính | 510 Kinh Dương Vương; PDF và Excel `.xlsx` cho WPS. |
| Nén thử xì | Mẫu Nguyễn Văn Bá, giữ cả ba phương án trên bản in. Chỉ phương án chốt được đưa vào hợp đồng. |
| Bảo trì máy lạnh | Mẫu 06/12/2026, hai nhóm chiller và máy lạnh cục bộ. |
| Hợp đồng | Mẫu INNO 1 hoặc C Holdings; PDF và Word `.docx`. |

Các đơn giá có sẵn lấy từ hồ sơ cũ, cần kiểm tra trước khi sử dụng. Nhập số như `150000`, số lượng lẻ như `1.5`. Mỗi dòng làm tròn đến đồng, VAT tính trên tổng các dòng nếu cùng một mức thuế. Với mẫu 510 và bảo trì, chọn VAT mặc định hoặc chọn riêng 0%, 5%, 8%, 10% từng dòng. Khi có nhiều mức thuế, bản in gom theo mức VAT trong từng phần, theo thứ tự xuất hiện đầu tiên. Thuế làm tròn đến đồng trên từng nhóm. Hợp đồng tách số thuế theo mức VAT. Màn hình, Excel, hợp đồng và PDF dùng cùng quy tắc. Mẫu 510 ban đầu dùng đơn giá nhiều số lẻ; khi làm tròn đơn giá thành đồng, tổng ban đầu trong ứng dụng có thể lệch 1 đồng so với tổng cũ. Ứng dụng không ép tổng tiền.

**Lập hợp đồng từ báo giá** để lấy bảng giá và phạm vi. Bổ sung pháp nhân, đại diện, chức vụ, lịch thực hiện, đầu mối và bảo hành. Các điều khoản cố định giữ theo mẫu, không có ô sửa trên giao diện. Khi báo giá thay đổi, cần bấm **Cập nhật từ báo giá** và kiểm tra lại trước khi xuất. Thao tác cập nhật thay phần phạm vi đã biên tập; thông tin pháp nhân và lịch riêng trong hợp đồng được giữ để kiểm tra.

Mẫu nén thử xì có giá đã gồm VAT; chọn VAT từng dòng để tách trước thuế khi làm hợp đồng. Dòng dây điện của nguồn chưa xác định VAT rõ nên cần xác nhận khi chốt phương án thay ống đồng. Hai mẫu còn lại có giá trước VAT. Mẫu 510 không có ô tiêu đề dịch vụ riêng trên phiếu; tên dịch vụ nhập trên web dùng cho danh sách và khi lập hợp đồng, còn nội dung in nằm ở các hạng mục.

## Mẫu riêng và báo cáo từ báo giá

- Mở báo giá đã có hoặc chọn **Mẫu tài liệu → Thêm báo giá mẫu** để tạo bản nháp. Sửa hạng mục rồi bấm **Lưu làm mẫu** và đặt tên. Mẫu dùng bố cục gốc, giữ dịch vụ, phương án, giá, VAT, bảo hành và ghi chú. Kiểm tra thông tin khách hàng viết trong các ô tự do trước khi lưu. Khi dùng mẫu, ứng dụng tạo số mới và để trống các trường khách hàng.
- Trong báo giá, chọn **Xuất báo cáo ngày Excel** để thêm công việc lập báo giá và tải báo cáo chung cả ngày. Chọn **Mở báo cáo ngày → Thêm công việc** để bổ sung trước khi xuất. Báo cáo dùng người lập báo giá làm người phụ trách và điền người lập báo cáo nếu còn trống.
- Để gom nhiều báo giá, chọn **Báo cáo ngày → Tạo báo cáo ngày** và giữ tùy chọn tự thêm. Ứng dụng lấy báo giá có tên khách hàng theo ngày lập, kể cả nháp, bỏ qua bản hủy. Báo cáo đã chốt được giữ nguyên. Dòng liên kết trực tiếp đã có được giữ nguyên kể cả khi giá thay đổi.
- Trạng thái hoàn thành của dòng tự động chỉ áp dụng cho việc lập báo giá. Giá trị báo giá được ghi trong nội dung. Danh sách hạng mục dài hơn 2.500 ký tự được rút gọn. Ghi riêng công việc thi công và thu chi thực tế.

## Báo cáo hằng ngày của cả đội

1. Chọn **Báo cáo ngày → Tạo báo cáo ngày**, chọn ngày cần báo cáo. Nếu đã có, ứng dụng mở lại báo cáo để bổ sung; mỗi ngày chỉ có một bản chung.
2. Nhập **người lập, đội/bộ phận, tổng kết ngày**.
3. Nhấn **Thêm công việc** cho từng công trình hoặc đầu việc. Có thể nhập trực tiếp hoặc lấy thông tin từ báo giá/hợp đồng đã lưu.
4. Điền **công trình, khách hàng, địa chỉ, thợ phụ trách, trạng thái, tiến độ, nội dung đã làm, vật tư**, các chi phí và tiền đã thu.
5. Ghi vướng mắc/bước tiếp theo của từng công trình, cùng **vướng mắc chung, đề xuất cần xử lý, kế hoạch ngày mai cho cả đội**.
6. Lưu, xem bản in rồi xuất **PDF**, **Word** hoặc **Excel (WPS)**. Có thể chốt trạng thái sau khi kiểm tra đủ nội dung.

Phần tổng hợp tự cộng số công việc, công việc hoàn thành, vướng mắc, chi phí vật tư/nhân công/khác và tiền đã thu. Chi phí và tiền thu là số thực tế nhập trong ngày, không tự lấy tổng báo giá làm doanh thu. Chọn Hoàn thành đặt tiến độ thành 100%; có thể điều chỉnh lại trước khi lưu.

Thông tin liên kết giúp điền công trình; nội dung thực tế, chi phí và tiến độ vẫn do người lập báo cáo ghi nhận. Khi đổi hồ sơ liên kết, tên công trình/khách hàng/địa chỉ được điền lại. Các thông tin công việc đã nhập khác được giữ. Số liệu ngày đã lưu không bị tự sửa theo báo giá sau này.

### Tra cứu và xuất tổng hợp

Tìm theo công trình, thợ, người lập hoặc số báo cáo. Chọn **Từ ngày/Đến ngày → Lọc ngày** để xem khoảng cần báo cáo. Nút **Excel theo khoảng ngày** xuất tất cả báo cáo đã lưu trong khoảng ngày được nhập, gồm cả bản nháp và đã chốt; không áp dụng từ khóa tìm kiếm hoặc trạng thái đang lọc trên màn hình.

Excel báo cáo có ba trang: **Tổng hợp**, **Công việc**, **Thu chi**. Các khoản tiền là ô số; tổng dùng công thức SUM và có giá trị lưu kèm. Văn bản dài vẫn được lưu đầy đủ trong ô; có thể tăng chiều cao dòng khi xem bằng WPS. PDF là bản trình bày để đọc hoặc gửi.

## Dữ liệu, sao lưu và chuyển từ bản cũ

- `data/database.json`: báo giá, hợp đồng, báo cáo ngày và cài đặt.
- `data/backups/`: tối đa 50 bản trước các lần ghi, không phải lịch sử vĩnh viễn.
- `exports/`: bản PDF/Excel/Word đã tải bằng nút xuất. Xem trước không tạo bản lưu tại đây.
- **Sao lưu JSON**: tải một bản dữ liệu để cất riêng.
- **Cài đặt & dữ liệu → Khôi phục JSON**: thay dữ liệu bằng tệp đã chọn sau khi xác nhận, có sao lưu trước khi thay.

**Đã dùng bản trước:** mở bản cũ và tải Sao lưu JSON. Mở bản JavaScript mới, vào Cài đặt & dữ liệu và khôi phục tệp đó. Bản mới đọc được JSON phiên bản 1, giữ báo giá/hợp đồng và bổ sung danh sách báo cáo. Sau khi chuyển, kiểm tra hợp đồng nào có cảnh báo cần đồng bộ lại trước khi xuất. Không chạy hai bản cùng ghi vào một thư mục dữ liệu.

Chuyển máy: đóng ứng dụng và sao chép toàn bộ thư mục `ThoViet_Local_JS`. Sao lưu JSON qua giao diện gồm mẫu riêng và DOCX đã nhập. Bản tự sao lưu trong data/backups cần đi kèm data/forms để khôi phục mẫu Word. Tệp JSON không chứa các form hệ thống và tài liệu đã xuất. Giới hạn khôi phục qua giao diện là 128 MB và 10.000 hồ sơ. Sửa Excel/Word tải về không tự cập nhật ngược vào web.

## Form và PDF

Năm tệp gốc giữ nguyên trong `templates/originals`, mã SHA-256 nằm trong `templates/source_manifest.json`. Bản dùng để điền ở `templates/forms`; giữ logo, hình, cột bảng, font, màu và điều khoản của nguồn. Excel gửi khách chỉ giữ trang báo giá công khai, loại các trang/cột giá nội bộ. Dòng chữ giãn hoặc sang trang khi dài. Chữ ở các ô số thay đổi có thể thu nhỏ để vừa cột mẫu; tên font và nội dung điều khoản cố định được giữ.

Vị trí dấu đỏ đã có trong nguồn được giữ nguyên, bao gồm phần chồng lên đầu trang. Luôn xem PDF trước khi sử dụng. Mẫu dùng Times New Roman; nên có font này trên máy để giảm khác biệt ngắt dòng giữa các bộ Office. Mẫu báo cáo ngày mới dùng Arial, màu xanh Thợ Việt và khổ A4.

Nếu đã có WPS Office, bấm **PDF** để mở hướng dẫn và tải tệp Excel/Word khi máy thiếu LibreOffice. Mở tệp bằng WPS, chọn **File → Export to PDF** hoặc nhấn **⌘P → PDF → Save as PDF** trên macOS.

Trên macOS, ứng dụng tự tìm LibreOffice trong Applications của máy hoặc của người dùng. Nếu đã cài ở nơi khác, vào Cài đặt & dữ liệu rồi nhập đường dẫn đến `LibreOffice.app/Contents/MacOS/soffice`. Trên Windows, nếu PDF chưa chạy, nhập đường dẫn đầy đủ như `C:\Program Files\LibreOffice\program\soffice.exe` rồi lưu. PDF được chuyển bằng LibreOffice từ file Excel/Word đã điền; không dùng bản in giao diện web. Không có LibreOffice vẫn xuất Excel/Word được. Bản JavaScript này dùng LibreOffice cho PDF, không cần Office/WPS COM hay PowerShell.

## Mã nguồn JavaScript

| Tệp / thư mục | Vai trò |
| --- | --- |
| `src/server.js` | HTTP local, API, JSON, sao lưu, khôi phục và xuất. |
| `src/domain.js` | Kiểm tra dữ liệu, tính tiền, phạm vi hợp đồng và báo cáo. |
| `src/documents.js` | Điền bản sao Excel/Word đúng vùng, giữ phần cố định. |
| `src/reports.js` | Tạo báo cáo Word/Excel, tổng hợp nhiều ngày. |
| `public/app.js`, `public/reports.js`, `public/styles.css`, `public/theme.css` | Giao diện và tương tác tiếng Việt; bộ giao diện xanh đậm/xanh chanh mới nằm trong `theme.css`. |
| `dist/server.cjs` | Bản đã gộp thư viện, chạy trực tiếp bằng Node.js. |
| `tests/app.test.js` | Kiểm tra quy tắc, mẫu, API và tương thích JSON cũ. |

Muốn sửa mã xử lý: cài thư viện theo tệp khóa, chạy kiểm tra và tạo lại bản gộp:

```text
npm ci
npm test
npm run build
npm start
```

Sửa giao diện trong `public` thì tải lại trang. Các thư viện dùng: [fflate](https://github.com/101arrowz/fflate), [xmldom](https://github.com/xmldom/xmldom), [decimal.js](https://mikemcl.github.io/decimal.js/), [docx](https://docx.js.org/); esbuild tạo bản gộp. Phiên bản cụ thể nằm trong `package-lock.json`, giấy phép nằm ở `THIRD_PARTY_NOTICES.txt` và tệp LEGAL đi kèm bản gộp.

Mặc định ứng dụng chỉ lắng nghe `127.0.0.1`. Có thể chạy trên server bằng `PORT`/`HOST`, thư mục dữ liệu bền vững và mật khẩu truy cập; xem `HUONG_DAN_DEPLOY.md`. Kiểm tra bản bàn giao tại `KIEM_TRA.md`.
