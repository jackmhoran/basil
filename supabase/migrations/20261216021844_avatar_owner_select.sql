-- Storage list/remove need SELECT on the object, even in a public bucket.
-- Without this, replacing an avatar or deleting an account leaves the old avatar file behind.
create policy "read own avatar objects" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
