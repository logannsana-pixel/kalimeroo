CREATE TABLE public.group_carts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(), owner_id uuid NOT NULL,
 restaurant_id uuid NOT NULL REFERENCES public.restaurants(id), status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','locked','ordered','cancelled')),
 order_id uuid REFERENCES public.orders(id), created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours'
);
GRANT ALL ON public.group_carts TO service_role;
ALTER TABLE public.group_carts ENABLE ROW LEVEL SECURITY;
CREATE INDEX group_carts_owner_idx ON public.group_carts(owner_id,created_at DESC);
CREATE INDEX group_carts_restaurant_idx ON public.group_carts(restaurant_id);
CREATE INDEX group_carts_order_idx ON public.group_carts(order_id);
CREATE TABLE public.group_cart_members (
 group_cart_id uuid NOT NULL REFERENCES public.group_carts(id) ON DELETE CASCADE, user_id uuid NOT NULL,
 display_name text NOT NULL, joined_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(group_cart_id,user_id)
);
GRANT ALL ON public.group_cart_members TO service_role;
ALTER TABLE public.group_cart_members ENABLE ROW LEVEL SECURITY;
CREATE INDEX group_cart_members_user_idx ON public.group_cart_members(user_id,group_cart_id);
CREATE TABLE public.group_cart_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_cart_id uuid NOT NULL REFERENCES public.group_carts(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, menu_item_id uuid NOT NULL REFERENCES public.menu_items(id), quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100), selected_options jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(group_cart_id,user_id) REFERENCES public.group_cart_members(group_cart_id,user_id)
);
GRANT ALL ON public.group_cart_items TO service_role;
ALTER TABLE public.group_cart_items ENABLE ROW LEVEL SECURITY;
CREATE INDEX group_cart_items_group_idx ON public.group_cart_items(group_cart_id);
CREATE INDEX group_cart_items_user_idx ON public.group_cart_items(user_id);
CREATE INDEX group_cart_items_menu_idx ON public.group_cart_items(menu_item_id);
CREATE FUNCTION public.group_cart_options(p_menu uuid,p_options jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE v_ids uuid[]; v_result jsonb;
BEGIN
 IF p_options IS NULL OR jsonb_typeof(p_options)<>'array' OR jsonb_array_length(p_options)>50 THEN RAISE EXCEPTION 'Options invalides'; END IF;
 SELECT coalesce(array_agg((x->>'option_id')::uuid),ARRAY[]::uuid[]) INTO v_ids FROM jsonb_array_elements(p_options) x;
 IF cardinality(v_ids)<>(SELECT count(DISTINCT x) FROM unnest(v_ids) x) OR cardinality(v_ids)<>(SELECT count(*) FROM public.menu_item_options o JOIN public.menu_item_option_groups g ON g.id=o.option_group_id WHERE o.id=ANY(v_ids) AND g.menu_item_id=p_menu AND o.is_available=true) THEN RAISE EXCEPTION 'Option indisponible'; END IF;
 IF EXISTS(SELECT 1 FROM public.menu_item_option_groups g WHERE g.menu_item_id=p_menu AND ((SELECT count(*) FROM public.menu_item_options o WHERE o.option_group_id=g.id AND o.id=ANY(v_ids))<greatest(coalesce(g.min_selections,0),CASE WHEN g.is_required THEN 1 ELSE 0 END) OR (SELECT count(*) FROM public.menu_item_options o WHERE o.option_group_id=g.id AND o.id=ANY(v_ids))>coalesce(g.max_selections,100))) THEN RAISE EXCEPTION 'Choisissez les options requises'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('option_id',o.id,'option_name',o.name,'option_group_name',g.name,'price_modifier',coalesce(o.price_modifier,0)) ORDER BY o.id),'[]') INTO v_result FROM public.menu_item_options o JOIN public.menu_item_option_groups g ON g.id=o.option_group_id WHERE o.id=ANY(v_ids);
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.group_cart_options(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.group_cart_options(uuid,jsonb) TO service_role;
CREATE FUNCTION public.group_cart(p_action text,p_token uuid DEFAULT NULL,p_restaurant uuid DEFAULT NULL,p_menu uuid DEFAULT NULL,p_item uuid DEFAULT NULL,p_quantity integer DEFAULT 1,p_options jsonb DEFAULT '[]') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_user uuid:=auth.uid(); v_group public.group_carts%ROWTYPE; v_options jsonb; v_name text;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Connectez-vous pour rejoindre le groupe'; END IF;
 IF p_action='create' THEN
  IF NOT EXISTS(SELECT 1 FROM public.restaurants WHERE id=p_restaurant AND is_active=true AND is_validated=true AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Restaurant indisponible'; END IF;
  INSERT INTO public.group_carts(owner_id,restaurant_id) VALUES(v_user,p_restaurant) RETURNING * INTO v_group;
 ELSE
  SELECT * INTO v_group FROM public.group_carts WHERE token=p_token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lien de groupe introuvable'; END IF;
 END IF;
 IF p_action IN ('create','join') THEN
  IF v_group.status<>'open' OR v_group.expires_at<=now() THEN RAISE EXCEPTION 'Ce groupe ne prend plus de participants'; END IF;
  SELECT split_part(trim(coalesce(nullif(full_name,''),'Participant')),' ',1) INTO v_name FROM public.profiles WHERE id=v_user;
  INSERT INTO public.group_cart_members(group_cart_id,user_id,display_name) VALUES(v_group.id,v_user,left(coalesce(nullif(v_name,''),'Participant'),80)) ON CONFLICT DO NOTHING;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.group_cart_members WHERE group_cart_id=v_group.id AND user_id=v_user) THEN RAISE EXCEPTION 'Rejoignez le groupe pour accéder au panier'; END IF;
 IF p_action NOT IN ('read','create','join') THEN
  IF v_group.expires_at<=now() OR v_group.status IN ('ordered','cancelled') THEN RAISE EXCEPTION 'Ce panier est terminé ou expiré'; END IF;
  IF p_action IN ('lock','reopen','cancel') THEN
   IF v_group.owner_id<>v_user THEN RAISE EXCEPTION 'Seul l’organisateur peut fermer le panier'; END IF;
   IF p_action='lock' AND NOT EXISTS(SELECT 1 FROM public.group_cart_items WHERE group_cart_id=v_group.id) THEN RAISE EXCEPTION 'Le panier est vide'; END IF;
   UPDATE public.group_carts SET status=CASE p_action WHEN 'lock' THEN 'locked' WHEN 'reopen' THEN 'open' ELSE 'cancelled' END WHERE id=v_group.id RETURNING * INTO v_group;
  ELSIF p_action IN ('add','update','remove') THEN
   IF v_group.status<>'open' THEN RAISE EXCEPTION 'Le panier est fermé aux modifications'; END IF;
   IF p_action='add' THEN
    IF p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 100 OR NOT EXISTS(SELECT 1 FROM public.menu_items WHERE id=p_menu AND restaurant_id=v_group.restaurant_id AND is_available=true) THEN RAISE EXCEPTION 'Article ou quantité invalide'; END IF;
    v_options:=public.group_cart_options(p_menu,p_options);
    INSERT INTO public.group_cart_items(group_cart_id,user_id,menu_item_id,quantity,selected_options) VALUES(v_group.id,v_user,p_menu,p_quantity,v_options);
   ELSE
    IF NOT EXISTS(SELECT 1 FROM public.group_cart_items WHERE id=p_item AND group_cart_id=v_group.id AND user_id=v_user) THEN RAISE EXCEPTION 'Vous pouvez modifier uniquement vos plats'; END IF;
    IF p_action='remove' THEN DELETE FROM public.group_cart_items WHERE id=p_item AND group_cart_id=v_group.id AND user_id=v_user;
    ELSE
     IF p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Quantité invalide'; END IF;
     UPDATE public.group_cart_items SET quantity=p_quantity WHERE id=p_item AND group_cart_id=v_group.id AND user_id=v_user;
    END IF;
   END IF;
  ELSE RAISE EXCEPTION 'Action inconnue'; END IF;
 END IF;
 RETURN jsonb_build_object('id',v_group.id,'token',v_group.token,'owner_id',v_group.owner_id,'restaurant_id',v_group.restaurant_id,'status',v_group.status,'order_id',v_group.order_id,'expires_at',v_group.expires_at,
 'restaurant',(SELECT jsonb_build_object('name',r.name,'image_url',r.image_url,'delivery_fee',coalesce(r.delivery_fee,0)) FROM public.restaurants r WHERE r.id=v_group.restaurant_id),
 'members',(SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'display_name',m.display_name) ORDER BY m.joined_at),'[]') FROM public.group_cart_members m WHERE m.group_cart_id=v_group.id),
 'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'user_id',i.user_id,'menu_item_id',i.menu_item_id,'quantity',i.quantity,'selected_options',i.selected_options,'menu_items',jsonb_build_object('id',m.id,'name',m.name,'image_url',m.image_url,'restaurant_id',m.restaurant_id,'price',m.price+coalesce((SELECT sum(coalesce(o.price_modifier,0)) FROM public.menu_item_options o WHERE o.id IN(SELECT (x->>'option_id')::uuid FROM jsonb_array_elements(i.selected_options) x)),0))) ORDER BY i.created_at),'[]') FROM public.group_cart_items i JOIN public.menu_items m ON m.id=i.menu_item_id WHERE i.group_cart_id=v_group.id));
