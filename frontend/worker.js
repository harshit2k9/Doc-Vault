/**
 * Cloudflare Worker entry for Doc-Vault on Freebuff Sites.
 * Serves the built React SPA from env.ASSETS with history fallback and
 * optional runtime Supabase config injection from Worker secrets.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return env.ASSETS.fetch(request)
    }

    let response = await env.ASSETS.fetch(request)
    const accept = request.headers.get('accept') || ''
    const isHtmlRequest = accept.includes('text/html')

    if (response.status === 404 && isHtmlRequest) {
      const indexUrl = new URL('/', url).toString()
      response = await env.ASSETS.fetch(new Request(indexUrl, request))
    }

    const contentType = response.headers.get('content-type') || ''
    if (isHtmlRequest && response.ok && contentType.includes('text/html')) {
      let html = await response.text()
      const runtimeUrl = env.SUPABASE_URL
      const runtimeKey = env.SUPABASE_ANON_KEY
      if (runtimeUrl && runtimeKey) {
        const config = JSON.stringify({ supabaseUrl: runtimeUrl, supabaseAnonKey: runtimeKey }).replace(/</g, '\\u003c')
        html = html.replace(
          '<div id="root"></div>',
          `<script>window.__DOCVAULT_CONFIG__=${config}</script><div id="root"></div>`,
        )
      }
      const headers = new Headers(response.headers)
      headers.set('content-type', 'text/html; charset=utf-8')
      headers.set('cache-control', 'no-cache')
      headers.set('x-content-type-options', 'nosniff')
      headers.set('referrer-policy', 'strict-origin-when-cross-origin')
      headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()')
      return new Response(request.method === 'HEAD' ? null : html, { status: response.status, headers })
    }

    const headers = new Headers(response.headers)
    headers.set('x-content-type-options', 'nosniff')
    return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers })
  },
}
