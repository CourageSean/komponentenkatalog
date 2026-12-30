import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  output: 'standalone',
  // links from a page of another version load the page anew, dots are not allowed
  deploymentId: process.env.VERSION?.replaceAll('.', '-'),
  cacheComponents: true,
  // with true, 16.5.3 renders every page twice on the server
  partialPrefetching: false,
  reactCompiler: true,
  typedRoutes: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "base-uri 'self'; frame-ancestors 'none'; object-src 'none'",
          },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'private, no-store' }] },
    ]
  },
}

export default nextConfig
