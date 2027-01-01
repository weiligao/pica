# Emergency plan

For whoever runs Pica: what to do if somebody else may have got in, or a key may have leaked. Stop first, look into it after.

| What happened | Do this |
|---|---|
| Somebody else may be in Pica, or you don't know what happened | All steps, 1 to 6 |
| The data was damaged or deleted | 1 and 2 **within 6 hours**, then the rest |
| A key leaked, but nobody got in | Only its row in step 4, then step 5 |
| A family member lost a device | Nothing here: they remove its passkey under "Profil", or use their recovery code on `/recover` |
| A statement was imported wrongly | Nothing here: undo it on its page |

## 1. Take Pica offline

[Vercel](https://vercel.com/dashboard) → project → Settings → General → **Pause Project**. Nobody gets in anymore, and the import and the daily jobs stop. Nothing is deleted.

If your own accounts may be affected, first change their passwords and sign out all other devices there: Microsoft, GitHub, Vercel, Neon, Claude.

## 2. Bring the data back, if it was damaged

[Neon](https://console.neon.tech) → production project → Backup & restore: choose a time before the damage. The free plan goes back 6 hours. Neon keeps the state from before as a branch of its own; delete it once all is well.

Always before steps 3 and 4, because old sessions and passkeys come back with the data. If a release changed the database since that time, run its "Migrate the database" job on GitHub again before step 6.

## 3. Lock everybody out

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

Note the codes and close the page. Each works once and is replaced by a new one when it is used. Look at the names: if somebody is there who doesn't belong, remove them in step 6.

## 4. Replace the keys

Nothing that was in the old deployment counts anymore after this. Save each value where the table says, never in a chat, an e-mail or the repository.

| Key | How |
|---|---|
| `APP_DATABASE_URL` | Neon → Roles → `pica_web` → Reset password. Then Connect → `pica_web`, pooled, and save the address in Vercel |
| `DATABASE_URL` | The same for the owner, `neondb_owner`, but **not** pooled. Save it on GitHub → Settings → Environments → `Release` |
| `IMPORT_KEY_HASH` | `npm run connection-key`. The hash goes into Vercel, the key into Claude's connector. To only switch the import off, delete the variable |
| `CRON_SECRET` | `openssl rand -hex 32`, into Vercel |
| `VERCEL_TOKEN` | Vercel → Account Settings → Tokens: delete the old ones, make two new ones for this project. Save them on GitHub in the environments `Production` and `Preview` |
| `RELEASE_APP_PRIVATE_KEY` | GitHub → Settings → Developer settings → GitHub Apps → the app: make a new key, delete the old one. Save it in the environment `Release` |
| `CLAUDE_CODE_OAUTH_TOKEN` | `claude setup-token`, as a secret of the repository |
| `PREVIEW_DATABASE_URL` | Like `DATABASE_URL`, in the previews' Neon project. Only made-up data is there, so this can wait |

**Leave `ACCOUNT_NUMBER_KEY` as it is.** With a new one, Pica no longer recognizes any account. It opens nothing by itself: it only helps somebody who also has a copy of the database to guess account numbers.

## 5. Deploy

Vercel → Deployments → the current production deployment → ⋯ → **Redeploy**. Only a new deployment gets the new values.

## 6. Go online again

1. Vercel → Settings → General → **Resume Project**. It takes a few minutes.
2. Sign in on `/recover` with your code from step 3, and keep the new code it shows.
3. Look at "Familie", at the accounts and at the last imports for anything you don't know.
4. Give the others their codes, in person or by phone.
5. Run the import by hand once.

If a flaw in Pica was the way in, stay offline until a release fixes it. Report it as [SECURITY.md](../SECURITY.md) says, without any real data.
