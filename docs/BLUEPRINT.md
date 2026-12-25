# SCHOOL BATTLE — Đại Chiến Môn Học

_Concept · Combat · Animation · Art/Tech Blueprint · bản dựng web (vertical slice) và lộ trình UE5 + Blender_

## 0. Đọc trước: cái gì đã làm, cái gì chưa

Bản đang chạy là nâng cấp trực tiếp trên codebase school-battle, nay chạy trong Next.js + Three.js. 130 clip chuyển động và 24 mesh hiệu ứng được dựng bằng Blender 5 (thư mục blender/, chạy lại được bằng script). Chưa có project UE5: repo chỉ kèm FBX animation và một script nhập, cả hai chưa được mở thử trong Unreal Editor.

| Hạng mục | Trạng thái trong bản web |
|---|---|
| State machine, input buffer, 3 nhánh combo, air combo, grab, tilt, ninjutsu, ultimate, awakening | Đã làm cho cả 6 tướng |
| Chakra Dash / Jutsu / Ultimate / Shuriken / Jump cancel, Substitution, Counter, Rebound, Uniform Break, nguyên tố, phá map | Đã làm |
| 5 thủ pháp điện ảnh CC2 và Secret Technique Finish Screen | Đã làm, đã soi bằng ảnh chụp từng khung |
| UI và nội dung 100% tiếng Anh | Đã làm (riêng tài liệu này viết tiếng Việt cho đội phát triển) |
| Leader Change / Support (brief ghi tuỳ chọn) | Chưa làm |
| Animation và mesh VFX từ Blender, bản sắc riêng từng tướng | Đã làm, xem docs/SIGNATURE.md |
| Netcode rollback, Steam, project UE5 | Chưa làm |
| Cân bằng và cảm giác tay; hiệu năng trên GPU thật | Chưa kiểm chứng: mới chạy tự động bằng trình duyệt headless dựng hình bằng phần mềm |


## 1. Hiện trạng school-battle gốc

| Lớp | Điểm mạnh cần giữ | Lỗ hổng so với chuẩn Storm 4 |
|---|---|---|
| Dựng hình | Cel 2 tông, mặt dùng normal proxy hình elip, inverted hull, bóng tóc qua stencil, hatching, hoạt ảnh 12 fps + tóc/váy lò xo | Chưa có smear, tàn ảnh, rig ánh sáng theo cú cắt |
| Combat | Hitstop, impact frame, đỡ chuẩn, vỡ thủ, điểm danh hộ (substitution), dash bất tử | 1 chuỗi đánh, không nhánh Up/Down, không Overdrive, không grab/counter/rebound/awakening/armor break/công cụ ném |
| Điện ảnh | 6 đoạn tuyệt kỹ giàu gag (compa 6 m, dép kaiju, bóng ném từ tầng khí quyển) | Không đổi domain, không ép phối cảnh, không finish screen |
| Linh hồn | Luật thầy quay lại phải ngồi, pop quiz, đập tường sang lớp bên, thẻ "nhớ sai" | Giữ nguyên toàn bộ: đây là thứ Storm không có |
| Tài nguyên | 4 model GLB (Rin và Rei là bản nhuộm lại), âm thanh tổng hợp WebAudio | Cần 6 model riêng; model và bầu trời chưa rõ giấy phép phân phối (ASSET-NOTICES.md): phải giải quyết trước khi phát hành |


## 2. Lộ trình từng lớp lên UE5 + Blender

