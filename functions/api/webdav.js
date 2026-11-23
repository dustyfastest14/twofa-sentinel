// ---------------------------------------------------------------------------
// WebDAV reverse proxy for Cloudflare Pages Functions.
//
// The frontend is a static site, so it cannot call a user's WebDAV server
// directly (CORS + credentials would never leave the browser). This function
// acts as a thin forwarder: the browser sends the target URL in the
// `X-Webdav-Url` header and this function relays the request.
//
// Because the Pages site is publicly reachable, anyone could otherwise use
// this endpoint as an open HTTP proxy (SSRF). The guards below block the most
// common abuse vectors while still letting a legitimate browser reach a real
// WebDAV service over HTTPS.
//
// Note: we intentionally do NOT do DNS-based private-address resolution here.
// Cloudflare Pages Functions has no `DNS` global, and the runtime does not
// expose resolved addresses to `fetch`. So we rely on static guards instead:
//   - protocol whitelist (HTTPS only by default)
//   - reject IP-literal hosts outright (http://1.2.3.4, http://[::1], ...)
//   - block known cloud-metadata / internal hostnames
//   - never follow upstream redirects (which could point at an internal host)
// ---------------------------------------------------------------------------

// Hostnames commonly used for cloud metadata / internal services.
const BLOCKED_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata',
  'instance-data',
  '169.254.169.254',
  'metadata.azure.internal',
  '100.100.100.200',
])

function isBlockedHostname(hostname) {
  const h = hostname.toLowerCase().replace(/\.$/, '')
  if (BLOCKED_HOSTNAMES.has(h)) return true
  // Also catch subdomains of *.google.internal and similar metadata domains.
  if (h.endsWith('.google.internal')) return true
  if (h.endsWith('.metadata.google.internal')) return true
  return false
}

function assertSafeTarget(targetUrl, allowInsecureHttp) {
  let url
  try {
    url = new URL(targetUrl)
  } catch (e) {
    throw new Error('Invalid X-Webdav-Url')
  }

  // Block HTTP unless explicitly opted in via ALLOW_INSECURE_HTTP.
  if (allowInsecureHttp) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw new Error('Invalid target protocol')
    }
  } else if (url.protocol !== 'https:') {
    throw new Error('Only HTTPS targets are allowed')
  }

  const hostname = url.hostname
  if (!hostname || isBlockedHostname(hostname)) {
    throw new Error('Target hostname is not allowed')
  }

  // Reject IP-literal hosts outright (covers http://1.2.3.4 and http://[::1]).
  // Bracketed IPv6 literals arrive with surrounding brackets stripped by URL,
  // so also reject any hostname containing ':' or that is all-numeric dots.
  const isIpLiteral =
    /^\d+\.\d+\.\d+\.\d+$/.test(hostname) || hostname.includes(':')
  if (isIpLiteral) {
    throw new Error('IP-literal targets are not allowed')
  }
}

export async function onRequest(context) {
  const { request, env } = context

  // Cloudflare Pages Functions expose environment variables on `context.env`.
  const allowInsecureHttp = (env && env.ALLOW_INSECURE_HTTP === 'true') || false

  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Webdav-Url',
      },
    })
  }

  const targetUrl = request.headers.get('X-Webdav-Url')
  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'Missing X-Webdav-Url header' }), {
      status: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    })
  }

  try {
    assertSafeTarget(targetUrl, allowInsecureHttp)
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 403,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    })
  }

  const authHeader = request.headers.get('Authorization')
  const headers = {}
  if (authHeader) {
    headers['Authorization'] = authHeader
  }

  try {
    let response
    if (request.method === 'GET') {
      response = await fetch(targetUrl, {
        method: 'GET',
        headers,
        redirect: 'manual',
      })
    } else if (request.method === 'PUT') {
      const contentType = request.headers.get('Content-Type') || 'application/json'
      headers['Content-Type'] = contentType
      const body = await request.arrayBuffer()
      response = await fetch(targetUrl, {
        method: 'PUT',
        headers,
        body,
        redirect: 'manual',
      })
    } else {
      return new Response(JSON.stringify({ error: 'Method not supported' }), {
        status: 405,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      })
    }

    // Do not follow redirects — a redirect could point at an internal address.
    if (response.status >= 300 && response.status < 400) {
      return new Response(JSON.stringify({ error: 'Upstream redirect not allowed' }), {
        status: 403,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      })
    }

    const responseBody = await response.arrayBuffer()
    const respHeaders = new Headers()
    respHeaders.set('Access-Control-Allow-Origin', '*')
    respHeaders.set('Content-Type', response.headers.get('Content-Type') || 'application/octet-stream')
    respHeaders.set('X-Upstream-Status', response.status.toString())

    return new Response(responseBody, {
      status: response.status,
      headers: respHeaders,
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'WebDAV proxy error' }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    })
  }
}
