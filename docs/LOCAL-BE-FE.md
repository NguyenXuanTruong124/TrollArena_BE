# Chạy FE và BE local, quản lý VM từ máy dev

Lấy nhánh `fix/local-BE-FE` của **cả TrollArena_BE và TrollArena_FE**.
Chưa cần thay code hoặc deploy nhánh thử nghiệm lên VM. BE đang chạy trên VM
phải có API `/api/admin/server-manager/*` (develop `fd12671` hoặc mới hơn).

## 1. BE trên máy dev

Giữ nguyên các cấu hình database/JWT/mail hiện có của BE local. Thêm vào `.env`:

```dotenv
SERVER_MANAGER_REMOTE_URL=https://api-capstone-mini.kaelvercula.me
SERVER_MANAGER_REMOTE_USERNAME=ten_admin_tren_VM
SERVER_MANAGER_REMOTE_PASSWORD="mat_khau_admin_tren_VM"
```

Thay hai giá trị tài khoản bằng **admin trên VM**, không phải mật khẩu Windows
của VM. Chỉ lưu trong `.env` riêng của BE, không commit hoặc đưa vào `VITE_*`.
Chỉ bật trên BE dev được tin cậy: các admin của BE local được quyền thao tác VM
thông qua tài khoản VM này. Không bật ba biến trên BE đang chạy trong chính VM.

```sh
npm ci
npx prisma generate
npm run start:dev
```

BE local cần database hoạt động để đăng nhập và xác thực role. Việc chuyển tiếp
quản lý không thay hoặc sửa database, JWT secret, cấu hình phòng trên VM.
BE local mặc định phải chạy cổng 3000; nếu dùng cổng khác, cấu hình FE theo bước 2.

## 2. FE trên máy dev

```sh
npm ci
npm run dev:local
```

Mở `http://localhost:5173`, đăng xuất phiên cũ, đăng nhập bằng **admin của BE
local**, vào Server Control. Không dùng `dev:vm` cho trường hợp chạy cả BE local.

`dev:local` mặc định gửi toàn bộ `/api` tới `http://localhost:3000`, bỏ qua các
giá trị VM còn sót trong `VITE_API_BASE_URL` hoặc `DEV_API_TARGET`.
Nếu cổng BE khác, thêm vào file cấu hình FE rồi restart Vite:

```dotenv
DEV_LOCAL_API_TARGET=http://localhost:3001
```

## Luồng chạy

```text
FE localhost:5173
  -> BE local localhost:3000 (đăng nhập, DB local, kiểm tra admin local)
  -> BE public trên VM (phiên admin VM riêng, kiểm tra quyền VM)
  -> Agent nội bộ VM
  -> build/deploy/room trên VM
```

Các API tài khoản/shop/nghiệp vụ vẫn chạy trên BE local. Chỉ nhóm quản lý server
được chuyển tiếp. Hai BE không cần cùng JWT secret hoặc cùng database.
FE không cần mật khẩu VM, không gọi agent 8787, không mở thêm cổng quản trị.
Server Control hiện thông báo địa chỉ VM mà BE local đang quản lý.

## Kiểm tra trước khi thao tác thật

Đăng nhập, xem Overview và dùng Load branches trước. Thao tác Build/Deploy/đóng
phòng sẽ tác động **VM thật**, dù trang FE đang mở bằng localhost.

- Local login lỗi: kiểm tra BE/DB local và tài khoản admin local.
- `Remote VM sign-in failed`: kiểm tra tài khoản VM trong BE `.env`; restart BE.
- VM account requires administrator: tài khoản cấu hình trên VM không có role admin.
- Remote VM unavailable/timed out: kiểm tra VM, mạng, domain và tunnel.
- Forwarding loop: BE đích cũng đang bật remote; bỏ cấu hình remote ở VM.
- Không có remote URL: BE dùng agent trên chính máy local; không tự tìm tới VM.

Không chia sẻ `.env`, token hoặc mật khẩu khi gửi log. Chỉ gửi HTTP status và
thông báo đã được làm sạch. Các test dùng dữ liệu tách biệt, không deploy VM:

```sh
npm run test:manager-api
npm run test:manager-remote
```
