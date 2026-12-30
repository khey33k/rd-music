import { createFileRoute } from '@tanstack/react-router';
import { createClient } from '@supabase/supabase-js';
/** A signed-in listener may play any track of the shared catalogue: the bot key of the account that added it stays on the server. */
async function catalogueToken(jwt: string, fileId: string): Promise<string | Response> {
 if (jwt.split('.').length !== 3) return Response.json({error:'Connectez-vous pour écouter ce morceau.'},{status:401});
 const key = process.env['SUPABASE_PUBLISHABLE_KEY']!;
 const cloud = createClient(process.env['SUPABASE_URL']!, key, {auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error} = await cloud.auth.getUser(jwt);
 if (error || !data.user) return Response.json({error:'Connectez-vous pour écouter ce morceau.'},{status:401});
 const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
 const {data:rows} = await supabaseAdmin.from('shared_tracks').select('added_by').eq('telegram_file_id', fileId).limit(5);
 const owners = [...new Set((rows || []).map(row => row.added_by))];
 if (!owners.length) return Response.json({error:'Ce morceau ne fait pas partie du catalogue.'},{status:404});
 const {data:configs} = await supabaseAdmin.from('user_catalog_config').select('telegram_config').in('user_id', owners);
 for (const config of configs || []) {
  const value = (config.telegram_config as {token?: unknown} | null)?.token;
  if (typeof value === 'string' && value.trim()) return value.trim();
 }
 return Response.json({error:'Ce morceau est indisponible pour le moment.'},{status:404});
}
async function stream(request: Request): Promise<Response> {
 const url = new URL(request.url);
 const fileId = (url.searchParams.get('file_id') || '').trim();
 if (!fileId || !/^[A-Za-z0-9_-]{10,512}$/.test(fileId)) return Response.json({error:'Identifiants Telegram invalides.'},{status:400});
 let token = (request.headers.get('x-telegram-token') || url.searchParams.get('token') || '').trim();
 if (!token) {
  const resolved = await catalogueToken(url.searchParams.get('auth') || request.headers.get('authorization')?.replace(/^Bearer /,'') || '', fileId);
  if (resolved instanceof Response) return resolved;
  token = resolved;
 }
 if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) return Response.json({error:'Identifiants Telegram invalides.'},{status:400});
 // The caller's own Telegram credential authorizes only files available to this bot.
 const infoResponse = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getFile?file_id=${encodeURIComponent(fileId)}`, {redirect:'manual'});
 if (!infoResponse.ok) return Response.json({error:'Accès Telegram refusé.'},{status:infoResponse.status});
 const info = await infoResponse.json() as {ok:boolean;result?:{file_path?:string}};
 const path = info.result?.file_path;
 if (!info.ok || !path || path.includes('..') || !/^[\w./-]+$/.test(path)) return Response.json({error:'Fichier Telegram indisponible.'},{status:404});
 const range = request.headers.get('range');
 const upstream = await fetch(`https://api.telegram.org/file/bot${encodeURIComponent(token)}/${path}`, {method:request.method==='HEAD'?'HEAD':'GET',headers: range ? {Range:range} : {},redirect:'manual'});
 const headers=new Headers({'Content-Type': path.endsWith('.flac')?'audio/flac':/\.(m4a|aac|mp4)$/.test(path)?'audio/mp4':/\.(ogg|opus)$/.test(path)?'audio/ogg':path.endsWith('.wav')?'audio/wav':'audio/mpeg','Accept-Ranges':'bytes','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
 for (const key of ['content-range','content-length']) {const v=upstream.headers.get(key);if(v)headers.set(key,v);}
 return new Response(request.method==='HEAD'?null:upstream.body,{status:upstream.status,headers});
}
export const Route=createFileRoute('/api/telegram/stream')({server:{handlers:{GET:({request})=>stream(request),HEAD:({request})=>stream(request)}}});
