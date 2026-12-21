import assert from 'node:assert/strict';
import { createHash, timingSafeEqual } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';

import { getMessages } from '../../src/bot/content/messages';
import {
    createD1Harness,
    createWorkerEnv,
    countRows,
    type D1Harness
} from './d1-harness';

const botToken = '123456:integration-test-token';
const webhookSecret = 'integration-webhook-secret';
const webhookPath = '/telegram/integration-path';
const botEnvironment = 'local';
const secretHeader = 'X-Telegram-Bot-Api-Secret-Token';

interface TelegramApiCall {
    method: string;
    payload: unknown;
}

type WorkerModule = typeof import('../../src/worker/index');

const nodeFetchModulePath = () => {
    return require.resolve('node-fetch', {
        paths: [require.resolve('telegraf')]
    });
};

const nonAdminUserId = 79;
const proposalAdminId = '4242';
const proposalPromptParams = { name: 'Ann', minutes: 15 };
const botUserId = 123456;
const botUsername = 'princess_test_bot';

const createTelegramResult = (method: string, payload: unknown) => {
    if (method === 'getMe') {
        return {
            id: 123456,
            is_bot: true,
            first_name: 'Princess',
            username: botUsername
        };
    }

    if (method === 'getChatMember') {
        const userId = (payload as { user_id: number }).user_id;

        return {
            status: userId === nonAdminUserId ? 'member' : 'creator',
            user: { id: userId, is_bot: false, first_name: 'Ann' }
        };
    }

    return { message_id: 1, date: 0, chat: { id: 1, type: 'private' } };
};

const createTelegramFetchStub = (
    calls: TelegramApiCall[],
    shouldFail: (method: string, payload: unknown) => boolean
) => {
    return async (url: URL, init: { body?: unknown }) => {
        const method = url.pathname.split('/').pop() ?? '';
        const payload =
            typeof init.body === 'string' ? JSON.parse(init.body) : null;
        const result = createTelegramResult(method, payload);

        calls.push({ method, payload });

        if (shouldFail(method, payload)) {
            const failure = {
                ok: false,
                error_code: 400,
                description: 'Bad Request: simulated failure'
            };

            return {
                status: 400,
                statusText: 'Bad Request',
                json: async () => failure
            };
        }

        return {
            status: 200,
            statusText: 'OK',
            json: async () => ({ ok: true, result })
        };
    };
};

const createStartUpdate = (updateId: number) => {
    return {
        update_id: updateId,
        message: {
            message_id: updateId,
            date: 1_800_000_000,
            chat: { id: 77, type: 'private', first_name: 'Ann' },
            from: { id: 77, is_bot: false, first_name: 'Ann' },
            text: '/start',
            entities: [{ type: 'bot_command', offset: 0, length: 6 }]
        }
    };
};

interface GroupUpdateOptions {
    entityLength?: number;
    extraMessageFields?: object;
}

const createGroupUpdate = (
    updateId: number,
    userId: number,
    text: string,
    options: GroupUpdateOptions = {}
) => {
    return {
        update_id: updateId,
        message: {
            message_id: updateId,
            date: 1_800_000_000,
            chat: { id: -1001, type: 'supergroup', title: 'Princesses' },
            from: { id: userId, is_bot: false, first_name: 'Ann' },
            text,
            entities: [
                {
                    type: 'bot_command',
                    offset: 0,
                    length: options.entityLength ?? text.length
                }
            ],
            ...options.extraMessageFields
        }
    };
};

const forwardedReplyFields = {
    forward_from: { id: 55, is_bot: false, first_name: 'Bob' },
    forward_date: 1_800_000_000,
    reply_to_message: {
        message_id: 1,
        date: 1_800_000_000,
        chat: { id: -1001, type: 'supergroup', title: 'Princesses' },
        from: { id: 55, is_bot: false, first_name: 'Bob' },
        text: 'hello'
    }
};

const createPrivateUpdate = (updateId: number, text: string) => {
    return {
        update_id: updateId,
        message: {
            message_id: updateId,
            date: 1_800_000_000,
            chat: { id: 77, type: 'private', first_name: 'Ann' },
            from: { id: 77, is_bot: false, first_name: 'Ann' },
            text,
            entities: [
                {
                    type: 'bot_command',
                    offset: 0,
                    length: (text.split(' ')[0] ?? text).length
                }
            ]
        }
    };
};

interface RepliedTo {
    fromId: number;
    text: string;
    messageId?: number;
}

const createGroupReplyUpdate = (
    updateId: number,
    userId: number,
    text: string,
    repliedTo: RepliedTo
) => {
    return {
        update_id: updateId,
        message: {
            message_id: updateId,
            date: 1_800_000_000,
            chat: { id: -1001, type: 'supergroup', title: 'Princesses' },
            from: { id: userId, is_bot: false, first_name: 'Ann' },
            text,
            reply_to_message: {
                message_id: repliedTo.messageId ?? 1,
                date: 1_800_000_000,
                chat: { id: -1001, type: 'supergroup', title: 'Princesses' },
                from: {
                    id: repliedTo.fromId,
                    is_bot: repliedTo.fromId === botUserId,
                    first_name: 'Princess'
                },
                text: repliedTo.text
            }
        }
    };
};

const createPrivateReplyUpdate = (
    updateId: number,
    text: string,
    repliedTo: RepliedTo
) => {
    return {
        update_id: updateId,
        message: {
            message_id: updateId,
            date: 1_800_000_000,
            chat: { id: 77, type: 'private', first_name: 'Ann' },
            from: { id: 77, is_bot: false, first_name: 'Ann' },
            text,
            reply_to_message: {
                message_id: repliedTo.messageId ?? 1,
                date: 1_800_000_000,
                chat: { id: 77, type: 'private', first_name: 'Ann' },
                from: {
                    id: repliedTo.fromId,
                    is_bot: repliedTo.fromId === botUserId,
                    first_name: 'Princess'
                },
                text: repliedTo.text
            }
        }
    };
};

