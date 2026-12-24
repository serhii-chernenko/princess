import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
    applyDrizzleMigrations,
    type MigrationSqlExecutor
} from '../../scripts/db/wrangler-login-migration';
import { createD1Harness, type D1Harness } from './d1-harness';

const migrationsFolder = path.resolve(process.cwd(), 'drizzle');
const bookkeepingSql =
    'SELECT "hash", "created_at", "name" FROM "__drizzle_migrations" ORDER BY "id"';
const schemaSql =
    "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE '_cf_%' AND name NOT LIKE 'sqlite_%' ORDER BY name";

const createHarnessExecutor = (harness: D1Harness): MigrationSqlExecutor => {
    const database = harness.env.DB;

    return {
        async query(sql) {
            const { results } = await database
                .prepare(sql)
                .all<Record<string, unknown>>();

            return results;
        },
        async execute(statements) {
            await database.batch(
                statements.map(statement => database.prepare(statement))
            );
        }
    };
};

const readRows = async (harness: D1Harness, sql: string) => {
    const { results } = await harness.env.DB.prepare(sql).all();

    return results;
};

describe('wrangler-login migration bookkeeping', () => {
    let drizzleHarness: D1Harness;
    let loginHarness: D1Harness;

    before(async () => {
        drizzleHarness = await createD1Harness();
        loginHarness = await createD1Harness();
    });

    after(async () => {
        await drizzleHarness.dispose();
        await loginHarness.dispose();
    });

    it('produces the same schema and bookkeeping rows as the drizzle migrator', async () => {
        await drizzleHarness.applyMigrations();

        const result = await applyDrizzleMigrations(
            createHarnessExecutor(loginHarness),
            migrationsFolder
        );

        assert.equal(result.applied.length, 11);
        assert.deepEqual(result.alreadyApplied, []);
        assert.deepEqual(
            await readRows(loginHarness, bookkeepingSql),
            await readRows(drizzleHarness, bookkeepingSql)
        );
        assert.deepEqual(
            await readRows(loginHarness, schemaSql),
            await readRows(drizzleHarness, schemaSql)
        );
    });

    it('leaves a subsequent drizzle migrate as a no-op', async () => {
        const before = await readRows(
            loginHarness,
            'SELECT * FROM "__drizzle_migrations" ORDER BY "id"'
        );

        await loginHarness.applyMigrations();

        assert.deepEqual(
            await readRows(
                loginHarness,
                'SELECT * FROM "__drizzle_migrations" ORDER BY "id"'
            ),
            before
        );
    });

    it('is itself a no-op when run again', async () => {
        const result = await applyDrizzleMigrations(
            createHarnessExecutor(loginHarness),
            migrationsFolder
        );

        assert.deepEqual(result.applied, []);
        assert.equal(result.alreadyApplied.length, 11);
    });

    it('resumes after drizzle applied only some migrations', async () => {
        const partialHarness = await createD1Harness();

        try {
            await applyDrizzleMigrations(
                createHarnessExecutor(partialHarness),
                migrationsFolder
            );
            await partialHarness.env.DB.prepare(
                'DELETE FROM "__drizzle_migrations" WHERE "name" IN (\'20261221231706_reset_loop\', \'20261223225414_channel_resumed_at\')'
            ).run();
            await partialHarness.env.DB.batch(
                [
                    'ALTER TABLE "channels" DROP COLUMN "resumed_at"',
                    'DROP INDEX "channels_next_reset_at_index"',
                    'ALTER TABLE "channels" DROP COLUMN "next_reset_at"',
                    'ALTER TABLE "channels" DROP COLUMN "reset_loop_month"',
                    'ALTER TABLE "channels" DROP COLUMN "reset_loop_day"',
                    'ALTER TABLE "channels" DROP COLUMN "reset_loop_period"'
                ].map(statement => {
                    return partialHarness.env.DB.prepare(statement);
                })
            );

            const result = await applyDrizzleMigrations(
                createHarnessExecutor(partialHarness),
                migrationsFolder
            );

            assert.equal(result.applied.length, 2);
            assert.deepEqual(
                await readRows(partialHarness, bookkeepingSql),
                await readRows(drizzleHarness, bookkeepingSql)
            );
        } finally {
            await partialHarness.dispose();
        }
    });
});
