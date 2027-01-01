"use client";

import Link from "next/link";
import { useState } from "react";
import { documentKind, documentKindName } from "@/lib/document-text";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { DocumentStatus, OtherKind } from "@/lib/import/document";
import { field, hint, list, secondaryButton } from "./styles";

const ALL = "all";
const AT_ONCE = 50;

/** Files by kind, some at a time. `date` is ready to show. */
export function DocumentList({
  documents,
  messages: m,
}: {
  documents: { id: string; name: string; status: DocumentStatus; kind: OtherKind | null; date: string }[];
  messages: Messages;
}) {
  const [kind, setKind] = useState<string>(ALL);
  const [count, setCount] = useState(AT_ONCE);
  const texts = m.documents;
  const kinds = new Map(documents.map((document) => [documentKind(document), documentKindName(document, m)]));
  const ofKind = documents.filter((document) => kind === ALL || documentKind(document) === kind);

  if (documents.length === 0) {
    return <p className={hint}>{texts.empty}</p>;
  }
  return (
    <div className="space-y-3">
      {kinds.size > 1 && (
        <div className="space-y-1">
          <label htmlFor="kind" className="block text-sm font-medium text-rock-900">
            {texts.kind}
          </label>
          <select
            id="kind"
            className={field}
            value={kind}
            onChange={(event) => {
              setKind(event.target.value);
              setCount(AT_ONCE);
            }}
          >
            <option value={ALL}>{texts.allKinds}</option>
            {[...kinds].map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
      <ul className={list}>
        {ofKind.slice(0, count).map((document) => (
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
              {document.status !== "filed" && (
                <span className={`block ${document.status === "pending" ? "text-alert" : "text-rock-600"}`}>
                  {m.documentStatus[document.status]}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {ofKind.length > count && (
        <button type="button" className={secondaryButton} onClick={() => setCount(count + AT_ONCE)}>
          {texts.more}
        </button>
      )}
    </div>
  );
}
