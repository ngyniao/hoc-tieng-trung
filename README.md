# Học viết tiếng Trung

## Chạy trên máy (Node.js 18.11 trở lên)
    npm start        # mở http://localhost:3000

## Git
    git init
    git add .
    git commit -m "Ban đầu"
    git branch -M main
    git remote add origin https://github.com/<tên>/hoc-tieng-trung.git
    git push -u origin main
Hằng ngày: `git pull` trước khi sửa; sau đó `git add .`, `git commit -m "..."`, `git push`.

## Đồng bộ (Supabase)
1. Tạo project miễn phí tại supabase.com.
2. SQL Editor: chạy nội dung `supabase.sql`.
3. Lấy Project URL và anon key, dán vào `public/config.js`. Không bao giờ dùng service_role key.

## Đưa lên mạng
Netlify / Cloudflare Pages: nối với repo GitHub, thư mục xuất bản là `public`, không cần lệnh build.
Cần HTTPS thì học offline mới hoạt động (localhost cũng được).
