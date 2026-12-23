# School Battle

Game đối kháng 3D trong lớp học. Đây là mã nguồn của **Battle of Student · Fusion**; tên và logo trong game giữ nguyên như bản Fusion đã bàn giao. Bản cập nhật combat dùng giao diện tiếng Anh; xem [Combat Blueprint](docs/BLUEPRINT.md) để biết hệ thống mới và giới hạn của bản web.

## Chạy trên máy

Cần **Node.js 22.12+ hoặc 24 LTS**, npm và trình duyệt hỗ trợ **WebGL 2** (Chrome hoặc Edge). Game không cần máy chủ gameplay, tài khoản hay cơ sở dữ liệu.

```bash
npm ci
npm run dev
```

Mở URL localhost mà Vite in ra. Để kiểm tra bản production trên máy:

```bash
npm run build
npm run preview
```

Lệnh build tạo `dist/index.html` tự chứa. Bản build và ảnh capture không được commit; `index.html` ở gốc là điểm vào mã nguồn của Vite.

## Chơi

Sáu đấu sĩ, bốn chế độ: **Thời khoá biểu** (6 ngày), **Đấu với máy**, **Hai người một máy** và **Tự học**. Khi thầy dừng viết bảng và quan sát lớp, ngồi kịp để tránh bị phạt.

| Hành động | Người chơi 1 | Người chơi 2 (cùng máy) |
| --- | --- | --- |
| Di chuyển | WASD | Phím mũi tên |
| Đánh thường | J | Num 1 hoặc Enter |
| Overdrive / Đòn ném | K / L | Num 2 / Num 3 |
| Tilt | H | Num 7 |
| Nhảy | Space | Num 0 |
| Tuyệt kỹ | I | Num 5 |
| Đỡ | U | Num 4 hoặc / |
| Lướt | O hoặc Shift trái | Num 6 hoặc Shift phải |
| Ngồi | C | Num Decimal |

**Esc / P** tạm dừng; **Enter** bỏ qua đoạn phim tuyệt kỹ. Hai người cùng máy cũng có thể dùng bàn phím và tay cầm.

## Phần Fusion

Nền gameplay, luật lớp học, sáu đấu sĩ và bốn chế độ đến từ bản Subject3D. Cảnh khai triển lớp học từ bản Academic (3) được dựng lại trong engine của Subject3D cho **Shino: Điểm P phải dừng lại**. Bản cập nhật combat tiếp tục dùng chung engine đó và bổ sung bộ luật đối kháng mới. Không có dự án UE5 hay Blender trong repo này.

Để xem cảnh mới: **Tự học → Shino → chọn đối thủ → I khi ở trong tầm**. Tuyệt kỹ chỉ chạy khi cú mở chạm đúng luật. Vách lớp mở ra thành hình khai triển rồi gập lại để trở về trận. Bản cập nhật vẫn dùng bốn GLB gốc, bổ sung sáu phông tuyệt kỹ, hoạt ảnh và dàn dựng mới trong engine web.

- `src/game/`: trận đấu, lớp học 3D, camera, hiệu ứng và âm thanh.
- `src/game/proofNet.ts`: lớp học khai triển của Shino.
- `src/ui/`: sảnh, chọn nhân vật, HUD, hướng dẫn và phòng kỹ thuật.
- `src/assets/`: tài nguyên runtime. Xem [thông tin nguồn](ASSET-NOTICES.md).
