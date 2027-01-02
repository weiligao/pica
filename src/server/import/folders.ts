/** Which folders in the family's storage Claude imports from. Pica can't look into them. */
import "server-only";
import { importFolders } from "@/server/db/schema";
import { asOwner } from "./store";

export interface ImportFolders {
  /** The family's folder for finances, with the inbox in it. */
  folder: string | null;
  /** Another one for dry runs, such as with copies; null for the same. */
  dryRunFolder: string | null;
}

export const importFoldersNow = (): Promise<ImportFolders> =>
  asOwner(null, async (db) => {
    const { folder, dryRunFolder } = importFolders;
    const [folders] = await db.select({ folder, dryRunFolder }).from(importFolders);
    return folders ?? { folder: null, dryRunFolder: null };
  });

export const saveImportFolders = (userId: string, folders: ImportFolders) =>
  asOwner(userId, async (db) => {
    await db.insert(importFolders).values(folders).onConflictDoUpdate({ target: importFolders.id, set: folders });
  });
