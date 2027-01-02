import { describe, expect, it } from "vitest";
import { shortenNumbers } from "./numbers";
import { ibansIn, numbersOfPayments } from "./payment-numbers";

/** With its check digits, worked out here: a complete number doesn't belong in the repository. */
function checked(country: string, rest: string, code = ""): string {
  const digits = [...`${rest}${country}00`].map((character) => parseInt(character, 36)).join("");
  return country + String(98 - Number(BigInt(digits) % BigInt(97))).padStart(2, "0") + code + rest;
}
const SHOP = checked("DE", "500105170000012345");
const OWN = checked("DE", "500105170000088345");
const TENANT = checked("CH", "00000000000005679");
const CREDITOR = checked("DE", "00000012345", "ZZZ");
const CREDITOR_VALUE = CREDITOR.replace("ZZZ", "");
/** Its last digit is the check digit. */
const QR = `${"0".repeat(18)}123456786`;

/** As an import stores it. */
const numbersOf = (document: string, text: string) =>
  numbersOfPayments(document, [{ text: shortenNumbers(text), isOwn: (iban) => iban === OWN }])[0];

describe("the other account", () => {
  it.each([
    ["in groups", TENANT.replace(/(.{4})/g, "$1 ").trim()],
    ["without spaces", TENANT],
    ["broken over two lines", `${TENANT.slice(0, 15)}\n ${TENANT.slice(15)}`],
  ])("is found %s", (_how, printed) => {
    const expected = [{ kind: "account", value: TENANT }];
    expect(numbersOf(`Rent\nIBAN: ${printed} BIC: XX\n1'800.00`, `Rent IBAN: ${TENANT} BIC: XX`)).toEqual(expected);
    expect(numbersOf(`Rent\nIBAN: ${printed} BIC: XX\n1'800.00`, `Rent IBAN: ${printed} BIC: XX`)).toEqual(expected);
  });

  it("is never the payment's own, one with a wrong check digit, or one of another payment", () => {
    const wrong = `${SHOP.slice(0, -1)}6`;
    expect(numbersOf(`Account ${OWN}\nShop`, `Shop ${OWN}`)).toEqual([]);
    expect(numbersOf(`Shop ${wrong}`, `Shop ${wrong}`)).toEqual([]);
    expect(numbersOf(`Shop ${SHOP}\nKiosk 04.11.2026`, "Kiosk 04.11.2026")).toEqual([]);
  });

  it("is left out if two end alike", () => {
    const alike = checked("DE", "500105179990012345");
    expect(numbersOf(`Shop ${SHOP}\nKiosk ${alike}`, `Shop ${SHOP}`)).toEqual([]);
  });
});

describe("a direct debit", () => {
  const printed = (mandate: string) => `WEG Sample EREF: 26-02/7 MREF: ${mandate} CRED: ${CREDITOR} ABWA: WEG Sample`;

  it("has its creditor, its mandate and its reference, whatever line breaks the document has", () => {
    const text = printed("HOUSE0070");
    const broken = text
      .replace("HOUSE", "HO\n USE")
      .replace("CRED", "CRE\nD")
      .replace(/345 ABWA/, "3\n 45 ABWA");
    expect(numbersOf(`${broken}\n04.11. Next payment`, text)).toEqual([
      { kind: "reference", value: "26027" },
      { kind: "mandate", value: "HOUSE0070" },
      { kind: "creditor", value: CREDITOR_VALUE },
    ]);
  });

  it("tells two contracts with the same company apart, also by a long mandate", () => {
    const [first, second] = ["4400000001D5500000000088345", "4400000002D5500000000088345"];
    const document = `${printed(first)}\n${printed(second)}\n${OWN}`;
    expect(numbersOf(document, printed(first))).toContainEqual({ kind: "mandate", value: first });
    expect(numbersOf(document, printed(second))).toContainEqual({ kind: "mandate", value: second });
    expect(numbersOf(document, printed(second))?.filter(({ kind }) => kind === "account")).toEqual([]);
  });

  it("doesn't take the business code for a part of the creditor", () => {
    const other = CREDITOR.replace("ZZZ", "ABC");
    expect(numbersOf(`CRED: ${other}`, `CRED: ${other}`)).toEqual([{ kind: "creditor", value: CREDITOR_VALUE }]);
  });
});

describe("a payment reference", () => {
  it("ends where the payment's text ends, though the document goes on", () => {
    expect(numbersOf("Rent EREF: 000000001234 04.11. 04.11. Card payment 12.00", "Rent EREF: 000000001234")).toEqual([
      { kind: "reference", value: "000000001234" },
    ]);
  });

  it("is that of a QR bill, or an international one", () => {
    const expected = { kind: "reference", value: QR };
    expect(numbersOf(`Phone\nQRR\n${QR}\n1 mal`, `Phone QRR ${QR} 1 mal`)).toEqual([expected]);
    expect(numbersOf(`Phone ${QR.replace(/(?<=^.{2})|(?=(.{5})+$)/g, " ").trim()}`, `Phone ${QR}`)).toEqual([expected]);
    expect(numbersOf(`Phone ${QR.slice(0, -1)}7`, `Phone ${QR.slice(0, -1)}7`)).toEqual([]);
    const long = checked("RF", "000020261234");
    expect(numbersOf(`Power ${long}`, `Power ${long}`)).toEqual([{ kind: "reference", value: long }]);
  });

  it("isn't what banks print if there is none", () => {
    expect(numbersOf("Shop EREF: NOTPROVIDED", "Shop EREF: NOTPROVIDED")).toEqual([]);
  });
});

it("finds every IBAN of a document once", () => {
  expect(ibansIn(`${SHOP} ${SHOP}\n${TENANT} CH00 0000 0000 0000 0123 4`)).toEqual([SHOP, TENANT]);
});
