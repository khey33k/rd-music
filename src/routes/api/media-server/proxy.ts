import { createFileRoute } from '@tanstack/react-router';
import { createClient } from '@supabase/supabase-js';
import { isSafeMediaTarget } from '@/lib/media-target';
async function proxy(request: Request): Promise<Response> {
 const bearer=request.headers.get('authorization')?.replace(/^Bearer /,'');
 if(!bearer) return Response.json({error:'Connectez-vous pour utiliser ce relais.'},{status:401});
 const cloud=createClient(process.env['SUPABASE_URL']!,process.env['SUPABASE_PUBLISHABLE_KEY']!);
 const {data,error}=await cloud.auth.getUser(bearer);
 if(error||!data.user) return Response.json({error:'Connexion requise.'},{status:401});
 const target=new URL(request.url).searchParams.get('target')||'';
 if(!isSafeMediaTarget(target))return Response.json({error:'Utilisez un serveur public HTTPS.'},{status:400});
 const headers=new Headers();
 for(const [from,to] of [['x-media-auth','X-Emby-Authorization'],['x-media-token','X-Emby-Token'],['range','Range'],['content-type','Content-Type']]){if(!from||!to)continue;const value=request.headers.get(from);if(value)headers.set(to,value);}
 const upstream=await fetch(target,{method:request.method,headers,redirect:'manual',...(request.method==='POST'?{body:await request.arrayBuffer()}:{})});
 if(upstream.status>=300&&upstream.status<400)return Response.json({error:'Redirection du serveur refusée.'},{status:400});
 const out=new Headers({'Cache-Control':'private, no-store'});
 for(const key of ['content-type','content-length','content-range','accept-ranges']){const v=upstream.headers.get(key);if(v)out.set(key,v);}
 return new Response(request.method==='HEAD'?null:upstream.body,{status:upstream.status,headers:out});
}
export const Route=createFileRoute('/api/media-server/proxy')({server:{handlers:{GET:({request})=>proxy(request),POST:({request})=>proxy(request),HEAD:({request})=>proxy(request)}}});
