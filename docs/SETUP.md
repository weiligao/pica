# Setting up Pica

How to host Pica for your family and let Claude import the statements. The hosting steps haven't been tried from scratch yet; if one is wrong, please open an issue.

```mermaid
flowchart LR
  you["You"] -->|"PDFs"| inbox["OneDrive<br>Inbox"]
  inbox -->|"reads"| claude["Claude<br>scheduled task"]
  claude -->|"figures and PDF"| pica["Pica<br>Vercel and Neon"]
  pica -->|"name and folder"| claude
  claude -->|"renames and moves"| folders["OneDrive<br>your folders"]
```

**You need:** accounts at GitHub, Vercel and Neon, OneDrive, and a Claude plan with [scheduled tasks in the cloud](https://code.claude.com/docs/en/routines).

## 1. Host Pica

1. Fork the repository.
2. Create the services as [Settings of the services](ARCHITECTURE.md#settings-of-the-services) describes: a Vercel project, two Neon projects, and the GitHub environments.
3. Store the values from [Environment variables](ARCHITECTURE.md#environment-variables). `APP_DATABASE_URL` and `IMPORT_KEY_HASH` come later.
4. Merge the release pull request that release-please opens. The migrations run and make the database user `pica_web`.
5. Before you approve the deployment on GitHub, give that user a password and store `APP_DATABASE_URL`: [Database user](ARCHITECTURE.md#database-user).
6. Approve the deployment, open `/setup` on your address and sign up with your `SETUP_CODE`. Then delete the code in Vercel.

## 2. Prepare the folder

1. In OneDrive, create a folder for your finances, and in it one named `Inbox`. New files go there, also in folders of their own; Claude leaves the empty folders.
2. In Pica, open "Einstellungen", then "Import einrichten", and enter the path of the folder above `Inbox`, such as "Familie/Finanzen".

Only the owner sees this page. It can also hold another folder for dry runs.

## 3. Connect Claude

1. **Make a key:** `npm run connection-key` prints a key and its hash. Store the hash in Vercel as `IMPORT_KEY_HASH`, and redeploy.
2. **Connect Pica:** in Claude, open the [connectors](https://claude.ai/customize/connectors) and add a custom one for the web, with the address `https://<your address>/api/mcp/import`. Choose the sign-in method "API key", sent as "Authorization: Bearer", and paste the key.
3. **Connect OneDrive:** add the connector [Microsoft 365](https://claude.com/docs/connectors/microsoft/365). It needs to read, rename and move files, and to create folders. Under "Tool permissions", set everything that shares or deletes files to "Blocked": a document could hold hidden instructions for Claude.

The key is valid for 90 days. Then repeat steps 1 and 2 with a new one.

## 4. Create the scheduled task

Create one at [claude.ai/code/routines](https://claude.ai/code/routines) (Claude used to call them routines):

- **Instructions:** the prompt below. "Import einrichten" has it to copy.
- **Trigger:** a schedule, such as daily.
- **Connectors:** only Pica and Microsoft 365. All others are included unless you remove them. With mail or another one that can send, hidden instructions in a document could make Claude pass on what it reads.
- **Cloud environment:** its network access has to allow your Pica address, as Claude sends the PDFs there. Under "Network access" choose "Limited" and add it to "Allowed domains".

```text
Importiere die neuen Dateien mit dem Connector von Pica. Beginne mit find_inbox und befolge genau, was Pica vorgibt. Berichte am Ende, was mit jeder Datei geschehen ist, ohne Beträge, Kontonummern und Namen von Personen.
```

The prompt needs no folder and no more details: Pica tells Claude the folder, each step, and whether it is a dry run. It also works in a cloud session with the same connectors and network access.

## 5. Try it with a dry run

In a dry run, Pica checks everything and imports nothing. "Einstellungen", then "Probelauf", lists the steps, such as which of Claude's tools to block meanwhile.

1. Start with made-up documents: `npm run sample-documents -- <folder>` writes some. Put them in the inbox.
2. Start the dry run in Pica, then the task in Claude with "Run now", and read the report in Pica.
3. Do the same with copies of a few real documents.
4. Take the files out of the inbox, then end the dry run and allow the tools again. Whatever is still in the inbox is really imported next time.

## 6. Invite your family

1. "Einstellungen", then "Familie", makes an invitation link for one person, valid 7 days. Whoever joins sees everything.
2. Choose under "Konten" whose each account is. Until then, its holder is open.

## If something doesn't work

| What you see | What to do |
|---|---|
| Claude doesn't know `find_inbox`, or skips folders in the inbox | Disconnect Pica in Claude and connect it again |
| Claude can't find the folder | Compare its path with the one in "Import einrichten", also after renaming it |
| Claude can't send the PDFs | Allow your Pica address in the cloud environment (step 4) |
| Pica refuses the connection | The key has expired, or its hash isn't deployed yet (step 3) |
| A key leaked | [EMERGENCY.md](EMERGENCY.md) |
