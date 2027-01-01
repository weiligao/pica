import { expect, it } from "vitest";
import { parseEcbRates } from "./ecb-rates";

/** The form of the European Central Bank's files, with made-up rates. */
const file = (days: string) => `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
<gesmes:subject>Reference rates</gesmes:subject><gesmes:Sender><gesmes:name>European Central Bank</gesmes:name></gesmes:Sender>
<Cube>${days}</Cube></gesmes:Envelope>`;

it("reads every day and currency", () => {
  const xml = file(`<Cube time="2026-11-30"><Cube currency="CHF" rate="0.95"/><Cube currency="JPY" rate="160"/></Cube>
    <Cube time='2026-11-27'>
      <Cube currency='CHF' rate='0.9512' />
    </Cube>`);
  expect(parseEcbRates(xml)).toEqual([
    { day: "2026-11-30", perEuro: { CHF: "0.95", JPY: "160" } },
    { day: "2026-11-27", perEuro: { CHF: "0.9512" } },
  ]);
});

it.each([
  ["another page", "<html></html>"],
  ["no days", file("")],
  ["a day without rates", file(`<Cube time="2026-11-30"></Cube>`)],
  ["something else than a number", file(`<Cube time="2026-11-30"><Cube currency="CHF" rate="N/A"/></Cube>`)],
  ["a rate of zero", file(`<Cube time="2026-11-30"><Cube currency="CHF" rate="0.00"/></Cube>`)],
  ["more decimals than are stored", file(`<Cube time="2026-11-30"><Cube currency="CHF" rate="0.1234567"/></Cube>`)],
  [
    "one rate that can't be read",
    file(`<Cube time="2026-11-30"><Cube currency="CHF" rate="1"/><Cube currency="USD"/></Cube>`),
  ],
  ["half a file", file(`<Cube time="2026-11-30"><Cube currency="CHF" rate="1"/></Cube><Cube time="2026-11-27">`)],
])("refuses %s", (_, xml) => {
  expect(() => parseEcbRates(xml)).toThrow("Not the expected exchange rates");
});
