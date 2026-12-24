import type { ResetLoopPeriod } from '../../db/schema';

export const resetLoopTimeZone = 'Europe/Kyiv';

export type ResetLoopSchedule =
    | { period: 'weekly'; day: number; month: null }
    | { period: 'monthly'; day: number; month: null }
    | { period: 'yearly'; day: number; month: number };

export type ResetLoopCommand =
    | { type: 'status' }
    | { type: 'off' }
    | { type: 'now' }
    | { type: 'set'; schedule: ResetLoopSchedule }
    | { type: 'invalid' };

const daysInWeek = 7;
const daysInMonths = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Every language is accepted in every group, whatever /lang is set to. */
const periodWords: Record<ResetLoopPeriod, readonly string[]> = {
    weekly: ['weekly', 'week', 'щотижня', 'щотижнево', 'тиждень'],
    monthly: ['monthly', 'month', 'щомісяця', 'щомісячно', 'місяць'],
    yearly: ['yearly', 'year', 'annually', 'щороку', 'щорічно', 'рік']
};
const offWords = ['off', 'stop', 'disable', 'вимкнути', 'вимкни', 'стоп'];
const nowWords = ['now', 'зараз'];
const fillerWords = new Set(['on', 'of', 'the', 'в', 'у', 'число', 'числа']);

const weekdayWords: readonly (readonly string[])[] = [
    ['monday', 'mon', 'понеділок', 'понеділка', 'пн'],
    ['tuesday', 'tue', 'вівторок', 'вівторка', 'вт'],
    ['wednesday', 'wed', 'середа', 'середу', 'середи', 'ср'],
    ['thursday', 'thu', 'четвер', 'четверга', 'чт'],
    ['friday', 'fri', 'пятниця', 'пятницю', 'пятниці', 'пт'],
    ['saturday', 'sat', 'субота', 'суботу', 'суботи', 'сб'],
    ['sunday', 'sun', 'неділя', 'неділю', 'неділі', 'нд']
];
const monthWords: readonly (readonly string[])[] = [
    ['january', 'jan', 'січень', 'січня'],
    ['february', 'feb', 'лютий', 'лютого'],
    ['march', 'mar', 'березень', 'березня'],
    ['april', 'apr', 'квітень', 'квітня'],
    ['may', 'травень', 'травня'],
    ['june', 'jun', 'червень', 'червня'],
    ['july', 'jul', 'липень', 'липня'],
    ['august', 'aug', 'серпень', 'серпня'],
    ['september', 'sep', 'sept', 'вересень', 'вересня'],
    ['october', 'oct', 'жовтень', 'жовтня'],
    ['november', 'nov', 'листопад', 'листопада'],
    ['december', 'dec', 'грудень', 'грудня']
];

const findWordNumber = (
    groups: readonly (readonly string[])[],
    word: string
) => {
    const index = groups.findIndex(group => group.includes(word));

    return index === -1 ? null : index + 1;
};

const parseNumber = (word: string, max: number) => {
    const match = /^(\d{1,2})(?:st|nd|rd|th|-?го|-?е)?$/.exec(word);
    const value = Number(match?.[1]);

    return Number.isInteger(value) && value >= 1 && value <= max ? value : null;
};

const parseWeeklyDay = (words: string[]) => {
    const [word, ...rest] = words;

    if (word === undefined) {
        return 1;
    }

    if (rest.length > 0) {
        return null;
    }

    return findWordNumber(weekdayWords, word) ?? parseNumber(word, daysInWeek);
};

const parseMonthlyDay = (words: string[]) => {
    const [word, ...rest] = words;

    if (word === undefined) {
        return 1;
    }

    return rest.length > 0 ? null : parseNumber(word, 31);
};

const parseYearlyDate = (words: string[]) => {
    const [first, second, ...rest] = words;

    if (first === undefined) {
        return { day: 1, month: 1 };
    }

    if (rest.length > 0) {
        return null;
    }

    const numericDate = /^(\d{1,2})\.(\d{1,2})\.?$/.exec(first);
    let day: number | null = 1;
    let month: number | null;

    if (second === undefined) {
        day = numericDate ? parseNumber(numericDate[1] ?? '', 31) : 1;
        month = numericDate
            ? parseNumber(numericDate[2] ?? '', 12)
            : findWordNumber(monthWords, first);
    } else {
        const firstMonth = findWordNumber(monthWords, first);

        month = firstMonth ?? findWordNumber(monthWords, second);
        day = parseNumber(firstMonth === null ? first : second, 31);
    }

    if (
        day === null ||
        month === null ||
        day > (daysInMonths[month - 1] ?? 0)
    ) {
        return null;
    }

    return { day, month };
};

