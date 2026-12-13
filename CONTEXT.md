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
      hsk.json         { "HSK 1": [[hz, py, vi, ex, ex_py, ex_vi, lesson], ...], ... }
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
- `app.js` định nghĩa `$`, `words`, metadata `customTopics`/`customLessons`, `persist`, `render`, `start`, `esc`, `han`, `listen`; xử lý điều hướng chủ đề/bài học và CRUD.
- `features.js` định nghĩa `speak`, `grade`, `run`, `merge`, `refresh`, `dead`, `log`, `goal`; `merge()` tương thích dữ liệu cũ và hợp nhất metadata bài học.
- `sync.js` định nghĩa `syncNow`, `changed`. `persist()` gọi `window.changed` nếu đã có.
- Đổi thứ tự nạp hoặc đặt trùng tên biến toàn cục sẽ làm hỏng app.

## 6. Dữ liệu
Một từ:

    { id, u, topic, lesson?, hz, py, vi, ex, ex_py?, ex_vi?, box, due, ok, bad }

- `u`: thời điểm sửa cuối (ms), dùng để gộp khi đồng bộ.
- `box` (0-6), `due` (ms), `ok`, `bad`: tiến độ SRS, có thể chưa tồn tại (hoặc là chuỗi rỗng sau khi khôi phục).
- `ex` là câu ví dụ chữ Hán; `ex_py` và `ex_vi` là pinyin và nghĩa tiếng Việt tùy chọn. Dữ liệu cũ chỉ có `ex` vẫn hiển thị và sửa được; chuỗi cũ dạng `Hán tự | Pinyin | Nghĩa` cũng được tách khi đọc.
- `lesson` là tên bài học bên trong `topic`, có thể vắng hoặc rỗng. Từ cũ chưa phân bài vẫn được giữ nguyên và hiển thị trong nhóm giao diện `Từ vựng chung (Chưa phân bài)`.
- `id`: từ mẫu `s-<hz>`, HSK `<cấp>-<hz>`, còn lại ngẫu nhiên từ `uid()`.
- Tên chủ đề lưu riêng trong `tt.topics` để giữ chủ đề trống. Metadata bài học `{topic, name}` lưu trong `tt.lessons` để giữ bài học trống; các giá trị `lesson` có từ vẫn được suy ra từ `words`.

localStorage: `tiengtrung.words` (mảng từ), `tt.dead` ({id: thời điểm xóa}), `tt.log` ({"YYYY-MM-DD": số lượt ôn}), `tt.goal` (mặc định 20), `tt.topics` (tên chủ đề, bao gồm chủ đề trống), `tt.lessons` (cặp `{topic, name}`, bao gồm bài học trống), `tt.topicDeleted`/`tt.topicUpdated` và `tt.lessonDeleted`/`tt.lessonUpdated` (mốc xóa/cập nhật metadata để đồng bộ giữa thiết bị).

## 7. Tính năng và hành vi
**Chủ đề/bài học:** ba cấp điều hướng là Chủ đề → Bài học → Từ vựng. Home hiển thị số bài, tổng số từ và số từ đến hạn trên mỗi chủ đề; có thể học cả chủ đề hoặc mở chi tiết. Bên trong chủ đề có thể thêm bài học trống, tìm bài/từ, chọn kiểu luyện và học toàn bộ chủ đề. Mỗi bài hiển thị số từ/đã học/đến hạn, có thể học riêng, xem từ, đổi tên hoặc xóa. Đổi tên bài cập nhật `w.lesson` và `u`; khi xóa bài có từ, người dùng chuyển chúng sang bài khác/nhóm `Từ vựng chung` hoặc xóa toàn bộ (ghi từng ID vào `dead`). Từ cũ thiếu `lesson` nằm trong nhóm chung, vẫn có thể xem, học và phân bài lại qua form hoặc Excel. Chủ đề vẫn có CRUD như trước; đổi tên/chuyển từ cập nhật `u`, xóa toàn bộ từ ghi tombstone. Bài học trống được giữ trong metadata.

**Danh sách từ:** mở từ thẻ bài học; breadcrumb thể hiện Chủ đề > Bài học. Có thể tìm trong bài, nghe từ/câu ví dụ, xem, sửa, xóa. Dưới pinyin hiển thị câu ví dụ gồm chữ Hán, pinyin và nghĩa tiếng Việt nếu có; ví dụ cũ chỉ có chữ Hán vẫn hiển thị. Form thêm/sửa có dropdown bài học được lọc theo chủ đề, kèm tạo bài nhanh. Thêm từ và nhập Excel từ bài học sẽ chọn sẵn chủ đề/bài. Bắt buộc có chủ đề, nghĩa và ít nhất một chữ Hán. Lần đầu có 3 từ mẫu thuộc `Chủ đề 1`.

**Nhập Excel/CSV:** popup chọn chủ đề và bài học (có tìm kiếm/thêm mới); mở từ một bài sẽ chọn sẵn cả hai. File mẫu có cột `Bài học` và các cột ví dụ `Ví dụ (Tiếng Trung), Ví dụ (Pinyin), Ví dụ (Tiếng Việt)`. Nếu file không có cột bài học, từ được gán vào bài đang chọn; file cũ không có cả hai vẫn được nhập vào nhóm chung. Bắt buộc có cột `Tiếng Trung, Pinyin, Tiếng Việt`; vẫn đọc file cũ có một cột `Ví dụ`. Bỏ qua dòng thiếu dữ liệu hoặc trùng chữ trong cùng chủ đề. Nhập thành công cập nhật metadata, danh sách và số từ đến hạn.

