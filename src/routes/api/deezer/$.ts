import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/deezer/$')({ server: { handlers: { GET: async ({request}) => {
 const url = new URL(request.url);
 const path = url.pathname.replace('/api/deezer','');
 if (!/^\/(search|track|album|artist)(\/|$)/.test(path)) return new Response('Introuvable', {status:404});
 const upstream = await fetch(`https://api.deezer.com${path}${url.search}`);
 return new Response(upstream.body,{status:upstream.status,headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=300'}});
} } } });
