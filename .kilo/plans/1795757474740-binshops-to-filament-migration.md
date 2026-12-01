# Plan: Migrate BinshopsBlog Data to Filament

**Goal**: Restore production database backup to local, then migrate BinshopsBlog data into Filament's new blog structure (posts, categories, translations) via an idempotent Artisan command.

**Status**: Implementation-ready

---

## Context

### Current State
- **Local app**: Running with Filament resources (Posts, Categories) and empty schema (only migrations applied)
- **Production backup**: `database/backups/u256292340_luane_online.sql` (Nov 27 2026, phpMyAdmin export from Hostinger MariaDB 11.8.9)
- **BinshopsBlog tables** in backup:
  - `binshops_blog_posts` (15 posts)
  - `binshops_blog_categories` (9 categories, hierarchical with parent_id/lft/rgt/depth)
  - `binshops_blog_comments` (not used, to be abandoned)
  - `binshops_blog_uploaded_photos` (image metadata for covers)
  - `binshops_blog_post_categories` (pivot table)
  - `laravel_fulltext` (search index, to be abandoned)
- **Filament schema** (new):
  - `posts` (with `translation_group`, `locale`, `legacy_id`)
  - `categories` (flat structure, with `translation_group`, `locale`, `legacy_id`)
  - `category_post` (pivot table)
  - `seo_meta` (SEO overrides)
- **Blog images**: Stored at `public/blog_images/` (must be copied from production)
- **Locales**: Only Spanish (`es`) in production; Filament supports `en` and `es`
- **Models**: `App\Models\Post` and `App\Models\Category` with multilingue/translation support

### Decisions Resolved
1. **Hierarchy loss**: BinshopsBlog's category hierarchy (parent_id, lft, rgt, depth) will be flattened → all categories top-level in Filament
2. **Comments abandoned**: `binshops_blog_comments` not migrated; new comment system (if any) starts fresh in Filament
3. **Photos → Cover images**: `binshops_blog_uploaded_photos` metadata migrated to `posts.cover_image` and `posts.cover_alt`
4. **Locale duplication**: All content migrated with `locale='es'`; translations added manually in Filament later
5. **BinshopsBlog preserved**: Backup data kept in DB for reference; code already disabled
6. **Idempotent migration**: Command supports `--fresh` flag to reset and re-import without duplicates
7. **Image files**: Copied from production `public/blog_images/` to local `public/blog_images/`

---

## Execution Steps

### Phase 1: Restore Production Backup to Local

1. **Verify backup file integrity**
   - File: `database/backups/u256292340_luane_online.sql`
   - Check for:
     - Valid SQL syntax (phpmyadmin header present)
     - Database creation statements
     - CREATE TABLE statements for binshops_blog_* tables
     - Data INSERT statements
   - Look for any `USE u256292340_luane_online` statements; if found, they must be rewritten to `USE luane` before import

2. **Import backup via Docker**
   - Command: `docker compose exec db mysql -u luane -p luane < /path/to/backup.sql`
   - Or copy backup to `docker/db/init/02-production-data.sql`, restart container
   - Or use GUI tool (DBeaver) on `localhost:3308`
   - Expected output: Import completes without errors

3. **Verify import success**
   - Query: `SHOW TABLES;` → Should list binshops_blog_* tables
   - Query: `SELECT COUNT(*) FROM binshops_blog_posts;` → Should show 15
   - Query: `SELECT COUNT(*) FROM binshops_blog_categories;` → Should show 9
   - Query: `SELECT COUNT(*) FROM binshops_blog_uploaded_photos;` → Should show photos metadata

4. **Copy image files from production**
   - Source: Production server `public/blog_images/` (all files)
   - Destination: Local `public/blog_images/`
   - Method: SFTP, SCP, or copy backup folder if available locally
   - Expected: All cover image files present in local `public/blog_images/`

---

### Phase 2: Create Idempotent Migration Command

5. **Create Artisan command**
   - File: `app/Console/Commands/MigrateBinshopsBlogToFilament.php`
   - Type: Standalone command (not database migration)
   - Interface:
     ```bash
     php artisan migrate:binshops-to-filament [--fresh]
     ```
   - `--fresh` flag: Drop all Filament data (posts, categories, category_post) before migration
   - Idempotence: Use `updateOrCreate()` keyed on `legacy_id` to prevent duplicates on re-run

