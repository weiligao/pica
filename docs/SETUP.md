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

**You need:** accounts at GitHub, Vercel and Neon, OneDrive, and a Claude plan with [scheduled tasks in the cloud](https://code.claude.com/docs/en/routines). Protect each account with a passkey or a second factor: whoever gets into one of them gets close to your finances.

**How this guide keeps you safe:** every part gets only the access it needs, and no part is simply trusted. A document could hold hidden instructions for Claude, so Claude shouldn't be able to do harm even if it followed them:

| Part | Can | Can't |
|---|---|---|
| Claude | Read files in OneDrive, rename and move them, create folders, hand figures in to Pica | Delete, change or share files, send mail, see figures in Pica, reach other websites |
| Pica | Check and store what Claude hands in | Open your OneDrive |
| The key for Claude | Import, for 90 days | Show balances or payments, change settings |

The limits for Claude only hold if you set them as in steps 3 and 4.

## 1. Host Pica

1. Fork the repository.
2. Create the services as [Settings of the services](ARCHITECTURE.md#settings-of-the-services) describes: a Vercel project, two Neon projects, and the GitHub environments.
3. Store the values from [Environment variables](ARCHITECTURE.md#environment-variables). `APP_DATABASE_URL` and `IMPORT_KEY_HASH` come later.
4. Merge the release pull request that release-please opens. The migrations run and make the database user `pica_web`.
5. Before you approve the deployment on GitHub, give that user a password and store `APP_DATABASE_URL`: [Database user](ARCHITECTURE.md#database-user).
6. Approve the deployment, open `/setup` on your address and sign up with your `SETUP_CODE`. Then delete the code in Vercel.

## 2. Prepare the folder

1. In OneDrive, create a folder for your finances, and in it one named `Inbox`. New files go there, also in folders of their own; Claude leaves the empty folders.
2. In Pica, open "Settings", then "Set up import", and enter the path of the folder above `Inbox`, such as "Familie/Finanzen".

Only the owner sees this page. It can also hold another folder for dry runs.

## 3. Connect Claude

1. **Make a key:** `npm run connection-key` prints a key and its hash. Store the hash in Vercel as `IMPORT_KEY_HASH`, and redeploy.
2. **Connect Pica:** in Claude, open the [connectors](https://claude.ai/customize/connectors) and add a custom one for the web, with the address `https://<your address>/api/mcp/import`. Choose the sign-in method "API key", sent as "Authorization: Bearer", and paste the key. Paste it nowhere else, also not in a chat or in the settings of the cloud environment.
3. **Connect OneDrive:** add the connector [Microsoft 365](https://claude.com/docs/connectors/microsoft/365) and sign in with the account that has the folder.
4. **Limit what it can do,** right after connecting: open [your connectors](https://claude.ai/customize/connectors/yours), then "Microsoft 365", then "Tool permissions", and set each tool as below.

The key is valid for 90 days. Then repeat steps 1 and 2 with a new one.

### Permissions for Microsoft 365

Microsoft asks you to allow mail, calendar and all files together; you can't choose there. So the limits are set in Claude. The import needs only these five tools:

| Tool | What for | Set to |
|---|---|---|
| `sharepoint_folder_search` | Find the folder | Always allow |
| `read_resource` | List folders and get the PDFs | Always allow |
| `sharepoint_create_folder` | Create folders to file in | Needs approval |
| `sharepoint_move_item` | Move files | Needs approval |
| `sharepoint_rename_item` | Rename files | Needs approval |

The tools for OneDrive are called "sharepoint", too. Claude may show the names a little differently.

**Set everything else to "Blocked",** above all:

- **Files:** `sharepoint_delete_item`, `sharepoint_update_file`, `sharepoint_upload_file`, `sharepoint_copy_item` and `sharepoint_search`
- **Mail, calendar, contacts and Teams:** every tool, such as those that start with `outlook_` or `teams_`

Good to know:

- **"Needs approval" doesn't always ask:** in a scheduled run, an automatic check by Claude usually decides instead of you. It can miss something, which is why what the import doesn't need is blocked. If it does ask, the run waits for you: open it under "History".
- **What stays open:** `read_resource` can also read your mail, your calendar and files outside the finance folder, and the tools for moving and renaming reach all of your OneDrive. Claude has no narrower setting. The safest way is a Microsoft account of its own that holds only the finance folder.
- **They apply to all your chats,** not only to the import.
- **Look at the list again** now and then, such as with each new key: Claude can add tools.

## 4. Create the scheduled task

### The cloud environment

Claude works on a computer in the cloud, its "environment". Make one only for the import: at [claude.ai/code](https://claude.ai/code), open the menu for the environment under the message box and choose "New environment".

| Setting | Value | Why |
|---|---|---|
| Network access | Limited | "Full" would let Claude send data to any website |
| Allowed domains | Only your Pica address, without `https://`, such as `pica.example` | Claude sends the PDFs there. The connectors work without being listed |
| Allow package managers | Off | It opens many other addresses, also some where anybody can store files |
| Environment variables, network secrets, setup script | Empty | The import needs none |

### The repository

The task may ask for a GitHub repository, although the import needs none. Make a **private** one for this, with nothing but a README, and give Claude access [only to that one](https://github.com/apps/claude/installations/select_target). Never choose your copy of Pica or another public one: Claude can write to the repository of a task, and a fork of Pica is public.

### The task

Create it at [claude.ai/code/routines](https://claude.ai/code/routines) (Claude used to call them routines):

- **Instructions:** the prompt below. "Set up import" has it to copy.
- **Trigger:** only a schedule, such as daily.
- **Repository and cloud environment:** the two from above.
- **Connectors** (under "Advanced settings"): only Pica and Microsoft 365. Claude includes all you have, so remove every other one. With one that can send or publish something, hidden instructions in a document could make Claude pass on what it reads.

```text
Import the new files with Pica's connector. Start with find_inbox and follow exactly what Pica says. At the end, report what happened to each file, without amounts, account numbers or names of people.
```

The prompt needs no folder and no more details: Pica tells Claude the folder, each step, and whether it is a dry run. It also works in a cloud session with the same environment, repository and connectors.

**Once, if you imported statements before January 3, 2027:** Pica now also keeps unreadable check values of the IBANs and references of payments. To add them, give Claude this text. Nothing is imported, renamed or moved.

```text
Use Pica's connector. Start with find_inbox, but don't import anything. List all PDFs in the folder "Banks" next to the inbox, with its subfolders, and call send_again with them, at most 200 at a time. Send the files it names as it says. At the end, report how many were done, and what happened to the others.
```

**Check the first runs:** open them under "History" and read what Claude did. A run contains what Claude read in your statements, so never share it, and delete it when you no longer need it.

## 5. Try it with a dry run

In a dry run, Pica checks everything and imports nothing. "Settings", then "Dry run", lists the steps, such as blocking the three tools that change files meanwhile.

1. Start with made-up documents: `npm run sample-documents -- <folder>` writes some. Put them in the inbox.
2. Start the dry run in Pica, then the task in Claude with "Run now", and read the report in Pica.
3. Do the same with copies of a few real documents.
4. Take the files out of the inbox, then end the dry run and set the three tools back to "Needs approval". Whatever is still in the inbox is really imported next time.

## 6. Invite your family

1. "Settings" makes an invitation link for one person, valid 7 days. Whoever joins sees everything.
2. Choose under "Accounts" whose each account is. Until then, its owner is open.

## After an update

If the [changelog](../CHANGELOG.md) names something new in the import, disconnect Pica in Claude and connect it again. Claude may otherwise keep the old tools and instructions.

## If something doesn't work

| What you see | What to do |
|---|---|
| Claude doesn't know one of Pica's tools, such as `send_files`, or skips folders in the inbox | Disconnect Pica in Claude and connect it again |
| Claude can't find the folder | Compare its path with the one in "Set up import", also after renaming it |
| Claude can't send the PDFs | Allow your Pica address in the cloud environment (step 4) |
| Claude has no tool to read the PDFs | Switch on "Allow package managers" in the environment for that run, so that it can install one, then off again |
| A run waits and does nothing | Open it under "History": it may ask for your approval |
| Pica refuses the connection | The key has expired, or its hash isn't deployed yet (step 3) |
| A key leaked, or Claude did something it shouldn't | [EMERGENCY.md](EMERGENCY.md) |
