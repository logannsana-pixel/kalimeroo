CREATE OR REPLACE FUNCTION public.refresh_driver_rating() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d uuid := COALESCE(NEW.driver_id, OLD.driver_id);
BEGIN
  UPDATE profiles SET
    driver_rating = (SELECT round(avg(rating)::numeric, 1) FROM driver_reviews WHERE driver_id = d),
    driver_reviews_count = (SELECT count(*) FROM driver_reviews WHERE driver_id = d)
  WHERE id = d;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.refresh_driver_rating() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_refresh_driver_rating ON public.driver_reviews;
CREATE TRIGGER trg_refresh_driver_rating AFTER INSERT OR UPDATE OR DELETE ON public.driver_reviews
FOR EACH ROW EXECUTE FUNCTION public.refresh_driver_rating();