/** What came of a click. Always there, so that screen readers notice when its text changes. */
export function Notice({ text, isError = false }: { text: string | null; isError?: boolean }) {
  return (
    <div role={isError ? "alert" : "status"}>
      {text && (
        <p
          className={`rounded-md border bg-surface px-4 py-3 text-sm ${isError ? "border-alert text-alert" : "border-glacier-300 text-glacier-900"}`}
        >
          {text}
        </p>
      )}
    </div>
  );
}
