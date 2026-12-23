import {
    index,
    integer,
    snakeCase,
    text,
    uniqueIndex
} from 'drizzle-orm/sqlite-core';

export const resetLoopPeriods = ['weekly', 'monthly', 'yearly'] as const;

export type ResetLoopPeriod = (typeof resetLoopPeriods)[number];

export const channels = snakeCase.table(
    'channels',
    {
        id: integer().primaryKey({ autoIncrement: true }),
        telegramChatId: integer().notNull(),
        language: text().notNull().default('ua'),
        releaseVersion: text().notNull(),
        lastVoteAt: integer({ mode: 'timestamp_ms' }),
        botAdminStatus: text({
            enum: ['admin', 'nonAdmin', 'unavailable']
        }),
        botAdminCheckedAt: integer({ mode: 'timestamp_ms' }),
        stoppedAt: integer({ mode: 'timestamp_ms' }),
        resumedAt: integer({ mode: 'timestamp_ms' }),
        resetLoopPeriod: text({ enum: resetLoopPeriods }),
        resetLoopDay: integer(),
        resetLoopMonth: integer(),
        nextResetAt: integer({ mode: 'timestamp_ms' }),
        createdAt: integer({ mode: 'timestamp_ms' })
            .notNull()
            .$defaultFn(() => new Date())
    },
    table => {
        return [
            uniqueIndex('channels_telegram_chat_id_unique').on(
                table.telegramChatId
            ),
            index('channels_next_reset_at_index').on(table.nextResetAt)
        ];
    }
);
