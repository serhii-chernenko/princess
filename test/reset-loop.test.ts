import assert from 'node:assert/strict';
import test from 'node:test';

import {
    renderLoopResetAnnouncement,
    renderResetLoopStatus
} from '../src/bot/content/reset-loop';
import {
    getNextResetAt,
    parseResetLoopCommand,
    type ResetLoopSchedule
} from '../src/bot/utils/reset-loop';
import {
    RELEASE_BROADCAST_CRON,
    runScheduledTasks
} from '../src/worker/scheduled/tasks';

const weekly = (day: number) => {
    return { period: 'weekly', day, month: null } as const;
};
const monthly = (day: number) => {
    return { period: 'monthly', day, month: null } as const;
};
const yearly = (day: number, month: number) => {
    return { period: 'yearly', day, month } as const;
};

test('loop arguments are understood in both languages with defaults', () => {
    const cases: Array<[string, ResetLoopSchedule]> = [
        ['/loop weekly', weekly(1)],
        ['/loop@princess_bot WEEKLY Friday', weekly(5)],
        ['/loop щотижня', weekly(1)],
        ["/loop щотижня п'ятниця", weekly(5)],
        ['/loop щотижня в п’ятницю', weekly(5)],
        ['/loop weekly нд', weekly(7)],
        ['/loop weekly 3', weekly(3)],
        ['/loop monthly', monthly(1)],
        ['/loop щомісяця 15 числа', monthly(15)],
        ['/loop monthly on the 31st', monthly(31)],
        ['/loop yearly', yearly(1, 1)],
        ['/loop щороку 25.12', yearly(25, 12)],
        ['/loop щороку 24 серпня', yearly(24, 8)],
        ['/loop yearly december 25', yearly(25, 12)],
        ['/loop yearly 29.02', yearly(29, 2)]
    ];

    for (const [text, schedule] of cases) {
        assert.deepEqual(
            parseResetLoopCommand(text),
            { type: 'set', schedule },
            text
        );
    }

    assert.deepEqual(parseResetLoopCommand('/loop'), { type: 'status' });
    assert.deepEqual(parseResetLoopCommand('/loop вимкнути'), { type: 'off' });
    assert.deepEqual(parseResetLoopCommand('/loop зараз'), { type: 'now' });
});

test('loop arguments that make no sense are refused', () => {
    for (const text of [
        '/loop daily',
        '/loop weekly 8',
        '/loop weekly someday',
        '/loop weekly monday friday',
        '/loop monthly 0',
        '/loop monthly 32',
        '/loop yearly 31.02',
        '/loop yearly 25.13',
        '/loop yearly 25',
        '/loop yearly 5 5',
        '/loop now please',
        '/loop off now'
    ]) {
        assert.deepEqual(
            parseResetLoopCommand(text),
            { type: 'invalid' },
            text
        );
    }
});

test('the next reset is the first Kyiv midnight strictly after now', () => {
    const cases: Array<[ResetLoopSchedule, string, string]> = [
        // Monday 21 December 2026, 23:59 and then midnight in Kyiv (UTC+2).
        [weekly(2), '2026-12-21T21:59:00Z', '2026-12-21T22:00:00.000Z'],
        [weekly(2), '2026-12-21T22:00:00Z', '2026-12-28T22:00:00.000Z'],
        [weekly(1), '2026-12-21T10:00:00Z', '2026-12-27T22:00:00.000Z'],
        [weekly(7), '2026-12-21T10:00:00Z', '2026-12-26T22:00:00.000Z'],
        // The offset changes to UTC+3 on 28 March and back on 31 October 2027.
        [weekly(1), '2027-03-26T10:00:00Z', '2027-03-28T21:00:00.000Z'],
        [weekly(7), '2027-03-26T10:00:00Z', '2027-03-27T22:00:00.000Z'],
        [weekly(1), '2027-10-30T10:00:00Z', '2027-10-31T22:00:00.000Z'],
        [monthly(1), '2026-12-21T10:00:00Z', '2026-12-31T22:00:00.000Z'],
        [monthly(31), '2027-01-31T10:00:00Z', '2027-02-27T22:00:00.000Z'],
        [monthly(15), '2027-07-01T10:00:00Z', '2027-07-14T21:00:00.000Z'],
        [yearly(1, 1), '2026-12-31T21:59:00Z', '2026-12-31T22:00:00.000Z'],
        [yearly(1, 1), '2026-12-31T22:00:00Z', '2027-12-31T22:00:00.000Z'],
        [yearly(29, 2), '2026-12-21T10:00:00Z', '2027-02-27T22:00:00.000Z'],
        [yearly(29, 2), '2027-03-01T10:00:00Z', '2028-02-28T22:00:00.000Z']
    ];

    for (const [schedule, now, expected] of cases) {
        assert.equal(
            getNextResetAt(schedule, new Date(now)).toISOString(),
            expected,
            `${JSON.stringify(schedule)} after ${now}`
        );
    }
});