| Lớp | Công việc | Điều kiện qua cổng |
|---|---|---|
| L0 · Previz (bản này) | Chốt frame data, cancel table, shot list, rig ánh sáng bằng cách chơi thật | Người chơi thử xác nhận nhịp Golden Zone và 6 Ultimate |
| L1 · Model (Blender) | 6 model riêng. Custom split normals: Data Transfer từ proxy rồi chỉnh tay mặt. Vertex color R = lệch ngưỡng bóng, G = độ dày viền, B = mask rim (cách của GG Xrd). Thêm bone scale cho ép phối cảnh | Xoay đèn 360° không loang bóng trên mặt |
| L2 · Shader (UE5) | Toon unlit, mỗi nhân vật một light vector qua Custom Primitive Data; inverted hull bằng mesh thứ hai; Custom Stencil cho mask nhân vật để ghép phông Domain trong post. Tắt Lumen/PBR cho nhân vật | Ảnh đen trắng vẫn đọc như một khung anime |
| L3 · Animation | Keyframe 12/24 fps trong Blender, không nội suy ở đòn đánh; smear bằng scale bone và shape key; AnimNotifyState đánh dấu hitbox và cửa sổ cancel | Từng đòn có anticipation, contact, follow-through |
| L4 · Combat | Component C++ mô phỏng 60 Hz cố định, mỗi đòn là một Data Asset (startup, total, hitstun, hitstop, tag cancel); Enhanced Input + buffer 13 khung; thiết kế deterministic sẵn cho rollback | Replay lại input cho kết quả trùng khớp |
| L5 · Sequencer | Mỗi Ultimate một Level Sequence; CineCamera theo cú cắt, track focal length (35°→96°), track scale bone, track tham số vật liệu làm đèn giả, time dilation + sound mix cho nén–im–nổ | Đối chiếu từng khung với shot list bên dưới |
| L6 · VFX / Audio | Niagara flipbook khói khối, tia mực; MetaSounds với foley thu từ đồ dùng học đường | Nghe mù vẫn phân biệt được 6 tướng |
| L7 · Steam | Steam Input, rollback (GGPO), training mode đầy đủ, giấy phép tài nguyên | Trận online ổn định ở độ trễ mục tiêu |


## 3. Kiến trúc chiến đấu


### State machine

```
IDLE ─┬─ ATK (5 đòn) ─── CHASE ─── AIR (4 đòn)
      ├─ JUMP ─ NINJA DASH          GRAB ─ THROW → (nạn nhân: THROWN)
      ├─ STEP (Ninja Move)          CHAKRA DASH ─ reset chuỗi
      ├─ CHARGE ─ AWAKEN            WINDUP ─ NINJUTSU A / B
      ├─ GUARD ─ COUNTER            ULT STARTER ─ CHUỖI ĐIỆN ẢNH
      └─ SIT (luật của thầy)
Bị đánh: HURT → LAUNCH → (REBOUND) → DOWN → UP · WALL → sang lớp bên
```


### Nhịp 3 đoạn (một nút J, rẽ nhánh theo W/S)

| Nhịp | Đòn | Startup | Hitstun | Hitstop | Vai trò |
|---|---|---|---|---|---|
| Mở | 1–2 | 4–7f | 24f | 3–4f | Nhanh, nhử đối thủ tiêu substitution |
| Golden Zone | 3–4 (chọn Neutral / Up / Down tại đòn 3) | 5–7f | 34f | 4f | Cửa sổ cancel chính |
| Kết | 5 | 5–25f | 36f | 5f | N: đẩy vào tường · Up: hất tung để chase · Down: đập sàn, không rebound |

Sát thương giảm dần 5,5% mỗi hit, sàn 36%. Hitstop giữ trong khoảng 50–83 ms (KO cộng thêm 3 khung). Impact frame đen/trắng mỗi nhịp 2,5 khung.


### Cổng cancel

| Cancel | Input | Khi nào | Chi phí |
|---|---|---|---|
| Jutsu | K → J (giữ J = bản B) | Đòn 2–4 trúng; nạn nhân bị khoá thêm 0,85 s | 25 OD |
| Ultimate | K K → J (hoặc I) | Đòn 2–4 trúng; khoá 0,95 s nên starter dính | 70 OD |
| Chakra Dash | K → Space (giữ = sạc) | Đòn 1–4 trúng hoặc bị đỡ; về đầu chuỗi | 12 OD (+8 sạc) |
| Shuriken | L | Đòn 2–4 trúng; giữ khựng để nối chuỗi mới | 0 (bản OD: K → L, 10) |
| Jump / Ninja Move / Tilt | Space / O / H | Khi chạm (tilt: đòn 2–4) | 0 |


### Phòng thủ và đấu trí

- Proxy Attendance (substitution): 4 lượt, hồi khoảng 10 s/lượt; bấm U khi đang ăn đòn, tấm bìa các-tông thế chỗ, bạn ra sau lưng địch. Không thoát được grab.
- Perfect guard: bấm đỡ trong 140 ms trước va chạm, người đánh khựng. Guard crush: thanh đỡ về 0 thì choáng 1,35 s.
- Counterattack: U + Space đúng lúc đòn chạm (cửa sổ 240 ms, 10 OD), phản đòn hất tung. Counter Hit: đánh trúng lúc địch đang ra đòn hoặc dash: +25% sát thương, slow-mo ngắn.
- Rebound: bấm Space khi đang bay để lộn hạ cánh, có bất tử ngắn; rơi mạnh không rebound thì văng "tiền ăn trưa" (+10 OD cho ai nhặt).
- Grab: U + J, xuyên đỡ, thua đòn đánh đang ra.


