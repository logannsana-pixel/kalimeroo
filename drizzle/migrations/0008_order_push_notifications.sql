CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE INDEX push_subscriptions_user_idx ON public.push_subscriptions(user_id);
CREATE POLICY "Own subscriptions select" ON public.push_subscriptions FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own subscriptions insert" ON public.push_subscriptions FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own subscriptions update" ON public.push_subscriptions FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own subscriptions delete" ON public.push_subscriptions FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.push_log (
  order_id uuid NOT NULL,
  event text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, event)
);
GRANT ALL ON public.push_log TO service_role;
ALTER TABLE public.push_log ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.notify_order_push()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_order uuid;
BEGIN
  v_order := CASE WHEN TG_TABLE_NAME = 'orders' THEN NEW.id ELSE NEW.order_id END;
  BEGIN
    PERFORM net.http_post(
      url := 'https://mhzkswyaeyzpxarnatbb.supabase.co/functions/v1/order-push',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('order_id', v_order)
    );
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_order_push() FROM public, anon, authenticated;

CREATE TRIGGER orders_push_insert AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.notify_order_push();
CREATE TRIGGER orders_push_status AFTER UPDATE OF status ON public.orders FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.notify_order_push();
CREATE TRIGGER order_payments_push AFTER UPDATE OF status ON public.order_payments FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'paid') EXECUTE FUNCTION public.notify_order_push();