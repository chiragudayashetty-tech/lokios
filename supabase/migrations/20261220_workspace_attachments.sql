insert into storage.buckets (id, name, public, file_size_limit)
values ('workspace-attachments', 'workspace-attachments', false, 10485760)
on conflict (id) do nothing;

create policy "workspace attachments read own"
on storage.objects for select to authenticated
using (bucket_id = 'workspace-attachments' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "workspace attachments upload own"
on storage.objects for insert to authenticated
with check (bucket_id = 'workspace-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