### Ba trụ cột dùng song song

Một thanh Overdrive 0–100 (giữ K để sạc) nuôi cả Ninjutsu và Ultimate; Awakening độc lập, mở khi máu ≤ 38% (giữ K 0,8 s), 18 s, +18% sát thương, mỗi hiệp một lần. Uniform Break: độ bền đồng phục về 0 thì quần áo ám muội than và xước (không bao giờ rách hở), sát thương gây ra và nhận vào cùng ×1,2.


### Nguyên tố và phá map

- Lửa: cháy rút máu (không kết liễu), dập nhanh bằng di chuyển; vũng lửa trên sàn.
- Trơn: vệt mực/bọt, chạy hay dash qua là ngã. Điện: khựng thêm 0,3 s.
- Phá map: vết nứt sàn tích lại cả hiệp; đập tường cửa sổ thì vỡ kính, bảng đen nứt; lần đập thứ hai đục thủng sang lớp bên với bầu trời khác.


### Input buffer

Nhấn được giữ 220 ms (13 khung) và không trôi trong hitstop; chuỗi chakra K/KK nhớ 600 ms; hướng W/S đọc tại thời điểm xếp đòn kế.


## 4. Sáu tướng: fantasy, bộ chiêu, kịch bản Ultimate


### Khung đạo diễn chung (10–13 s) — đủ 5 thủ pháp CC2

| Mốc | Cú máy | Thủ pháp |
|---|---|---|
| 0–0,4 s | Cận mắt, loé sáng, tia tốc độ màu tướng | Rig ánh sáng riêng từng cú |
| 0,4–1,2 s | Vũ khí/nắm đấm dí sát ống kính, tay phóng 2,9×, FOV 35°→96° | Ép phối cảnh + méo FOV |
| 1,2–1,9 s | Vết xé mực mở Domain, title card | Domain Shift |
| 1,9–2,45 s | Nạn nhân giật mình dưới đèn hắt từ dưới | Per-shot lighting |
| Đoạn môn học | Riêng từng tướng (bên dưới); mỗi cú cắt đổi key/rim/shade |  |
| Trước đòn chốt (1,6 s) | Tắt tiếng + slow-mo cận mắt → 5 cú cắt trong dưới 1 s: lao vào (FOV 108°), mặt nạn nhân, bóng đối nền, máy bị hút theo lực, impact 3 khung | Nén – Im – Nổ + momentum camera |
| Nếu KO (3,8 s) | Khung cuối thành tranh manga screentone, khung mực, câu thoại, dấu K.O. | Secret Technique Finish |


### SHINO · Toán hình — "thước 30 cm dài 1,5 m"

Tư thế kiếm thủ, đâm thẳng chính xác; mọi thứ cô làm đều là hình vẽ phấn.

- Neutral “Proof by Contradiction” · Up “Ascending Theorem” · Down “Perpendicular Drop” · Air 4 đòn
- Grab Protractor Lock (khoá 90°) · Tilt Vector Shift (dịch theo mũi tên phấn, chém sau lưng)
- Jutsu Point P (địch trong hình vuông ABCD phải chạy theo cạnh) / giữ: Tilt 30° (nghiêng cả lớp)
- Awakening THEOREM MODE: thước dài hơn 25%, mỗi hit để lại hình phấn · Ném: thước đo góc

Ultimate “Point P Must Stop”: vũ trụ bảng đen → compa 6 m cắm xuống lớp → lớp học TRẢI RA thành hình khai triển nhìn từ trên → đuổi sát sàn theo điểm P → "Therefore, point P must stop." (mất màu, im) → nén–nổ → KRAKOOOM trong domain → Q.E.D.


### FUMI · Ngữ văn — "phân tích cả khi không ai hỏi"

Vác cọ đại tự, đòn quét rộng, tầm dài, mực ướt làm sàn trơn.

- Neutral “Run-on Sentence” · Up “Rising Action” · Down “Footnote Drop” · Air 4 đòn
- Grab Book Report · Tilt Ink Footnote (giọt mực thành bẫy trơn)
- Jutsu Slow Reading (ngủ gật, đập bong bóng mũi nổ sát thương) / giữ: Ink Stroke
- Awakening AUTHOR'S POSSESSION: cọ dài hơn 25%, đòn kết đổ mực · Ném: máy bay giấy

