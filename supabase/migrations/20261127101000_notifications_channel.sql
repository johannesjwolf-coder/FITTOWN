-- Benachrichtigungen laufen über einen PRIVATEN Realtime-Kanal `notifications:<user_id>` (Projekt erlaubt nur
-- private Kanäle). Postgres-Changes werden zusätzlich über die RLS der Tabelle public.notifications gefiltert;
-- diese Policy erlaubt nur, dem eigenen Kanal beizutreten. Schreiben (Broadcast) ist nicht erlaubt.
drop policy if exists fittown_own_notifications_read on realtime.messages;
create policy fittown_own_notifications_read on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() = 'notifications:' || (select auth.uid())::text
  );
