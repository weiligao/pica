// Shared brand shapes and colors for the icon generator (scripts/generate-icons.mjs).
// The app uses the same values: src/app/globals.css (colors) and
// src/app/components/LogoMark.tsx (mark).

const NIGHT = "#15233a";
const SNOW = "#ffffff";
const WING = "#4f88b0";
const SUN = "#f5a524";

/** The mark in a 32×32 grid: a magpie, "pica" in Latin, with a coin at its beak. */
const MARK_PATHS = `<path d="M22.6 7.6L27.6 10.4L23 12.4C23 19 18.5 23.2 12.8 22.6L6.2 28.4L3.4 27.2L8.6 18.6C9.6 14.6 11.8 11.8 14.2 9.4C15.4 5.6 20.4 4.6 22.6 7.6Z" fill="${SNOW}"/><path d="M11.4 19.6C12 15.6 14.6 13.2 18.6 13C18.6 17.2 16 20 11.4 19.6Z" fill="${WING}"/><circle cx="19.6" cy="8.9" r="1" fill="${NIGHT}"/><circle cx="26.4" cy="16" r="3" fill="${SUN}"/>`;

/** The square app icon: the mark on a night field. `radius` is in the 32-unit grid. */
export function iconSvg({ size, radius = 7 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="${radius}" fill="${NIGHT}"/>
  ${MARK_PATHS}
</svg>
`;
}
