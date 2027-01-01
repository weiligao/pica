-- Names of folders and files are English from now on. Somebody renames the folders in OneDrive by hand once; files keep
-- their names.
-- Changes: accounts.file_label, documents.folder, documents.filed_folder
DO $$
DECLARE
  word record;
BEGIN
  FOR word IN
    SELECT * FROM (VALUES
      ('Privatkonto', 'Checking account'), ('Sparkonto', 'Savings account'), ('Festgeld', 'Time deposit'),
      ('Kreditkarte', 'Credit card'), ('Wertschriftendepot', 'Securities account'), ('Vorsorgekonto', 'Pension account'),
      ('Pensionskasse', 'Pension fund'), ('Lebensversicherung', 'Life insurance'), ('Hypothek', 'Mortgage'),
      ('Kredit', 'Loan'), ('Konto', 'Account')
    ) AS words (german, english)
  LOOP
    UPDATE accounts SET file_label = regexp_replace(file_label, '^' || word.german || ' ', word.english || ' ')
      WHERE file_label LIKE word.german || ' %';
    UPDATE documents SET
      folder = regexp_replace(folder, '^(Banken/[^/]+/)' || word.german || ' ', '\1' || word.english || ' '),
      filed_folder = regexp_replace(filed_folder, '^(Banken/[^/]+/)' || word.german || ' ', '\1' || word.english || ' ');
  END LOOP;
  UPDATE documents SET
    folder = regexp_replace(folder, '^(Banken/[^/]+(/[^/]+)?)/Dokumente/', '\1/Documents/'),
    filed_folder = regexp_replace(filed_folder, '^(Banken/[^/]+(/[^/]+)?)/Dokumente/', '\1/Documents/');
  FOR word IN
    SELECT * FROM (VALUES
      ('Banken', 'Banks'), ('Duplikate', 'Duplicates'), ('Dokumente', 'Documents'), ('Steuern', 'Taxes'),
      ('Immobilien', 'Properties'), ('Lohn', 'Salary'), ('Rechnungen', 'Invoices'), ('Vorsorge', 'Pensions')
    ) AS words (german, english)
  LOOP
    UPDATE documents SET
      folder = regexp_replace(folder, '^' || word.german || '(/|$)', word.english || '\1'),
      filed_folder = regexp_replace(filed_folder, '^' || word.german || '(/|$)', word.english || '\1');
  END LOOP;
END
$$;
