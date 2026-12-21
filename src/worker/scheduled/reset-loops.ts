import { Telegram } from 'telegraf';

import { getMessages } from '../../bot/content/messages';
import { renderLoopResetAnnouncement } from '../../bot/content/reset-loop';
import { createGameService } from '../../bot/services/game-service';
import type { WorkerBindings } from '../env';

/** Groups left over in one run are picked up by the next one, ten minutes later. */
export const resetLoopBatchLimit = 50;

interface ResetLoopTelegramApi {
    getMe(): Promise<{ username?: string }>;
    sendMessage(
        chatId: number,
        text: string,
        extra?: { parse_mode: 'HTML' }
    ): Promise<unknown>;
}

interface ResetLoopDependencies {
    createTelegram?: (token: string) => ResetLoopTelegramApi;
}

export interface ResetLoopsSummary {
    dueChannels: number;
    resetChannels: number;
    skippedChannels: number;
    failedChannels: number;
}

const logFailure = (event: string, error: unknown) => {
    console.error(
        JSON.stringify({
            event,
            errorType: error instanceof Error ? error.name : typeof error
        })
    );
};

export const runDueResetLoops = async (
    env: WorkerBindings,
    now: Date,
    dependencies: ResetLoopDependencies = {}
): Promise<ResetLoopsSummary> => {
    const game = createGameService(env);
    const dueChannels = await game.listDueResetLoops(now, resetLoopBatchLimit);
    const summary: ResetLoopsSummary = {
        dueChannels: dueChannels.length,
        resetChannels: 0,
        skippedChannels: 0,
        failedChannels: 0
    };

    if (dueChannels.length === 0) {
        return summary;
    }

    const telegram =
        dependencies.createTelegram?.(env.BOT_TOKEN) ??
        new Telegram(env.BOT_TOKEN);
    const { username = '' } = await telegram.getMe();

    for (const channel of dueChannels) {
        let result: Awaited<ReturnType<typeof game.runDueLoopReset>>;

        try {
            result = await game.runDueLoopReset(channel, now);
        } catch (error) {
            summary.failedChannels += 1;
            logFailure('scheduled_score_reset_failed', error);
            continue;
        }

        if (result.state === 'reset') {
            summary.resetChannels += 1;
        } else {
            summary.skippedChannels += 1;
        }

        try {
            if (result.state === 'reset') {
                await telegram.sendMessage(
                    channel.telegramChatId,
                    renderLoopResetAnnouncement(
                        { ...result, now, username },
                        result.locale
                    ),
                    { parse_mode: 'HTML' }
                );
            } else if (result.state === 'too-large') {
                await telegram.sendMessage(
                    channel.telegramChatId,
                    getMessages(result.locale).snapshotTooLarge()
                );
            }
        } catch (error) {
            logFailure('scheduled_score_reset_announcement_failed', error);
        }
    }

    return summary;
};