6. **Command logic: Migrate categories**
   - Read from `binshops_blog_categories` where `parent_id IS NULL` (top-level only; ignore hierarchy)
   - For each category:
     - Generate UUID for `translation_group`
     - Set `locale='es'`
     - Copy `category_name` → `name`, `slug` → `slug`, `category_description` → `description`
     - Set `legacy_id=binshops_blog_categories.id`
     - Use `Category::updateOrCreate(['legacy_id' => $legacy_id], [...])`
   - Expected output: "Migrated 9 categories"

7. **Command logic: Migrate posts**
   - Read from `binshops_blog_posts` where `is_published=1` or all posts (user choice in comment/flag)
   - For each post:
     - Generate UUID for `translation_group`
     - Set `locale='es'`
     - Copy columns:
       - `slug` → `slug`
       - `title` → `title`
       - `subtitle` → `subtitle`
       - `post_body` → `body` (HTML from richtext)
       - `posted_at` → `published_at`
       - `meta_desc` → excerpt (if no excerpt field, use post_body substring)
       - `user_id` → `author_id`
     - Set `legacy_id=binshops_blog_posts.id`
     - Use `Post::updateOrCreate(['legacy_id' => $legacy_id], [...])`
   - Expected output: "Migrated 15 posts"

8. **Command logic: Migrate post-category relationships**
   - Read from `binshops_blog_post_categories`
   - For each relationship:
     - Look up new `post_id` by `legacy_id` from binshops_blog_posts
     - Look up new `category_id` by `legacy_id` from binshops_blog_categories
     - Attach category to post: `$post->categories()->attach($category->id)`
   - Use `whereDoesntHave()` to skip already-attached categories (idempotence)
   - Expected output: "Attached 15 post-category relationships"

9. **Command logic: Migrate cover images**
   - Read from `binshops_blog_uploaded_photos` with `source='BlogFeaturedImage'`
   - Decode JSON `uploaded_images` to extract `image_large.filename`
   - For each post:
     - Find corresponding photo by linking `binshops_blog_posts.id` (may need to infer from naming or manual mapping)
     - Set `cover_image=filename` (relative path in `public/blog_images/`)
     - Set `cover_alt=post.title` (default; user can edit in Filament)
   - Expected output: "Set cover images for X posts"

10. **Command logic: Handle SEO metadata**
    - If `binshops_blog_posts.seo_title` or `meta_desc` exist:
      - Create `SeoMeta` record linked to post
      - Set `title=seo_title`, `description=meta_desc`
    - Else: Leave empty (Filament will use default title/excerpt)
    - Expected output: "Created SEO metadata for X posts"

11. **Command output summary**
    ```
    ✓ Migrated 9 categories
    ✓ Migrated 15 posts
    ✓ Attached 15 post-category relationships
    ✓ Set cover images for 11 posts
    ✓ Created SEO metadata for X posts
    Migration complete!
    ```

---

### Phase 3: Validate Local App (Post-Migration)

12. **Check Laravel migrations status**
    - Command: `docker compose exec app php artisan migrate:status`
    - Expected: All migrations marked as ran (including `2026_11_26_000002_create_blog_tables`)

13. **Verify Filament data**
    - Query: `SELECT COUNT(*) FROM posts WHERE locale='es';` → Should show 15
    - Query: `SELECT COUNT(*) FROM categories WHERE locale='es';` → Should show 9
    - Query: `SELECT COUNT(*) FROM category_post;` → Should show 15+
    - Verify `legacy_id` values populated and unique

14. **Test application**
    - Visit: `http://localhost:8080/es/blog` → Should list 15 posts
    - Click post → Should display title, body, cover image, categories, published date
    - Visit: `http://localhost:8080/es/blog?categoria=...` → Should filter by category
    - Filament admin: `http://localhost:8080/admin/posts` → Should list all posts with cover images
    - Filament admin: Edit a post → Should show all fields populated correctly

