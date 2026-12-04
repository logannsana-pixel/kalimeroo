CREATE OR REPLACE FUNCTION public.get_review_author_names(p_restaurant_id uuid)
RETURNS TABLE(review_id uuid, author_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.id, NULLIF(split_part(trim(coalesce(p.full_name,'')), ' ', 1), '')
  FROM public.reviews r
  JOIN public.restaurants rs ON rs.id = r.restaurant_id AND rs.is_active = true
  LEFT JOIN public.profiles p ON p.id = r.user_id
  WHERE r.restaurant_id = p_restaurant_id;
$$;
REVOKE ALL ON FUNCTION public.get_review_author_names(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_review_author_names(uuid) TO anon, authenticated;