test('the loop status names the schedule and the next date in the group language', () => {
    const nextResetAt = new Date('2026-12-27T22:00:00Z');

    assert.match(
        renderResetLoopStatus(weekly(1), nextResetAt, 'ua'),
        /щотижня \(понеділок\)[\s\S]*понеділок, 28 грудня 2026/
    );
    assert.match(
        renderResetLoopStatus(weekly(1), nextResetAt, 'en'),
        /every week \(Monday\)[\s\S]*Monday,? 28 December 2026/
    );
    assert.match(
        renderResetLoopStatus(yearly(25, 12), nextResetAt, 'ua'),
        /щороку \(25 грудня\)/
    );
});

test('the results congratulate the winner, or every winner on a tie', () => {
    const render = (scores: Array<[string, number]>) => {
        return renderLoopResetAnnouncement(
            {
                schedule: yearly(1, 1),
                standings: scores.map(([displayName, score]) => {
                    return { player: { displayName }, member: { score } };
                }),
                now: new Date('2026-12-23T10:00:00Z'),
                username: 'princess_bot'
            },
            'ua'
        );
    };
    const single = render([
        ['<Ann>', 3],
        ['Eve', 2]
    ]);

    assert.match(single, /Принцеска року:\n\n👸 <strong>&lt;Ann&gt;<\/strong>/);
    assert.match(single, /<em>[^<]*&lt;Ann&gt;[^<]*❤️<\/em>/);
    assert.match(single, /1 січня 2027 р\.\n/);
    assert.doesNotMatch(single, /\.\./);

    const tie = render([
        ['Ann', 3],
        ['Eve', 3],
        ['Kate', 1]
    ]);

    assert.match(tie, /Принцески року:\n\n👸 <strong>Ann, Eve<\/strong>/);
    assert.match(tie, /<em>[^<\n]*Ann[^<\n]*❤️\n[^<\n]*Eve[^<\n]*❤️<\/em>/);
});

test('the ten-minute cron resets due loops, never on previews, and a failure does not block releases', async () => {
    const run = async (botEnvironment: string, shouldFail = false) => {
        const calls: string[] = [];

        await runScheduledTasks(
            {
                cron: RELEASE_BROADCAST_CRON,
                scheduledTime: Date.now(),
                noRetry() {}
            },
            { BOT_ENVIRONMENT: botEnvironment } as never,
            {} as ExecutionContext,
            {
                async runDueResetLoops() {
                    calls.push('loops');

                    if (shouldFail) {
                        throw new Error('simulated failure');
                    }

                    return {
                        dueChannels: 0,
                        resetChannels: 0,
                        skippedChannels: 0,
                        failedChannels: 0
                    };
                },
                async broadcastRelease() {
                    calls.push('broadcast');
                }
            }
        );

        return calls;
    };

    assert.deepEqual(await run('local'), ['loops', 'broadcast']);
    assert.deepEqual(await run('local', true), ['loops', 'broadcast']);
    assert.deepEqual(await run('preview'), ['broadcast']);
});
