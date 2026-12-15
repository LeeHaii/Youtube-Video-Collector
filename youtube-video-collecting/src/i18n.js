// UI translation. The English text is the key; text without an entry stays English.
// Header tabs (.tab-navigation) are deliberately left untranslated.
const I18N_VI = {
  // Collector
  'Go back': 'Quay lại',
  'Go forward': 'Tiến tới',
  'Refresh page': 'Tải lại trang',
  'Open uBlock Origin controls': 'Mở bảng điều khiển uBlock Origin',
  'Loading...': 'Đang tải...',
  'Video Collector': 'Thu thập video',
  'Current URL:': 'URL hiện tại:',
  'Markers (Press , to add)': 'Mốc thời gian (Nhấn , để thêm)',
  'Undo last marker': 'Hoàn tác mốc cuối',
  'Take URL + Markers': 'Lấy URL + Mốc',
  'Next Row': 'Hàng tiếp theo',
  'Export CSV': 'Xuất CSV',
  'Save Changes': 'Lưu thay đổi',
  'Current Row:': 'Hàng hiện tại:',
  'Clear current row': 'Xóa hàng hiện tại',
  'Total Timestamps:': 'Tổng số mốc:',
  'Total Rows:': 'Tổng số hàng:',
  '| Markers:': '| Mốc:',
  'Collected Rows:': 'Các hàng đã thu thập:',
  'Load .rhymx or CSV file': 'Mở tệp .rhymx hoặc CSV',
  '📂 Load': '📂 Mở',
  'Open settings': 'Mở cài đặt',
  'Setting': 'Cài đặt',
  'Row': 'Hàng',
  'Timestamps 1': 'Mốc thời gian 1',
  'Timestamps {n}': 'Mốc thời gian {n}',
  'TS Count': 'Số mốc',
  'Empty': 'Trống',
  'Timestamps': 'Mốc thời gian',
  '✓ Marker: {text}': '✓ Mốc: {text}',
  'Current row is already empty': 'Hàng hiện tại đã trống',
  'Please navigate to a YouTube video first': 'Vui lòng mở một video YouTube trước',
  'Please add at least one marker': 'Vui lòng thêm ít nhất một mốc',
  'No data to add to next row': 'Không có dữ liệu để thêm vào hàng tiếp theo',
  '📝 Editing row {n}. Add new URLs and timestamps, then save.': '📝 Đang sửa hàng {n}. Thêm URL và mốc thời gian mới, sau đó lưu.',
  'No row is loaded for editing': 'Chưa có hàng nào được mở để sửa',
  'Please add at least one marker before saving': 'Vui lòng thêm ít nhất một mốc trước khi lưu',
  'Row is empty. Please add at least one URL and marker': 'Hàng đang trống. Vui lòng thêm ít nhất một URL và một mốc',
  '✅ Changes saved successfully!': '✅ Đã lưu thay đổi!',
  'Delete this URL and its timestamps?\n\n{url}': 'Xóa URL này và các mốc thời gian của nó?\n\n{url}',
  'This URL pair was the last in the row. Delete the entire row?': 'Đây là cặp URL cuối cùng trong hàng. Xóa toàn bộ hàng?',
  '✅ URL deleted successfully!': '✅ Đã xóa URL!',
  'Click to edit this row': 'Nhấn để sửa hàng này',
  'Click to load: {url}': 'Nhấn để mở: {url}',
  'Load video: {url}': 'Mở video: {url}',
  'Delete this URL': 'Xóa URL này',
  'No data to export': 'Không có dữ liệu để xuất',
  'CSV exported successfully to:\n{path}': 'Đã xuất CSV thành công tới:\n{path}',
  'Export failed: {error}': 'Xuất thất bại: {error}',
  'Error: {error}': 'Lỗi: {error}',
  'Failed to load file: {error}': 'Không thể mở tệp: {error}',
  'Successfully loaded {n} rows!': 'Đã tải thành công {n} hàng!',
  'Error loading file: {error}': 'Lỗi khi mở tệp: {error}',
  '⚠️ You have {n} marker(s) selected.\n\nGoing back will lose these markers if you don\'t save first.\n\nContinue anyway?':
    '⚠️ Bạn đang có {n} mốc chưa lưu.\n\nQuay lại sẽ làm mất các mốc này nếu bạn chưa lưu.\n\nVẫn tiếp tục?',
  '⚠️ You have {n} marker(s) selected.\n\nGoing forward will lose these markers if you don\'t save first.\n\nContinue anyway?':
    '⚠️ Bạn đang có {n} mốc chưa lưu.\n\nTiến tới sẽ làm mất các mốc này nếu bạn chưa lưu.\n\nVẫn tiếp tục?',
  '⚠️ You have {n} marker(s) selected.\n\nRefreshing the page will lose these markers if you don\'t save first.\n\nContinue anyway?':
    '⚠️ Bạn đang có {n} mốc chưa lưu.\n\nTải lại trang sẽ làm mất các mốc này nếu bạn chưa lưu.\n\nVẫn tiếp tục?',
  'Opening video at {s}s': 'Đang mở video tại giây {s}',
  'The requested time is beyond the end of this video.': 'Thời điểm yêu cầu vượt quá độ dài của video này.',
  'Could not seek to the requested time. Check the video or try the link again.': 'Không thể tua tới thời điểm yêu cầu. Hãy kiểm tra video hoặc thử lại liên kết.',
  'Request expired': 'Yêu cầu đã hết hạn',
  'Navigation was superseded': 'Đã chuyển sang video khác',

  // 5-Sec Downloader
  'Download every marked clip from a collector CSV.': 'Tải mọi clip đã đánh dấu từ tệp CSV thu thập.',
  'Open Output': 'Mở thư mục xuất',
  'Stop': 'Dừng',
  'Stopping...': 'Đang dừng...',
  'Source & destination': 'Nguồn & đích',
  'Input CSV': 'Tệp CSV đầu vào',
  'No file selected': 'Chưa chọn tệp',
  'Browse': 'Chọn',
  'Output folder': 'Thư mục xuất',
  'No folder selected': 'Chưa chọn thư mục',
  'Quality': 'Chất lượng',
  'Minimum': 'Tối thiểu',
  'Maximum': 'Tối đa',
  'Best available (may exceed 4K)': 'Tốt nhất có thể (có thể vượt 4K)',
  'Highest available quality': 'Chất lượng cao nhất có thể',
  'Up to 4K (2160p). Turn off to choose a minimum and maximum.': 'Tối đa 4K (2160p). Tắt để tự chọn mức tối thiểu và tối đa.',
  'Each video downloads at its best quality, from 144p up to 4K, so clips in one folder can have different sizes. All clips from the same video keep the same quality.':
    'Mỗi video được tải ở chất lượng tốt nhất của nó, từ 144p đến 4K, nên các clip trong cùng thư mục có thể khác kích thước. Các clip của cùng một video luôn giữ cùng chất lượng.',
  '🚀 Starting 5-Sec Download — highest available quality, up to 4K': '🚀 Bắt đầu 5-Sec Download — chất lượng cao nhất có thể, tối đa 4K',
  'Clips below the minimum fail instead of saving low quality; choose a lower minimum for low-resolution originals. Quality uses the shorter side, so 1080 × 1920 portrait video counts as 1080p.':
    'Clip thấp hơn mức tối thiểu sẽ báo lỗi thay vì lưu chất lượng thấp; hãy chọn mức tối thiểu thấp hơn cho video gốc độ phân giải thấp. Chất lượng tính theo cạnh ngắn hơn, nên video dọc 1080 × 1920 được tính là 1080p.',
  'Replace existing clips': 'Thay thế clip đã có',
  'Only after the new download passes validation.': 'Chỉ khi bản tải mới vượt qua kiểm tra.',
  'Output format details': 'Chi tiết định dạng đầu ra',
  'MP4 output uses 8-bit H.264 SDR and keeps the source frame rate. Downloads keep the chosen quality through retries. Some Windows players can\'t play 4K at 60 fps.':
    'Tệp MP4 dùng H.264 SDR 8-bit và giữ nguyên tốc độ khung hình gốc. Chất lượng đã chọn được giữ qua các lần thử lại. Một số trình phát trên Windows không phát được 4K 60 fps.',
  'Pacing — avoid rate limiting': 'Giãn cách — tránh bị giới hạn tốc độ',
  'Between clips (seconds)': 'Giữa các clip (giây)',
  'Between rows (seconds)': 'Giữa các hàng (giây)',
  'to': 'đến',
  'Minimum seconds between clips': 'Số giây tối thiểu giữa các clip',
  'Maximum seconds between clips': 'Số giây tối đa giữa các clip',
  'Minimum seconds between rows': 'Số giây tối thiểu giữa các hàng',
  'Maximum seconds between rows': 'Số giây tối đa giữa các hàng',
  'Start Download': 'Bắt đầu tải',
  'Run': 'Lượt chạy',
  'Idle': 'Đang chờ',
  'Running': 'Đang chạy',
  'Stopping…': 'Đang dừng…',
  'Stopped': 'Đã dừng',
  'Completed': 'Hoàn tất',
  'Not verified': 'Chưa xác minh',
  'Finished with failures': 'Hoàn tất nhưng có lỗi',
  'Failed to start': 'Không khởi động được',
  'Download progress': 'Tiến độ tải',
  'No run yet.': 'Chưa chạy lần nào.',
  '{done} of {total} clips': '{done} / {total} clip',
  '{done} clips': '{done} clip',
  'Waiting for the downloader…': 'Đang chờ trình tải…',
  'Downloaded': 'Đã tải',
  'Already done': 'Đã có sẵn',
  'Failed': 'Thất bại',
  'Remaining': 'Còn lại',
  'Clips failed': 'Clip thất bại',
  '{n} clip(s) failed': '{n} clip thất bại',
  'Run stopped before finishing': 'Lượt chạy đã dừng trước khi xong',
  'Retry Failed Clips': 'Thử lại clip lỗi',
  'Extract Failed Clips': 'Xuất danh sách clip lỗi',
  'Extract Age Restriction Errors': 'Xuất lỗi giới hạn độ tuổi',
  'Run the same CSV into the same output folder again. Finished clips are checked and skipped; failed and missing clips download under their original names (e.g. 5.1.2).':
    'Chạy lại cùng tệp CSV vào cùng thư mục xuất. Clip đã xong sẽ được kiểm tra và bỏ qua; clip lỗi và còn thiếu sẽ được tải với tên gốc (vd. 5.1.2).',
  'Available after a run that had failed clips or was stopped. It reruns the same CSV into the same folder, downloading only what is missing, under the original names.':
    'Dùng được sau lượt chạy có clip lỗi hoặc bị dừng. Chạy lại cùng tệp CSV vào cùng thư mục, chỉ tải phần còn thiếu với tên gốc.',
  'Save a CSV listing every failed clip with its original name (e.g. 5.1.2) and error.':
    'Lưu tệp CSV liệt kê mọi clip lỗi kèm tên gốc (vd. 5.1.2) và lỗi.',
  'Available after a run with failed clips. Saves a CSV listing each failed clip with its original name and error.':
    'Dùng được sau lượt chạy có clip lỗi. Lưu tệp CSV liệt kê từng clip lỗi kèm tên gốc và lỗi.',
  'Save a CSV listing only the age-restricted clips, with their original names.':
    'Lưu tệp CSV chỉ liệt kê các clip bị giới hạn độ tuổi, kèm tên gốc.',
  'Available after a run where some clips failed because the video is age-restricted.':
    'Dùng được sau lượt chạy có clip lỗi do video bị giới hạn độ tuổi.',
  'rate limited': 'bị giới hạn tốc độ',
  'age-restricted': 'giới hạn độ tuổi',
  'quality unavailable': 'không có chất lượng yêu cầu',
  'forbidden': 'bị chặn truy cập',
  'video unavailable': 'video không khả dụng',
  'sign-in required': 'cần đăng nhập',
  'failed validation': 'không qua kiểm tra',
  'output conflict': 'xung đột tệp đầu ra',
  'format error': 'lỗi định dạng',
  'other error': 'lỗi khác',
  'Retry reruns the same CSV and skips finished clips, or export the failed clips to a new CSV.':
    'Thử lại sẽ chạy lại cùng tệp CSV và bỏ qua clip đã xong, hoặc xuất các clip lỗi ra tệp CSV mới.',
  'Log': 'Nhật ký',
  '{size} at {fps} fps': '{size}, {fps} fps',
  ' (verified existing clip)': ' (đã xác minh clip có sẵn)',
  'Requested quality could not be delivered': 'Không thể tải đúng chất lượng yêu cầu',
  '❌ Download result could not be verified. Do not treat this run as complete; keep the output run report for diagnosis.':
    '❌ Không thể xác minh kết quả tải. Đừng coi lượt chạy này là hoàn tất; hãy giữ báo cáo lượt chạy để chẩn đoán.',
  '✅ Download completed: {n} clip(s) met the requested quality.': '✅ Tải xong: {n} clip đạt chất lượng yêu cầu.',
  '⚠️ {ok} met quality; {unavailable} quality unavailable; {failed} total failed. Use “Extract Failed Clips” and keep its quality settings file.':
    '⚠️ {ok} đạt chất lượng; {unavailable} không có chất lượng yêu cầu; tổng cộng {failed} thất bại. Hãy dùng “Xuất danh sách clip lỗi” và giữ tệp cài đặt chất lượng của nó.',
  '⏹️ Download stopped by user.': '⏹️ Người dùng đã dừng tải.',
  '❌ Downloader failed{detail}.': '❌ Trình tải gặp lỗi{detail}.',
  ' (exit code {code})': ' (mã thoát {code})',
  'CSV Files': 'Tệp CSV',
  '✓ CSV selected: {path}': '✓ Đã chọn CSV: {path}',
  '❌ Error selecting file: {error}': '❌ Lỗi khi chọn tệp: {error}',
  '✓ Output folder selected: {path}': '✓ Đã chọn thư mục xuất: {path}',
  '❌ Error selecting folder: {error}': '❌ Lỗi khi chọn thư mục: {error}',
  '🚀 Starting 5-Sec Download — strict quality: minimum {min}p, maximum {max}': '🚀 Bắt đầu 5-Sec Download — chất lượng nghiêm ngặt: tối thiểu {min}p, tối đa {max}',
  'best available': 'tốt nhất có thể',
  '❌ Download failed: {error}': '❌ Tải thất bại: {error}',
  '❌ Error stopping: {error}': '❌ Lỗi khi dừng: {error}',
  '❌ Error opening folder: {error}': '❌ Lỗi khi mở thư mục: {error}',
  '✅ Failed clips saved to: {path}': '✅ Đã lưu danh sách clip lỗi tại: {path}',
  '❌ Error: {error}': '❌ Lỗi: {error}',
  '❌ Failed to extract errors: {error}': '❌ Không thể xuất lỗi: {error}',
  '✅ Age restriction errors saved to: {path}': '✅ Đã lưu lỗi giới hạn độ tuổi tại: {path}',

  // YouTube Trimmer
  'Video Preview': 'Xem trước video',
  'uBlock Origin controls': 'Điều khiển uBlock Origin',
  'Output Folder:': 'Thư mục xuất:',
  'YouTube URL:': 'URL YouTube:',
  'Paste YouTube URL here...': 'Dán URL YouTube vào đây...',
  'Start Timestamp:': 'Thời điểm bắt đầu:',
  'End Timestamp:': 'Thời điểm kết thúc:',
  'Download Trimmed Video': 'Tải video đã cắt',
  'Log:': 'Nhật ký:',
  '🔗 [WEBVIEW] URL updated: {url}': '🔗 [WEBVIEW] Đã cập nhật URL: {url}',
  '📂 [BROWSE] Button clicked - attempting to open folder dialog': '📂 [CHỌN] Đã nhấn nút - đang mở hộp thoại chọn thư mục',
  '❌ [ERROR] window.electronAPI not available': '❌ [LỖI] window.electronAPI không khả dụng',
  '❌ [ERROR] openFolderDialog not available': '❌ [LỖI] openFolderDialog không khả dụng',
  '⏳ [BROWSE] Waiting for folder dialog...': '⏳ [CHỌN] Đang chờ hộp thoại chọn thư mục...',
  '✅ [BROWSE] Dialog returned: {result}': '✅ [CHỌN] Hộp thoại trả về: {result}',
  '✅ [BROWSE] Output folder set: {path}': '✅ [CHỌN] Đã đặt thư mục xuất: {path}',
  '⚠️ [BROWSE] No folder selected': '⚠️ [CHỌN] Chưa chọn thư mục',
  '❌ [ERROR] {error}': '❌ [LỖI] {error}',
  '🎬 [URL OK] Button clicked': '🎬 [URL OK] Đã nhấn nút',
  '📝 [URL OK] Input URL: {url}': '📝 [URL OK] URL nhập vào: {url}',
  '❌ [URL OK] URL input is empty': '❌ [URL OK] Chưa nhập URL',
  '🔍 [URL OK] Extracted video ID: {id}': '🔍 [URL OK] ID video: {id}',
  '❌ [URL OK] Invalid YouTube URL format': '❌ [URL OK] URL YouTube không hợp lệ',
  '🎥 [URL OK] Loading video in webview: {url}': '🎥 [URL OK] Đang tải video: {url}',
  '✅ [URL OK] Video player loaded': '✅ [URL OK] Đã tải trình phát video',
  '⬇️ [DOWNLOAD] Button clicked': '⬇️ [TẢI] Đã nhấn nút',
  '❌ [DOWNLOAD] No video URL loaded - click OK button first': '❌ [TẢI] Chưa tải URL video - hãy nhấn OK trước',
  '❌ [DOWNLOAD] No output folder selected - use Browse button': '❌ [TẢI] Chưa chọn thư mục xuất - hãy dùng nút Chọn',
  '❌ [DOWNLOAD] Start time must be before end time': '❌ [TẢI] Thời điểm bắt đầu phải trước thời điểm kết thúc',
  '🚀 [DOWNLOAD] Starting trim: {start} → {end}': '🚀 [TẢI] Bắt đầu cắt: {start} → {end}',
  '🔐 [COOKIE] Loaded cookies from current session': '🔐 [COOKIE] Đã tải cookie từ phiên hiện tại',
  '⚠️ [COOKIE] No cookies were returned from the webview session': '⚠️ [COOKIE] Phiên webview không trả về cookie nào',
  '⚠️ [COOKIE] Could not retrieve cookies from the webview': '⚠️ [COOKIE] Không thể lấy cookie từ webview',
  '✅ [DOWNLOAD] Success! Video saved: {path}': '✅ [TẢI] Thành công! Đã lưu video: {path}',
  '❌ [DOWNLOAD] Error: {error}': '❌ [TẢI] Lỗi: {error}',
  '✅ YouTube Trimmer initialized and ready!': '✅ YouTube Trimmer đã sẵn sàng!',

  // CapCut tools
  'CapCut Master Folder:': 'Thư mục gốc CapCut:',
  'Refresh': 'Làm mới',
  'Search Projects:': 'Tìm dự án:',
  'Type to filter projects...': 'Nhập để lọc dự án...',
  'Select Projects to Process:': 'Chọn dự án cần xử lý:',
  'Force CapCut cache refresh (rename folder & update metadata)': 'Buộc làm mới bộ nhớ đệm CapCut (đổi tên thư mục & cập nhật metadata)',
  'Process Selected Projects': 'Xử lý các dự án đã chọn',
  'Status:': 'Trạng thái:',
  'CapCut Auto Render (Deprecated)': 'CapCut Auto Render (Ngừng hỗ trợ)',
  'Projects Folder:': 'Thư mục dự án:',
  'Select Projects to Render:': 'Chọn dự án cần render:',
  'Step Delays (seconds):': 'Thời gian chờ mỗi bước (giây):',
  'Click CapCut & search:': 'Nhấn CapCut & tìm kiếm:',
  'Search for project:': 'Tìm kiếm dự án:',
  'Click project:': 'Nhấn vào dự án:',
  'Cancel link media:': 'Hủy liên kết media:',
  'Click export:': 'Nhấn xuất:',
  'Wait for share & cancel:': 'Chờ chia sẻ & hủy:',
  'Menu & home:': 'Menu & trang chủ:',
  'Cancel search:': 'Hủy tìm kiếm:',
  'Start Rendering Process': 'Bắt đầu render',
  'Auto Add Effect': 'Tự động thêm hiệu ứng',
  'Auto Add Title': 'Tự động thêm tiêu đề',
  'Log Markers Time': 'Ghi thời gian các mốc',
  'Input Text:': 'Văn bản đầu vào:',
  'Paste your text here...': 'Dán văn bản vào đây...',
  'Skip Intro': 'Bỏ qua phần mở đầu',
  'Extracted Text:': 'Văn bản đã trích xuất:',
  '(No lines match the criteria)': '(Không có dòng nào khớp điều kiện)',
  '✓ CapCut folder selected: {path}': '✓ Đã chọn thư mục CapCut: {path}',
  '✓ Found {n} project(s)': '✓ Tìm thấy {n} dự án',
  '⚠️ No CapCut projects found in this folder': '⚠️ Không tìm thấy dự án CapCut nào trong thư mục này',
  '❌ Error scanning projects: {error}': '❌ Lỗi khi quét dự án: {error}',
  '🚀 Processing {n} project(s)...': '🚀 Đang xử lý {n} dự án...',
  '✅ Successfully processed {n} project(s)': '✅ Đã xử lý thành công {n} dự án',
  '❌ Processing failed: {error}': '❌ Xử lý thất bại: {error}',
  '📝 Skip Intro enabled: {value}': '📝 Bỏ qua phần mở đầu: {value}',
  '📂 Folder selected: {path}': '📂 Đã chọn thư mục: {path}',
  '✅ Found {n} projects': '✅ Tìm thấy {n} dự án',
  '❌ Please select at least one project': '❌ Vui lòng chọn ít nhất một dự án',
  '🚀 Starting render for {n} projects...': '🚀 Bắt đầu render {n} dự án...',
  '✅ Rendering completed successfully!': '✅ Render hoàn tất!',

  // Settings
  'Settings': 'Cài đặt ứng dụng',
  'Features': 'Tính năng',
  'Credit': 'Thông tin',
  'YouTube ad blocking': 'Chặn quảng cáo YouTube',
  'Checking uBlock Origin…': 'Đang kiểm tra uBlock Origin…',
  'Install uBlock Origin': 'Cài đặt uBlock Origin',
  'Installed': 'Đã cài đặt',
  'uBlock settings': 'Cài đặt uBlock',
  'Reset uBlock storage': 'Đặt lại bộ nhớ uBlock',
  'Installs the official uBlock Origin extension from GitHub. Use Reset if the filtering engine hangs: it restarts the app and rebuilds uBlock\'s cache. Your whitelist and custom filters are kept.':
    'Cài tiện ích uBlock Origin chính thức từ GitHub. Dùng Đặt lại nếu bộ lọc bị treo: ứng dụng sẽ khởi động lại và dựng lại bộ nhớ đệm của uBlock. Danh sách trắng và bộ lọc tùy chỉnh của bạn được giữ nguyên.',
  'Working on uBlock Origin…': 'Đang xử lý uBlock Origin…',
  'Installing uBlock Origin…': 'Đang cài đặt uBlock Origin…',
  'Restarting to reset uBlock storage…': 'Đang khởi động lại để đặt lại bộ nhớ uBlock…',
  'uBlock Origin {version} is starting (loading filter lists)…': 'uBlock Origin {version} đang khởi động (đang tải danh sách bộ lọc)…',
  'uBlock Origin unavailable: {error}': 'uBlock Origin không khả dụng: {error}',
  'uBlock Origin {version} loaded. Use its controls to manage blocking for YouTube.': 'Đã tải uBlock Origin {version}. Dùng bảng điều khiển của nó để quản lý việc chặn trên YouTube.',
  'uBlock Origin is not installed.': 'Chưa cài đặt uBlock Origin.',
  'Reset restarts the app and rebuilds uBlock\'s cache (your whitelist and custom filters are kept). Unsaved collected rows will be lost. Continue?':
    'Đặt lại sẽ khởi động lại ứng dụng và dựng lại bộ nhớ đệm của uBlock (danh sách trắng và bộ lọc tùy chỉnh được giữ nguyên). Các hàng đã thu thập chưa lưu sẽ bị mất. Tiếp tục?',
  'YouTube Filter & API Key': 'Bộ lọc YouTube & khóa API',
  'AIzaSy... (YouTube Data API v3 Key)': 'AIzaSy... (Khóa YouTube Data API v3)',
  'Show': 'Hiện',
  'Hide': 'Ẩn',
  'Test Key': 'Kiểm tra khóa',
  'Enter your Google Cloud YouTube Data API v3 key to enable subscriber, upload date, and resolution filtering.':
    'Nhập khóa YouTube Data API v3 từ Google Cloud để bật lọc theo số người đăng ký, ngày tải lên và độ phân giải.',
  'Clear Cache': 'Xóa bộ nhớ đệm',
  '⚠️ Please enter an API key to test.': '⚠️ Vui lòng nhập khóa API để kiểm tra.',
  '⏳ Testing API key with YouTube Data API v3...': '⏳ Đang kiểm tra khóa API với YouTube Data API v3...',
  '✅ API key is valid and working! (used 1 quota unit)': '✅ Khóa API hợp lệ và hoạt động! (đã dùng 1 đơn vị hạn mức)',
  'Invalid key or quota exceeded.': 'Khóa không hợp lệ hoặc đã vượt hạn mức.',
  '❌ Test error: {error}': '❌ Lỗi kiểm tra: {error}',
  '🧹 Cleared filter cache ({n} entries)': '🧹 Đã xóa bộ nhớ đệm bộ lọc ({n} mục)',
  'Today: {n} / 10,000 units': 'Hôm nay: {n} / 10.000 đơn vị',
  'Auto-save Interval (minutes):': 'Chu kỳ tự động lưu (phút):',
  'How often to auto-save your data': 'Tần suất tự động lưu dữ liệu',
  'Offset Marking Method': 'Đánh dấu lùi thời gian',
  'When enabled, takes timestamp 5 seconds before pressing the marking key': 'Khi bật, mốc được lấy sớm hơn 5 giây so với lúc nhấn phím đánh dấu',
  'Disabled:': 'Tắt:',
  'Takes exact timestamp when you press the marking key': 'Lấy đúng thời điểm bạn nhấn phím đánh dấu',
  'Enabled:': 'Bật:',
  'Takes timestamp 5 seconds before you press the key (e.g., press at 8:40, marker set to 8:35)':
    'Lấy mốc sớm hơn 5 giây so với lúc bạn nhấn phím (vd. nhấn lúc 8:40, mốc là 8:35)',
  'Made with': 'Được làm với',
  'by TranDucThang': 'bởi TranDucThang',
  'Follow on Facebook': 'Theo dõi trên Facebook',
  'Save Settings': 'Lưu cài đặt',
  'Cancel': 'Hủy',
  '❌ Please enter a valid autosave interval between 1 and 60 minutes': '❌ Vui lòng nhập chu kỳ tự động lưu hợp lệ từ 1 đến 60 phút',
  '⚙️ Settings saved! Autosave: {m}m | Offset marking: {offset}': '⚙️ Đã lưu cài đặt! Tự động lưu: {m} phút | Đánh dấu lùi: {offset}',
  'ON': 'BẬT',
  'OFF': 'TẮT',
  // App updates
  'App updates': 'Cập nhật ứng dụng',
  'Check for updates': 'Kiểm tra cập nhật',
  'Restart to update': 'Khởi động lại để cập nhật',
  'Later': 'Để sau',
  'New versions download in the background. Your collected rows are saved before restarting.':
    'Phiên bản mới được tải về trong nền. Các hàng đã thu thập sẽ được lưu trước khi khởi động lại.',
  'Version {current}. Updates only work in the installed app.': 'Phiên bản {current}. Chỉ cập nhật được khi dùng bản đã cài đặt.',
  'Version {current}.': 'Phiên bản {current}.',
  'Version {current}. Checking for updates…': 'Phiên bản {current}. Đang kiểm tra cập nhật…',
  'Version {current}. Downloading the new version…': 'Phiên bản {current}. Đang tải phiên bản mới…',
  'Version {current} is the latest version.': 'Phiên bản {current} là bản mới nhất.',
  'Version {version} is ready. Restart to update.': 'Phiên bản {version} đã sẵn sàng. Khởi động lại để cập nhật.',
  'Version {current}. Update check failed: {error}': 'Phiên bản {current}. Kiểm tra cập nhật thất bại: {error}',
  'Version {version} is ready.': 'Phiên bản {version} đã sẵn sàng.',
  'Your collected rows could not be saved. Restart anyway?': 'Không lưu được các hàng đã thu thập. Vẫn khởi động lại?',
  'A download or CapCut job is still running. Restarting now stops it. Restart anyway?':
    'Một tác vụ tải xuống hoặc CapCut vẫn đang chạy. Khởi động lại bây giờ sẽ dừng nó. Vẫn khởi động lại?',
};

