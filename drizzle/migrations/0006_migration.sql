CREATE OR REPLACE FUNCTION public.get_order_contacts(p_ids uuid[])
RETURNS TABLE(id uuid, full_name text, phone text, latitude double precision, longitude double precision, driver_rating numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.full_name, p.phone,
    CASE WHEN EXISTS (SELECT 1 FROM orders o WHERE o.user_id = auth.uid() AND o.delivery_driver_id = p.id AND o.status NOT IN ('delivered','cancelled')) THEN p.latitude END,
    CASE WHEN EXISTS (SELECT 1 FROM orders o WHERE o.user_id = auth.uid() AND o.delivery_driver_id = p.id AND o.status NOT IN ('delivered','cancelled')) THEN p.longitude END,
    p.driver_rating
  FROM profiles p
  WHERE p.id = ANY(p_ids) AND auth.uid() IS NOT NULL AND (
    p.id = auth.uid()
    OR has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM orders o LEFT JOIN restaurants r ON r.id = o.restaurant_id
      WHERE (o.user_id = p.id OR o.delivery_driver_id = p.id)
        AND (o.user_id = auth.uid() OR o.delivery_driver_id = auth.uid() OR r.owner_id = auth.uid()
             OR (o.status = 'pickup_pending' AND o.delivery_driver_id IS NULL AND has_role(auth.uid(),'delivery_driver')))
    )
    OR EXISTS (SELECT 1 FROM messages m WHERE (m.sender_id = p.id AND m.receiver_id = auth.uid()) OR (m.receiver_id = p.id AND m.sender_id = auth.uid()))
  );
$$;
REVOKE ALL ON FUNCTION public.get_order_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_order_contacts(uuid[]) TO authenticated;