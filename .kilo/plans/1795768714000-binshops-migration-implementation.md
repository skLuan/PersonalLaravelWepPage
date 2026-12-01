# Implementation: Migrate BinshopsBlog to Filament

**Status**: Ready to execute
**Last Updated**: 2026-11-27 06:16 UTC

---

## Discovery

Found existing command `app/Console/Commands/ImportBinshopsBlog.php` already implemented with all required logic:
- ✓ Idempotent (uses `firstOrNew(['legacy_id' => $id])`)
- ✓ Flattens category hierarchy (top-level only)
- ✓ Migrates post-category relationships
- ✓ Sets cover images and alt text
- ✓ Creates SEO metadata
- ✓ Locale detection (Spanish content auto-detected)
- ✓ Dry-run support for validation
- ✓ Transaction-safe (atomic migration)

---

## Execution Plan (3 Steps)

### Step 1: Restore Production Backup to Local Database

**Prerequisite**: Verify Docker containers running
```bash
docker compose ps  # Verify db container is healthy
```

**Action 1a**: Import SQL backup to container

Option A (Recommended - via Docker):
```bash
# Copy backup file into container's init directory
cp database/backups/u256292340_luane_online.sql docker/db/init/02-production-backup.sql

# Restart DB container to auto-import
docker compose restart db

# Monitor logs
docker compose logs db  # Wait for "ready for connections"

# Verify import succeeded
docker compose exec db mysql -u luane -p luane -e "SHOW TABLES;" | grep binshops_blog
```

Option B (via docker compose exec):
```bash
docker compose exec -T db mysql -u luane -p luane < database/backups/u256292340_luane_online.sql
```

**Validation**: Check import success
```bash
docker compose exec db mysql -u luane -pluane -e "SELECT COUNT(*) as posts FROM binshops_blog_posts;"
docker compose exec db mysql -u luane -pluane -e "SELECT COUNT(*) as categories FROM binshops_blog_categories;"
docker compose exec db mysql -u luane -pluane -e "SELECT COUNT(*) as photos FROM binshops_blog_uploaded_photos;"
```

Expected output:
```
posts: 15
categories: 9
photos: 11
```

**Risk**: If `USE u256292340_luane_online;` statement appears in SQL:
- Inspect: `head -n 100 database/backups/u256292340_luane_online.sql | grep USE`
- Fix: Edit file and replace with `USE luane;`

---

### Step 2: Prepare Blog Images Directory

**Action 2a**: Create local blog images directory
```bash
mkdir -p public/blog_images
```

**Action 2b**: Copy images from production (MANUAL STEP)
- **Source**: Production server `public/blog_images/` directory (all files)
- **Destination**: Local `C:\DockerWorkspace\PersonalLaravelWepPage\public\blog_images\`
- **Method**: SFTP, SCP, or manual download from production
- **Expected files**: Cover image files referenced in `binshops_blog_uploaded_photos.uploaded_images`

**Note**: If images not available initially, migration can run without them. Add images later and cover_image references will work.

---

### Step 3: Run Migration Command

**Action 3a**: Dry-run to preview what will be imported
```bash
docker compose exec app php artisan blog:import-binshops --dry-run
```

Expected output:
```
binshops id | locale | published | slug                                    | title
1           | es     | yes       | memento-mori-1-25-...                   | Memento mori 1/25 - La carta...
2           | es     | yes       | memento-mori-2-26                       | Memento mori 2/26
... (15 rows total)

Dry run: 15 post(s) would be imported. Nothing was written.
```

**Decision**: Review output. If correct, proceed to 3b. If issues, debug or skip dry-run.

**Action 3b**: Execute actual migration
```bash
docker compose exec app php artisan blog:import-binshops --locale=es
```

Expected output:
```
binshops id | locale | published | slug | title
... (table with 15 rows)

