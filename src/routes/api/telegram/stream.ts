import { createFileRoute } from '@tanstack/react-router';
async function stream(request: Request): Promise<Response> {
 const url = new URL(request.url);
 const token = (request.headers.get('x-telegram-token') || url.searchParams.get('token') || '').trim();
 const fileId = url.searchParams.get('file_id') || '';
 if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token) || !fileId || fileId.length > 512) return Response.json({error:'Identifiants Telegram invalides.'},{status:400});
 // The caller's own Telegram credential authorizes only files available to this bot.
 const infoResponse = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getFile?file_id=${encodeURIComponent(fileId)}`);
 if (!infoResponse.ok) return Response.json({error:'Accès Telegram refusé.'},{status:infoResponse.status});
 const info = await infoResponse.json() as {ok:boolean;result?:{file_path?:string}};
 const path = info.result?.file_path;
 if (!info.ok || !path || path.includes('..') || !/^[\w./-]+$/.test(path)) return Response.json({error:'Fichier Telegram indisponible.'},{status:404});
 const range = request.headers.get('range');
 const upstream = await fetch(`https://api.telegram.org/file/bot${encodeURIComponent(token)}/${path}`, {method:request.method==='HEAD'?'HEAD':'GET',headers: range ? {Range:range} : {}});
 const headers=new Headers({'Content-Type': path.endsWith('.flac')?'audio/flac':/\.(m4a|aac|mp4)$/.test(path)?'audio/mp4':/\.(ogg|opus)$/.test(path)?'audio/ogg':path.endsWith('.wav')?'audio/wav':'audio/mpeg','Accept-Ranges':'bytes','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});
 for (const key of ['content-range','content-length']) {const v=upstream.headers.get(key);if(v)headers.set(key,v);}
 return new Response(request.method==='HEAD'?null:upstream.body,{status:upstream.status,headers});
}
export const Route=createFileRoute('/api/telegram/stream')({server:{handlers:{GET:({request})=>stream(request),HEAD:({request})=>stream(request)}}});
