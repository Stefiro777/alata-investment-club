import type { NextConfig } from 'next'

const isDev = process.env.NODE_ENV === 'development'

const CSP = [
  "default-src 'self'",
  // Next.js inline scripts + Vercel + unpkg (PDF.js worker)
  // 'unsafe-eval' is added only in development for HMR / fast-refresh
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://va.vercel-scripts.com https://vercel.live https://unpkg.com https://js.stripe.com https://*.googletagmanager.com https://www.google-analytics.com`,
  // Inline styles + Google Fonts
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  // Images: Supabase storage, Brandfetch logos, LinkedIn CDN (featured report thumbnails via Make), data URIs, blobs
  "img-src 'self' data: blob: https://iyigyfygsalvvveeeheq.supabase.co https://*.supabase.co https://*.supabase.in https://api.brandfetch.io https://cdn.brandfetch.io https://asset.brandfetch.io https://media.licdn.com https://*.licdn.com https://*.cdninstagram.com https://*.googletagmanager.com https://*.google-analytics.com",
  // XHR/fetch: Supabase API, Vercel Analytics, unpkg (PDF.js fetches worker + cMaps)
  "connect-src 'self' https://iyigyfygsalvvveeeheq.supabase.co https://*.supabase.co https://*.supabase.in wss://*.supabase.co wss://*.supabase.in https://vitals.vercel-insights.com https://va.vercel-scripts.com https://unpkg.com https://api.stripe.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
  // PDF.js Web Worker loaded from unpkg at runtime
  "worker-src 'self' blob: https://unpkg.com",
  // PDF preview via blob: and Supabase storage + YouTube/Vimeo gallery embeds
  "frame-src 'self' blob: https://iyigyfygsalvvveeeheq.supabase.co https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://js.stripe.com https://hooks.stripe.com",
  // PDF <object>/<embed> preview: blob: URLs and Supabase storage
  "object-src 'self' blob: https://iyigyfygsalvvveeeheq.supabase.co",
  // Prevent clickjacking (redundant with X-Frame-Options but defence-in-depth)
  "frame-ancestors 'none'",
].join('; ')

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Content-Security-Policy', value: CSP },
]

const nextConfig: NextConfig = {
  serverExternalPackages: ['sharp'],
  // The letter reads its fonts and logo from disk: ship them with the function.
  outputFileTracingIncludes: {
    '/api/confirmation-letter': ['./assets/fonts/*.ttf', './public/redesign/logo-dark.png'],
  },
  turbopack: {
    root: __dirname,
  },
  trailingSlash: false,
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }]
  },
  // The page formerly called Job Offers: old links in emails and bookmarks keep working.
  async redirects() {
    return [
      { source: '/dashboard/jobs', destination: '/dashboard/career-resources', permanent: true },
      // The public career service is closed. Temporary, so it can come back.
      { source: '/career-service', destination: '/', permanent: false },
      { source: '/career-service/:path*', destination: '/', permanent: false },
    ]
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.in',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
}

export default nextConfig
