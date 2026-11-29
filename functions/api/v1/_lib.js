export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
export async function auth(request, env) {
  const key = request.headers.get('X-API-Key') || new URL(request.url).searchParams.get('key');
  return !!env.BTHRT_API_KEY && key === env.BTHRT_API_KEY;
}
export const id = () => crypto.randomUUID();
export async function current(env) {
  const p = await env.DB.prepare('SELECT playing, volume, current_song_id FROM playback WHERE id=1').first();
  const song = p?.current_song_id ? await env.DB.prepare('SELECT id,title,artist,source_url,hnbit FROM songs WHERE id=?').bind(p.current_song_id).first() : null;
  return { playing: !!p?.playing, volume: p?.volume ?? 70, current: song || null };
}
