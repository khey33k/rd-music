import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/deezer/$')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const path = url.pathname.replace('/api/deezer', '');
        if (
          !/^\/(search|track|album|artist)(\/[A-Za-z0-9_-]+)*$/.test(path) ||
          url.search.length > 512
        ) {
          return new Response('Introuvable', { status: 404 });
        }
        const upstream = await fetch(`https://api.deezer.com${path}${url.search}`, {
          redirect: 'manual',
        });
        if (upstream.status >= 300 && upstream.status < 400) {
          return new Response('Redirection refusée', { status: 400 });
        }
        return new Response(upstream.body, {
          status: upstream.status,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
          },
        });
      },
    },
  },
});
