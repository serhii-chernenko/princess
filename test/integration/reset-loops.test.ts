import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { createGameService } from '../../src/bot/services/game-service';
import type { ResetLoopSchedule } from '../../src/bot/utils/reset-loop';
import { runDueResetLoops } from '../../src/worker/scheduled/reset-loops';
import {
    countRows,
    createD1Harness,
    seedGeneratedPlayers,
    type D1Harness
} from './d1-harness';

const chatId = -100;
const otherChatId = -200;
const lastVoteAt = 1_700_000_000_000;
const setAt = new Date('2026-12-21T10:00:00Z');
const beforeDue = new Date('2026-12-27T21:50:00Z');
const dueAt = new Date('2026-12-27T22:00:00Z');
const nextDueAt = new Date('2027-01-03T22:00:00Z');
const everyMonday: ResetLoopSchedule = {
    period: 'weekly',
    day: 1,
    month: null
};

interface SentMessage {
    chatId: number;
    text: string;
}

describe('Scheduled score resets on D1', () => {
    let harness: D1Harness;
    let sent: SentMessage[];
    let failSending: boolean;

    const seedChannel = async (telegramChatId: number, score = 1) => {
        await harness.env.DB.prepare(
            `INSERT INTO channels (telegram_chat_id, language, release_version, last_vote_at, created_at)
            VALUES (?, 'en', '1.0.0', ?, 0)`
        )
            .bind(telegramChatId, lastVoteAt)
            .run();
        await harness.env.DB.prepare(
            `INSERT INTO channel_members (channel_id, player_id, score, created_at, updated_at)
            SELECT c.id, p.id, p.telegram_user_id * ?, 0, 0
            FROM channels c, players p WHERE c.telegram_chat_id = ?`
        )
            .bind(score, telegramChatId)
            .run();
    };
    const readChannel = (telegramChatId: number) => {
        return harness.env.DB.prepare(
            `SELECT c.next_reset_at AS nextResetAt, c.reset_loop_period AS period,
                c.last_vote_at AS lastVoteAt,
                (SELECT sum(score) FROM channel_members WHERE channel_id = c.id) AS total
            FROM channels c WHERE c.telegram_chat_id = ?`
        )
            .bind(telegramChatId)
            .first<{
                nextResetAt: number | null;
                period: string | null;
                lastVoteAt: number | null;
                total: number;
            }>();
    };
    const tick = (now: Date) => {
        return runDueResetLoops(harness.env, now, {
            createTelegram() {
                return {
                    async getMe() {
                        return { username: 'princess_test_bot' };
                    },
                    async sendMessage(targetChatId, text) {
                        if (failSending) {
                            throw new Error('simulated failure');
                        }

                        sent.push({ chatId: targetChatId, text });
                    }
                };
            }
        });
    };

    before(async () => {
        harness = await createD1Harness();
        await harness.applyMigrations();
    });

    after(async () => {
        await harness.dispose();
    });

    beforeEach(async () => {
        await harness.clearApplicationTables();
        await seedGeneratedPlayers(harness, 3);
        sent = [];
        failSending = false;
    });

    it('resets only when due, once per period, announces the results and keeps automatic votes going', async () => {
        const game = createGameService(harness.env);

        await seedChannel(chatId);
        await seedChannel(otherChatId);
        await game.setResetLoop(chatId, everyMonday, 'en', setAt);

        assert.equal((await tick(beforeDue)).dueChannels, 0);
        assert.equal((await readChannel(chatId))?.total, 6);

        assert.equal((await tick(dueAt)).resetChannels, 1);
        assert.deepEqual(await readChannel(chatId), {
            nextResetAt: nextDueAt.getTime(),
            period: 'weekly',
            lastVoteAt,
            total: 0
        });
        assert.equal((await readChannel(otherChatId))?.total, 6);
        assert.equal(sent.length, 1);
        assert.equal(sent[0]?.chatId, chatId);
        assert.match(sent[0]?.text ?? '', /The week is over!/);
        assert.match(sent[0]?.text ?? '', /<strong>player 3<\/strong>: 3 👸/);
        assert.match(sent[0]?.text ?? '', /4 January 2027/);

        assert.equal((await tick(dueAt)).dueChannels, 0);
        assert.equal(await countRows(harness, 'channel_snapshots'), 1);
    });

    it('concurrent runs reset a group once', async () => {
        await seedChannel(chatId);
        await createGameService(harness.env).setResetLoop(
            chatId,
            everyMonday,
            'en',
            setAt
        );

        const summaries = await Promise.all([tick(dueAt), tick(dueAt)]);

        assert.equal(
            summaries.reduce((total, { resetChannels }) => {
                return total + resetChannels;
            }, 0),
            1
        );
        assert.equal(sent.length, 1);
        assert.equal(await countRows(harness, 'channel_snapshots'), 1);
    });

    it('restore brings the scores back without triggering another reset', async () => {
        const game = createGameService(harness.env);

        await seedChannel(chatId);
        await game.setResetLoop(chatId, everyMonday, 'en', setAt);
        await tick(dueAt);
        await game.restoreChannel(chatId, 'en', dueAt);

        const restored = await readChannel(chatId);

        assert.equal(restored?.total, 6);
        assert.equal(restored?.nextResetAt, nextDueAt.getTime());
        assert.equal((await tick(dueAt)).dueChannels, 0);
    });

    it('forget and restore keep the loop with a fresh next date', async () => {
        const game = createGameService(harness.env);

        await seedChannel(chatId);
        await game.setResetLoop(chatId, everyMonday, 'en', setAt);
        await game.forgetChannel(chatId, 'en', beforeDue);
        await game.restoreChannel(
            chatId,
            'en',
            new Date('2026-12-28T10:00:00Z')
        );

        const restored = await readChannel(chatId);

        assert.equal(restored?.period, 'weekly');
        assert.equal(restored?.nextResetAt, nextDueAt.getTime());
        assert.equal(restored?.total, 6);
    });

    it('skips paused groups and groups without points silently but moves the date', async () => {
        const game = createGameService(harness.env);

        await seedChannel(chatId);
        await seedChannel(otherChatId, 0);

        for (const target of [chatId, otherChatId]) {
            await game.setResetLoop(target, everyMonday, 'en', setAt);
        }

        await game.stopChannel(chatId, 'en', setAt);

        assert.equal((await tick(dueAt)).skippedChannels, 2);
        assert.equal((await readChannel(chatId))?.total, 6);
        assert.equal(
            (await readChannel(chatId))?.nextResetAt,
            nextDueAt.getTime()
        );
        assert.equal(sent.length, 0);
        assert.equal(await countRows(harness, 'channel_snapshots'), 0);
    });

    it('a failed announcement does not repeat the reset, and a disabled loop never runs', async () => {
        const game = createGameService(harness.env);

        await seedChannel(chatId);
        await game.setResetLoop(chatId, everyMonday, 'en', setAt);
        failSending = true;

        assert.equal((await tick(dueAt)).resetChannels, 1);
        assert.equal((await tick(dueAt)).dueChannels, 0);

        await game.setResetLoop(chatId, null, 'en', dueAt);

        assert.equal((await tick(nextDueAt)).dueChannels, 0);
        assert.equal((await readChannel(chatId))?.period, null);
    });
});