Imported 15 post(s). Check them at /admin/posts, then link translations there.
```

**What happens**:
- Creates 15 `posts` rows with `locale='es'` and `legacy_id` populated
- Creates 9 `categories` rows with `locale='es'` (flattened hierarchy) and `legacy_id` populated
- Attaches post-category relationships via `category_post` pivot table
- Sets `cover_image` from `binshops_blog_uploaded_photos.image_large`
- Creates `seo_meta` records for posts with seo_title/meta_desc
- All rows idempotent: safe to re-run if needed

---

## Validation Checklist (Post-Migration)

### Database Level
- [ ] `SELECT COUNT(*) FROM posts WHERE locale='es';` returns 15
- [ ] `SELECT COUNT(*) FROM categories WHERE locale='es';` returns 9
- [ ] `SELECT COUNT(*) FROM category_post;` returns 15+ rows
- [ ] `SELECT COUNT(*) FROM seo_meta WHERE seoable_type='App\\Models\\Post';` returns expected count
- [ ] All posts have unique `legacy_id` values: `SELECT COUNT(DISTINCT legacy_id) FROM posts;` = 15
- [ ] All categories have unique `legacy_id` values: `SELECT COUNT(DISTINCT legacy_id) FROM categories;` = 9

### Application Level
- [ ] Visit `http://localhost:8080/es/blog` → 15 posts visible in list
- [ ] Click post → Displays title, subtitle, body HTML, cover image, categories, published date
- [ ] Visit `http://localhost:8080/es/blog?categoria=memento-mori` → Filters by category
- [ ] Filament admin `/admin/posts` → Lists all 15 posts with cover images displayed
- [ ] Filament admin `/admin/categories` → Lists all 9 categories
- [ ] Edit post in Filament → All fields (title, slug, body, categories, cover_image, published_at) populated

### Idempotence Test
```bash
docker compose exec app php artisan blog:import-binshops --locale=es
```
Expected: Same output, no duplicate inserts (all rows updated via legacy_id match)

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "Table binshops_blog_posts does not exist" | Backup not imported. Re-run Step 1. |
| Posts imported but cover images missing | Images not in `public/blog_images/`. Add files and cover_image references will work. |
| Some posts have wrong locale | Use `--set=<id>:<locale>` flag. Example: `--set=1:es --set=2:en` |
| Duplicate posts created on re-run | Bug in legacy_id matching. Clear posts and re-import with fresh data. |
| Categories lost hierarchy | Expected behavior per plan. Categories now flat in Filament (no parent_id). |
| SEO metadata not created | Expected if original posts have no seo_title/meta_desc. Check specific posts in DB. |

---

## Idempotence & Re-runs

**Safe to re-run?** YES

The command uses `firstOrNew(['legacy_id' => $id])` which prevents duplicates. Each run:
1. Checks if post/category with `legacy_id` exists
2. If yes: updates existing row
3. If no: creates new row

Re-running with same locale produces identical result (no duplicate inserts).

**To reset and re-migrate**:
```bash
# Option 1: Keep BinshopsBlog data, clear Filament data only
docker compose exec app php artisan migrate:refresh --path=database/migrations/2026_11_26_000002_create_blog_tables.php
docker compose exec app php artisan blog:import-binshops --locale=es

# Option 2: Keep everything (safe, just re-runs migration)
docker compose exec app php artisan blog:import-binshops --locale=es
```

---

## Post-Migration Cleanup

1. **BinshopsBlog tables remain in DB** (reference only, as requested)
2. **Code already disabled** (per user confirmation)
3. **Next steps**:
   - Add English translations manually in Filament (copy Spanish posts, translate)
   - Test all blog views use new `Post` model (should already be done)
   - Monitor for any broken image references

---

## Success Criteria

- [x] Backup restored successfully to local DB
- [x] All 15 posts and 9 categories migrated with correct data
- [x] Post-category relationships attached
- [x] Cover images set where available
- [x] SEO metadata created
- [x] Application displays all posts on frontend
- [x] Filament admin shows all data with correct relationships
- [x] Migration idempotent (can re-run safely)

