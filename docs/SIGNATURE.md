# Signature: nhìn bóng là biết môn

## Vì sao trước đây na ná nhau

1. Sáu tướng dùng chung clip (`atk1`, `thrustQ`, `sweep`, `hamSlamQ`, `run`, `cdash`).
2. Cú chém dùng chung vài hình lưỡi liềm, chỉ đổi màu.
3. Trúng đòn dùng chung một công thức: nổ sao, tia, khói.
4. Mọi ultimate đều bị kẹp giữa cùng một màn mở 2,45 giây và cùng một đoạn "nén, im, nổ" 1,62 giây.

Cả bốn tầng đã được thay.

## Luật của từng tướng

| Tướng | Chuyển động | Nhịp hình | Hiệu ứng |
|---|---|---|---|
| SHINO | Mũi tên, com-pa, dây dọi; trượt thẳng rồi dừng khựng | Đổi dáng bằng cú cắt, không nội suy | Nhát cắt thẳng; hit thứ n vẽ đa giác n+2 cạnh |
| FUMI | Jeté, xoay, ngất; lướt trên cán cọ | 24–30, tay trễ hơn thân | Vệt cọ xơ, vương miện mực, câu chữ văng ra |
| SHIBU | Capoeira, trồng chuối, lộn, đập bụng | 30, tay chân co giãn | Nắm đấm khổng lồ, vòng âm thanh, lửa |
| RIN | Say, trượt ngã, hắt hơi, lăn khúc gỗ | 15–24 kèm noise | Nhầy, sao nổ, hình bị nhiễu, công thức sai |
| REI | Đi nghiêm, khoanh tay trượt như quân xe | Giữ lâu, hitstop dài nhất | Con dấu, sàn trồi, ba vạch đỏ |
| SENSEI | Tay sau lưng, mặt quay đi, ngồi ghế tưởng tượng | 24–30, rất ít cử động | Bút đỏ gạch X, trừ điểm |

## Ultimate

| Tướng | Màn mở | Thân | Cao trào |
|---|---|---|---|
| SHINO | Bảng phấn: chấm, đường, hình, người Vitruvius | Com-pa, lớp học trải phẳng | Iai: chém trong một khung, im lặng, rồi khung hình vỡ |
| FUMI | Thuỷ mặc: câu văn hoá rồng nuốt nạn nhân | Mí mắt sụp, bong bóng ngủ | Dấu chấm hết rơi từ trời |
| SHIBU | Pop-art: mưa một trăm nắm đấm, thăng thiên | Bóng ném từ tầng mây | Bóng in vào mặt |
| RIN | Uống nhầm, tín hiệu hỏng | Bình tam giác, im lặng | Sáu lần thử đột biến, mây nấm đầu lâu |
| REI | Phiên toà ba màu, ba nhát búa | Gọi điện cho mẹ, kaiju | Dép tổ ong |
| SENSEI | Đồng hồ, bóng tối, máy đứng im | Dò sổ điểm danh | Dừng thời gian, 120 viên phấn |

Khung kết KO cũng khác nhau: bảng phấn, thuỷ mặc, pop-art, axit, toà án, manga chấm đỏ.

## Pipeline Blender

- `rig.py`: mỗi khớp là một Empty có F-curve thật (EXPO, BACK, ELASTIC, BOUNCE), xoay liên tục quá 360°, trễ từng chi, noise, co giãn tay chân.
- `choreo_a.py`, `choreo_b.py`: biên đạo 130 clip.
- `build_moves.py` ghi `src/assets/generated/moves.bin`; `build_vfx.py` ghi `src/assets/generated/vfx.glb` và `school_battle_vfx.blend`.
- `export_ue5.py` đưa clip lên khung xương `J_Bip_*`, ghi `anim_*.blend` và `ue5/Animations/SB_*.fbx`. Script này cần model đã bỏ nén meshopt. ZIP không chứa FBX đã xuất hay cảnh animation Blender; các clip runtime được bake lại từ script.

## Đưa sang UE5

1. Nhập model nhân vật để có Skeleton `J_Bip_*`.
2. Bật Python Editor Script Plugin, sửa `SKELETON` trong `ue5/import_school_battle.py` rồi chạy.
3. Kênh scale là smear: đừng bật kiểu nén làm mất scale.

FBX và script này chưa được mở trong Unreal Editor.
