export function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
export function randomToken(bytes=32){const a=crypto.getRandomValues(new Uint8Array(bytes));return [...a].map(x=>x.toString(16).padStart(2,"0")).join("")}
export async function hash(value,salt){const data=new TextEncoder().encode(salt+":"+value),buf=await crypto.subtle.digest("SHA-256",data);return [...new Uint8Array(buf)].map(x=>x.toString(16).padStart(2,"0")).join("")}
export function cookie(token,age){return `bth_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${age}`}
function tokenFrom(r){return (r.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("bth_session="))?.slice(12)||""}
export async function getUser(r,env){const t=tokenFrom(r);if(!t)return null;return await env.DB.prepare("SELECT u.id,u.username,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(await hash(t,"session"),Date.now()).first()}
export async function requireUser(r,env){return getUser(r,env)}