**Tập viết:** thứ tự ngẫu nhiên, viết từng chữ Hán, bỏ qua dấu câu. Kiểm tra từng nét và thứ tự nét. Pinyin ẩn mặc định. "Gợi ý nét" làm sáng nét tiếp theo; "Xem cách viết" chạy hoạt ảnh rồi cho viết lại. Từ bị tính là yếu nếu dùng trợ giúp, sai hơn 2 lần, hoặc bỏ qua. Cuối bài có ôn lại từ yếu.

**Kiểu luyện:** `write`, `listen` (nghe rồi viết, ẩn nghĩa), `flash`, `choice` (4 nghĩa, ít hơn nếu không đủ từ), `pinyin` (nhận `ni3 hao3` hoặc có dấu; bỏ qua khoảng trắng và dấu câu), `speaking` (bắt đầu SpeechRecognition trước; chỉ xin micro cho MediaRecorder sau khi nhận diện khởi động; cập nhật kết quả tạm và cuối; khi dừng chờ `onend` tối đa 1.5 giây trước khi chấm; tự kết nối lại nếu trình duyệt ngắt sớm; ghi giọng đọc để nghe lại nếu được hỗ trợ; lỗi dịch vụ/quyền/micro hiển thị nguyên nhân và cho phép tự đánh giá).

**SRS:** khoảng cách `[0,1,3,7,14,30,60]` ngày. Đúng thì `box+1`, sai thì về 0. Từ mới được tính là đến hạn. "Ôn hôm nay" lấy từ đến hạn của mọi chủ đề.

**Phát âm:** trên desktop ưu tiên Web Speech API với giọng tiếng Trung có trên thiết bị (`zh-CN`, rồi `zh-TW`/`zh-HK`) và tốc độ 0.8; chờ `voiceschanged` nếu danh sách giọng tải bất đồng bộ. Sau khi hủy lượt trước chờ 60 ms trước khi bắt đầu và có watchdog 500 ms. Trên mobile/tablet, khi thiếu giọng hoặc Web Speech lỗi, dùng một `Audio` dùng chung với Google Translate TTS và Youdao làm dự phòng thứ hai. Âm cũ được dừng trước khi phát lượt mới; phát lỗi/mất mạng được bắt để không treo ứng dụng.

**Thống kê:** số từ đã học, chuỗi ngày, lượt ôn hôm nay so với mục tiêu (đếm lượt, không đếm từ riêng), từ khó (`bad >= 2` và `bad >= ok`), nút luyện từ khó.

**Sao lưu:** xuất Excel gồm sheet `words` và `log`; sheet từ vựng giữ các trường dữ liệu, bao gồm `ex_py` và `ex_vi` khi có. Chủ đề trống được lưu trong localStorage/Supabase, không xuất ra Excel. Khôi phục gộp vào dữ liệu hiện có, bản trong file được ưu tiên. Không gồm mục tiêu ngày.

**HSK:** `hsk.json` lưu HSK 1: 12 từ, HSK 2 và 3: mỗi cấp 10 từ; mỗi mục có `[hz, py, vi, ex, ex_py, ex_vi, lesson]`. Dữ liệu cũ chỉ có ba trường từ vẫn tương thích; giao diện hiện chưa có chức năng nạp bộ HSK.

**Đồng bộ:** Supabase Auth email/mật khẩu, gồm đăng ký, đăng nhập, đặt lại mật khẩu và đăng xuất (có lựa chọn giữ hoặc xóa dữ liệu cục bộ). Bảng `vaults(user_id, data jsonb)` có một dòng mỗi người, chứa `{words, dead, log, goal, topics, topicDeleted, topicUpdated, lessons, lessonDeleted, lessonUpdated}`. Dữ liệu cũ không có lesson metadata vẫn tương thích; bài có từ được suy ra từ `words`, còn bài trống được lưu trong `lessons`. Sau khi đăng nhập và khi đồng bộ thủ công/tự động, dữ liệu cục bộ được gộp với bản trên cloud (`u` lớn hơn thắng, tombstone xử lý xóa, `log` lấy max); `goal` được lấy từ cloud nếu có. Chạy khi khôi phục phiên, đăng nhập, khi có mạng lại và 3 giây sau thay đổi. Cần điền `url` và `anonKey` công khai trong `public/config.js` và bật RLS; không dùng `service_role`.

**Offline:** `sw.js` cache `tiengtrung-v3`. File của app: network-first. CDN: cache-first. Không cache Supabase. `sync.js` tải trước dữ liệu nét của các từ đang có.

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
- Khi đổi tên/chuyển bài, cập nhật `u` cho từng từ bị ảnh hưởng; metadata bài học trống phải lưu và đồng bộ riêng.
- Đổi cấu trúc dữ liệu phải tương thích dữ liệu cũ, file sao lưu và dữ liệu trên Supabase.
- Thêm file mới trong `public/` thì thêm vào `SHELL` của `sw.js` và đổi tên `CACHE`.
- Chỉ dùng anon key ở client, không bao giờ dùng service_role key; giữ RLS bật.

## 10. Kiểm thử thủ công (chưa có test tự động)
1. Thêm, đổi tên, chuyển từ, xóa chủ đề trống/có từ, tải lại trang; kiểm tra chủ đề trống và đồng bộ xóa giữa thiết bị.
2. Tải file mẫu, nhập lại: từ trùng bị bỏ qua.
3. Viết đúng, viết sai, gợi ý, bỏ qua, ôn từ yếu.
4. Chạy đủ 6 kiểu luyện; kiểm tra thống kê và số từ đến hạn.
5. Sao lưu, xóa một từ, khôi phục.
6. Đồng bộ giữa hai trình duyệt, gồm cả xóa.
7. Tải lại trang một lần, tắt mạng, học viết.
