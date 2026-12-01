import { json, requireUser, hash, randomToken, cookie, getUser } from "./_lib.js";
export async function onRequest({request,env}) {
 const url=new URL(request.url), p=url.pathname.replace(/^\/api\/v1\/?/,"").split("/"), method=request.method;
 const body=()=>request.json().catch(()=>({}));
 try {
  if(p[0]==="auth"&&method==="POST"&&p[1]==="register"){
   const b=await body(),u=String(b.username||"").trim(),pw=String(b.password||"");
   if(!/^[a-zA-Z0-9_]{3,24}$/.test(u)||pw.length<8||pw.length>128)return json({error:"ชื่อผู้ใช้ต้องมี 3-24 ตัว และรหัสผ่านอย่างน้อย 8 ตัว"},400);
   if(await env.DB.prepare("SELECT id FROM users WHERE username=?").bind(u).first())return json({error:"ชื่อผู้ใช้นี้ถูกใช้แล้ว"},409);
   const id=crypto.randomUUID(),salt=randomToken(16),password_hash=await hash(pw,salt);
   await env.DB.prepare("INSERT INTO users(id,username,password_hash,salt,role,created_at) VALUES(?,?,?,?,?,?)").bind(id,u,password_hash,salt,"user",Date.now()).run();
   return await login(env,id,u);
  }
  if(p[0]==="auth"&&method==="POST"&&p[1]==="login"){
   const b=await body(),u=String(b.username||""),pw=String(b.password||""),user=await env.DB.prepare("SELECT * FROM users WHERE username=?").bind(u).first();
   if(!user||await hash(pw,user.salt)!==user.password_hash)return json({error:"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง"},401);
   return await login(env,user.id,user.username,user.role);
  }
  if(p[0]==="auth"&&method==="GET"&&p[1]==="me"){const u=await getUser(request,env);return u?json({user:{id:u.id,username:u.username,role:u.role}}):json({error:"Unauthorized"},401)}
  if(p[0]==="auth"&&method==="POST"&&p[1]==="logout"){const token=readCookie(request);if(token)await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await hash(token,"session")).run();return new Response(JSON.stringify({ok:true}),{headers:{"Content-Type":"application/json","Set-Cookie":cookie("",0)}})}
  // Device claim: one-time pairing code -> long-lived device token.
  if(p[0]==="pairing"&&p[1]==="claim"&&method==="POST"){
   const b=await body(),code=String(b.code||"").replace(/\D/g,"");
   if(!/^\d{6}$/.test(code))return json({error:"รหัสจับคู่ต้องมี 6 หลัก"},400);
   const row=await env.DB.prepare("SELECT id,user_id FROM pairing_codes WHERE code_hash=? AND used_at IS NULL AND expires_at>? ORDER BY created_at DESC LIMIT 1").bind(await hash(code,"pair"),Date.now()).first();
   if(!row)return json({error:"รหัสไม่ถูกต้อง หมดอายุ หรือถูกใช้แล้ว"},400);
   const deviceId=crypto.randomUUID(),name=String(b.device_name||"BeatersTH Router").trim().slice(0,60)||"BeatersTH Router",token=randomToken(32),now=Date.now();
   const claim=await env.DB.prepare("UPDATE pairing_codes SET used_at=? WHERE id=? AND used_at IS NULL AND expires_at>?").bind(now,row.id,now).run();
   if(!claim.meta?.changes)return json({error:"รหัสนี้ถูกใช้ไปแล้ว กรุณาสร้างรหัสใหม่"},409);
   await env.DB.prepare("INSERT INTO routers(id,user_id,name,device_token,status,last_seen,created_at) VALUES(?,?,?,?,?,?,?)").bind(deviceId,row.user_id,name,token,"online",now,now).run();
   return json({ok:true,device_id:deviceId,device_token:token,heartbeat_interval_seconds:60});
  }
  // Device-only endpoints. Tokens are never returned by the user-facing router list.
  if(p[0]==="device"&&p[1]==="heartbeat"&&method==="POST"){
   const auth=request.headers.get("Authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
   if(!token)return json({error:"Missing device token"},401);
   const result=await env.DB.prepare("UPDATE routers SET status='online',last_seen=? WHERE device_token=?").bind(Date.now(),token).run();
   return result.meta?.changes?json({ok:true,server_time:Date.now()}):json({error:"Invalid device token"},401);
  }
  if(p[0]==="device"&&p[1]==="disconnect"&&method==="POST"){
   const auth=request.headers.get("Authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
   if(!token)return json({error:"Missing device token"},401);
   const result=await env.DB.prepare("UPDATE routers SET status='offline',last_seen=? WHERE device_token=?").bind(Date.now(),token).run();
   return result.meta?.changes?json({ok:true}):json({error:"Invalid device token"},401);
  }
  const user=await requireUser(request,env);if(!user)return json({error:"กรุณาเข้าสู่ระบบ"},401);
  if(p[0]==="pairing"&&p[1]==="create"&&method==="POST"){
   // รหัสคงอยู่จนกว่าจะใช้สำเร็จหรือปิดหน้าเว็บ; UNIQUE index ป้องกันรหัสซ้ำ
   for(let attempt=0;attempt<30;attempt++){
    const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0"),id=crypto.randomUUID();
    try{
     await env.DB.prepare("INSERT INTO pairing_codes(id,user_id,code_hash,expires_at,created_at) VALUES(?,?,?,?,?)").bind(id,user.id,await hash(code,"pair"),Number.MAX_SAFE_INTEGER,Date.now()).run();
     return json({code,expires_in_minutes:null,expires_when:"ปิดหน้าเว็บไซต์หรือใช้รหัสสำเร็จ"});
    }catch(e){
     const duplicate=await env.DB.prepare("SELECT id FROM pairing_codes WHERE code_hash=?").bind(await hash(code,"pair")).first();
     if(!duplicate)throw e;
    }
   }
   return json({error:"สร้างรหัสไม่สำเร็จ กรุณาลองใหม่"},503);
  }
  if(p[0]==="pairing"&&p[1]==="cancel"&&method==="POST"){
   await env.DB.prepare("UPDATE pairing_codes SET used_at=? WHERE user_id=? AND used_at IS NULL").bind(Date.now(),user.id).run();
   return json({ok:true});
  }
  if(p[0]==="routers"&&method==="GET"){
   await env.DB.prepare("UPDATE routers SET status='offline' WHERE status='online' AND last_seen<?").bind(Date.now()-120000).run();
   const {results}=await env.DB.prepare("SELECT id,name,status,last_seen,created_at FROM routers WHERE user_id=? ORDER BY created_at DESC").bind(user.id).all();
   return json({routers:results});
  }
  if(p[0]==="songs"&&method==="GET"){const {results}=await env.DB.prepare("SELECT id,title,url,created_at FROM songs WHERE user_id=? ORDER BY created_at DESC").bind(user.id).all();return json({songs:results})}
  if(p[0]==="songs"&&method==="POST"){const b=await body(),title=String(b.title||"").trim(),urlv=String(b.url||"").trim();if(!title)return json({error:"กรุณาใส่ชื่อเพลง"},400);const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO songs(id,user_id,title,url,created_at) VALUES(?,?,?,?,?)").bind(id,user.id,title.slice(0,120),urlv.slice(0,1000),Date.now()).run();return json({ok:true,id})}
  if(p[0]==="songs"&&p[1]&&method==="DELETE"){await env.DB.prepare("DELETE FROM songs WHERE id=? AND user_id=?").bind(p[1],user.id).run();return json({ok:true})}
  if(p[0]==="queue"&&method==="GET"){const {results}=await env.DB.prepare("SELECT q.id,q.song_id,s.title FROM queue q JOIN songs s ON s.id=q.song_id WHERE q.user_id=? ORDER BY q.position").bind(user.id).all();return json({queue:results})}
  return json({error:"ไม่พบ API"},404);
 }catch(e){return json({error:"ระบบขัดข้อง กรุณาลองใหม่"},500)}
}
async function login(env,id,username,role="user"){const token=randomToken(32);await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token,"session"),id,Date.now()+30*86400000).run();return new Response(JSON.stringify({user:{id,username,role}}),{headers:{"Content-Type":"application/json","Set-Cookie":cookie(token,30*86400),"Cache-Control":"no-store"}})}
function readCookie(r){return (r.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("bth_session="))?.slice(12)||""}
export async function onRequestOptions(){return new Response(null,{status:204,headers:{ "Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type","Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS"}})}