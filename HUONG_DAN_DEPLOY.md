# Đưa Thợ Việt lên server miễn phí

Bản này có thể chạy trên máy cá nhân như trước hoặc trên một server Linux bằng Docker. Server có LibreOffice để xuất PDF, Excel và Word, hai volume riêng để giữ dữ liệu và tài liệu qua lần cập nhật, cùng Caddy để cấp HTTPS.

## Phương án được chuẩn bị: Oracle Cloud Always Free

Tạo tài khoản tại [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/), chọn máy **Always Free eligible** trong home region. Với tài khoản Always Free, tài liệu hiện nêu hạn mức Ampere A1 tương đương tổng **2 OCPU / 12 GB RAM**, kèm tổng **200 GB block storage**. Chọn Ubuntu ARM64 trên A1; image Docker hỗ trợ ARM64 và AMD64. Nên dùng máy có ít nhất 2 GB RAM để chuyển PDF. Kiểm tra nhãn miễn phí và ước tính chi phí trong Console trước khi tạo. Có thể hết tài nguyên theo vùng; máy ít hoạt động có thể bị thu hồi. [Nguồn Oracle](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

Phương án này cần bạn có tài khoản Oracle và tự quản lý server. Không cam kết dịch vụ luôn sẵn sàng hoặc chính sách miễn phí không thay đổi.

**Không đưa bản lưu JSON hiện tại lên Render Free để dùng thật.** Render Free mất các tệp ghi tại chỗ khi ngủ, khởi động lại hoặc deploy; không hỗ trợ persistent disk. Bản PostgreSQL miễn phí của Render cũng hết hạn sau 30 ngày. [Nguồn Render](https://render.com/docs/free). Nếu muốn dùng nền tảng loại này, cần một thay đổi riêng để chuyển cả hồ sơ và mẫu Word đã nhập sang lưu trữ bền vững bên ngoài.

## 1. Chuẩn bị máy chủ và địa chỉ web

1. Tạo VM Ubuntu Always Free có public IPv4; giữ SSH key ở máy của bạn.
2. Trong Security List hoặc Network Security Group của Oracle, cho phép TCP **80, 443** từ Internet. Chỉ cho phép SSH **22** từ IP quản trị của bạn. Không mở cổng 8765 ra Internet.
3. Cấu hình firewall của Ubuntu nếu đang bật để cho phép các cổng tương ứng. Kiểm tra cả firewall của hệ điều hành và của Oracle.
4. Dùng tên miền đang có, hoặc tạo hostname miễn phí tại [DuckDNS](https://www.duckdns.org/). Trỏ bản ghi A đến public IPv4 của VM; nếu có bản ghi AAAA thì phải trỏ đúng IPv6 của máy. Cập nhật DNS khi IP thay đổi.
5. SSH vào Ubuntu và cài Docker Engine cùng Compose plugin theo [hướng dẫn chính thức của Docker](https://docs.docker.com/engine/install/ubuntu/). Kiểm tra:

```sh
sudo docker version
sudo docker compose version
```

Docker Compose sẽ chỉ công khai Caddy trên 80/443; ứng dụng Node chạy phía trong mạng Docker.

## 2. Chuyển mã nguồn lên server

Trên máy đang có dự án, tạo gói đã loại dữ liệu khách hàng:

```sh
npm run package:server
```

Gói nằm ở `release/thoviet-server.tar.gz`. Script chỉ đưa các tệp mã nguồn, giao diện, mẫu hệ thống và cấu hình triển khai vào gói. Không đưa `data`, `exports`, `.env`, SSH key hoặc `node_modules` vào.

Chuyển gói bằng SFTP hoặc lệnh sau; thay IP và đường dẫn SSH key của bạn:

```sh
scp -i /duong-dan/ssh-key release/thoviet-server.tar.gz ubuntu@IP_SERVER:~/
```

Trên server:

```sh
mkdir -p ~/thoviet
tar -xzf ~/thoviet-server.tar.gz -C ~/thoviet
cd ~/thoviet
cp .env.example .env
chmod 600 .env
nano .env
```

Điền ba giá trị trong `.env`:

```dotenv
THOVIET_DOMAIN=ten-cua-ban.duckdns.org
THOVIET_AUTH_USER=admin
THOVIET_AUTH_PASSWORD=mat-khau-ngau-nhien-cua-ban
```

Thay toàn bộ giá trị minh họa. Mật khẩu cần ít nhất 16 ký tự; nên tạo chuỗi hex ngẫu nhiên bằng `openssl rand -hex 24` và điền vào `.env`. Không gửi mật khẩu hoặc private key vào chat. Tên đăng nhập không chứa dấu `:`. Với giá trị có ký tự đặc biệt của dotenv, bao trong nháy đơn; mật khẩu hex tránh được vấn đề này.

## 3. Khởi động

```sh
sudo docker compose up -d --build
sudo docker compose ps
sudo docker compose logs --tail=80 app proxy
```

Mở `https://ten-cua-ban.duckdns.org`. Trình duyệt yêu cầu tên đăng nhập và mật khẩu từ `.env`. Caddy tự cấp và gia hạn chứng chỉ khi DNS đúng và cổng 80/443 truy cập được. [Điều kiện HTTPS của Caddy](https://caddyserver.com/docs/automatic-https).

Không đăng nhập qua một địa chỉ HTTP trực tiếp tới Node. Với cấu hình này, HTTP công khai được Caddy chuyển sang HTTPS. `/api/health` chỉ trả trạng thái chung; hồ sơ, API, bản sao JSON, mẫu và giao diện đều cần đăng nhập.

Đây là tài khoản chung cho một nhóm tin cậy; mọi người đăng nhập có quyền sửa, xóa và khôi phục dữ liệu. Chưa có tài khoản riêng, phân quyền hoặc lịch sử theo người dùng. Trình duyệt quản lý thông tin đăng nhập Basic; dùng cửa sổ riêng tư trên thiết bị dùng chung và đóng toàn bộ cửa sổ riêng tư sau khi dùng.

## 4. Chuyển hồ sơ đang có và kiểm tra

1. Trên bản đang chạy ở máy cá nhân, bấm **Sao lưu JSON**, cất tệp riêng.
2. Trên web server, mở **Cài đặt & dữ liệu → Khôi phục từ JSON**, chọn tệp vừa tải và xác nhận thay dữ liệu.
3. Kiểm tra số báo giá, hợp đồng, báo cáo và mẫu Word riêng. Bản sao JSON có kèm mẫu Word đã nhập.
4. Thử tạo/sửa/lưu một hồ sơ, xuất Excel/Word và xem PDF trên server. Kiểm tra lại bố cục và dấu vì font Linux có thể khác máy cá nhân.
5. Chạy `sudo docker compose restart app`, tải lại trang và xác nhận hồ sơ vẫn còn.

Các tệp xuất cũ trên máy cá nhân không nằm trong JSON. Giữ bản sao `exports` cũ riêng nếu cần; hồ sơ trên server có thể xuất lại tài liệu mới.

## 5. Lưu trữ, cập nhật và sao lưu

| Thành phần | Nơi lưu |
| --- | --- |
| Hồ sơ JSON, 50 bản sao gần nhất, mẫu Word đã nhập | Volume `thoviet_thoviet_data` |
| PDF, Excel, Word đã xuất | Volume `thoviet_thoviet_exports` |
| Chứng chỉ HTTPS | Volume `thoviet_caddy_data` |

Volume giữ dữ liệu khi container được tạo lại; vẫn nằm trên ổ của VM. **Volume không phải bản sao ngoài server.** Tải **Sao lưu JSON** về máy sau mỗi ngày làm việc hoặc sau thay đổi quan trọng. Cất thêm một bản ở nơi riêng mà bạn quản lý. Bản sao trong cùng VM không bảo vệ khi VM hoặc ổ đĩa bị xóa/thu hồi. Theo dõi dung lượng `exports` và các bản sao JSON khi dữ liệu tăng.

Khi cập nhật: tải JSON về trước, giải nén gói mã nguồn mới vào cùng `~/thoviet`, giữ `.env`, rồi chạy lại:

```sh
sudo docker compose up -d --build
```

Không dùng `docker compose down -v` vì tùy chọn `-v` xóa volume và dữ liệu. Không chạy hai bản ứng dụng cùng ghi vào một thư mục JSON; cấu hình này dùng đúng một container app. Khóa phiên bản hồ sơ giúp phát hiện người khác đã sửa cùng hồ sơ trước khi lưu.

## Chạy Node trực tiếp trên một server đã có

Các biến hỗ trợ: `PORT`, `HOST`, `THOVIET_AUTH_USER`, `THOVIET_AUTH_PASSWORD`, `THOVIET_DATA_DIR`, `THOVIET_EXPORT_DIR`. Nếu có `PORT`, mặc định lắng nghe `0.0.0.0`; chạy ngoài localhost bắt buộc cấu hình tài khoản và mật khẩu. Không tự mở trình duyệt trên server. Chạy sau reverse proxy HTTPS và dùng ổ lưu trữ bền vững. PDF cần LibreOffice và font; dùng Docker sẽ có sẵn các thành phần này.

## Trạng thái kiểm tra

Đã kiểm tra mã Node/API, bảo vệ bằng mật khẩu, giới hạn khôi phục JSON và giữ tệp qua lần tạo lại ứng dụng bằng thư mục tạm. Môi trường phát triển hiện chưa có Docker; chưa chạy build container, cấp HTTPS hay deploy lên tài khoản Oracle thực tế. Hoàn tất bước 4 trên VM trước khi dùng hồ sơ thật.
