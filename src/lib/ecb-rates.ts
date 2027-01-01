import { RATE_FORMAT, type Rates } from "./currency";

const DAY = /<Cube time=["'](\d{4}-\d{2}-\d{2})["']>([\s\S]*?)<\/Cube>/g;
const RATE = /<Cube currency=["']([A-Z]{3})["'] rate=["']([\d.]+)["']\s*\/>/g;
const count = (text: string, part: string) => text.split(part).length - 1;

/** The days in a file of the European Central Bank's euro reference rates (XML). Throws if anything in it isn't as expected. */
export function parseEcbRates(xml: string): Rates[] {
  const days = [...xml.matchAll(DAY)].map(([, day = "", rates = ""]) => ({
    day,
    perEuro: Object.fromEntries([...rates.matchAll(RATE)].map(([, currency = "", rate = ""]) => [currency, rate])),
  }));
  const all = days.flatMap(({ perEuro }) => Object.values(perEuro));
  if (
    days.length === 0 ||
    days.some(({ perEuro }) => Object.keys(perEuro).length === 0) ||
    days.length !== count(xml, "time=") ||
    all.length !== count(xml, "currency=") ||
    !all.every((rate) => RATE_FORMAT.test(rate) && /[1-9]/.test(rate))
  ) {
    throw new Error("Not the expected exchange rates");
  }
  return days;
}
