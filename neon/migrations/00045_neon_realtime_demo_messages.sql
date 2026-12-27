CREATE TABLE IF NOT EXISTS public.realtime_demo_messages (
  id uuid PRIMARY KEY,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS realtime_demo_messages_created_at_idx
  ON public.realtime_demo_messages (created_at DESC, id DESC);
