-- "Pending" is next to the inbox from now on, as Claude reads the inbox with its subfolders. Somebody moves the folder
-- in OneDrive by hand once.
-- Changes: documents.folder
UPDATE documents SET folder = 'Pending' WHERE folder = 'Inbox/Pending';
