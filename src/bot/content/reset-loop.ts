import {
    getNextResetAt,
    resetLoopTimeZone,
    type ResetLoopSchedule
} from '../utils/reset-loop';
import { mapAppLocaleToI18nLocale, type AppLocale } from '../i18n';
import { escapeHtml } from '../utils/strings';
import { randomInt } from '../utils/telegram';
import { getMessages } from './messages';
import { formatTopList, type PrintablePlayer } from './top-list';

const getDateLocale = (locale: AppLocale) => {
    return locale === 'en' ? 'en-GB' : mapAppLocaleToI18nLocale(locale);
};

export const formatResetDate = (date: Date, locale: AppLocale) => {
    return new Intl.DateTimeFormat(getDateLocale(locale), {
        timeZone: resetLoopTimeZone,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    }).format(date);
};

const describeSchedule = (schedule: ResetLoopSchedule, locale: AppLocale) => {
    const LL = getMessages(locale).resetLoop.schedule;

    if (schedule.period === 'monthly') {
        return LL.monthly({ day: schedule.day });
    }

    // 1 January 2024 was a Monday and 2024 has a 29 February.
    const sample =
        schedule.period === 'weekly'
            ? new Date(Date.UTC(2024, 0, schedule.day))
            : new Date(Date.UTC(2024, schedule.month - 1, schedule.day));
    const format = (options: Intl.DateTimeFormatOptions) => {
        return new Intl.DateTimeFormat(getDateLocale(locale), {
            ...options,
            timeZone: 'UTC'
        }).format(sample);
    };

    return schedule.period === 'weekly'
        ? LL.weekly({ weekday: format({ weekday: 'long' }) })
        : LL.yearly({ date: format({ day: 'numeric', month: 'long' }) });
};

export const renderResetLoopStatus = (
    schedule: ResetLoopSchedule | null,
    nextResetAt: Date | null,
    locale: AppLocale
) => {
    const LL = getMessages(locale).resetLoop;

    if (!schedule || !nextResetAt) {
        return LL.statusOff();
    }

    return LL.statusOn({
        schedule: describeSchedule(schedule, locale),
        date: formatResetDate(nextResetAt, locale)
    });
};

const anyPeriodCongrats = ['line01', 'line02', 'line03'] as const;
const periodCongrats = [
    'line01',
    'line02',
    'line03',
    'line04',
    'line05'
] as const;

const getLoopCongrats = (
    nick: string,
    period: ResetLoopSchedule['period'],
    locale: AppLocale
) => {
    const LL = getMessages(locale).resetLoop.congrats;

    return [
        ...anyPeriodCongrats.map(line => LL.any[line]({ nick })),
        ...periodCongrats.map(line => LL[period][line]({ nick }))
    ];
};

export const renderLoopResetAnnouncement = (
    input: {
        schedule: ResetLoopSchedule;
        standings: PrintablePlayer[];
        now: Date;
        username: string;
    },
    locale: AppLocale
) => {
    const LL = getMessages(locale).resetLoop;
    const { period } = input.schedule;
    const topScore = input.standings[0]?.member.score;
    const winners = input.standings.filter(({ member }) => {
        return member.score === topScore;
    });
    const names = winners.map(({ player }) => escapeHtml(player.displayName));
    // Lines speak to one person, so on a tie every winner gets a different one.
    const firstLine = randomInt(
        0,
        anyPeriodCongrats.length + periodCongrats.length - 1
    );
    const congrats = names.map((nick, index) => {
        const lines = getLoopCongrats(nick, period, locale);

        return `${lines[(firstLine + index) % lines.length]} ❤️`;
    });

    return LL.done({
        title: LL.doneTitle[period](),
        winnerTitle:
            winners.length > 1
                ? LL.winnersTitle[period]()
                : LL.winnerTitle[period](),
        winner: names.join(', '),
        congrats: congrats.join('\n'),
        top: formatTopList(input.standings),
        date: formatResetDate(
            getNextResetAt(input.schedule, input.now),
            locale
        ),
        username: input.username
    });
};