Ultimate “Fifth Period, After Lunch”: trời thuỷ mặc, câu chữ chảy khỏi sách → máy quay là MÍ MẮT nạn nhân sụp dần → bong bóng mũi phình kín khung, im bặt "……" → bút đỏ ra câu hỏi → nén–nổ → POP! → dính tường lớp thật → phiếu điểm 0.


### SHIBU · Thể dục — "môn duy nhất được 10"

Quyền cước nhanh nhất, chuỗi dày nhất, tầm ngắn nhất.

- Neutral “100-Metre Sprint” · Up “High Jump” · Down “Hurdle Stomp” · Air 4 đòn
- Grab German Suplex · Tilt Slide Tackle (luồn dưới đồ ném)
- Jutsu Whistle (bắt nhảy dang tay chân giữa trận) / giữ: Spike (bóng nảy tường, trúng thầy là toi)
- Awakening SPORTS DAY MODE: +35% tốc chạy, đòn gây cháy · Ném: bóng

Ultimate “Orbital Dodgeball”: sân trường hoàng hôn → còi, đục thủng trần → đứng trên mây vung tay → thiên thạch bóng ném xuống mái trường, cả toà nhà lún → nén–nổ → bóng in vào mặt → "Receiving technique: with the face."


### RIN · Hoá học — "chưa bao giờ đọc nhãn"

Lối đánh lươn: mọi đòn có thể phản ứng ngẫu nhiên.

- Neutral “Chain Reaction” · Up “Exothermic Rise” · Down “Precipitate” · Air 4 đòn
- Grab Mandatory Tasting · Tilt Bunsen Burner (nón lửa, để vũng cháy)
- Jutsu Just Pour It (nổ / sùi bọt / cười / teo nhỏ / đảo nút) / giữ: Taste Test
- Awakening UNLABELLED OVERDOSE: mỗi hit kèm lửa, điện hoặc bọt · Ném: ống nghiệm (bản OD: điện)

Ultimate “Lab Safety Not Included”: hư không phản ứng xanh-hồng → rót liên tay, "Step 2: skip step 1" → bình lăn đến chân địch, im → nén–nổ → nhìn từ sân: nổ cấp đô thị → cả hai cháy đen đội tóc xù → "It reacted."


### REI · Kỷ luật — "điều 14: bạn thua"

Búa con dấu, chậm và nặng nhất, phá đỡ cực mạnh.

- Neutral “Three Strikes” · Up “Formal Appeal” · Down “Expulsion” · Air 4 đòn
- Grab Detention Slip (cấm đỡ 3 s) · Tilt Red Pen Lunge (xé thanh đỡ)
- Jutsu Banned! (con dấu trần nhà, cấm một nút) / giữ: Citation (nhảy cóc kiểu cương thi)
- Awakening EMERGENCY COUNCIL POWERS: đòn nhẹ không làm khựng, búa dài hơn · Ném: con dấu

Ultimate “Calling Your Parents”: công đường đỏ đen → rút điện thoại → MẸ to bằng toà nhà ló qua cửa sổ, mắt loé: "Wait until we get home." → dép tổ ong kaiju nhìn từ dưới lên → nén–nổ → CHÁT → Rei cúi chào cảm ơn cô.


### SENSEI · Giáo viên — "trùm cuối của tuổi thơ"

Lướt thay vì chạy, đâm thước chỉ bảng tầm xa nhất; có thầy trên sàn thì không ai viết bảng.

- Neutral “Lecture” · Up “Raise Your Hand” · Down “Sit Down” · Air 4 đòn
- Grab Ear Pull · Tilt Pointer Parry-Poke (đỡ-đâm)
- Jutsu Chalk Shot / giữ: Pop Quiz (đóng băng thời gian hỏi bài)
- Awakening OVERTIME: đòn kết kèm phấn bắn thêm · Ném: phấn

Ultimate “Who Comes To The Board?”: phòng thi vô tận dưới trăng → đẩy kính loé → bút đỏ rà sổ điểm, dừng đúng tên → 100 viên phấn khoá mục tiêu (kiểu Itano circus) → nén–nổ → xả loạt → dính bảng → "Zero. Sit down."


## 5. Animation và Art direction

