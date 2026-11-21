CREATE POLICY "Owners can view their restaurant preparation" ON public.restaurants FOR SELECT TO authenticated USING (owner_id = auth.uid());

CREATE OR REPLACE FUNCTION public.guard_partner_activation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_validated IS TRUE THEN RAISE EXCEPTION 'Activation réservée à l’équipe Kalimero'; END IF;
  ELSIF NEW.is_validated IS DISTINCT FROM OLD.is_validated
    OR NEW.validated_at IS DISTINCT FROM OLD.validated_at
    OR NEW.validated_by IS DISTINCT FROM OLD.validated_by THEN
    RAISE EXCEPTION 'Activation réservée à l’équipe Kalimero';
  END IF;
  IF TG_TABLE_NAME = 'restaurants' AND TG_OP = 'UPDATE' THEN
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Propriétaire non modifiable'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_partner_activation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_profile_activation BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_partner_activation();
CREATE TRIGGER guard_restaurant_activation BEFORE INSERT OR UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION public.guard_partner_activation();

ALTER POLICY "Delivery drivers can view available orders" ON public.orders TO authenticated USING (
  public.has_role(auth.uid(), 'delivery_driver')
  AND EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_validated IS TRUE)
  AND ((status='pickup_pending' AND delivery_driver_id IS NULL) OR delivery_driver_id=auth.uid())
);
ALTER POLICY "Delivery drivers can update orders" ON public.orders TO authenticated USING (
  public.has_role(auth.uid(), 'delivery_driver')
  AND EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_validated IS TRUE)
  AND ((status='pickup_pending' AND delivery_driver_id IS NULL) OR delivery_driver_id=auth.uid())
) WITH CHECK (
  delivery_driver_id=auth.uid()
  AND public.has_role(auth.uid(), 'delivery_driver')
  AND EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_validated IS TRUE)
);
ALTER POLICY "Restaurant owners can update their orders" ON public.orders TO authenticated USING (
  EXISTS (SELECT 1 FROM public.restaurants WHERE id=orders.restaurant_id AND owner_id=auth.uid() AND is_validated IS TRUE)
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.restaurants WHERE id=orders.restaurant_id AND owner_id=auth.uid() AND is_validated IS TRUE)
);

CREATE OR REPLACE FUNCTION public.guard_new_order_activation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.restaurants WHERE id=NEW.restaurant_id AND is_validated IS TRUE AND is_active IS TRUE AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Restaurant en attente d’activation ou indisponible';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_new_order_activation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_new_order_activation BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.guard_new_order_activation();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE user_role public.app_role;
BEGIN
  user_role := CASE NEW.raw_user_meta_data->>'role'
    WHEN 'restaurant_owner' THEN 'restaurant_owner'::public.app_role
    WHEN 'delivery_driver' THEN 'delivery_driver'::public.app_role
    ELSE 'customer'::public.app_role END;
  INSERT INTO public.profiles (id, full_name, phone, email, address, district, city, vehicle_type, license_number, is_validated, is_available)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'phone', NEW.raw_user_meta_data->>'email', NEW.raw_user_meta_data->>'address', NEW.raw_user_meta_data->>'district', NEW.raw_user_meta_data->>'city', NEW.raw_user_meta_data->>'vehicle_type', NEW.raw_user_meta_data->>'license_number', false, false);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, user_role);
  IF user_role='restaurant_owner' THEN
    INSERT INTO public.restaurants (owner_id,name,address,city,cuisine_type,description,image_url,phone,is_validated)
    VALUES (NEW.id,NEW.raw_user_meta_data->>'restaurant_name',NEW.raw_user_meta_data->>'restaurant_address',NEW.raw_user_meta_data->>'restaurant_city',NEW.raw_user_meta_data->>'cuisine_type',NEW.raw_user_meta_data->>'restaurant_description',NEW.raw_user_meta_data->>'restaurant_image_url',NEW.raw_user_meta_data->>'phone',false);
  END IF;
  RETURN NEW;
END;
$$;