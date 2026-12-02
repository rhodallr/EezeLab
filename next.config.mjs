/** @type {import('next').NextConfig} */

// Security headers applied to every app page.
const baseSecurityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  async headers() {
    return [
      {
        // The researcher app and participant shell must never be framed by other sites.
        source: '/((?!api/render).*)',
        headers: [
          ...baseSecurityHeaders,
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        ],
      },
      {
        // Uploaded prototypes: only frameable by EezeLab itself, never cached by shared caches,
        // never indexed. The route handler additionally sets a CSP `sandbox` directive so the
        // prototype runs in an opaque origin even if someone opens the URL directly.
        source: '/api/render/:path*',
        headers: [
          ...baseSecurityHeaders,
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        ],
      },
      {
        source: '/test/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },

  async redirects() {
    return [
      { source: '/settings/users', destination: '/dashboard/users', permanent: false },
      { source: '/settings', destination: '/dashboard/users', permanent: false },
    ];
  },
};

export default nextConfig;
