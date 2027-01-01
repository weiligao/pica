/**
 * A text that changes, with room for the longest it can be, so that nothing around it moves. The others only take up
 * space: they are made by CSS, so nobody can find, select or hear them.
 */
export function Steady({ text, others }: { text: string; others: string[] }) {
  return (
    <span className="grid">
      <span className="[grid-area:1/1]">{text}</span>
      {others.map((other) => (
        <span
          key={other}
          aria-hidden="true"
          data-text={other}
          className="invisible [grid-area:1/1] before:content-[attr(data-text)]"
        />
      ))}
    </span>
  );
}
