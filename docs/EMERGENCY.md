# Emergency plan

For whoever runs Pica: what to do if somebody else may have got in, or a key may have leaked. Stop first, look into it after.

Tried on January 1, 2027, without step 2 and with only some of the keys: about 11 minutes until the new deployment was online.

| What happened | Do this |
|---|---|
| Somebody else may be in Pica, or you don't know what happened | All steps, 1 to 7 |
| The data was damaged or deleted | 1 and 2 **within 6 hours**, then the rest |
| A key leaked, but nobody got in | Only its row in step 3 or 5, then **Redeploy** as in step 6. Pausing isn't needed |
| Claude did something it shouldn't, such as moving files that aren't yours to import | [Stop Claude](#stop-claude) |
| A family member lost a device | Nothing here: they remove its passkey under "Profile", or use their recovery code on `/recover` |
| A statement was imported wrongly | Nothing here: undo it on its page |

## 1. Take Pica offline

[Vercel](https://vercel.com/dashboard) → project → Settings → General → **Pause Project**. Nobody gets in anymore, and the import and the daily jobs stop. Nothing is deleted.

If your own accounts may be affected, first change their passwords and sign out all other devices there: Microsoft, GitHub, Vercel, Neon, Claude.

## 2. Bring the data back, if it was damaged

[Neon](https://console.neon.tech) → production project → Backup & restore: choose a time before the damage. The free plan goes back 6 hours. Neon keeps the state from before as a branch of its own; delete it once all is well.

Always before steps 3 and 4, because old sessions and passkeys come back with the data. If a release changed the database since that time, run its "Migrate the database" job on GitHub again before step 6.

## 3. Replace the database passwords

Pausing Pica doesn't stop somebody who has an address of the database: they don't need Pica. So this comes before locking everybody out. In Neon's production project:

1. **Roles:** is there one you don't know? Apart from `pica_web`, `pica_app` and `neondb_owner`, delete it.
2. **Reset the password** of `pica_web` and of `neondb_owner`.
3. **Computes** → ⋯ → Restart compute. Connections that are still open with an old password end.
4. **Connect:** save the new addresses, never in a chat, an e-mail or the repository:

| Key | Address |
|---|---|
| `APP_DATABASE_URL` | `pica_web`, pooled. In Vercel, for production |
| `DATABASE_URL` | `neondb_owner`, **not** pooled. On GitHub → Settings → Environments → `Release` |

## 4. Lock everybody out

Neon → production project → SQL Editor. This ends every session, invitation and passkey, and gives each person a new recovery code:

```sql
BEGIN;
DELETE FROM sessions;
DELETE FROM invitations;
DELETE FROM ceremonies;
DELETE FROM uploads;
DELETE FROM passkeys;
WITH fresh AS (SELECT id, upper(replace(gen_random_uuid()::text, '-', '')) AS code FROM users)
UPDATE users SET recovery_code_hash = encode(sha256(convert_to(code, 'UTF8')), 'hex')
FROM fresh WHERE users.id = fresh.id
RETURNING name, code;
COMMIT;
```

Note the codes and close the page. Each works once and is replaced by a new one when it is used. Look at the names: if somebody is there who doesn't belong, remove them in step 7.

## 5. Replace the other keys

| Key | How |
|---|---|
| `IMPORT_KEY_HASH` | `npm run connection-key`. The hash goes into Vercel, the key into Claude's connector once Pica is online again. To only switch the import off, delete the variable |
| `CRON_SECRET` | `openssl rand -hex 32`, into Vercel |
| `PDF_PASSWORD_KEY` | `openssl rand -hex 32`, into Vercel. Then delete the saved passwords under "Passwords for PDFs" and type them in again. Who had the old key and a copy of the database knows them, so change them at the bank, if it allows that |
| `VERCEL_TOKEN` | Vercel → Account Settings → Tokens: delete the old ones, make two new ones for this project. Save them on GitHub in the environments `Production` and `Preview` |
| `RELEASE_APP_PRIVATE_KEY` | GitHub → Settings → Developer settings → GitHub Apps → the app: make a new key, delete the old one. Save it in the environment `Release` |
| `CLAUDE_CODE_OAUTH_TOKEN` | `claude setup-token`, as a secret of the repository |
| `PREVIEW_DATABASE_URL` | Like `DATABASE_URL` in step 3, in the previews' Neon project. Only made-up data is there, so this can wait |

**Leave `ACCOUNT_NUMBER_KEY` as it is.** With a new one, Pica no longer recognizes any account. It opens nothing by itself: it only helps somebody who also has a copy of the database to guess account numbers.

## 6. Go online again and deploy

If Pica is paused: Vercel deploys nothing until it is resumed, so that comes first. The old deployment is online for some minutes then, but with the old database password it can't read or change anything, and every page that needs the database shows an error.

1. Vercel → Settings → General → **Resume Project**, if it is paused.
2. At once: Vercel → Deployments → the current production deployment → ⋯ → **Redeploy**. Only a new deployment gets the new values. One that was tried while paused stays "Blocked" and can be ignored.

If a flaw in Pica was the way in, stay offline until a release that fixes it waits for its approval on GitHub. Then resume, and approve that deployment instead of redeploying. Report the flaw as [SECURITY.md](../SECURITY.md) says, without any real data.

## 7. Get back in

1. Sign in on `/recover` with your code from step 4, and keep the new code it shows.
2. Look at "Settings", at "Accounts" and at the newest files under "Documents" for anything you don't know.
3. Add a second passkey under "Profile": the old ones are gone. Delete them in your password manager too, or it keeps offering them.
4. Give the others their codes, in person or by phone.
5. Put the new import key into Claude's connector, and run the import by hand once.

## Stop Claude

Such as when a document held hidden instructions, or somebody else may be in your Claude account. This doesn't take Pica offline.

1. **Scheduled task:** turn it off or delete it at [claude.ai/code/routines](https://claude.ai/code/routines), and stop a run that is still going.
2. **OneDrive:** in Claude, open [your connectors](https://claude.ai/customize/connectors/yours), then "Microsoft 365", and choose "Disconnect". For a personal Microsoft account, also [remove Claude's access there](https://account.microsoft.com/privacy/app-access): disconnecting alone doesn't end it.
3. **Pica:** delete `IMPORT_KEY_HASH` in Vercel and choose **Redeploy** as in step 6. The old key is then useless.
4. **Claude account,** if somebody else may be in it: change how you sign in, and sign out all other devices.
5. **Look at what happened:** the run under "History" shows each step. Look for moved files in OneDrive and for deleted ones in its recycle bin. A wrong import is undone on the page of its document.
6. **Start again** with steps 3 and 4 of [SETUP.md](SETUP.md), with a new key and the permissions listed there.
