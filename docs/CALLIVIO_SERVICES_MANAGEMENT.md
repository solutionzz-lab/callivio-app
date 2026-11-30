# CALLIVIO AI — Services Management (PROMPT 08/60)

## Existing implementation reused
Services live in `services` with soft deletion, `price_type`/`price_minor`/`price_max_minor`/`discount_percent`, `duration_minutes`, active flag and staff assignments. `listCatalog`/`createService`/`updateService`/`deleteService` (`packages/domain/src/server/catalog.ts`) enforce validation and tenant scope; `/api/catalog` and `/api/catalog/[serviceId]` expose them to `/business/services` (`live-services-surface.tsx`).

## Added in Prompt 08
- **Service categories**: new nullable `services.category` column (migration `0219_service_category.sql`) and a generic shared catalog (`packages/shared/src/serviceCategories.ts`) with stable ids (beauty, hair, wellness, health, fitness, etc.). Categories are validated in the domain, sent through the existing APIs, and editable in the service dialog. Existing services remain uncategorized. Categories are field values, not a separate taxonomy table.
- **Search & filter**: `/business/services` now has a real text search over the loaded catalog and a category select. Data still comes from the existing tenant-scoped `GET /api/catalog`; no fake services.
- **Safe deletion preserved**: `deleteService` remains a soft delete so appointments keep their service history.

## Database change
`0219_service_category.sql` adds `category varchar(32)` and a partial index `(business_id, category)` on live services. Registered in `SCHEMA_MIGRATIONS`; applied locally with `pnpm db:migrate`. No RLS change (column inherits table policies).

## Known limitations
No category CRUD screen (categories are a fixed shared catalog), no buffer time, lead time, packages/deposits, media, or drag-and-drop ordering — these need further schema/product decisions. Service prices are never invented; the editor requires explicit values.
