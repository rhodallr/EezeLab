import './globals.css';

export const metadata = {
  title: {
    default: 'EezeLab',
    template: '%s · EezeLab',
  },
  description: 'User research sandbox for testing HTML prototypes with time-limited participant links.',
  robots: { index: false, follow: false },
  icons: { icon: '/brand/eeze-mark.svg' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#111326',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
