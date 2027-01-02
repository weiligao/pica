"use client";

import Link from "next/link";
import { useState } from "react";
import { documentKind, documentKindName } from "@/lib/document-text";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { DocumentStatus, OtherKind } from "@/lib/import/document";
import { Select } from "./Select";
import { field, heading, hint, list, secondaryButton } from "./styles";

const ALL = "all";
const AT_ONCE = 50;

interface Document {
  id: string;
  name: string;
  status: DocumentStatus;
  kind: OtherKind | null;
  /** Null if nobody knows which day it is about. */
  year: string | null;
  /** Ready to show. */
  date: string;
}

/** Files that wait, then the others by year, some at a time. They come newest first. */
export function DocumentList({ documents, messages: m }: { documents: Document[]; messages: Messages }) {
  const [kind, setKind] = useState<string>(ALL);
  const [text, setText] = useState("");
  const [count, setCount] = useState(AT_ONCE);
  const texts = m.documents;
  const kinds = new Map(documents.map((document) => [documentKind(document), documentKindName(document, m)]));
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const found = documents
    .filter(
      (document) =>
        (kind === ALL || documentKind(document) === kind) &&
        words.every((word) => document.name.toLowerCase().includes(word)),
    )
    .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  const groups = Map.groupBy(found.slice(0, count), ({ status, year }) =>
    status === "pending" ? texts.waiting : (year ?? texts.withoutDay),
  );

  if (documents.length === 0) {
    return <p className={hint}>{texts.empty}</p>;
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="block text-sm font-medium text-rock-900">{texts.search}</span>
          <input
            type="search"
            className={field}
            value={text}
            autoComplete="off"
            onChange={(event) => {
              setText(event.target.value);
              setCount(AT_ONCE);
            }}
          />
        </label>
        {kinds.size > 1 && (
          <div className="space-y-1">
            <label htmlFor="kind" className="block text-sm font-medium text-rock-900">
              {texts.kind}
            </label>
            <Select
              id="kind"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value);
                setCount(AT_ONCE);
              }}
            >
              <option value={ALL}>{texts.allKinds}</option>
              {[...kinds]
                .sort(([, a], [, b]) => a.localeCompare(b, m.locale))
                .map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
            </Select>
          </div>
        )}
      </div>
      <p role="status" className={`${hint} empty:hidden`}>
        {found.length === 0 && texts.noneFound}
      </p>
      {[...groups].map(([title, some]) => (
        <section key={title} className="space-y-3">
          <h2 className={heading}>{title}</h2>
          <ul className={list}>
            {some.map((document) => (
              <li key={document.id}>
                <Link
                  href={localePath(m.locale, `/documents/${document.id}`)}
                  prefetch={false}
                  className="block px-4 py-3 text-sm break-words text-rock-800 hover:bg-rock-100"
                >
                  <span className="block font-medium text-rock-900">{document.name}</span>{" "}
                  <span className="block text-rock-600">
                    {documentKindName(document, m)} · {document.date}
                  </span>{" "}
                  {/* One that waits is below a heading that says so. */}
                  {document.status !== "filed" && document.status !== "pending" && (
                    <span className="block text-rock-600">{m.documentStatus[document.status]}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {found.length > count && (
        <button type="button" className={secondaryButton} onClick={() => setCount(count + AT_ONCE)}>
          {texts.more}
        </button>
      )}
    </div>
  );
}
