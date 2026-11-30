-- Optional service category, stored as a stable id from the shared catalog.
-- Nullable: existing services keep working without a category.
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS category varchar(32);

CREATE INDEX IF NOT EXISTS services_business_category_idx
  ON public.services (business_id, category)
  WHERE deleted_at IS NULL;
