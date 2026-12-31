/**
 * The Pica mark: a magpie with a coin at its beak. Same shapes as src/app/icon.svg and public/logo.svg
 * (scripts/brand.mjs). Decorative: always placed next to the "Pica" name.
 */
export function LogoMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 32 32" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="7" className="fill-night" />
      <path
        d="M22.6 7.6L27.6 10.4L23 12.4C23 19 18.5 23.2 12.8 22.6L6.2 28.4L3.4 27.2L8.6 18.6C9.6 14.6 11.8 11.8 14.2 9.4C15.4 5.6 20.4 4.6 22.6 7.6Z"
        fill="#fff"
      />
      <path d="M11.4 19.6C12 15.6 14.6 13.2 18.6 13C18.6 17.2 16 20 11.4 19.6Z" fill="#4f88b0" />
      <circle cx="19.6" cy="8.9" r="1" className="fill-night" />
      <circle cx="26.4" cy="16" r="3" className="fill-sun" />
    </svg>
  );
}
