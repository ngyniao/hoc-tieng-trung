# CONTEXT: Vở Tập Viết Tiếng Trung

Tài liệu cho AI/lập trình viên tiếp tục phát triển và sửa lỗi. Khi tài liệu và code khác nhau, **code là đúng**, hãy cập nhật lại file này.

## 1. Tổng quan
- Web app học từ vựng tiếng Trung cho người Việt, ưu tiên tablet (viết bằng tay hoặc bút).
- Yêu cầu của chủ dự án: miễn phí; code bằng VS Code, Node.js, quản lý bằng Git; trao đổi bằng tiếng Việt.
- HTML/CSS/JavaScript thuần. Không framework, không bundler, không dependency npm. Node chỉ phục vụ file tĩnh.
- Trạng thái: đã kiểm tra luồng `speaking` bằng SpeechRecognition và MediaRecorder mô phỏng trên trình duyệt; chưa thử micro thật hoặc tablet.

## 2. Chạy và triển khai
- `npm start` hoặc `npm run dev` (tự khởi động lại server khi sửa `server.js`), mở http://localhost:3000. Node >= 18.11. Cổng đổi bằng biến `PORT`.
- Triển khai: hosting tĩnh (Netlify, Cloudflare Pages), thư mục xuất bản `public`, không cần build. Service worker cần HTTPS hoặc localhost.

## 3. Cấu trúc file
    server.js          Server tĩnh (module http)
    package.json       Script start, dev
    supabase.sql       Bảng vaults và chính sách RLS
    README.md          Hướng dẫn chạy, Git, Supabase, triển khai
    CONTEXT.md         File này
    .gitignore
    public/
      index.html       Toàn bộ giao diện (section và dialog)
      style.css        Biến màu sáng/tối và style
      config.js        CONFIG = { url, anonKey } của Supabase
      app.js           Dữ liệu từ, CRUD, nhập Excel, màn tập viết
      features.js      Phát âm, SRS, kiểu luyện tập, thống kê, sao lưu
      sync.js          Đăng nhập, đồng bộ, đăng ký service worker
      sw.js            Cache offline
      hsk.json         { "HSK 1": [[hz, py, vi], ...], ... }
      manifest.json, icon.svg

## 4. Thư viện CDN (ghim phiên bản)
| Thư viện | Phiên bản | Dùng cho |
|---|---|---|
| SheetJS (cdnjs) | xlsx 0.18.5 | Đọc và ghi Excel |
| HanziWriter (jsDelivr) | 3.7.0 | Viết tay, kiểm tra nét, hoạt ảnh |
| hanzi-writer-data (jsDelivr) | 2.0 | Dữ liệu nét, tải theo từng chữ |
| supabase-js (jsDelivr) | 2.45.4 | Xác thực và đồng bộ |

## 5. Kiến trúc script
Thứ tự nạp: CDN, `config.js`, `app.js`, `features.js`, `sync.js`. Đây là script thường (không phải ES module), dùng chung phạm vi toàn cục.
- `app.js` định nghĩa `$`, `words`, `persist`, `render`, `start`, `esc`, `han`, `listen`; gọi `speak`, `grade`, `dead` của `features.js` (chỉ khi có sự kiện).
- `features.js` định nghĩa `speak`, `grade`, `run`, `merge`, `refresh`, `dead`, `log`, `goal`; gọi `render()` và `refresh()` lần đầu.
- `sync.js` định nghĩa `syncNow`, `changed`. `persist()` gọi `window.changed` nếu đã có.
- Đổi thứ tự nạp hoặc đặt trùng tên biến toàn cục sẽ làm hỏng app.

## 6. Dữ liệu
Một từ:

    { id, u, topic, hz, py, vi, ex, box, due, ok, bad }

- `u`: thời điểm sửa cuối (ms), dùng để gộp khi đồng bộ.
- `box` (0-6), `due` (ms), `ok`, `bad`: tiến độ SRS, có thể chưa tồn tại (hoặc là chuỗi rỗng sau khi khôi phục).
- `id`: từ mẫu `s-<hz>`, HSK `<cấp>-<hz>`, còn lại ngẫu nhiên từ `uid()`.
- Chủ đề không có bảng riêng, suy ra từ `topic`.

