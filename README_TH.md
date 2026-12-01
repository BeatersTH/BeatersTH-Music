# BeatersTH Music — ระบบสมาชิกและเชื่อมต่อ Router

## ระบบที่มีในต้นแบบ
- สมัครสมาชิกด้วย Username และ Password
- เข้าสู่ระบบด้วย Session Cookie แบบ HttpOnly
- หน้าเมนูหลังเข้าสู่ระบบ
- สร้างรหัสจับคู่แอดออน 6 หลัก ใช้ครั้งเดียว หมดอายุใน 5 นาที
- API สำหรับแอดออน: `POST /api/v1/pairing/claim` ส่ง `{ "code":"123456", "device_name":"BeatersTH Router" }`
- จัดการคลังเพลงเบื้องต้น

## ติดตั้ง Cloudflare Pages
1. อัปโหลดโฟลเดอร์นี้ขึ้น GitHub
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git
3. เลือก repository นี้, Framework preset = None, Build command เว้นว่าง, Build output directory = `public`
4. สร้าง D1 database ชื่อ `beatersth-music`
5. ตั้งค่า Binding ใน Pages project: Variable name `DB`, เลือก D1 database ที่สร้าง
6. รัน SQL ใน `migrations/0001_init.sql` ผ่าน D1 Console
7. Deploy ใหม่

## สำคัญก่อนใช้งานจริง
- นี่คือโครงระบบเริ่มต้น ยังไม่ใช่ระบบ production ที่ผ่านการตรวจสอบความปลอดภัยเต็มรูปแบบ
- ควรเปลี่ยนการแฮชรหัสผ่านเป็น PBKDF2/Argon2 พร้อม rate limiting, CSRF protection, account recovery และระบบยืนยันอีเมลก่อนเปิดให้สาธารณะ
- การจับคู่ตอนนี้เป็น API ฝั่งแอดออน: ต้องพัฒนา BeatersTH Router ให้มีเมนูรับรหัสและเรียก `POST /api/v1/pairing/claim` จากนั้นเก็บ device token อย่างปลอดภัย
- การจับคู่สำเร็จยังไม่ทำให้เสียงเล่นใน Minecraft; ต้องพัฒนาช่องทางส่งคำสั่งและระบบเสียงแยกต่างหาก
- Role เริ่มต้นเป็น `user`; การตั้ง Owner ต้องทำผ่านการจัดการฐานข้อมูลโดยผู้ดูแล ไม่เปิดให้ผู้สมัครกำหนดเอง

## ปรับปรุงอายุรหัสและป้องกันรหัสซ้ำ
- รหัสไม่มีเวลาหมดอายุ 5 นาทีแล้ว จะใช้ได้จนกว่าจะจับคู่สำเร็จหรือปิดหน้าเว็บ
- เมื่อปิดหน้าเว็บ ระบบจะส่งคำขอยกเลิกรหัสที่ยังไม่ถูกใช้ (เป็น best-effort หากอินเทอร์เน็ตหลุดหรือเบราว์เซอร์ถูกปิดแบบบังคับ คำขออาจส่งไม่สำเร็จ)
- เพิ่ม unique index ที่ฐานข้อมูล และสุ่มรหัสใหม่เมื่อพบรหัสชนกัน จึงไม่ออกเลขซ้ำกับรหัสที่เคยสร้างไว้ในฐานข้อมูล
- สำหรับฐานข้อมูลเดิม ให้รัน SQL ใน `migrations/0002_unique_pairing_codes.sql` เพิ่มจาก migration แรก


## v1.5.0 — Device Pairing API + Heartbeat
- `POST /api/v1/pairing/claim` แลกรหัส 6 หลักเป็น device token (ใช้ได้ครั้งเดียว)
- `POST /api/v1/device/heartbeat` ส่ง `Authorization: Bearer <device_token>` เพื่ออัปเดตออนไลน์
- `POST /api/v1/device/disconnect` ตั้งสถานะออฟไลน์
- `GET /api/v1/routers` แสดงสถานะและเวลา heartbeat ล่าสุด โดยไม่เปิดเผย device token
- รัน `migrations/0003_router_heartbeat.sql` ใน D1 Console ก่อน Deploy รุ่นนี้

**ข้อจำกัดสำคัญ:** Minecraft Bedrock บน Android/iOS/Windows client ไม่รองรับ HTTP request จาก Script API ทั่วไป; `@minecraft/server-net` ใช้กับ Dedicated Server เท่านั้น ดังนั้น API นี้รองรับการจับคู่/heartbeat เมื่อมีตัวเชื่อมต่อฝั่ง Dedicated Server แต่ยังไม่ทำให้ Add-On บนมือถือออนไลน์เอง และการจับคู่ยังไม่ส่งเสียง/คิวเพลงเข้า Jukebox โดยอัตโนมัติ