const parseSchedule = (
    period: ResetLoopPeriod,
    words: string[]
): ResetLoopSchedule | null => {
    if (period === 'yearly') {
        const date = parseYearlyDate(words);

        return date ? { period, ...date } : null;
    }

    const day =
        period === 'weekly' ? parseWeeklyDay(words) : parseMonthlyDay(words);

    return day === null ? null : { period, day, month: null };
};

export const parseResetLoopCommand = (text: string): ResetLoopCommand => {
    const [periodWord, ...words] = text
        .toLowerCase()
        .replace(/['’ʼ`,]/g, '')
        .trim()
        .split(/\s+/)
        .slice(1)
        .filter(word => !fillerWords.has(word));

    if (periodWord === undefined) {
        return { type: 'status' };
    }

    if (offWords.includes(periodWord)) {
        return { type: words.length > 0 ? 'invalid' : 'off' };
    }

    if (nowWords.includes(periodWord)) {
        return { type: words.length > 0 ? 'invalid' : 'now' };
    }

    for (const period of ['weekly', 'monthly', 'yearly'] as const) {
        if (periodWords[period].includes(periodWord)) {
            const schedule = parseSchedule(period, words);

            return schedule ? { type: 'set', schedule } : { type: 'invalid' };
        }
    }

    return { type: 'invalid' };
};

/** Shifts an instant so that its UTC fields read as Kyiv wall-clock time. */
const toZonedClock = (date: Date) => {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: resetLoopTimeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric'
    }).formatToParts(date);
    const read = (type: Intl.DateTimeFormatPartTypes) => {
        return Number(parts.find(part => part.type === type)?.value);
    };

    return new Date(
        Date.UTC(
            read('year'),
            read('month') - 1,
            read('day'),
            read('hour'),
            read('minute'),
            read('second')
        )
    );
};

/** Kyiv changes its clock at 01:00 UTC, so 00:00 UTC has the offset of the local midnight. */
const getZonedMidnight = (year: number, monthIndex: number, day: number) => {
    const utcMidnight = new Date(Date.UTC(year, monthIndex, day));
    const offset = toZonedClock(utcMidnight).getTime() - utcMidnight.getTime();

    return new Date(utcMidnight.getTime() - offset);
};

const getClampedMidnight = (year: number, monthIndex: number, day: number) => {
    const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

    return getZonedMidnight(year, monthIndex, Math.min(day, lastDay));
};

/** The first scheduled Kyiv midnight strictly after `now`. */
export const getNextResetAt = (schedule: ResetLoopSchedule, now: Date) => {
    const today = toZonedClock(now);
    const year = today.getUTCFullYear();
    const monthIndex = today.getUTCMonth();
    const getCandidate = (step: number) => {
        if (schedule.period === 'yearly') {
            return getClampedMidnight(
                year + step,
                schedule.month - 1,
                schedule.day
            );
        }

        if (schedule.period === 'monthly') {
            return getClampedMidnight(year, monthIndex + step, schedule.day);
        }

        const daysUntil =
            (schedule.day - today.getUTCDay() + daysInWeek) % daysInWeek;

        return getZonedMidnight(
            year,
            monthIndex,
            today.getUTCDate() + daysUntil + step * daysInWeek
        );
    };
    const current = getCandidate(0);

    return current > now ? current : getCandidate(1);
};

interface StoredResetLoop {
    resetLoopPeriod: ResetLoopPeriod | null;
    resetLoopDay: number | null;
    resetLoopMonth: number | null;
}

export const readResetLoopSchedule = (
    stored: StoredResetLoop
): ResetLoopSchedule | null => {
    const {
        resetLoopPeriod: period,
        resetLoopDay: day,
        resetLoopMonth: month
    } = stored;

    if (!period || !day) {
        return null;
    }

    if (period === 'yearly') {
        return month ? { period, day, month } : null;
    }

    return { period, day, month: null };
};