15. **Run tests**
    - Command: `docker compose exec app php artisan test`
    - Expected: All tests pass (if any exist)

---

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Backup file has `USE u256292340_luane_online` | Inspect and rewrite before import or use `CREATE DATABASE IF NOT EXISTS` clause |
| `binshops_blog_uploaded_photos` JSON structure differs | Test JSON decode on a sample row; adjust key paths in command |
| Images missing from `public/blog_images/` | Pre-copy files before running command; command will set reference but file not found in browser |
| Posts with NULL `posted_at` (drafts) migrated as unpublished | Expected behavior; can filter by `--published-only` flag if desired |
| Category hierarchy lost (parent_id ignored) | Acceptable per user decision; note in CHANGELOG |
| Duplicate `legacy_id` values on re-run with `--fresh` | `updateOrCreate()` on `legacy_id` prevents duplicates; `--fresh` drop ensures clean state |
| SEO metadata not fully migrated (focus_keyword, canonical_url not in BinshopsBlog) | Only migrate `title` and `description`; leave focus_keyword/canonical_url for manual Filament entry |
| `author_id` NULL if user not migrated | Use `author_id=1` (default admin) or skip authorship during migration |

---

## Validation Checklist

- [ ] Backup file imported successfully to local DB
- [ ] All BinshopsBlog tables visible: `SHOW TABLES;`
- [ ] All `public/blog_images/*` files copied to local
- [ ] Artisan command created with `--fresh` flag support
- [ ] Categories migrated: `SELECT COUNT(*) FROM categories WHERE locale='es';` = 9
- [ ] Posts migrated: `SELECT COUNT(*) FROM posts WHERE locale='es';` = 15
- [ ] All posts have `legacy_id` unique values
- [ ] All categories have `legacy_id` unique values
- [ ] Post-category relationships attached: `SELECT COUNT(*) FROM category_post;` >= 15
- [ ] Cover images set: `SELECT COUNT(*) FROM posts WHERE cover_image IS NOT NULL;` >= 11
- [ ] SEO metadata created for posts with seo_title/meta_desc
- [ ] Application loads and displays all posts with correct cover images
- [ ] Filament admin shows all posts and categories with correct relationships
- [ ] Tests pass (if any)
- [ ] Re-run command with `--fresh` flag produces same output (idempotence verified)

---

## Rollback Plan

If migration fails:

1. **Stop containers**: `docker compose stop db`
2. **Remove corrupt volumes**: `docker volume rm luane_db`
3. **Restart fresh**: `docker compose up -d`
4. **Re-import backup** (or start with clean migrations)
5. **Debug command output** and retry

---

## Post-Implementation Follow-up

1. **Enable English translations**: Create English versions of posts/categories in Filament (copy from Spanish, translate)
2. **Update routes/views**: Ensure `/blog` views use `Post` model instead of BinshopsBlog queries
3. **Monitor for broken image links**: Test all cover images load correctly
4. **Archive BinshopsBlog package** (if no longer needed in future)
5. **Document migration** in CHANGELOG.md with date and decision summary

---

## Command Template

```php
// app/Console/Commands/MigrateBinshopsBlogToFilament.php
class MigrateBinshopsBlogToFilament extends Command
{
    protected $signature = 'migrate:binshops-to-filament {--fresh}';

    public function handle()
    {
        if ($this->option('fresh')) {
            $this->call('migrate:refresh', ['--path' => 'database/migrations/2026_11_26_000002_create_blog_tables.php']);
        }

        // 1. Migrate categories
        // 2. Migrate posts
        // 3. Attach post-category relationships
        // 4. Set cover images
        // 5. Create SEO metadata

        $this->info('✓ Migration complete!');
    }
}
```

---

## Next Steps for Implementation

1. Restore production backup to local DB
2. Copy `public/blog_images/` from production
3. Create `app/Console/Commands/MigrateBinshopsBlogToFilament.php`
4. Run command: `php artisan migrate:binshops-to-filament`
5. Validate all data in Filament and frontend
6. Test idempotence: `php artisan migrate:binshops-to-filament --fresh` → verify same output
7. Update frontend views/routes if needed to use new Post model
