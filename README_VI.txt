RTX 3050 GAMING OPTIMIZER - KEY SERVER
=====================================

THÀNH PHẦN
- server.js: API xác thực KEY + trang Admin.
- public/index.html: giao diện quản lý KEY.
- render.yaml: cấu hình triển khai Render.

CẦN CHUẨN BỊ
1) Tài khoản GitHub.
2) Tài khoản Render.
3) Tài khoản Neon (PostgreSQL) hoặc PostgreSQL quản lý khác.

QUY TRÌNH TRIỂN KHAI
A. Tạo database PostgreSQL trên Neon
1. Đăng ký/đăng nhập https://neon.tech/
2. Tạo project và database.
3. Mở Dashboard > Connect, chọn connection string dạng URI.
4. Sao chép URI (giữ bí mật). Server tự tạo bảng licenses khi khởi động lần đầu.

B. Đưa mã nguồn lên GitHub
1. Tạo repository mới, ví dụ rtx3050-key-server.
2. Upload toàn bộ nội dung thư mục này (không upload file .env chứa bí mật).
3. Đặt repository ở chế độ Private nếu có thể.

C. Deploy trên Render
1. Mở https://render.com/ và đăng nhập.
2. Chọn New > Web Service > kết nối GitHub repository vừa tạo.
3. Chọn cấu hình:
   Build Command: npm install
   Start Command: npm start
   Instance Type: Free (dùng thử)
4. Thêm Environment Variables:
   DATABASE_URL = URI PostgreSQL từ Neon
   DATABASE_SSL = true
   ADMIN_TOKEN = một chuỗi bí mật dài, ngẫu nhiên, tối thiểu 24 ký tự
5. Health Check Path: /health
6. Bấm Deploy Web Service. Chờ trạng thái Live.
7. Mở URL dạng https://rtx3050-key-server.onrender.com/ . Đây là trang Admin.

D. Sử dụng Admin
1. Nhập ADMIN_TOKEN đã đặt ở Render.
2. Chọn 7 ngày / 30 ngày / 1 năm / Vĩnh viễn.
3. Nhấn Tạo KEY. Sao chép KEY ngay vì server chỉ hiển thị đầy đủ một lần.
4. Có thể Khóa, Mở khóa hoặc Reset máy đã liên kết.

E. Kết nối file BAT
Sau khi Render cấp URL thật, mở file RTX_3050_GAMING_OPTIMIZER_ONLINE.bat.
Tìm dòng:
set "LICENSE_API_URL=https://YOUR-RENDER-SERVICE.onrender.com/api/activate"
Thay YOUR-RENDER-SERVICE bằng tên service thật của bạn, lưu lại.
Không thêm dấu / ở cuối URL.

LƯU Ý QUAN TRỌNG
- Không gửi DATABASE_URL hoặc ADMIN_TOKEN cho khách hàng.
- Gói Render Free ngủ sau 15 phút không có traffic; lần gọi tiếp theo có thể mất khoảng một phút để thức dậy.
- Dùng database PostgreSQL ngoài Render để tránh dữ liệu KEY mất khi service free khởi động lại. Neon có gói miễn phí nhưng hạn mức/điều kiện có thể thay đổi.
- Đây là mẫu nền tảng ban đầu. Trước khi bán thương mại, nên bổ sung HTTPS-only policy, sao lưu DB, log/audit, CAPTCHA hoặc biện pháp chống dò KEY và kiểm thử bảo mật.
- BAT/PowerShell phía máy khách có thể bị chỉnh sửa bởi người có quyền trên máy; xác thực server giảm việc chia sẻ KEY nhưng không thể bảo đảm chống crack tuyệt đối.
