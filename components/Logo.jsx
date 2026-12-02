import Link from 'next/link';

/**
 * Brand logo. Swap the files in /public/brand/ for the official Eeze assets.
 * variant: "full" (wordmark) | "mark" (icon only)
 */
export default function Logo({ variant = 'full', href = '/', className = '' }) {
  const img =
    variant === 'mark' ? (
      <img src="/brand/eeze-mark.svg" alt="Eeze" className={`h-8 w-8 ${className}`} />
    ) : (
      <img src="/brand/eeze-logo.svg" alt="EezeLab" className={`h-8 w-auto ${className}`} />
    );

  if (!href) return img;
  return (
    <Link href={href} className="inline-flex items-center" aria-label="EezeLab home">
      {img}
    </Link>
  );
}
