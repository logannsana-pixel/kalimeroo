ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS prep_delay_minutes integer NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_unreachable_at timestamptz;

CREATE TABLE public.order_delivery_codes (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  code text NOT NULL DEFAULT lpad(floor(random()*10000)::int::text,4,'0'),
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.order_delivery_codes TO authenticated;
GRANT ALL ON public.order_delivery_codes TO service_role;
ALTER TABLE public.order_delivery_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customer reads own delivery code" ON public.order_delivery_codes FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id=order_id AND o.user_id=auth.uid()));

INSERT INTO public.order_delivery_codes(order_id) SELECT id FROM public.orders WHERE status NOT IN ('delivered','cancelled') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_delivery_code() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN INSERT INTO public.order_delivery_codes(order_id) VALUES (NEW.id) ON CONFLICT DO NOTHING; RETURN NEW; END $$;
CREATE TRIGGER orders_delivery_code AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.create_delivery_code();

CREATE OR REPLACE FUNCTION public.driver_cash_status(p_driver uuid DEFAULT auth.uid())
RETURNS TABLE(cash_in_hand numeric, cash_cap numeric) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT
    greatest(0, coalesce((SELECT sum(p.due_on_delivery) FROM orders o JOIN order_payments p ON p.order_id=o.id WHERE o.delivery_driver_id=p_driver AND o.status='delivered'),0)
     - coalesce((SELECT sum(amount) FROM transactions WHERE entity_type='driver' AND entity_id=p_driver AND transaction_type='driver_cash_deposit'),0)),
    coalesce((SELECT (value #>> '{}')::numeric FROM platform_settings WHERE key='driver_cash_cap'), 35000)
  WHERE p_driver = auth.uid() OR has_role(auth.uid(),'admin');
$$;
REVOKE EXECUTE ON FUNCTION public.driver_cash_status(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.driver_cash_status(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_order_relations() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_cash numeric; v_cap numeric;
BEGIN
  IF auth.uid() IS NULL OR has_role(auth.uid(),'admin') THEN RETURN NEW; END IF;
  IF NEW.status='delivered' AND OLD.status<>'delivered' AND coalesce(current_setting('app.delivery_rpc',true),'')<>'on' THEN
    RAISE EXCEPTION 'Code de livraison requis';
  END IF;
  IF NEW.delivery_driver_id IS NOT NULL AND OLD.delivery_driver_id IS NULL THEN
    SELECT greatest(0, coalesce((SELECT sum(p.due_on_delivery) FROM orders o JOIN order_payments p ON p.order_id=o.id WHERE o.delivery_driver_id=NEW.delivery_driver_id AND o.status='delivered'),0)
      - coalesce((SELECT sum(amount) FROM transactions WHERE entity_type='driver' AND entity_id=NEW.delivery_driver_id AND transaction_type='driver_cash_deposit'),0)),
      coalesce((SELECT (value #>> '{}')::numeric FROM platform_settings WHERE key='driver_cash_cap'),35000) INTO v_cash, v_cap;
    IF v_cash >= v_cap THEN RAISE EXCEPTION 'Plafond d’espèces atteint : reversez vos encaissements pour reprendre des courses'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_order_relations BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.guard_order_relations();

CREATE OR REPLACE FUNCTION public.complete_delivery(p_order uuid, p_code text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_code public.order_delivery_codes%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM orders WHERE id=p_order AND delivery_driver_id=auth.uid() AND status IN ('picked_up','delivering')) THEN RAISE EXCEPTION 'Commande introuvable'; END IF;
  SELECT * INTO v_code FROM order_delivery_codes WHERE order_id=p_order FOR UPDATE;
  IF FOUND THEN
    IF v_code.attempts >= 5 THEN RAISE EXCEPTION 'Trop d’essais : contactez le support Kalimero'; END IF;
    IF v_code.code <> trim(coalesce(p_code,'')) THEN
      UPDATE order_delivery_codes SET attempts=attempts+1 WHERE order_id=p_order;
      RETURN;
    END IF;
  END IF;
  PERFORM set_config('app.delivery_rpc','on',true);
  UPDATE orders SET status='delivered' WHERE id=p_order;
  PERFORM set_config('app.delivery_rpc','off',true);
END $$;
REVOKE EXECUTE ON FUNCTION public.complete_delivery(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_delivery(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.add_prep_delay(p_order uuid, p_minutes integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid;
BEGIN
  IF p_minutes NOT IN (5,10,15,20,30) THEN RAISE EXCEPTION 'Durée invalide'; END IF;
  UPDATE orders o SET prep_delay_minutes = least(120, prep_delay_minutes + p_minutes)
  FROM restaurants r WHERE o.id=p_order AND r.id=o.restaurant_id AND r.owner_id=auth.uid() AND o.status IN ('pending','accepted','confirmed','preparing')
  RETURNING o.user_id INTO v_user;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Commande introuvable'; END IF;
  INSERT INTO notifications(user_id,order_id,type,title,message) VALUES (v_user,p_order,'order_delay','Petit retard en cuisine','Votre commande aura environ '||p_minutes||' minutes de retard. Merci de votre patience !');
END $$;
REVOKE EXECUTE ON FUNCTION public.add_prep_delay(uuid,integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_prep_delay(uuid,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_customer_unreachable(p_order uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid;
BEGIN
  UPDATE orders SET customer_unreachable_at = now()
  WHERE id=p_order AND delivery_driver_id=auth.uid() AND status IN ('picked_up','delivering')
  RETURNING user_id INTO v_user;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Commande introuvable'; END IF;
  INSERT INTO notifications(user_id,order_id,type,title,message) VALUES (v_user,p_order,'driver_waiting','Votre livreur est arrivé','Le livreur vous attend et n’arrive pas à vous joindre. Sortez ou rappelez-le dans les 8 minutes.');
END $$;
REVOKE EXECUTE ON FUNCTION public.mark_customer_unreachable(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_customer_unreachable(uuid) TO authenticated;