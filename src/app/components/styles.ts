/** Button, field and message styles the forms share. */
// Lower where a mouse is used than for a finger.
const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md px-4 py-2 text-sm font-medium disabled:cursor-default disabled:opacity-60 pointer-fine:min-h-9 pointer-fine:px-3 pointer-fine:py-1.5";

export const primaryButton = `${button} bg-accent text-white hover:bg-accent-strong`;
export const secondaryButton = `${button} border border-rock-300 bg-surface text-rock-800 hover:bg-rock-100`;
/** For what takes something away or turns it down. Its label says so too, never the color alone. */
export const dangerButton = `${button} border border-rock-300 bg-surface text-alert hover:border-alert hover:bg-rock-100`;
/** The same, where it is the last click before it happens. */
export const finalDangerButton = `${button} bg-alert text-surface hover:opacity-90`;

export const textLink = "text-sm text-glacier-700 underline underline-offset-2 hover:text-glacier-900";
export const field =
  "block min-h-11 w-full rounded-md border border-rock-400 bg-surface px-3 py-2 text-base text-rock-900 placeholder:text-rock-600 pointer-fine:min-h-9 pointer-fine:py-1.5 pointer-fine:text-sm";
/** Around a field and the text above it. */
export const fieldLabel = "block space-y-1 text-sm font-medium text-rock-900";
export const list = "divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface";
export const heading = "text-base font-semibold text-rock-900";
export const hint = "text-sm text-rock-600";

const PART_COLORS = [
  "bg-part-1",
  "bg-part-2",
  "bg-part-3",
  "bg-part-4",
  "bg-part-5",
  "bg-part-6",
  "bg-part-7",
  "bg-part-8",
];
/** Of a part of a chart, by its place: only neighbors in this order are sure to differ for everyone. Gray for the rest. */
export const partColor = (place: number | null) => (place === null ? undefined : PART_COLORS[place]) ?? "bg-rock-400";

const PART_FILLS = [
  "fill-part-1",
  "fill-part-2",
  "fill-part-3",
  "fill-part-4",
  "fill-part-5",
  "fill-part-6",
  "fill-part-7",
  "fill-part-8",
];
/** The same colors in an SVG. */
export const partFill = (place: number) => PART_FILLS[place] ?? "fill-rock-400";
