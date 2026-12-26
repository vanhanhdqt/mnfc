import React from 'react';
import { CheckCircle2, Info, ShieldCheck } from 'lucide-react';

export const GuideLegalView: React.FC = () => {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-2 max-w-3xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Minh bạch kỹ thuật, định dạng &amp; bản quyền
          </h1>
          <p className="text-sm text-slate-600">
            Suno Downloader Studio V1 vận hành hoàn toàn trên trình duyệt với triết lý minh bạch nguồn dữ liệu, không giả lập kết quả và tôn trọng chính sách bảo vệ của nền tảng gốc.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Info className="h-4 w-4 text-amber-700" />
              <span>Phân biệt rõ ràng các định dạng xuất</span>
            </div>
            <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
              <li>
                <strong>MP3 / Âm thanh nguồn:</strong> Tệp âm thanh nguyên bản lấy được từ nguồn công khai cho phép CORS hoặc từ tệp người dùng nạp vào.
              </li>
              <li>
                <strong>WAV (Chuyển đổi trên trình duyệt):</strong> Được giải mã qua Web Audio API và mã hóa thành PCM 16-bit RIFF/WAVE. Đây là bản chuyển đổi phục vụ dựng phim/chỉnh sửa âm thanh, <em>không phải bản WAV master gốc</em> từ nhà cung cấp.
              </li>
              <li>
                <strong>Âm thanh gốc &amp; Video MP4:</strong> Chỉ kích hoạt khi nguồn thực sự trả về tệp gốc hoặc luồng MP4 tương ứng.
              </li>
              <li>
                <strong>Ảnh bìa JPEG &amp; Lời bài hát TXT:</strong> Chuẩn hóa ảnh bìa sang JPEG và xuất văn bản UTF-8 đầy đủ dấu tiếng Việt.
              </li>
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span>Cam kết bảo mật &amp; quyền truy cập</span>
            </div>
            <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
              <li>
                Không yêu cầu, không lưu trữ mật khẩu, cookie hay token đăng nhập tài khoản Suno.
              </li>
              <li>
                Không sử dụng máy chủ proxy để vượt rào CORS hoặc né tránh cơ chế kiểm soát truy cập của Suno.
              </li>
              <li>
                Toàn bộ việc giải mã âm thanh, tạo WAV và đóng gói ZIP diễn ra trực tiếp trên thiết bị của bạn; không tải tệp riêng tư lên máy chủ trung gian.
              </li>
              <li>
                Người dùng chịu trách nhiệm đảm bảo mình có quyền sử dụng hợp pháp đối với bài hát và tuân thủ điều khoản dịch vụ của Suno.
              </li>
            </ul>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <CheckCircle2 className="h-4 w-4 text-slate-700" />
            <span>Tại sao trình duyệt có thể báo chặn CORS khi dán liên kết Suno?</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            Trình duyệt web áp dụng chính sách cùng nguồn (Same-Origin Policy / CORS) để bảo vệ người dùng. Khi trang web đích không gửi kèm tiêu đề{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-900">Access-Control-Allow-Origin</code>, trình duyệt sẽ từ chối cho ứng dụng đọc nội dung trang đó. Khi gặp trường hợp này, bạn hãy tải tệp chính thức trực tiếp từ trang bài hát trên Suno.com, sau đó dùng tab <strong>Xử lý tệp cục bộ</strong> để chuyển đổi sang WAV 16-bit và đóng gói ZIP hoàn chỉnh.
          </p>
        </div>
      </section>
    </div>
  );
};