describe('Telegram webhook through the Worker on D1', () => {
    let harness: D1Harness;
    let worker: WorkerModule['default'];
    let apiCalls: TelegramApiCall[];
    let restoreRuntimePatches: (() => void) | undefined;
    let failingMethods: ReadonlySet<string> = new Set();
    let failingChatMemberUserIds: ReadonlySet<number> = new Set();

    const deliver = (update: object, secret = webhookSecret) => {
        return worker.fetch(
            new Request(`https://example.test${webhookPath}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    [secretHeader]: secret
                },
                body: JSON.stringify(update)
            }),
            createWorkerEnv(harness, {
                ADMIN_ID: proposalAdminId,
                BOT_TOKEN: botToken,
                TELEGRAM_WEBHOOK_SECRET: webhookSecret,
                TELEGRAM_WEBHOOK_PATH: webhookPath
            }),
            { waitUntil() {}, passThroughOnException() {} } as never
        );
    };
    const countSendMessageCalls = () => {
        return apiCalls.filter(call => call.method === 'sendMessage').length;
    };
    let nextUpdateId = 9000;
    const send = async (
        userId: number,
        command: string,
        options?: GroupUpdateOptions
    ) => {
        const response = await deliver(
            createGroupUpdate(nextUpdateId, userId, command, options)
        );

        nextUpdateId += 1;

        assert.equal(response.status, 200);
    };
    const sendPrivate = async (command: string) => {
        const response = await deliver(
            createPrivateUpdate(nextUpdateId, command)
        );

        nextUpdateId += 1;

        assert.equal(response.status, 200);
    };
    const sendGroupReply = async (
        userId: number,
        text: string,
        repliedTo: RepliedTo
    ) => {
        const response = await deliver(
            createGroupReplyUpdate(nextUpdateId, userId, text, repliedTo)
        );

        nextUpdateId += 1;

        assert.equal(response.status, 200);
    };
    const sendPrivateReply = async (text: string, repliedTo: RepliedTo) => {
        const response = await deliver(
            createPrivateReplyUpdate(nextUpdateId, text, repliedTo)
        );

        nextUpdateId += 1;

        assert.equal(response.status, 200);
    };
    const readSentMessages = () => {
        return apiCalls
            .filter(call => call.method === 'sendMessage')
            .map(call => {
                return call.payload as {
                    chat_id: number | string;
                    text: string;
                    reply_markup?: {
                        force_reply?: boolean;
                        selective?: boolean;
                        input_field_placeholder?: string;
                    };
                };
            });
    };
    const readEditedMessages = () => {
        return apiCalls
            .filter(call => call.method === 'editMessageText')
            .map(call => {
                return call.payload as {
                    chat_id: number | string;
                    message_id: number;
                    text: string;
                };
            });
    };
    const wasForwardedToAdmin = () => {
        return readSentMessages().some(message => {
            return String(message.chat_id) === proposalAdminId;
        });
    };
    const backdateProposalRequests = (milliseconds: number) => {
        return harness.env.DB.prepare(
            'UPDATE proposal_requests SET created_at = created_at - ?'
        )
            .bind(milliseconds)
            .run();
    };
    const readLastReplyText = () => {
        const reply = apiCalls
            .filter(call => call.method === 'sendMessage')
            .at(-1);

        return (reply?.payload as { text: string } | undefined)?.text ?? '';
    };
    const readChannel = () => {
        return harness.env.DB.prepare(
            'SELECT stopped_at AS stoppedAt, last_vote_at AS lastVoteAt, language FROM channels'
        ).first<{
            stoppedAt: number | null;
            lastVoteAt: number | null;
            language: string;
        }>();
    };
    const readPlayerUserIds = async () => {
        const { results } = await harness.env.DB.prepare(
            'SELECT telegram_user_id AS telegramUserId FROM players ORDER BY telegram_user_id'
        ).all<{ telegramUserId: number }>();

        return results.map(row => {
            return row.telegramUserId;
        });
    };

    before(async () => {
        harness = await createD1Harness();
        await harness.applyMigrations();
        apiCalls = [];

        const fetchModulePath = nodeFetchModulePath();
        const originalFetchModule = require.cache[fetchModulePath];
        const subtle = crypto.subtle as unknown as Record<string, unknown>;
        const originalTimingSafeEqual = subtle.timingSafeEqual;

        require.cache[fetchModulePath] = {
            id: fetchModulePath,
            filename: fetchModulePath,
            loaded: true,
            exports: createTelegramFetchStub(apiCalls, (method, payload) => {
                if (failingMethods.has(method)) {
                    return true;
                }

                const userId = (payload as { user_id?: number } | null)
                    ?.user_id;

                return (
                    method === 'getChatMember' &&
                    userId !== undefined &&
                    failingChatMemberUserIds.has(userId)
                );
            })
        } as never;
        subtle.timingSafeEqual = (left: ArrayBuffer, right: ArrayBuffer) => {
            return timingSafeEqual(new Uint8Array(left), new Uint8Array(right));
        };
        restoreRuntimePatches = () => {
            if (originalFetchModule) {
                require.cache[fetchModulePath] = originalFetchModule;
            } else {
                delete require.cache[fetchModulePath];
            }

            subtle.timingSafeEqual = originalTimingSafeEqual;
        };

        worker = (await import('../../src/worker/index')).default;
    });

    after(async () => {
        restoreRuntimePatches?.();
        await harness.dispose();
    });

    beforeEach(async () => {
        await harness.clearApplicationTables();
        apiCalls.length = 0;
        failingMethods = new Set();
        failingChatMemberUserIds = new Set();
    });

    it('admin forget then restore works without a channel row and non-admins are refused', async () => {
        await send(77, '/start');
        await send(77, '/join');
        await send(78, '/join');

        assert.equal(await countRows(harness, 'channels'), 1);
        assert.equal(await countRows(harness, 'channel_members'), 2);

        await send(79, `/forget@${botUsername}`);

        assert.equal(await countRows(harness, 'channels'), 1);
        assert.equal(await countRows(harness, 'channel_snapshots'), 0);

        await send(77, `/forget@${botUsername}`);

        assert.equal(await countRows(harness, 'channels'), 0);
        assert.equal(await countRows(harness, 'channel_snapshots'), 1);

        await send(79, `/restore@${botUsername}`);

        assert.equal(await countRows(harness, 'channels'), 0);

        await send(77, `/restore@${botUsername}`);

        assert.equal(await countRows(harness, 'channels'), 1);
        assert.equal(await countRows(harness, 'channel_members'), 2);
    });

    it('resumes a paused group for an admin /start and keeps it paused for a non-admin', async () => {
        await send(77, '/start');
        await send(77, '/join');
        await send(77, `/stop@${botUsername}`);

        const pausedChannel = await readChannel();
        const LL = getMessages(pausedChannel?.language as never);

        assert.notEqual(pausedChannel?.stoppedAt, null);
        assert.equal(readLastReplyText(), LL.successStop());

        await send(nonAdminUserId, '/start');

        assert.notEqual((await readChannel())?.stoppedAt, null);
        assert.ok(readLastReplyText().includes(LL.gameStopped()));
        assert.equal(readLastReplyText().includes(LL.successResume()), false);

        await send(77, '/start');

        assert.equal((await readChannel())?.stoppedAt, null);
        assert.ok(readLastReplyText().includes(LL.successResume()));
        assert.equal(readLastReplyText().includes(LL.gameStopped()), false);
    });

    it('refuses /run after /stop without drawing a winner', async () => {
        await send(77, '/start');
        await send(77, '/join');
        await send(78, '/join');
        await send(77, `/stop@${botUsername}`);

        const LL = getMessages((await readChannel())?.language as never);

        await send(77, '/run');

        assert.equal(readLastReplyText(), LL.gameStopped());
        assert.equal((await readChannel())?.lastVoteAt, null);
        assert.equal(await countRows(harness, 'vote_wins'), 0);
    });

    it('/loop is set by admins only, shows its state to everyone and resets on demand', async () => {
        const sendLoop = (userId: number, args = '') => {
            return send(userId, `/loop${args}`, { entityLength: 5 });
        };

        await send(77, '/start');
        await send(77, '/join');
        await send(78, '/join');

        const LL = getMessages((await readChannel())?.language as never);

        await sendLoop(nonAdminUserId, ' weekly');
        assert.equal(readLastReplyText(), LL.accessDenied({ name: 'Ann' }));

        await sendLoop(nonAdminUserId);
        assert.ok(readLastReplyText().startsWith(LL.resetLoop.statusOff()));

        await sendLoop(77, ' now');
        assert.equal(readLastReplyText(), LL.resetLoop.nowNeedsSchedule());

        await sendLoop(77, ' weekly 9');
        assert.ok(readLastReplyText().startsWith(LL.resetLoop.invalid()));

        await sendLoop(77, ' щотижня пт');
        assert.match(readLastReplyText(), /щотижня \(п.ятниця\)/);

        await sendLoop(nonAdminUserId);
        assert.match(readLastReplyText(), /п.ятниця/);

        await sendLoop(77, ' зараз');
        assert.equal(readLastReplyText(), LL.resetLoop.nothingToReset());

        await send(77, '/run');
        await sendLoop(77, ' зараз');
        assert.ok(
            readLastReplyText().includes(LL.resetLoop.doneTitle.weekly())
        );
        assert.equal(await countRows(harness, 'channel_snapshots'), 1);
        assert.notEqual((await readChannel())?.lastVoteAt, null);

        await sendLoop(77, ' off');
        assert.equal(readLastReplyText(), LL.resetLoop.statusOff());
    });

    it('restore over a different current roster removes the orphaned extra players', async () => {
        await send(77, '/start');
        await send(77, '/join');
        await send(78, '/join');
        await send(77, `/forget@${botUsername}`);

        assert.equal(await countRows(harness, 'channels'), 0);
        assert.deepEqual(await readPlayerUserIds(), []);

        await send(77, '/start');
        await send(81, '/join');
        await send(82, '/join');

        assert.deepEqual(await readPlayerUserIds(), [81, 82]);

        await send(77, `/restore@${botUsername}`);

        assert.equal(await countRows(harness, 'channels'), 1);
        assert.equal(await countRows(harness, 'channel_members'), 2);
        assert.deepEqual(await readPlayerUserIds(), [77, 78]);
        assert.equal(await countRows(harness, 'channel_snapshots'), 2);
    });

    describe('destructive commands in groups require the bot name', () => {
        const readHint = async (command: string) => {
            const LL = getMessages((await readChannel())?.language as never);

            return LL.groupCommandNeedsBotName({
                command,
                username: botUsername
            });
        };
        const seedGroup = async () => {
            await send(77, '/start');
            await send(77, '/join');
            await send(78, '/join');
            apiCalls.length = 0;
        };

        it('refuses a bare /forget from an admin with a hint and deletes nothing', async () => {
            await seedGroup();
            await send(77, '/forget');

            assert.equal(countSendMessageCalls(), 1);
            assert.equal(readLastReplyText(), await readHint('forget'));
            assert.equal(await countRows(harness, 'channels'), 1);
            assert.equal(await countRows(harness, 'channel_members'), 2);
            assert.equal(await countRows(harness, 'channel_snapshots'), 0);
        });

        it('accepts the bot name case-insensitively', async () => {
            await seedGroup();
            await send(77, '/forget@PRINCESS_Test_Bot');

            assert.equal(await countRows(harness, 'channels'), 0);
            assert.equal(await countRows(harness, 'channel_snapshots'), 1);

            await send(77, '/restore@Princess_TEST_bot');

            assert.equal(await countRows(harness, 'channels'), 1);
            assert.equal(await countRows(harness, 'channel_members'), 2);
        });

        it('ignores a command addressed to another bot without any reply', async () => {
            await seedGroup();
            await send(77, '/forget@someotherbot');
            await send(77, '/stop@someotherbot');
            await send(77, '/reset@someotherbot');
            await send(77, '/restore@someotherbot');

            assert.equal(apiCalls.length, 0);
            assert.equal(await countRows(harness, 'channels'), 1);
            assert.equal(await countRows(harness, 'channel_members'), 2);
            assert.equal(await countRows(harness, 'channel_snapshots'), 0);
            assert.equal((await readChannel())?.stoppedAt, null);
        });

        it('refuses bare /stop, /reset and /restore and keeps the state unchanged', async () => {
            await seedGroup();

            for (const command of ['stop', 'reset', 'restore']) {
                apiCalls.length = 0;
                await send(77, `/${command}`);

                assert.equal(countSendMessageCalls(), 1);
                assert.equal(readLastReplyText(), await readHint(command));
            }

            assert.equal((await readChannel())?.stoppedAt, null);
            assert.equal(await countRows(harness, 'channel_members'), 2);
            assert.equal(await countRows(harness, 'channel_snapshots'), 0);
        });

        it('refuses uppercase and empty-suffix spellings of a guarded command', async () => {
            await seedGroup();

            for (const text of ['/STOP', '/stop@']) {
                apiCalls.length = 0;
                await send(77, text);

                assert.equal(countSendMessageCalls(), 1);
                assert.equal(readLastReplyText(), await readHint('stop'));
            }

            assert.equal((await readChannel())?.stoppedAt, null);
        });

        it('refuses a guarded command followed by arguments when the entity covers only the command', async () => {
            await seedGroup();

            const cases = [
                { text: '/stop foo', entityLength: 5, command: 'stop' },
                { text: '/stop@', entityLength: 5, command: 'stop' },
                { text: '/forget now', entityLength: 7, command: 'forget' }
            ];

            for (const { text, entityLength, command } of cases) {
                apiCalls.length = 0;
                await send(77, text, { entityLength });

                assert.equal(countSendMessageCalls(), 1);
                assert.equal(readLastReplyText(), await readHint(command));
            }

            assert.equal((await readChannel())?.stoppedAt, null);
            assert.equal(await countRows(harness, 'channels'), 1);
            assert.equal(await countRows(harness, 'channel_members'), 2);
            assert.equal(await countRows(harness, 'channel_snapshots'), 0);
        });

        it('skips the guard for a forwarded reply and the handler ignores it without a hint', async () => {
            await seedGroup();

            for (const text of [
                '/forget',
                `/forget@${botUsername}`,
                '/stop',
                `/reset@${botUsername}`
            ]) {
                await send(77, text, {
                    extraMessageFields: forwardedReplyFields
                });
            }

            assert.equal(apiCalls.length, 0);
            assert.equal((await readChannel())?.stoppedAt, null);
            assert.equal(await countRows(harness, 'channels'), 1);
            assert.equal(await countRows(harness, 'channel_members'), 2);
            assert.equal(await countRows(harness, 'channel_snapshots'), 0);
        });

        it('swallows a failing hint send and still acknowledges the update', async () => {
            await seedGroup();
            failingMethods = new Set(['sendMessage']);
            await send(77, '/forget');

            assert.equal(countSendMessageCalls(), 1);
            assert.equal((await readChannel())?.stoppedAt, null);
            assert.equal(await countRows(harness, 'channels'), 1);
            assert.equal(await countRows(harness, 'channel_members'), 2);
            assert.equal(await countRows(harness, 'channel_snapshots'), 0);
            assert.deepEqual(
                await harness.env.DB.prepare(
                    'SELECT status FROM telegram_updates ORDER BY update_id DESC LIMIT 1'
                ).first(),
                { status: 'processed' }
            );
        });

        it('shows the real bot username in the /start note and the explicit form in reset and forget replies', async () => {
            await send(77, '/start');

            const LL = getMessages((await readChannel())?.language as never);

            assert.ok(
                readLastReplyText().includes(
                    LL.groupCommandsNote({ username: botUsername })
                )
            );
            assert.ok(readLastReplyText().includes(`/stop@${botUsername}`));

            await send(77, '/join');
            await send(77, `/reset@${botUsername}`);

            assert.equal(
                readLastReplyText(),
                LL.successReset({ username: botUsername })
            );
            assert.ok(readLastReplyText().includes(`/restore@${botUsername}`));

            await send(77, `/forget@${botUsername}`);

            assert.equal(
                readLastReplyText(),
                LL.successForget({ username: botUsername })
            );
            assert.ok(readLastReplyText().includes(`/restore@${botUsername}`));
        });

        it('refuses the bare form for non-admins too without running the admin check', async () => {
            await seedGroup();
            await send(nonAdminUserId, '/reset');

            assert.equal(readLastReplyText(), await readHint('reset'));
            assert.equal(
                apiCalls.some(call => call.method === 'getChatMember'),
                false
            );
        });

        it('keeps bare /join, /run and /top working in groups', async () => {
            await send(77, '/start');
            await send(77, '/join');
            await send(78, '/join');
            await send(81, '/join');
            await send(77, '/run');

            assert.equal(await countRows(harness, 'vote_wins'), 1);

            await send(77, '/top');

            const LL = getMessages((await readChannel())?.language as never);

            assert.ok(readLastReplyText().includes(LL.top()));
        });

        it('does not block bare guarded commands in a private chat', async () => {
            for (const command of ['stop', 'reset', 'forget', 'restore']) {
                apiCalls.length = 0;
                await sendPrivate(`/${command}`);

                assert.equal(countSendMessageCalls(), 1);
                assert.equal(
                    readLastReplyText(),
                    getMessages().greetingsError()
                );
            }
        });
    });

    describe('/debug', () => {
        it('denies a group non-admin with the access denied message and no report', async () => {
            await send(77, '/start');
            await send(77, '/join');
            await send(nonAdminUserId, '/join');
            apiCalls.length = 0;

            await send(nonAdminUserId, '/debug');

            const LL = getMessages((await readChannel())?.language as never);

            assert.equal(countSendMessageCalls(), 1);
            assert.equal(readLastReplyText(), LL.accessDenied({ name: 'Ann' }));
        });

        it('reports the registered group state to an admin without a bot name', async () => {
            await send(77, '/start');
            await send(77, '/join');
            await send(nonAdminUserId, '/join');
            apiCalls.length = 0;

            await send(77, '/debug');

            const LL = getMessages((await readChannel())?.language as never);
            const reply = readLastReplyText();

            assert.equal(countSendMessageCalls(), 1);
            assert.ok(reply.includes('<code>-1001</code>'));
            assert.ok(reply.includes(`${LL.debug.userId()}: <code>77</code>`));
            assert.ok(
                reply.includes(
                    `${LL.debug.registered()}: <code>${LL.debug.yes()}</code>`
                )
            );
            assert.ok(
                reply.includes(`${LL.debug.playersTotal()}: <code>2</code>`)
            );
            assert.ok(
                reply.includes(`${LL.debug.yourStatus()}: <code>creator</code>`)
            );
            assert.ok(
                reply.includes(`${LL.debug.botStatus()}: <code>creator</code>`)
            );
            const lastReply = apiCalls
                .filter(call => call.method === 'sendMessage')
                .at(-1)?.payload as { parse_mode?: string } | undefined;

            assert.equal(lastReply?.parse_mode, 'HTML');
        });

        it('succeeds for a chat without a channel row', async () => {
            await send(77, '/debug');

            const LL = getMessages();
            const reply = readLastReplyText();

            assert.equal(await countRows(harness, 'channels'), 0);
            assert.ok(reply.includes('<code>-1001</code>'));
            assert.ok(
                reply.includes(
                    `${LL.debug.registered()}: <code>${LL.debug.no()}</code>`
                )
            );
            assert.equal(reply.includes(LL.debug.channelId()), false);
        });

        it('reports the backup of a forgotten group', async () => {
            await send(77, '/start');
            await send(77, '/join');
            await send(77, `/forget@${botUsername}`);
            await send(77, '/debug');

            const LL = getMessages();
            const reply = readLastReplyText();

            assert.equal(await countRows(harness, 'channels'), 0);
            assert.ok(
                reply.includes(
                    `${LL.debug.registered()}: <code>${LL.debug.no()}</code>`
                )
            );
            assert.ok(
                reply.includes(
                    `${LL.debug.backupReason()}: <code>forget</code>`
                )
            );
        });

        it('replies with the generic error when the caller getChatMember fails', async () => {
            await send(77, '/start');
            apiCalls.length = 0;
            failingChatMemberUserIds = new Set([77]);
            await send(77, '/debug');

            assert.equal(countSendMessageCalls(), 1);
            assert.equal(readLastReplyText(), getMessages().error());
        });

        it('reports an unavailable bot status when the bot getChatMember fails', async () => {
            await send(77, '/start');
            await send(77, '/join');
            failingChatMemberUserIds = new Set([botUserId]);
            await send(77, '/debug');

            const LL = getMessages();
            const reply = readLastReplyText();

            assert.ok(
                reply.includes(`${LL.debug.yourStatus()}: <code>creator</code>`)
            );
            assert.ok(
                reply.includes(
                    `${LL.debug.botStatus()}: <code>${LL.debug.unavailable()}</code>`
                )
            );
            assert.ok(
                reply.includes(
                    `${LL.debug.registered()}: <code>${LL.debug.yes()}</code>`
                )
            );
        });

        it('picks the newest recorded win for the last winner section', async () => {
            const newestWonAt = 1_800_000_100_000;

            await send(77, '/start');
            await send(77, '/join');
            await send(78, '/join');
            await harness.env.DB.prepare(
                `INSERT INTO vote_wins (channel_id, player_id, won_at, mode, eligible_count)
                 SELECT c.id, p.id, ?, 'manual', 3 FROM channels c, players p WHERE p.telegram_user_id = 77
                 UNION ALL
                 SELECT c.id, p.id, ?, 'auto', 2 FROM channels c, players p WHERE p.telegram_user_id = 78`
            )
                .bind(newestWonAt, 1_700_000_000_000)
                .run();
            await send(77, '/debug');

            const LL = getMessages();
            const reply = readLastReplyText();
            const expectedWonAt = new Date(newestWonAt)
                .toISOString()
                .replace(/\.\d{3}Z$/, 'Z');

            assert.ok(
                reply.includes(
                    `${LL.debug.wonAt()}: <code>${expectedWonAt}</code>`
                )
            );
            assert.ok(
                reply.includes(`${LL.debug.winMode()}: <code>manual</code>`)
            );
            assert.ok(
                reply.includes(`${LL.debug.eligibleCount()}: <code>3</code>`)
            );
            assert.equal(reply.includes('<code>auto</code>'), false);
        });

        it('never prints another player id or the snapshot payload', async () => {
            await send(77, '/start');
            await send(77, '/join');
            await send(78, '/join');
            await send(nonAdminUserId, '/join');
            await send(77, `/reset@${botUsername}`);
            await send(77, '/debug');

            const reply = readLastReplyText();

            assert.equal(await countRows(harness, 'channel_snapshots'), 1);

            assert.ok(reply.includes('<code>77</code>'));
            assert.equal(reply.includes('<code>78</code>'), false);
            assert.equal(reply.includes('<code>79</code>'), false);
            assert.equal(reply.includes('payload'), false);
            assert.equal(reply.includes('displayName'), false);
        });

        it('reports ids and a no group data note in a private chat', async () => {
            await sendPrivate('/debug');

            const LL = getMessages();
            const reply = readLastReplyText();

            assert.ok(reply.includes(`${LL.debug.chatId()}: <code>77</code>`));
            assert.ok(reply.includes(LL.debug.noGroupData()));
            assert.equal(reply.includes(LL.debug.registered()), false);
            assert.equal(
                apiCalls.some(call => call.method === 'getChatMember'),
                false
            );
        });
    });

    it('asks for a proposal with a forced reply on /propose', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');

        const [prompt] = readSentMessages();

        assert.equal(prompt?.text, LL.proposalEnter(proposalPromptParams));
        assert.equal(prompt?.reply_markup?.force_reply, true);
        assert.equal(prompt?.reply_markup?.selective, true);
        assert.equal(
            prompt?.reply_markup?.input_field_placeholder,
            LL.proposalPlaceholder()
        );
    });

    it('ignores a message from the requester that is not a reply to the prompt', async () => {
        await sendPrivate('/propose');
        apiCalls.length = 0;

        const update = createPrivateUpdate(nextUpdateId, 'Вітаю, королево!');
        const response = await deliver({
            ...update,
            message: { ...update.message, entities: [] }
        });

        nextUpdateId += 1;

        assert.equal(response.status, 200);
        assert.equal(wasForwardedToAdmin(), false);
        assert.equal(await countRows(harness, 'proposal_requests'), 1);
    });

    it('forwards a reply to the proposal prompt to the admin and confirms to the author', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        apiCalls.length = 0;
        await sendPrivateReply('Ваше високосте, Ваша Величносте!', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        const [forwarded, confirmation] = readSentMessages();

        assert.equal(String(forwarded?.chat_id), proposalAdminId);
        assert.equal(
            forwarded?.text,
            `Ваше високосте, Ваша Величносте!\n${LL.from({ value: 'Ann' })}`
        );
        assert.equal(confirmation?.chat_id, 77);
        assert.equal(confirmation?.text, LL.proposalLeave());
        assert.equal(await countRows(harness, 'channel_members'), 0);
    });

    it('keeps a forwarded proposal within the Telegram message limit', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        apiCalls.length = 0;
        await sendPrivateReply('a'.repeat(4096), {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        const [forwarded] = readSentMessages();

        assert.equal(forwarded?.text.length, 4096);
        assert.ok(forwarded?.text.endsWith(LL.from({ value: 'Ann' })));
    });

    it('forwards a proposal that contains a word the sticker listener reacts to', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        apiCalls.length = 0;
        await sendPrivateReply('принцеса дня', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        assert.equal(String(readSentMessages()[0]?.chat_id), proposalAdminId);
        assert.equal(
            apiCalls.some(call => {
                return call.method === 'sendSticker';
            }),
            false
        );
    });

    it('rejects a proposal that contains a command and lets the author try again', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        apiCalls.length = 0;
        await sendPrivateReply('/start now', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        const [rejection] = readSentMessages();

        assert.equal(readSentMessages().length, 1);
        assert.equal(rejection?.chat_id, 77);
        assert.equal(rejection?.text, LL.proposalWrong());
        assert.equal(rejection?.reply_markup?.force_reply, true);

        apiCalls.length = 0;
        await sendPrivateReply('Вітаю, королево!', {
            fromId: botUserId,
            text: LL.proposalWrong()
        });

        assert.equal(String(readSentMessages()[0]?.chat_id), proposalAdminId);
    });

    it('does not forward replies to anything but the proposal prompt', async () => {
        const LL = getMessages('ua');

        await sendPrivateReply('some text', {
            fromId: 55,
            text: LL.proposalEnter(proposalPromptParams)
        });
        await sendPrivateReply('some text', {
            fromId: botUserId,
            text: 'another bot message'
        });

        assert.equal(
            readSentMessages().some(message => {
                return String(message.chat_id) === proposalAdminId;
            }),
            false
        );
    });

    it('stores the prompt of a pending proposal for the requester', async () => {
        await send(77, '/propose');

        const row = await harness.env.DB.prepare(
            'SELECT chat_id AS chatId, user_id AS userId, prompt_message_id AS promptMessageId FROM proposal_requests'
        ).first<{ chatId: number; userId: number; promptMessageId: number }>();

        assert.deepEqual(row, {
            chatId: -1001,
            userId: 77,
            promptMessageId: 1
        });
    });

    it('does not forward a reply from another group member to the requester prompt', async () => {
        const LL = getMessages('ua');

        await send(77, '/propose');
        apiCalls.length = 0;
        await sendGroupReply(78, 'Привіт, королево!', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        assert.equal(wasForwardedToAdmin(), false);
        assert.equal(countSendMessageCalls(), 0);
        assert.equal(await countRows(harness, 'proposal_requests'), 1);
        assert.equal(readEditedMessages().length, 0);
    });

    it('forwards a group reply from the requester and closes the prompt', async () => {
        const LL = getMessages('ua');

        await send(77, '/propose');
        apiCalls.length = 0;
        await sendGroupReply(77, 'Привіт, королево!', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        assert.equal(wasForwardedToAdmin(), true);
        assert.equal(await countRows(harness, 'proposal_requests'), 0);
        assert.deepEqual(readEditedMessages(), [
            {
                chat_id: -1001,
                message_id: 1,
                text: LL.proposalClosed()
            }
        ]);
    });

    it('does not forward a second reply after a successful proposal', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        await sendPrivateReply('Перша версія', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });
        apiCalls.length = 0;
        await sendPrivateReply('Друга версія', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        assert.equal(wasForwardedToAdmin(), false);
        assert.equal(readSentMessages().length, 0);
    });

    it('does not forward a reply to a prompt that is not the latest one', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        apiCalls.length = 0;
        await sendPrivateReply('Стара відповідь', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams),
            messageId: 5
        });

        assert.equal(wasForwardedToAdmin(), false);
        assert.equal(await countRows(harness, 'proposal_requests'), 1);
    });

    it('does not forward a reply to an expired proposal prompt and drops the request', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        await backdateProposalRequests(15 * 60 * 1000 + 1000);
        apiCalls.length = 0;
        await sendPrivateReply('Запізніла відповідь', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        assert.equal(wasForwardedToAdmin(), false);
        assert.equal(await countRows(harness, 'proposal_requests'), 0);
    });

    it('keeps the original expiry when a rejected proposal gets a retry prompt', async () => {
        const LL = getMessages('ua');
        const ageMilliseconds = 10 * 60 * 1000;

        await sendPrivate('/propose');
        await backdateProposalRequests(ageMilliseconds);
        await sendPrivateReply('/start now', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        const row = await harness.env.DB.prepare(
            'SELECT created_at AS createdAt FROM proposal_requests'
        ).first<{ createdAt: number }>();

        assert.equal(await countRows(harness, 'proposal_requests'), 1);
        assert.ok(Date.now() - (row?.createdAt ?? 0) >= ageMilliseconds);

        await backdateProposalRequests(6 * 60 * 1000);
        apiCalls.length = 0;
        await sendPrivateReply('Вітаю, королево!', {
            fromId: botUserId,
            text: LL.proposalWrong()
        });

        assert.equal(wasForwardedToAdmin(), false);
        assert.equal(await countRows(harness, 'proposal_requests'), 0);
    });

    it('treats a /cancel reply to the prompt as a cancellation', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        apiCalls.length = 0;

        const update = createPrivateReplyUpdate(nextUpdateId, '/cancel', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        nextUpdateId += 1;

        const response = await deliver({
            ...update,
            message: {
                ...update.message,
                entities: [{ type: 'bot_command', offset: 0, length: 7 }]
            }
        });

        assert.equal(response.status, 200);
        assert.equal(await countRows(harness, 'proposal_requests'), 0);
        assert.equal(readSentMessages().length, 1);
        assert.equal(readLastReplyText(), LL.proposalCancelled());
        assert.equal(
            readSentMessages().some(message => {
                return message.text === LL.proposalWrong();
            }),
            false
        );
        assert.equal(wasForwardedToAdmin(), false);
    });

    it('forwards two back-to-back replies to the same prompt exactly once', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        apiCalls.length = 0;

        const firstUpdateId = nextUpdateId;
        const secondUpdateId = nextUpdateId + 1;

        nextUpdateId += 2;

        const responses = await Promise.all(
            [firstUpdateId, secondUpdateId].map(updateId => {
                return deliver(
                    createPrivateReplyUpdate(updateId, `Версія ${updateId}`, {
                        fromId: botUserId,
                        text: LL.proposalEnter(proposalPromptParams)
                    })
                );
            })
        );

        assert.deepEqual(
            responses.map(response => {
                return response.status;
            }),
            [200, 200]
        );
        assert.equal(
            readSentMessages().filter(message => {
                return String(message.chat_id) === proposalAdminId;
            }).length,
            1
        );
        assert.equal(await countRows(harness, 'proposal_requests'), 0);
    });

    it('closes the old prompt when /propose is sent again', async () => {
        const LL = getMessages('ua');

        await send(77, '/propose');
        apiCalls.length = 0;
        await send(77, '/propose');

        assert.deepEqual(readEditedMessages(), [
            {
                chat_id: -1001,
                message_id: 1,
                text: LL.proposalCancelled()
            }
        ]);
        assert.equal(await countRows(harness, 'proposal_requests'), 1);
    });

    it('cancels a pending proposal on /cancel and ignores a later reply', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        apiCalls.length = 0;
        await sendPrivate('/cancel');

        assert.equal(await countRows(harness, 'proposal_requests'), 0);
        assert.deepEqual(readEditedMessages(), [
            {
                chat_id: 77,
                message_id: 1,
                text: LL.proposalCancelled()
            }
        ]);
        assert.equal(readLastReplyText(), LL.proposalCancelled());

        apiCalls.length = 0;
        await sendPrivateReply('Запізніла відповідь', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        assert.equal(wasForwardedToAdmin(), false);
    });

    it('cancels a pending proposal on /cancel addressed to the bot in a group', async () => {
        const LL = getMessages('ua');

        await send(77, '/propose');
        apiCalls.length = 0;
        await send(77, `/cancel@${botUsername}`);

        assert.equal(await countRows(harness, 'proposal_requests'), 0);
        assert.equal(readLastReplyText(), LL.proposalCancelled());
    });

    it('keeps the proposal of the requester when another member sends /cancel in a group', async () => {
        await send(77, '/propose');
        apiCalls.length = 0;
        await send(78, '/cancel');

        assert.equal(await countRows(harness, 'proposal_requests'), 1);
        assert.equal(countSendMessageCalls(), 0);
        assert.equal(readEditedMessages().length, 0);
    });

    it('reports nothing to cancel in a private chat', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/cancel');

        assert.equal(readLastReplyText(), LL.proposalNothingToCancel());
        assert.equal(readEditedMessages().length, 0);
    });

    it('stays silent on /cancel in a group when nothing is pending', async () => {
        await send(77, '/cancel');

        assert.equal(countSendMessageCalls(), 0);
    });

    it('does not report a failed prompt edit as a proposal failure', async () => {
        const LL = getMessages('ua');

        await sendPrivate('/propose');
        failingMethods = new Set(['editMessageText']);
        apiCalls.length = 0;
        await sendPrivateReply('Вітаю, королево!', {
            fromId: botUserId,
            text: LL.proposalEnter(proposalPromptParams)
        });

        assert.equal(wasForwardedToAdmin(), true);
        assert.equal(await countRows(harness, 'proposal_requests'), 0);
    });

    describe('language in private chats and groups', () => {
        const readPlayerLanguage = (telegramUserId: number) => {
            return harness.env.DB.prepare(
                'SELECT language FROM players WHERE telegram_user_id = ?'
            )
                .bind(telegramUserId)
                .first<{ language: string | null }>();
        };

        const readStatsHeading = (locale: 'en' | 'ua') => {
            const statsMessage = getMessages(locale).stats({
                groups: 0,
                players: 0,
                youtube: '',
                mail: ''
            });

            return statsMessage.split('\n')[0] ?? statsMessage;
        };

        it('changes the language in a private chat without creating a channel', async () => {
            await sendPrivate('/lang en');

            assert.equal(countSendMessageCalls(), 1);
            assert.equal(
                readLastReplyText(),
                getMessages('en').lang.updatedPrivate({ language: 'en' })
            );
            assert.notEqual(readLastReplyText(), getMessages().hasNotData());
            assert.equal(await countRows(harness, 'channels'), 0);
            assert.equal((await readPlayerLanguage(77))?.language, 'en');
        });

        it('answers later private commands in the chosen language', async () => {
            await sendPrivate('/lang en');
            apiCalls.length = 0;
            await sendPrivate('/stats');

            assert.ok(readLastReplyText().startsWith(readStatsHeading('en')));

            await sendPrivate('/lang ua');
            apiCalls.length = 0;
            await sendPrivate('/stats');

            assert.ok(readLastReplyText().startsWith(readStatsHeading('ua')));
            assert.equal(await countRows(harness, 'channels'), 0);
        });

        it('lists the available languages for a bare private /lang without storing anything', async () => {
            await sendPrivate('/lang');

            assert.equal(countSendMessageCalls(), 1);
            assert.equal(readLastReplyText(), getMessages().lang.available());
            assert.equal(await countRows(harness, 'players'), 0);
        });

        it('rejects an unknown language code in a private chat', async () => {
            await sendPrivate('/lang xx');

            assert.equal(countSendMessageCalls(), 1);
            assert.ok(
                readLastReplyText().startsWith(
                    getMessages().lang.invalid({
                        language: 'xx',
                        languages: 'en, ua'
                    })
                )
            );
            assert.equal(await countRows(harness, 'players'), 0);
            assert.equal(await countRows(harness, 'channels'), 0);
        });

        it('keeps the private language independent from the group language', async () => {
            await send(77, '/start');
            await sendPrivate('/lang en');

            assert.equal((await readChannel())?.language, 'ua');
            assert.equal((await readPlayerLanguage(77))?.language, 'en');
        });

        it('still denies a group /lang to a non-admin and leaves the language unchanged', async () => {
            await send(77, '/start');
            const languageBefore = (await readChannel())?.language;
            apiCalls.length = 0;

            await send(nonAdminUserId, '/lang en', { entityLength: 5 });

            assert.equal(countSendMessageCalls(), 1);
            assert.ok(
                readLastReplyText().includes(
                    getMessages().accessDenied({ name: 'Ann' })
                )
            );
            assert.equal((await readChannel())?.language, languageBefore);
            assert.equal(
                (await readPlayerLanguage(nonAdminUserId))?.language ?? null,
                null
            );
        });

        it('lets a group admin change the group language as before', async () => {
            await send(77, '/start');
            apiCalls.length = 0;

            await send(77, '/lang en', { entityLength: 5 });

            assert.equal(
                readLastReplyText(),
                getMessages('en').lang.updated({ language: 'en' })
            );
            assert.equal((await readChannel())?.language, 'en');
            assert.equal(
                (await readPlayerLanguage(77))?.language ?? null,
                null
            );
        });
    });

    it('rejects a wrong secret without touching the ledger or Telegram', async () => {
        const response = await deliver(createStartUpdate(1), 'wrong-secret');

        assert.equal(response.status, 401);
        assert.equal(await countRows(harness, 'telegram_updates'), 0);
        assert.equal(apiCalls.length, 0);
    });

    it('claims an authenticated update, dispatches it once and acknowledges a duplicate delivery without re-dispatch', async () => {
        const expectedBotKey = createHash('sha256')
            .update(`${botEnvironment}:${botToken}`)
            .digest('hex');
        const first = await deliver(createStartUpdate(5001));

        assert.equal(first.status, 200);
        assert.deepEqual(await first.json(), {
            accepted: true,
            updateId: 5001
        });
        assert.equal(countSendMessageCalls(), 1);
        assert.deepEqual(
            await harness.env.DB.prepare(
                'SELECT bot_key AS botKey, update_id AS updateId, status FROM telegram_updates'
            ).first(),
            {
                botKey: expectedBotKey,
                updateId: 5001,
                status: 'processed'
            }
        );

        const second = await deliver(createStartUpdate(5001));

        assert.equal(second.status, 200);
        assert.deepEqual(await second.json(), {
            accepted: true,
            duplicate: true,
            updateId: 5001
        });
        assert.equal(countSendMessageCalls(), 1);
        assert.equal(await countRows(harness, 'telegram_updates'), 1);
    });

    it('dispatches concurrent deliveries of the same update at most once', async () => {
        const responses = await Promise.all(
            Array.from({ length: 8 }, () => {
                return deliver(createStartUpdate(6001));
            })
        );
        const statuses = responses.map(response => response.status);

        assert.equal(countSendMessageCalls(), 1);
        assert.ok(statuses.every(status => status === 200 || status === 503));
        assert.ok(statuses.includes(200));
        assert.equal(await countRows(harness, 'telegram_updates'), 1);
    });
});
