export const ChevronDown = ({ className }: { className: string }) => (
  <svg
    aria-hidden="true"
    className={`h-2.5 w-2.5 ${className}`}
    fill="none"
    viewBox="4 4 16 16"
    stroke="currentColor"
    strokeWidth={2}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
  </svg>
);
