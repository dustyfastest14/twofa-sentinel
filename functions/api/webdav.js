// ---------------------------------------------------------------------------
// WebDAV reverse proxy for Cloudflare Pages Functions.
//
// The frontend is a static site, so it cannot call a user's WebDAV server
// directly (CORS + credentials would never leave the browser). This function
// acts as a thin forwarder: the browser sends the target URL in the
// `X-Webdav-Url` header and this function relays the request.
//
// Because the Pages site is publicly reachable, anyone could otherwise use
// this endpoint as an open HTTP proxy (SSRF): pointing it at internal/cloud
// metadata endpoints, scanning hosts, or laundering requests through our
// domain. The guards below block that while still letting a legitimate
// browser reach a real WebDAV service over HTTPS.
// ---------------------------------------------------------------------------

// Resolve a hostname to IPv4/IPv6 addresses. In Workers, URL hostnames are
// already resolved by `fetch`, but we need the addresses to reject requests
// whose hostname points at a non-public address. `DNS` is available in
// Cloudflare Pages Functions.
async function resolveAddresses(hostname) {
  try {
    const records = await DNS.resolve(hostname, 'A')
    const aaaa = await DNS.resolve(hostname, 'AAAA').catch(() => [])
    return [...records, ...aaaa]
  } catch (e) {
    // NXDOMAIN or resolver failure — treat as unresolved and block.
    return []
  }
}

// Parse an IPv4 string into a single number for range checks.
function ipv4ToInt(ip) {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(p => Number.isNaN(p) || p < 0 || p > 255)) return null
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
}

function isPrivateIPv4(ip) {
  const int = ipv4ToInt(ip)
  if (int === null) return true
  const octets = ip.split('.').map(Number)
  const first = octets[0]

  // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
  if (first === 10) return true
  if (first === 172 && octets[1] >= 16 && octets[1] <= 31) return true
  if (first === 192 && octets[1] === 168) return true
  // 127.0.0.0/8 loopback
  if (first === 127) return true
  // 169.254.0.0/16 link-local (incl. cloud metadata 169.254.169.254)
  if (first === 169 && octets[1] === 254) return true
  // 0.0.0.0/8, 100.64.0.0/10 (CGNAT), 192.0.0.0/24, 192.0.2.0/24 (TEST-NET)
  if (first === 0) return true
  if (first === 100 && octets[1] >= 64 && octets[1] <= 127) return true
  if (first === 192 && octets[1] === 0) return true
  if (first === 198 && (octets[1] === 18 || octets[1] === 19)) return true
  // 198.51.100.0/24, 203.0.113.0/24 (TEST-NET-2/3)
  if (first === 198 && octets[1] === 51 && octets[2] === 100) return true
  if (first === 203 && octets[1] === 0 && octets[2] === 113) return true
  // 240.0.0.0/4 (reserved), 255.255.255.255
  if (first >= 240) return true
  // 224.0.0.0/4 multicast
  if (first >= 224) return true

  return false
}

function isPrivateIPv6(ip) {
  const lower = ip.toLowerCase()
  if (lower === '::1' || lower === '::') return true // loopback / unspecified
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true // fc00::/7 ULA
  if (lower.startsWith('fe80') || lower.startsWith('fe90') || lower.startsWith('fea0') || lower.startsWith('feb0')) return true // fe80::/10 link-local
  if (lower.startsWith('ff')) return true // multicast
  if (lower.startsWith('2001:db8')) return true // documentation
  if (lower.startsWith('::ffff:')) {
    // IPv4-mapped IPv6
    const v4 = lower.slice(7)
    return isPrivateIPv4(v4)
  }
  return false
}

function isNonPublicAddress(address) {
  if (!address) return true
  if (address.includes('.')) return isPrivateIPv4(address)
  if (address.includes(':')) return isPrivateIPv6(address)
  return true
}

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

async function assertSafeTarget(targetUrl, allowInsecureHttp) {
  let url
  try {
    url = new URL(targetUrl)
  } catch (e) {
    throw new Error('Invalid X-Webdav-Url')
  }

  // Only GET (download) and PUT (upload) are used by the app.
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
  const isIpLiteral =
    /^\d+\.\d+\.\d+\.\d+$/.test(hostname) || hostname.includes(':')
  if (isIpLiteral) {
    throw new Error('IP-literal targets are not allowed')
  }

  // Resolve the hostname and reject if any address is non-public.
  const addresses = await resolveAddresses(hostname)
  if (addresses.length === 0) {
    throw new Error('Target hostname could not be resolved')
  }
  for (const addr of addresses) {
    if (isNonPublicAddress(addr)) {
      throw new Error('Target resolves to a non-public address')
    }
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
    await assertSafeTarget(targetUrl, allowInsecureHttp)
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
