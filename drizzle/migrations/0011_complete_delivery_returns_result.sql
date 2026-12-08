DROP FUNCTION public.complete_delivery(uuid,text);
CREATE FUNCTION public.complete_delivery(p_order uuid, p_code text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_code public.order_delivery_codes%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM orders WHERE id=p_order AND delivery_driver_id=auth.uid() AND status IN ('picked_up','delivering')) THEN RAISE EXCEPTION 'Commande introuvable'; END IF;
  SELECT * INTO v_code FROM order_delivery_codes WHERE order_id=p_order FOR UPDATE;
  IF FOUND THEN
    IF v_code.attempts >= 5 THEN RAISE EXCEPTION 'Trop d’essais : contactez le support Kalimero'; END IF;
    IF v_code.code <> trim(coalesce(p_code,'')) THEN
      UPDATE order_delivery_codes SET attempts=attempts+1 WHERE order_id=p_order;
      RETURN false;
    END IF;
  END IF;
  PERFORM set_config('app.delivery_rpc','on',true);
  UPDATE orders SET status='delivered' WHERE id=p_order;
  PERFORM set_config('app.delivery_rpc','off',true);
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.complete_delivery(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_delivery(uuid,text) TO authenticated;