import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { Effect } from 'effect';

import { getMessages } from '../../src/bot/content/messages';
import { createGameService } from '../../src/bot/services/game-service';
import {
    createD1Harness,
    seedGeneratedPlayers,
    type D1Harness
} from './d1-harness';

const racerCount = 15;
const incrementCount = 20;

describe('Daily vote state on D1', () => {
    let harness: D1Harness;

    const createChannel = async () => {
        const channel = await Effect.runPromise(
            harness.repositories.channels.createChannel(-1001, '4.0.1')
        );

        return channel!;
    };
    const createMember = async (channelId: number) => {
        const player = await Effect.runPromise(
            harness.repositories.players.createPlayer(42, "O'Brien")
        );
        const member = await Effect.runPromise(
            harness.repositories.channelMembers.createMember(
                channelId,
                player!.id
            )
        );

        return member!;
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
    });

    it('lets exactly one concurrent claim win the first daily run', async () => {
        const channel = await createChannel();
        const claims = await Promise.all(
            Array.from({ length: racerCount }, (_, index) => {
                return Effect.runPromise(
                    harness.repositories.channels.claimChannelRun(
                        channel.id,
                        null,
                        new Date(1_800_000_000_000 + index)
                    )
                );
            })
        );
        const winners = claims.filter(claimed => claimed !== null);
        const stored = await Effect.runPromise(
            harness.repositories.channels.findChannelByTelegramChatId(-1001)
        );

        assert.equal(winners.length, 1);
        assert.equal(
            stored?.lastVoteAt?.getTime(),
            winners[0]?.lastVoteAt?.getTime()
        );
    });

    it('lets exactly one concurrent claim win against an existing timestamp and supports restore', async () => {
        const channel = await createChannel();
        const previous = new Date(1_700_000_000_000);
        const channels = harness.repositories.channels;

        await Effect.runPromise(channels.touchChannelRun(channel.id, previous));

        const claims = await Promise.all(
            Array.from({ length: racerCount }, (_, index) => {
                return Effect.runPromise(
                    channels.claimChannelRun(
                        channel.id,
                        previous,
                        new Date(1_800_000_000_000 + index)
                    )
                );
            })
        );
        const winner = claims.find(claimed => claimed !== null);

        assert.equal(claims.filter(claimed => claimed !== null).length, 1);

        const restoredWithWrongClaim = await Effect.runPromise(
            channels.restoreClaimedChannelRun(channel.id, new Date(1), previous)
        );
        const restored = await Effect.runPromise(
            channels.restoreClaimedChannelRun(
                channel.id,
                winner!.lastVoteAt!,
                previous
            )
        );

        assert.equal(restoredWithWrongClaim, null);
        assert.equal(restored?.lastVoteAt?.getTime(), previous.getTime());
    });

    it('keeps daily draws going after /run without enough players', async () => {
        const chatId = -1001;
        const previous = new Date(1_700_000_000_000);
        const runAt = new Date(previous.getTime() + 48 * 60 * 60 * 1000);
        const channel = await createChannel();
        const channels = harness.repositories.channels;
        const game = createGameService(harness.env);
        const present = new Set<number>();
        const reader = {
            async getChatMember(_chatId: number, userId: number) {
                return {
                    status: present.has(userId) ? 'member' : 'left',
                    user: {
                        id: userId,
                        is_bot: false,
                        first_name: `User${userId}`
                    }
                } as never;
            }
        };
        const run = (type: 'manual' | 'auto', actorId: number) => {
            return game.runVote(
                chatId,
                actorId,
                runAt,
                reader,
                type,
                false,
                'en'
            );
        };
        const readLastVoteAt = async () => {
            const stored = await Effect.runPromise(
                channels.findChannelByTelegramChatId(chatId)
            );

            return stored?.lastVoteAt?.getTime();
        };

        await seedGeneratedPlayers(harness, 2);
        await harness.env.DB.prepare(
            `INSERT INTO channel_members (channel_id, player_id, created_at, updated_at)
            SELECT ?, id, 0, 0 FROM players`
        )
            .bind(channel.id)
            .run();
        await Effect.runPromise(channels.touchChannelRun(channel.id, previous));

        const { results } = await harness.env.DB.prepare(
            'SELECT telegram_user_id AS id FROM players ORDER BY id'
        ).all<{ id: number }>();
        const userIds = results.map(row => row.id);

        await assert.rejects(run('manual', userIds[0]!), {
            message: getMessages('en').playersNotFound()
        });
        assert.equal(await readLastVoteAt(), previous.getTime());

        present.add(userIds[0]!);
        await assert.rejects(run('manual', userIds[0]!), {
            message: getMessages('en').playersNotEnough()
        });
        assert.equal(await readLastVoteAt(), previous.getTime());

        present.add(userIds[1]!);
        const drawn = await run('auto', userIds[0]!);

        assert.equal(drawn.eligibleCount, 2);
        assert.equal(await readLastVoteAt(), runAt.getTime());
    });

    it('applies concurrent score increments atomically', async () => {
        const channel = await createChannel();
        const member = await createMember(channel.id);

        await Promise.all(
            Array.from({ length: incrementCount }, () => {
                return Effect.runPromise(
                    harness.repositories.channelMembers.incrementMemberScore(
                        member.id
                    )
                );
            })
        );

        const stored = await Effect.runPromise(
            harness.repositories.channelMembers.findMember(
                channel.id,
                member.playerId
            )
        );

        assert.equal(stored?.score, incrementCount);
    });

    it('enforces the non-negative score constraint and duplicate membership uniqueness', async () => {
        const channel = await createChannel();
        const member = await createMember(channel.id);
        const members = harness.repositories.channelMembers;

        await assert.rejects(
            Effect.runPromise(
                members.updateMemberState(member.id, { score: -1 })
            ),
            /Failed query/
        );
        await assert.rejects(
            Effect.runPromise(
                members.createMember(channel.id, member.playerId)
            ),
            /Failed query/
        );

        const stored = await Effect.runPromise(
            members.findMember(channel.id, member.playerId)
        );

        assert.equal(stored?.score, 0);
    });
});