END $$;
REVOKE ALL ON FUNCTION public.group_cart(text,uuid,uuid,uuid,uuid,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.group_cart(text,uuid,uuid,uuid,uuid,integer,jsonb) TO authenticated,service_role;
CREATE FUNCTION public.checkout_group_cart(p_token uuid,p_request_id uuid,p_method text,p_phone text,p_address text,p_notes text DEFAULT NULL,p_promo_id uuid DEFAULT NULL,p_pickup boolean DEFAULT false,p_voice_url text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_user uuid:=auth.uid(); v_group public.group_carts%ROWTYPE; v_sub numeric; v_fee numeric; v_discount numeric:=0; v_total integer; v_now integer:=0; v_settings public.restaurant_checkout_settings%ROWTYPE; v_promo public.promo_codes%ROWTYPE; v_item record; v_options jsonb;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
 SELECT * INTO v_group FROM public.group_carts WHERE token=p_token FOR UPDATE;
 IF NOT FOUND OR v_group.owner_id<>v_user THEN RAISE EXCEPTION 'Seul l’organisateur peut commander'; END IF;
 IF v_group.status='ordered' AND v_group.order_id IS NOT NULL THEN RETURN v_group.order_id; END IF;
 IF v_group.status<>'locked' OR v_group.expires_at<=now() THEN RAISE EXCEPTION 'Fermez le panier avant de commander'; END IF;
 IF p_phone IS NULL OR p_address IS NULL OR length(trim(p_phone))<8 OR length(trim(p_phone))>30 OR length(trim(p_address))<3 OR length(p_address)>2000 OR length(coalesce(p_notes,''))>4000 THEN RAISE EXCEPTION 'Coordonnées invalides'; END IF;
 IF EXISTS(SELECT 1 FROM public.orders WHERE id=p_request_id) THEN RAISE EXCEPTION 'Identifiant de commande déjà utilisé'; END IF;
 SELECT CASE WHEN p_pickup THEN 0 ELSE coalesce(delivery_fee,0) END INTO v_fee FROM public.restaurants WHERE id=v_group.restaurant_id AND is_active=true AND is_validated=true AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Restaurant indisponible'; END IF;
 FOR v_item IN SELECT i.*,m.is_available,m.restaurant_id FROM public.group_cart_items i JOIN public.menu_items m ON m.id=i.menu_item_id WHERE i.group_cart_id=v_group.id LOOP
  IF NOT coalesce(v_item.is_available,false) OR v_item.restaurant_id<>v_group.restaurant_id THEN RAISE EXCEPTION 'Article indisponible'; END IF;
  v_options:=public.group_cart_options(v_item.menu_item_id,v_item.selected_options);
  UPDATE public.group_cart_items SET selected_options=v_options WHERE id=v_item.id;
 END LOOP;
 SELECT sum((m.price+coalesce((SELECT sum((x->>'price_modifier')::numeric) FROM jsonb_array_elements(i.selected_options) x),0))*i.quantity) INTO v_sub FROM public.group_cart_items i JOIN public.menu_items m ON m.id=i.menu_item_id WHERE i.group_cart_id=v_group.id;
 IF v_sub IS NULL THEN RAISE EXCEPTION 'Le panier est vide'; END IF;
 SELECT * INTO v_settings FROM public.restaurant_checkout_settings WHERE restaurant_id=v_group.restaurant_id;
 IF NOT FOUND THEN v_settings.allow_cod:=true; v_settings.allow_mobile_money:=false; v_settings.deposit_type:='none'; v_settings.deposit_value:=0; END IF;
 IF p_promo_id IS NOT NULL THEN
  SELECT * INTO v_promo FROM public.promo_codes WHERE id=p_promo_id FOR UPDATE;
  IF NOT FOUND OR NOT v_promo.is_active OR v_promo.valid_from>now() OR v_promo.valid_until<now() OR (v_promo.max_uses IS NOT NULL AND v_promo.uses_count>=v_promo.max_uses) OR v_sub<coalesce(v_promo.min_order_amount,0) OR (v_promo.restaurant_id IS NOT NULL AND v_promo.restaurant_id<>v_group.restaurant_id) THEN RAISE EXCEPTION 'Code promo invalide'; END IF;
  v_discount:=least(v_sub,CASE WHEN v_promo.discount_type='percentage' THEN v_sub*v_promo.discount_value/100 ELSE v_promo.discount_value END);
 END IF;
 v_total:=greatest(0,round(v_sub+v_fee-v_discount));
 IF p_method='cod' AND v_settings.allow_cod THEN v_now:=0;
 ELSIF p_method='mobile_money' AND v_settings.allow_mobile_money THEN v_now:=v_total;
 ELSIF p_method='deposit' AND v_settings.allow_mobile_money AND v_settings.deposit_type<>'none' AND NOT p_pickup THEN v_now:=least(v_total,CASE WHEN v_settings.deposit_type='percentage' THEN ceil(v_total*v_settings.deposit_value/100) ELSE ceil(v_settings.deposit_value) END);
 ELSE RAISE EXCEPTION 'Mode de paiement non autorisé'; END IF;
 IF p_method<>'cod' AND v_now<1 THEN RAISE EXCEPTION 'Montant en ligne invalide'; END IF;
 INSERT INTO public.orders(id,user_id,restaurant_id,phone,delivery_address,notes,subtotal,delivery_fee,discount_amount,total,status,promo_code_id,voice_note_url) VALUES(p_request_id,v_user,v_group.restaurant_id,p_phone,p_address,p_notes,v_sub,v_fee,v_discount,v_total,'pending',p_promo_id,p_voice_url);
 INSERT INTO public.order_items(order_id,menu_item_id,quantity,price,selected_options) SELECT p_request_id,i.menu_item_id,i.quantity,m.price+coalesce((SELECT sum((x->>'price_modifier')::numeric) FROM jsonb_array_elements(i.selected_options) x),0),i.selected_options FROM public.group_cart_items i JOIN public.menu_items m ON m.id=i.menu_item_id WHERE i.group_cart_id=v_group.id;
 INSERT INTO public.order_payments(order_id,method,due_now,due_on_delivery,status) VALUES(p_request_id,p_method,v_now,v_total-v_now,CASE WHEN p_method='cod' THEN 'cod' ELSE 'pending' END);
 IF p_promo_id IS NOT NULL THEN UPDATE public.promo_codes SET uses_count=uses_count+1 WHERE id=p_promo_id; END IF;
 UPDATE public.group_carts SET status='ordered',order_id=p_request_id WHERE id=v_group.id;
 RETURN p_request_id;
END $$;
REVOKE ALL ON FUNCTION public.checkout_group_cart(uuid,uuid,text,text,text,text,uuid,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.checkout_group_cart(uuid,uuid,text,text,text,text,uuid,boolean,text) TO authenticated,service_role;