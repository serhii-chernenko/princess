import {
    getNextResetAt,
    resetLoopTimeZone,
    type ResetLoopSchedule
} from '../utils/reset-loop';
import { mapAppLocaleToI18nLocale, type AppLocale } from '../i18n';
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

export const renderLoopResetAnnouncement = (
    input: {
        schedule: ResetLoopSchedule;
        standings: PrintablePlayer[];
        now: Date;
        username: string;
    },
    locale: AppLocale
) => {
    const LL = getMessages(locale);

    return LL.resetLoop.done({
        title: LL.resetLoop.doneTitle[input.schedule.period](),
        top: formatTopList(input.standings),
        date: formatResetDate(
            getNextResetAt(input.schedule, input.now),
            locale
        ),
        username: input.username
    });
};
