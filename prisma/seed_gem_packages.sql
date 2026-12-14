-- Khởi tạo 6 gói nạp Gems mặc định vào bảng gem_packages
INSERT INTO "gem_packages" ("id", "name", "amount_vnd", "gem_amount", "description", "is_active", "created_at", "updated_at")
VALUES
  (gen_random_uuid(), 'Túi Gems Nhỏ', 10000, 50, 'Nạp 10.000đ nhận 50 Gems', true, NOW(), NOW()),
  (gen_random_uuid(), 'Túi Gems Vừa', 20000, 110, 'Nạp 20.000đ nhận 110 Gems', true, NOW(), NOW()),
  (gen_random_uuid(), 'Rương Gems Đồng', 50000, 300, 'Nạp 50.000đ nhận 300 Gems', true, NOW(), NOW()),
  (gen_random_uuid(), 'Rương Gems Bạc', 100000, 650, 'Nạp 100.000đ nhận 650 Gems', true, NOW(), NOW()),
  (gen_random_uuid(), 'Rương Gems Vàng', 200000, 1400, 'Nạp 200.000đ nhận 1400 Gems', true, NOW(), NOW()),
  (gen_random_uuid(), 'Kho Báu Gems Hoàng Gia', 500000, 4000, 'Nạp 500.000đ nhận 4000 Gems', true, NOW(), NOW())
ON CONFLICT DO NOTHING;
