/** The files price indexes come from. Both parsers throw if anything in a file isn't as expected. */
import { z } from "zod";
import { MONTH_FORMAT, type IndexValue } from "./price-indexes";

const VALUE = /^\d{1,5}\.\d$/;

/** Throws if there are none, one isn't as expected, or there are two for a month. */
function checked(values: IndexValue[]): IndexValue[] {
  const months = new Set(values.map(({ base, month }) => `${base} ${month}`));
  if (
    values.length === 0 ||
    months.size !== values.length ||
    !values.every(({ month, value }) => MONTH_FORMAT.test(month) && VALUE.test(value) && /[1-9]/.test(value))
  ) {
    throw new Error("Not the expected price index");
  }
  return values;
}

const swissFile = z.object({
  monthlySeries: z.array(
    z.object({ basis: z.string(), values: z.array(z.object({ indexDate: z.int(), indexValue: z.number() })) }),
  ),
});

/** The data of the Federal Statistical Office's inflation calculator (JSON): the whole index on each of its bases. */
export const parseSwissIndex = (text: string): IndexValue[] =>
  checked(
    swissFile.parse(JSON.parse(text)).monthlySeries.flatMap(({ basis, values }) => {
      // One more series joins all bases, "Ewige Reihe". No contract uses it.
      const [, month, year] = /^(\d{2})\.(\d{4})=100$/.exec(basis) ?? [];
      return month && year
        ? values.map(({ indexDate, indexValue }) => ({
            base: `${year}-${month}`,
            month: String(indexDate).replace(/^(\d{4})(\d{2})01$/, "$1-$2"),
            value: indexValue.toFixed(1),
          }))
        : [];
    }),
  );

/** The Bundesbank's file of the German index (CSV): some lines about it, then one a month. */
export function parseGermanIndex(csv: string): IndexValue[] {
  const lines = csv.split(/\r?\n/).map((line) => line.split(","));
  const base = /^(\d{4})=100$/.exec(lines.find(([name]) => name === "unit")?.[1] ?? "")?.[1];
  const months = lines.filter(([name]) => /^\d{4}-/.test(name ?? ""));
  return checked(base ? months.map(([month = "", value = ""]) => ({ base, month, value })) : []);
}