localStorage: `tiengtrung.words` (mảng từ), `tt.dead` ({id: thời điểm xóa}), `tt.log` ({"YYYY-MM-DD": số lượt ôn}), `tt.goal` (mặc định 20).

## 7. Tính năng và hành vi
**Chủ đề/bài học:** màn hình chính nhóm từ theo `topic`, hiển thị tổng số từ, số từ đã học và số từ đến hạn; tìm nhanh theo tên chủ đề hoặc chữ Hán, pinyin, nghĩa. Có thể mở danh sách từ của chủ đề hoặc bắt đầu học riêng chủ đề đó; tạo chủ đề bằng Thêm từ hoặc Nhập Excel.

**Danh sách từ:** mở từ thẻ chủ đề; tìm trong chủ đề, nghe, xem, sửa, xóa. Thêm từ và nhập Excel có thể gán từ vào chủ đề hiện tại. Bắt buộc có chủ đề, nghĩa và ít nhất một chữ Hán. Lần đầu có 3 từ mẫu thuộc `Chủ đề 1`.

**Nhập Excel/CSV:** mở popup để tìm/chọn chủ đề hiện có hoặc thêm chủ đề mới; chọn chủ đề trước khi mở trình chọn file. Đọc cột `Tiếng Trung, Pinyin, Tiếng Việt, Ví dụ`; bỏ qua dòng thiếu dữ liệu hoặc trùng chữ trong cùng chủ đề. Popup có nút tải file mẫu. Nhập thành công cập nhật danh sách, bộ lọc chủ đề và số từ đến hạn.

**Tập viết:** thứ tự ngẫu nhiên, viết từng chữ Hán, bỏ qua dấu câu. Kiểm tra từng nét và thứ tự nét. Pinyin ẩn mặc định. "Gợi ý nét" làm sáng nét tiếp theo; "Xem cách viết" chạy hoạt ảnh rồi cho viết lại. Từ bị tính là yếu nếu dùng trợ giúp, sai hơn 2 lần, hoặc bỏ qua. Cuối bài có ôn lại từ yếu.

**Kiểu luyện:** `write`, `listen` (nghe rồi viết, ẩn nghĩa), `flash`, `choice` (4 nghĩa, ít hơn nếu không đủ từ), `pinyin` (nhận `ni3 hao3` hoặc có dấu; bỏ qua khoảng trắng và dấu câu), `speaking` (bấm để bắt đầu/dừng ghi âm; nhận diện theo thời gian thực và tự kết nối lại nếu trình duyệt ngắt sớm; ghi lại giọng đọc bằng `MediaRecorder` để nghe lại nếu được hỗ trợ; chấm đúng cần bấm nút sang từ tiếp theo; có thể tự đánh giá nếu trình duyệt không hỗ trợ hoặc gặp lỗi quyền/micro/mạng).

**SRS:** khoảng cách `[0,1,3,7,14,30,60]` ngày. Đúng thì `box+1`, sai thì về 0. Từ mới được tính là đến hạn. "Ôn hôm nay" lấy từ đến hạn của mọi chủ đề.

**Phát âm:** Web Speech API, `zh-CN`, tốc độ 0.8. Phụ thuộc giọng có trên thiết bị.

**Thống kê:** số từ đã học, chuỗi ngày, lượt ôn hôm nay so với mục tiêu (đếm lượt, không đếm từ riêng), từ khó (`bad >= 2` và `bad >= ok`), nút luyện từ khó.

**Sao lưu:** xuất Excel gồm sheet `words` và `log`. Khôi phục gộp vào dữ liệu hiện có, bản trong file được ưu tiên. Không gồm mục tiêu ngày.

**HSK:** `hsk.json` còn lưu bộ dữ liệu khởi đầu (HSK 1: 12 từ, HSK 2 và 3: mỗi cấp 10 từ, không có ví dụ), nhưng giao diện hiện chưa có chức năng nạp bộ HSK.

