/** A trash can, with a background only on hover. `label` says what it removes, for screen readers and on hover. */
export function RemoveButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      // The icon, not the larger area to click, lines up with the row's padding.
      className="-mr-3 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-rock-500 hover:bg-rock-100 hover:text-rock-800 disabled:cursor-default disabled:opacity-60"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <svg
        aria-hidden="true"
        className="size-5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.75}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
      </svg>
    </button>
  );
}
