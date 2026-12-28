import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/itunes/$')({ server: { handlers: { GET: async ({ request }) => {
  const url = new URL(request.url);
  const path = url.pathname.replace('/api/itunes', '');
  if (!['/search','/lookup'].includes(path)) return new Response('Introuvable', {status:404});
  const upstream = await fetch(`https://itunes.apple.com${path}${url.search}`);
  return new Response(upstream.body, {status: upstream.status, headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=300'}});
} } } });