- Limited animation: đòn đánh lấy mẫu 24–30 hình/giây, ease inExpo vào contact, giữ follow-through; không nội suy mượt kiểu 3D.
- Smear: kéo dài bone cẳng tay/cẳng chân và bàn tay đúng một hình vẽ ở khung contact; tàn ảnh dither khi step, dash, awakening.
- Trong điện ảnh, ánh sáng sân đấu bị bỏ: mỗi cú cắt khoá key, rim, màu bóng riêng trong không gian camera (nguyên lý GG Xrd).
- Chữ tượng thanh 3D tiếng Anh (SHING!, KRAKOOOM!), khói khối, tia mực; lửa vẽ mảng phẳng 2–3 tông.
- HUD mảnh viền mực, không neon: máu là cây thước tính cm, substitution là tấm bìa, Uniform là biểu tượng áo.
- Hyper-foley: thước vút, con dấu đóng, chuông trường, cộng sub-bass; mọi âm thanh ngắt 0,5 s ở nhịp "Im".


## 6. Tự nghiệm thu

| Bài kiểm tra | Kết quả | Ghi chú phản biện |
|---|---|---|
| 5 giây | Đạt khi soi ảnh tĩnh | Thước, compa, cọ mực, bóng ném, bình hoá, dép và mẹ, sổ điểm đọc ra ngay. Cần thử trên người chưa biết game |
| Chuẩn Storm 4 | Đạt một phần | Nét, cel, mặt, góc máy, finish screen đã ra chất anime. Chưa đạt: model lowpoly dùng chung, keyframe là pose lập trình chứ chưa animate tay, normal mặt là proxy chứ chưa chỉnh từng đỉnh |
| Chiều sâu combat | Đủ hệ thống | Độ mượt và cân bằng phải do người chơi thật đánh giá; AI 4 cấp đã dùng cancel, substitution, grab, awakening |
| Điện ảnh Ultimate | Đủ 5 yếu tố | Đã chụp kiểm cả 6 tướng. Nhịp dựng và âm thanh chưa nghe/xem được ở tốc độ thật |
| Kỹ thuật | Build một file HTML | Type-check sạch; fps trên GPU thật chưa đo. Máy yếu có tự hạ độ phân giải |


## 7. Tài liệu đã nghiên cứu

Đã đọc toàn bộ mã nguồn school-battle. Ảnh: xem trực tiếp 10 ảnh chụp chính thức của Storm 4 trên Steam. Video: không xem được trong môi trường này, phần choreography dựa trên ảnh và mô tả bằng văn bản.

- Storm 4 trên Steam (ảnh chụp: cận cảnh ép phối cảnh, nền tia tốc độ, lửa mảng phẳng, mực loang, bộ đếm HIT) — https://store.steampowered.com/app/349040
- Manual PC Storm 4 (chakra dash, counter, rebound, throw, awakening, armour break) — https://idoc.pub/documents/naruto-shippuden-ultimate-ninja-storm-4-pc-manual-vnd5egwz55lx
- Steam Community, Online Guide (lệnh, combo cao/thấp, chakra dash cancel, substitution) — https://steamcommunity.com/app/349040/discussions/0/2268069450226419404/
- Steam Community, Base Game Guide (armor break, leader change) — https://steamcommunity.com/sharedfiles/filedetails/?id=616099238
- PlayStationTrophies, Trophy Guide ("Secret Technique Finish Chance!!") — https://www.playstationtrophies.org/forum/topic/268129-naruto-shippuden-ultimate-ninja-storm-4-~-trophy-guide-roadmap/
- NamuWiki Storm 4 (equipment destruction, nguyên tố, leader change) — https://en.namu.wiki/
- Famitsu phỏng vấn CC2, phần 2 (rách giáp: thủ giảm, công tăng) — https://www.shonengamez.com/2015/12/08/naruto-storm-4-famitsu-interview-part-2/
- Famitsu phần 1 (bộ lọc bleach bypass) — https://www.shonengamez.com/2015/11/30/famitsu-interview-details-why-cc2-switched-from-cross-gen-speaks-on-delays/
- Siliconera, tiến hoá đồ hoạ CC2 (after-image smear, xoay nền, Itano circus) — https://www.siliconera.com/evolution-of-cyberconnect-2s-anime-style-graphics/
- Gamasutra Q&A với H. Matsuyama (toon shader riêng) — https://www.gamedeveloper.com/game-platforms/q-a-cyberconnect2-s-matsuyama-on-i-naruto-i-tech-plans
- J. C. Motomura, GDC: Guilty Gear Xrd's Art Style (light vector riêng, normal chỉnh tay, inverted hull, bỏ nội suy, scale bone) — https://www.ggxrd.com/Motomura_Junya_GuiltyGearXrd.pdf
- Guilty Gear Strive: trang chính thức và Dustloop (counter hit slow-mo, wall break) — https://www.dustloop.com/w/GGST/Mechanics
- Chưa nghiên cứu riêng Granblue Fantasy Versus.
