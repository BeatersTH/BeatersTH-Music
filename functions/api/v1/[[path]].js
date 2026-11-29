import { json, auth, id, current } from './_lib.js';
export async function onRequest({ request, env, params }) {
  if (request.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type,X-API-Key', 'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS' } });
  if (!await auth(request, env)) return json({ error: 'Unauthorized: configure X-API-Key' }, 401);
  const path = '/' + (params.path || '');
  try {
    if (path === '/routers' && request.method === 'POST') {
      const b = await request.json(); if (!b.id) return json({error:'router id required'},400);
      await env.DB.prepare('INSERT INTO routers(id,name,last_seen) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET name=excluded.name,last_seen=CURRENT_TIMESTAMP').bind(String(b.id),String(b.name||b.id)).run();
      return json({ ok:true, id:b.id });
    }
    if (path === '/routers' && request.method === 'GET') return json({ items: (await env.DB.prepare('SELECT * FROM routers ORDER BY last_seen DESC').all()).results });
    if (path === '/status' && request.method === 'GET') return json(await current(env));
    if (path === '/songs' && request.method === 'GET') return json({ items:(await env.DB.prepare('SELECT * FROM songs ORDER BY created_at DESC').all()).results });
    if (path === '/songs' && request.method === 'POST') {
      const b=await request.json(); if(!String(b.title||'').trim()) return json({error:'title required'},400);
      const sid=id(); await env.DB.prepare('INSERT INTO songs(id,title,artist,source_url,hnbit) VALUES(?,?,?,?,?)').bind(sid,String(b.title).slice(0,160),String(b.artist||'').slice(0,160),String(b.url||b.source_url||''),String(b.hnbit||'')).run();
      return json({ok:true,id:sid},201);
    }
    const del = path.match(/^\/songs\/([\w-]+)$/);
    if (del && request.method === 'DELETE') { await env.DB.prepare('DELETE FROM songs WHERE id=?').bind(del[1]).run(); return json({ok:true}); }
    if (path === '/queue' && request.method === 'GET') {
      const rows=(await env.DB.prepare('SELECT q.id,s.id AS song_id,s.title,s.artist,s.source_url,s.hnbit FROM queue q JOIN songs s ON s.id=q.song_id ORDER BY q.id').all()).results;
      return json({items:rows});
    }
    if (path === '/queue' && request.method === 'POST') {
      const b=await request.json(); let sid=b.songId;
      if (!sid && b.title) { sid=id(); await env.DB.prepare('INSERT INTO songs(id,title,artist,source_url,hnbit) VALUES(?,?,?,?,?)').bind(sid,String(b.title).slice(0,160),String(b.artist||''),String(b.url||''),String(b.hnbit||'')).run(); }
      if (!sid) return json({error:'songId or title required'},400);
      const exists=await env.DB.prepare('SELECT id FROM songs WHERE id=?').bind(sid).first(); if(!exists) return json({error:'song not found'},404);
      await env.DB.prepare('INSERT INTO queue(song_id) VALUES(?)').bind(sid).run(); return json({ok:true});
    }
    if (path === '/command' && request.method === 'POST') {
      const b=await request.json();
      if (b.action === 'pause') await env.DB.prepare('UPDATE playback SET playing=0,updated_at=CURRENT_TIMESTAMP WHERE id=1').run();
      else if (b.action === 'resume') {
        let p=await env.DB.prepare('SELECT current_song_id FROM playback WHERE id=1').first();
        if(!p.current_song_id){ const q=await env.DB.prepare('SELECT song_id FROM queue ORDER BY id LIMIT 1').first(); if(q){p={current_song_id:q.song_id}; await env.DB.prepare('DELETE FROM queue WHERE id=(SELECT id FROM queue ORDER BY id LIMIT 1)').run();} }
        await env.DB.prepare('UPDATE playback SET current_song_id=?,playing=?,updated_at=CURRENT_TIMESTAMP WHERE id=1').bind(p?.current_song_id||null,p?.current_song_id?1:0).run();
      } else if (b.action === 'next') {
        const q=await env.DB.prepare('SELECT id,song_id FROM queue ORDER BY id LIMIT 1').first();
        if(q){ await env.DB.prepare('DELETE FROM queue WHERE id=?').bind(q.id).run(); await env.DB.prepare('UPDATE playback SET current_song_id=?,playing=1,updated_at=CURRENT_TIMESTAMP WHERE id=1').bind(q.song_id).run(); }
        else await env.DB.prepare('UPDATE playback SET current_song_id=NULL,playing=0,updated_at=CURRENT_TIMESTAMP WHERE id=1').run();
      } else return json({error:'unknown action'},400);
      return json({ok:true,...await current(env)});
    }
    if (path === '/volume' && request.method === 'POST') { const b=await request.json(); const v=Math.max(0,Math.min(100,Number(b.volume)||0)); await env.DB.prepare('UPDATE playback SET volume=?,updated_at=CURRENT_TIMESTAMP WHERE id=1').bind(v).run(); return json({ok:true,volume:v}); }
    return json({error:'Not found'},404);
  } catch(e) { return json({error:'Server error',detail:String(e.message||e)},500); }
}
