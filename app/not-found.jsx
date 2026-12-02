import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="card w-full max-w-md p-10 text-center">
        <img src="/brand/eeze-logo.svg" alt="EezeLab" className="mx-auto h-8 w-auto" />
        <p className="mt-8 font-mono text-sm font-medium text-brand">404</p>
        <h1 className="mt-2 text-xl font-bold">Page not found</h1>
        <p className="mt-2 text-sm text-muted">The page you’re looking for doesn’t exist or has moved.</p>
        <Link href="/" className="btn-primary mt-8">Go home</Link>
      </div>
    </main>
  );
}
