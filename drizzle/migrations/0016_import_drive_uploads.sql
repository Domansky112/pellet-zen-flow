CREATE TABLE public.import_drive_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text NOT NULL UNIQUE,
  month text NOT NULL,
  drive_file_id text NOT NULL,
  file_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.import_drive_uploads TO authenticated;
GRANT ALL ON public.import_drive_uploads TO service_role;
ALTER TABLE public.import_drive_uploads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage drive uploads" ON public.import_drive_uploads
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));