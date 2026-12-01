# Plan: Migrate Production Database to Local Development

**Goal**: Restore the production database backup (`database/backups/u256292340_luane_online.sql`) to the local development environment, replacing the empty schema that exists after migrations.

**Status**: Implementation-ready

---

## Context

- **Current state**: Local app running with MariaDB 11.4 (via Docker) with structure-only migrations applied, no data
- **Source**: Production backup file at `database/backups/u256292340_luane_online.sql` (phpMyAdmin export, Nov 27 2026 05:42 AM UTC)
- **Target**: Local database `luane` (user: `luane`, password: `luane`, host: `db:3306` in container, `localhost:3308` from host)
- **Tables**: Blog posts, categories, comments, photos, fulltext search index, users, failed jobs, etc.
- **Docker setup**: compose.yml defines MariaDB service with volume `db:/var/lib/mysql`, init scripts at `docker/db/init/`

---

## Important Decisions Resolved

1. **Migration approach**: Direct SQL import (not running migrations again)
   - Rationale: Production backup already has correct schema; re-running migrations would create duplicate tables
   - Alternative: Could fresh-migrate then seed, but production data should be used as single source of truth

2. **Data loss**: Current empty local database will be completely replaced
   - No data loss risk since it's empty
   - Backup is already in version control (outside .gitignore)

3. **Environment compatibility**: MariaDB 11.4 (local) matches Hostinger production (11.8.9-MariaDB-log)
   - Charset: utf8mb4 (matches)
   - Minor version difference is acceptable

---

## Execution Steps

### Phase 1: Prepare Backup (Pre-Import Validation)

1. **Verify backup file integrity**
   - File: `database/backups/u256292340_luane_online.sql`
   - Check: Valid SQL syntax, contains CREATE TABLE statements, no corruption
   - Command: Inspect header (phpmyadmin dump info) and footer (COMMIT statement)

2. **Check for potential issues in backup**
   - Search for: Database name references (`u256292340_luane_online`)
   - Risk: If SQL uses `USE u256292340_luane_online`, must be replaced with `USE luane`
   - Action: Modify backup if needed before import

### Phase 2: Import to Local (via Docker)

3. **Drop existing empty schema** (if re-running)
   ```sql
   DROP DATABASE IF EXISTS luane;
   CREATE DATABASE luane CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   GRANT ALL PRIVILEGES ON luane.* TO 'luane'@'%';
   FLUSH PRIVILEGES;
   ```

4. **Import production backup**
   - Method: `docker compose exec db mysql -u luane -p luane < /docker-entrypoint-initdb.d/production-backup.sql`
   - Or: Copy backup to init volume, restart container
   - Or: Use GUI tool (DBeaver, MySQL Workbench) connected to `localhost:3308`

5. **Verify import success**
   - Query: `SHOW TABLES;` (should show 11+ tables: binshops_blog_*, users, failed_jobs, etc.)
   - Query: `SELECT COUNT(*) FROM binshops_blog_posts;` (should be 15 posts)
   - Query: `SELECT COUNT(*) FROM binshops_blog_categories;` (should be 9 categories)

### Phase 3: Validate Local App (Post-Import)

6. **Check Laravel migrations status**
   - Command: `docker compose exec app php artisan migrate:status`
   - Expected: All migrations marked as ran (even though data was imported directly)
   - Action: If not marked, manually insert into `migrations` table or rollback and re-run

7. **Verify application can read data**
   - Visit: `http://localhost:8080`
   - Check: Blog posts visible on homepage
   - Check: Categories display correctly
   - Check: Filament admin can access data

8. **Run application tests** (if any)
   - Command: `docker compose exec app php artisan test`
   - Ensure: No test database collision (testing DB from init script should be separate)

---

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Backup file contains database-name-specific SQL | Inspect `USE` statements; modify if needed before import |
| Local migrations table doesn't match imported data | Manually sync migrations table or fresh-migrate after import |
| Charset/collation mismatch | Verified: Both use utf8mb4_unicode_ci |
| Container disk full during import | Monitor: Check Docker volume size before import |
| File permissions in Docker | Use `docker compose exec` to run from container context |

---

## Validation Checklist (Post-Implementation)

- [ ] Backup file verified (no corruption, valid SQL)
- [ ] Database dropped and recreated (if re-importing)
- [ ] `u256292340_luane_online` database name replaced with `luane` in SQL (if needed)
- [ ] Import completed successfully
- [ ] All 11+ tables present: `SHOW TABLES;`
- [ ] Row counts match: 15 blog posts, 9 categories, etc.
- [ ] `migrations` table marked all migrations as ran
- [ ] Laravel migrations status shows all as ran: `php artisan migrate:status`
- [ ] Application loads at `http://localhost:8080`
- [ ] Blog posts display on homepage
- [ ] Filament admin accessible and shows data
- [ ] Tests pass (if any exist)

---

## Rollback Plan

If import fails or causes issues:

1. **Stop containers**: `docker compose stop db`
2. **Remove corrupt volume**: `docker volume rm luane_db`
3. **Restart fresh**: `docker compose up -d`
4. **Re-run migrations**: Container init script will re-apply migrations, back to empty schema
5. **Retry import** with corrected backup file

---

## Next Steps for Implementation Agent

1. Run Phase 1 (validate backup file)
2. Decide import method based on backup file findings
3. Execute Phase 2 (import to container)
4. Run Phase 3 (application validation)
5. Report any failures with detailed error messages