**Đồng bộ:** Supabase Auth email/mật khẩu, gồm đăng ký, đăng nhập, đặt lại mật khẩu và đăng xuất (có lựa chọn giữ hoặc xóa dữ liệu cục bộ). Bảng `vaults(user_id, data jsonb)` có một dòng mỗi người, chứa `{words, dead, log, goal}`. Sau khi đăng nhập và khi đồng bộ thủ công/tự động, dữ liệu cục bộ được gộp với bản trên cloud (`u` lớn hơn thắng, `dead` xử lý xóa, `log` lấy max); `goal` được lấy từ cloud nếu có, tương thích với dữ liệu cloud cũ chưa có trường này. Chạy khi khôi phục phiên, đăng nhập, khi có mạng lại và 3 giây sau thay đổi. Cần điền `url` và `anonKey` công khai trong `public/config.js` và bật RLS; không dùng `service_role`.

**Offline:** `sw.js` cache `tiengtrung-v2`. File của app: network-first. CDN: cache-first. Không cache Supabase. `sync.js` tải trước dữ liệu nét của các từ đang có.

## 8. Lỗi và hạn chế đã biết (phát hiện khi đọc code, chưa sửa)
1. Lần mở đầu tiên, trang chưa được service worker điều khiển nên dữ liệu nét tải trước **không được cache**; phải tải lại trang khi còn mạng. Hướng sửa: `clients.claim()` trong sự kiện `activate` và chỉ tải trước khi đã có `controller`.
2. Số trên nút "Ôn hôm nay" không cập nhật sau khi thêm, xóa, nhập Excel. Hướng sửa: gọi `refresh()` trong `render()` (chú ý `dead`, `words` đã khởi tạo).
3. Chế độ gõ pinyin: từ không có pinyin thì để trống cũng được tính đúng.
4. `toMarks` có thể đặt dấu sai khi viết liền âm thanh nhẹ không ghi số trước âm có số (ví dụ `dehen3`).
5. `w.id` chưa được escape trong `render()`; file khôi phục độc hại có thể chèn HTML.
6. Đồng bộ gộp dữ liệu trước khi upsert, nhưng hai thiết bị cập nhật đồng thời hoặc thay đổi cục bộ trong lúc một lượt đồng bộ đang chạy vẫn có thể khiến cập nhật bị trì hoãn hoặc mất nếu lượt tiếp theo không hoàn tất.
7. Đang học mà đồng bộ nhận bản mới hơn của một từ thì tiến độ của từ đó trong phiên có thể không được lưu.
8. Form thêm/sửa đóng lại và mất dữ liệu đã nhập nếu không hợp lệ.
9. Biểu tượng chỉ có SVG; iOS cần thêm `apple-touch-icon` PNG.

## 9. Quy tắc khi sửa code
- Giữ JavaScript thuần, không thêm dependency khi chưa hỏi chủ dự án.
- Chữ hiển thị bằng tiếng Việt. Dữ liệu người dùng đưa vào `innerHTML` phải qua `esc()`.
- Mỗi thay đổi từ phải cập nhật `u`; xóa phải ghi vào `dead`.
- Đổi cấu trúc dữ liệu phải tương thích dữ liệu cũ, file sao lưu và dữ liệu trên Supabase.
- Thêm file mới trong `public/` thì thêm vào `SHELL` của `sw.js` và đổi tên `CACHE`.
- Chỉ dùng anon key ở client, không bao giờ dùng service_role key; giữ RLS bật.

## 10. Kiểm thử thủ công (chưa có test tự động)
1. Thêm, sửa, xóa, tải lại trang: dữ liệu còn đúng.
2. Tải file mẫu, nhập lại: từ trùng bị bỏ qua.
3. Viết đúng, viết sai, gợi ý, bỏ qua, ôn từ yếu.
4. Chạy đủ 6 kiểu luyện; kiểm tra thống kê và số từ đến hạn.
5. Sao lưu, xóa một từ, khôi phục.
6. Đồng bộ giữa hai trình duyệt, gồm cả xóa.
7. Tải lại trang một lần, tắt mạng, học viết.
