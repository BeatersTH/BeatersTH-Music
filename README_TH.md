# BeatersTH Music — Cloudflare Pages

ชุดเว็บไซต์ต้นแบบสำหรับ Cloudflare Pages + Pages Functions + D1

## ข้อควรรู้
- ยังไม่มี public URL จนกว่าจะ deploy เข้า Cloudflare account ของเจ้าของโปรเจกต์
- เว็บไซต์นี้เป็นศูนย์จัดการคลังเพลง/คิว/สถานะ API ให้ตรงกับ endpoint ที่ `musicBridge.js` เรียก
- API นี้จัดเก็บ metadata และคำสั่งเท่านั้น ยังไม่ได้ส่งเสียงเพลงเข้า Minecraft โดยตรง และยังต้องพัฒนาตัวเชื่อม playback/การแปลง HNBit ฝั่งแอดออนแยกต่างหาก
- `BTHRT_API_KEY` เป็น secret ฝั่ง Cloudflare; อย่าใส่คีย์จริงลงในไฟล์โค้ดหรือ Git

## Deploy ผ่าน Cloudflare Dashboard (ไม่ต้องใช้คำสั่ง)
1. แตก ZIP นี้ แล้วอัปโหลดโฟลเดอร์โปรเจกต์ไป GitHub เป็น repository ใหม่ (เช่น `beatersth-music`).
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. เลือก repository นี้; Build command เว้นว่าง; Build output directory ใส่ `public`.
4. สร้าง D1 database ชื่อ `beatersth-music` ในเมนู Storage & databases → D1.
5. เปิด D1 → Console แล้วรัน SQL ใน `migrations/0001_init.sql`.
6. ใน Pages project → Settings → Bindings → Add D1 database binding: Variable name `DB`, เลือกฐานข้อมูลที่สร้างไว้.
7. Settings → Variables and Secrets → Add secret: `BTHRT_API_KEY` ตั้งคีย์ยาวแบบสุ่มที่คาดเดายาก.
8. Deploy ใหม่ แล้วเปิด `https://ชื่อโปรเจกต์.pages.dev` และกรอก API Key

## สำคัญ: binding
`wrangler.toml` มี placeholder `database_id` เพื่อใช้กับ Wrangler CLI เท่านั้น หาก deploy ผ่าน Dashboard ให้ตั้ง binding `DB` ตามข้อ 6; หากใช้ Wrangler ให้แทน `REPLACE_WITH_YOUR_D1_DATABASE_ID` ด้วย ID จริงก่อน deploy.

## API ที่มี
- `POST /api/v1/routers`
- `GET /api/v1/routers`
- `GET /api/v1/status`
- `GET/POST /api/v1/songs`, `DELETE /api/v1/songs/:id`
- `GET/POST /api/v1/queue`
- `POST /api/v1/command` (`resume`, `pause`, `next`)
- `POST /api/v1/volume`

ทุก endpoint ต้องส่ง header `X-API-Key` ยกเว้น OPTIONS