// Vietnamese → English, so text already on screen can be switched back.
const I18N_EN_OF = Object.fromEntries(Object.entries(I18N_VI).map(([en, vi]) => [vi, en]));
let appLanguage = globalThis.localStorage?.getItem('appLanguage') === 'vi' ? 'vi' : 'en';

function t(text, vars = {}) {
  const s = (appLanguage === 'vi' && I18N_VI[text]) || text;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

function translateText(value) {
  const key = value.trim().replace(/\s+/g, ' ');
  if (!key) return value;
  const next = t(I18N_EN_OF[key] || key);
  return next === key ? value : value.replace(value.trim(), () => next);
}

function translatePage(root = document.body) {
  const skip = '.tab-navigation, script, style, textarea, .log-output, .projects-list';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === 1 && n.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 3) {
      const next = translateText(n.nodeValue);
      if (next !== n.nodeValue) n.nodeValue = next;
      continue;
    }
    for (const attr of ['title', 'placeholder', 'aria-label']) {
      if (n.hasAttribute(attr)) n.setAttribute(attr, translateText(n.getAttribute(attr)));
    }
  }
  document.documentElement.lang = appLanguage;
}

function setAppLanguage(lang) {
  appLanguage = lang === 'vi' ? 'vi' : 'en';
  localStorage.setItem('appLanguage', appLanguage);
  translatePage();
}

// Runs after every page script has built its initial UI.
globalThis.document?.addEventListener('DOMContentLoaded', () => translatePage());

if (typeof module !== 'undefined' && module.exports) module.exports = { I18N_VI, t, translateText };
