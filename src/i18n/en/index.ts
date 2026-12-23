import type { BaseTranslation } from '../i18n-types';

const en: BaseTranslation = {
    donationGeneral: '',
    donationLocal: '',
    proposalEnter: `{name:string}, reply to this message with your greeting suggestion within {minutes:number} min.\nOnly your reply to this message counts, every other message is ignored.\nTo cancel, send /cancel`,
    proposalWrong: `You can't suggest a command 🤷‍♀\nReply to this message with another version, or send /cancel to cancel.`,
    proposalPlaceholder: 'Your greeting suggestion',
    proposalCancelled: 'Proposal cancelled.',
    proposalClosed: 'Proposal received.',
    proposalNothingToCancel: 'Nothing to cancel.',
    proposalLeave: 'Your suggestion will be reviewed!',
    from: 'Author: {value:string}',
    error: `Well, that went sideways...\nTry again 🤷‍♀️`,
    errorRunEta: `You can run the princess detector only once a day.\nWait <strong>{hours:number}</strong> more {label:string}! 🙅‍♀️`,
    hours: {
        one: 'hour',
        few: 'hours',
        many: 'hours'
    },
    successJoin: `You're officially in the princess race now, {name:string}! 🙋‍♀️`,
    alreadyJoin: `You're already in, {name:string}! 🙅‍♀️`,
    successBack: `Glad you're back, {name:string}! 🙋‍♀️`,
    successLeave: `You won't be today's princess anymore, {name:string}! 🙍‍♀️`,
    alreadyLeave: `You already opted out of the game, {name:string}! 🙅‍♀️`,
    successReset: `Princess achievements wiped clean! 💇‍♀️\nChanged your mind? An admin can bring them back with /restore@{username:string} within 7 days.`,
    resetLoop: {
        statusOff: 'Automatic score reset is off.',
        statusOn: `Scores reset automatically {schedule:string}. 🔁\nNext reset: {date:string}, 00:00 Kyiv time.`,
        schedule: {
            weekly: 'every week ({weekday:string})',
            monthly: 'every month (day {day:number})',
            yearly: 'every year ({date:string})'
        },
        usage: `How to set it up (admins only):\n/loop weekly - every Monday\n/loop weekly friday - every Friday\n/loop monthly - on the 1st\n/loop monthly 15 - on the 15th\n/loop yearly - on 1 January\n/loop yearly 25.12 - on 25 December (day.month)\n/loop off - turn it off\n/loop now - reset right now to see how it works\n\nIf a month is shorter, the reset happens on its last day.`,
        invalid: `I didn't get that 🤷‍♀️`,
        nowNeedsSchedule: 'Choose a period first, for example /loop weekly',
        nothingToReset:
            'Nobody has any points yet, there is nothing to reset 🤷‍♀️',
        doneTitle: {
            weekly: 'The week is over!',
            monthly: 'The month is over!',
            yearly: 'The year is over!'
        },
        winnerTitle: {
            weekly: 'Princess of the week',
            monthly: 'Princess of the month',
            yearly: 'Princess of the year'
        },
        winnersTitle: {
            weekly: 'Princesses of the week',
            monthly: 'Princesses of the month',
            yearly: 'Princesses of the year'
        },
        congrats: {
            any: {
                line01: `{nick:string}, you've collected so many crowns that the Tower of London wants to borrow a few!`,
                line02: `There's a whole tin of peas under your mattress by now, {nick:string}, my princess!`,
                line03: `{nick:string}, that crown has grown on you, it only comes off with the hairdo!`
            },
            weekly: {
                line01: `{nick:string}, all week long the crown only had eyes for you!`,
                line02: `{nick:string}, you melted so many hearts this week that the neighbours downstairs are complaining about a flood!`,
                line03: `{nick:string}, the week is over and you're still the prettiest!`,
                line04: `{nick:string}, it took you one week to make everyone fall for you, even the ones who only came to read the chat!`,
                line05: `The magic mirror wants a day off, {nick:string}, it spent all week repeating that you're the fairest!`,
                line06: `{nick:string}, we've talked about nothing but you all week!`,
                line07: `We looked all week, {nick:string}, and found no one prettier than you!`
            },
            monthly: {
                line01: `Fly me to the moon? No need, {nick:string}, you've been shining right here all month!`,
                line02: `{nick:string}, after a month together the throne is so used to you that it won't let anyone else sit down!`,
                line03: `{nick:string}, a whole month on the throne! Shall we fetch you a cushion?`,
                line04: `{nick:string}, the storytellers filled every notebook writing about you this month and ran out to buy more!`,
                line05: `{nick:string}, this month's rent for the throne is paid in kisses, the palace keys are yours!`,
                line06: `{nick:string}, that crown has fitted you like a glove all month!`,
                line07: `{nick:string}, we've been admiring you all month and still can't get enough!`,
                line08: `{nick:string}, a month on, and we're still not used to how gorgeous you are!`,
                line09: `{nick:string}, a month in the crown and still no airs and graces. You're a gem of a princess!`
            },
            yearly: {
                line01: `{nick:string}, it rained all year, and we never noticed, because we had you!`,
                line02: `Twelve months, twelve points from every jury: {nick:string}, you've won our Eurovision!`,
                line03: `{nick:string}, everything got pricier this year, but you were priceless all along!`,
                line04: `{nick:string}, a full year as a princess goes on your CV, the whole chat will be your reference!`,
                line05: `{nick:string}, a calendar has 365 days, and every single one needs your photo!`
            }
        },
        done: `<strong>{title:string} 🎉</strong>\n\n{winnerTitle:string}:\n\n👸 <strong>{winner:string}</strong>\n\n<em>{congrats:string}</em>\n\n<strong>Results 👑</strong>\n{top:string}\n\nScores are back to zero and the game goes on!\nNext reset: {date:string}\n\nAn admin can bring the scores back with /restore@{username:string} within 7 days.`
    },
    successStop: `The game is paused ⏸️ Players and scores are kept.\nTo resume, an admin runs /start.`,
    alreadyStop: `The game is already paused ⏸️\nTo resume, an admin runs /start.`,
    gameStopped: `The game is paused ⏸️ The princess detector is resting.\nTo resume, an admin runs /start.`,
    successResume: `The game is back on! ▶️ The princess detector is working again.`,
    successForget: `All data about this group has been deleted! 💇‍♀️\nIf this was an accident, an admin can bring it back with /restore@{username:string} within 7 days.`,
    successRestore: `Group data restored! 👸 Players and scores are back.`,
    restoreNotFound: `There is nothing to restore. Backups are kept for 7 days. 🤷‍♀️`,
    snapshotTooLarge: `This group is too large to back up, so the command was cancelled. Please contact the bot author. 🙅‍♀️`,
    groupCommandNeedsBotName: `In groups this command only works with the bot's name, so several bots don't run it by accident 🙅‍♀️\nWrite /{command:string}@{username:string}`,
    groupCommandsNote: `In groups, write /reset, /stop, /forget and /restore with the bot's name, for example /stop@{username:string}`,
    playersWithScoresNotFound: `The princess detector couldn't find any players with a score! 🤷‍♀️️`,
    playersNotFound: `Nobody in this group wants to be a princess yet! 🤷‍♀️`,
    playersNotEnough: `This group doesn't have enough princess volunteers yet. You need at least 2! 🤷‍♀️`,
    accessDenied: `Sorry babe, you don't have access, {name:string}! 🙅‍♀️`,
    sudoRun: `Feeling like a programmer today, {name:string}? lol 🙅‍♀`,
    hasNotData: `The princess detector has no data for this chat yet! 🤷‍♀️`,
    greetings: `Your Highness, <strong>{name:string}</strong>! 🙋‍♀️`,
    greetingsError: 'Please add the bot to a group and run:\n/start',
    winner: `Princess of the day:\n\n👸 <strong>{name:string}</strong>\n\n`,
    top: `TOP-10 princesses of this group 👸`,
    players: `Player list 👸`,
    stats: `<strong>Bot usage stats:</strong>\n\nGroups: <strong>{groups:number}</strong>\nPlayers: <strong>{players:number}</strong>\n\n<strong>Bot author:</strong>\n- {youtube:string}\n- Email: {mail:string}`,
    commandsLabel: 'Bot commands',
    commands: {
        start: '/start - Initialize the bot in the group, resume a paused game and show commands',
        help: '/help - Questions and answers',
        propose: '/propose - Suggest your own princess greeting',
        join: '/join - Join the game',
        leave: '/leave - Leave the game',
        run: '/run - Start the first vote',
        list: '/list - Show all players',
        top: '/top - Show TOP-10 players',
        reset: '/reset - Reset player scores (can be undone with /restore)',
        loop: '/loop - Reset scores automatically every week, month or year',
        stop: '/stop - Pause the game (data is kept)',
        forget: '/forget - Delete all group data (can be undone with /restore within 7 days)',
        restore:
            '/restore - Bring back data after /reset or /forget (within 7 days)',
        stats: '/stats - Show bot usage stats',
        releases: '/releases - Show all bot versions and changes',
        lang: '/lang - Show or change the language',
        debug: '/debug - Show chat info to send to the bot author when something goes wrong'
    },
    debug: {
        intro: 'Send this message to the bot author.',
        botSection: 'Bot',
        environment: 'Environment',
        currentRelease: 'Current release',
        chatSection: 'Chat',
        chatId: 'Chat ID',
        chatType: 'Chat type',
        userId: 'Your user ID',
        yourStatus: 'Your status',
        botStatus: 'Bot status',
        noGroupData: 'This is a private chat, so there is no group data.',
        gameSection: 'Game',
        registered: 'Registered',
        channelId: 'Channel DB ID',
        language: 'Language',
        storedRelease: 'Stored release',
        pausedAt: 'Paused at',
        createdAt: 'Created at',
        lastVoteAt: 'Last vote at',
        storedBotStatus: 'Bot status (stored)',
        storedBotStatusCheckedAt: 'Bot status checked at',
        playersSection: 'Players',
        playersTotal: 'Total',
        playersActive: 'Active',
        playersAutoJoined: 'Auto-joined',
        yourPlayerId: 'Your player ID',
        yourActive: 'You are active',
        yourAutoJoined: 'You were auto-joined',
        yourScore: 'Your score',
        notInGame: 'You are not in the game',
        lastWinSection: 'Last winner',
        wonAt: 'Won at',
        winMode: 'Mode',
        eligibleCount: 'Eligible players',
        backupSection: 'Backup',
        backupReason: 'Reason',
        backupCreatedAt: 'Created at',
        backupExpiresAt: 'Expires at',
        yes: 'yes',
        no: 'no',
        unavailable: 'unavailable'
    },
    lang: {
        available: 'Available languages: en, ua\nДоступні мови: en, ua',
        updated: 'Group language changed to {language:string}.',
        updatedPrivate: 'Chat language changed to {language:string}.',
        invalid:
            'Unknown language code: {language:string}.\n\nAvailable languages: {languages:string}\nДоступні мови: {languages:string}'
    },
    congrats: {
        line01: `{nick:string}, today you're the prettiest flower on the whole planet!`,
        line02: `{nick:string}, today you absolutely belong on the cover of Cosmopolitan because they're clearly missing their star model!`,
        line03: `Today you're one irresistible little cupcake, {nick:string}!`,
        line04: `It's your turn to sleep on the pea tonight, {nick:string}, my princess!`,
        line05: `It's such a treat to see a princess in real life, not just in fairy tales, {nick:string}!`,
        line06: `{nick:string}, your beauty deserves a golden crown!`,
        line07: `A girl like you comes once in a lifetime, {nick:string}!`,
        line08: `{nick:string}, not everyone is worthy of your magic!`,
        line09: `{nick:string}, today you're pretty as an Easter egg!`,
        line10: `My dear {nick:string}, the crown is yours today`,
        line11: `That wasn't a new star lighting up the sky. That was {nick:string} blooming down here!`,
        line12: `I fell for you, {nick:string}, completely and hopelessly!`,
        line13: `You're not like the others, {nick:string}, you're a girl from another universe!`,
        line14: `{nick:string}, you're exactly the wild queen songs are written about!`,
        line15: `{nick:string}, today you're a fierce little tigress!`,
        line16: `{nick:string}, shine bright like a diamond!`,
        line17: `{nick:string}, you're sweet trouble in the best way!`,
        line18: `{nick:string}, with you around even winter starts feeling like spring!`,
        line19: `{nick:string}, without you a warm summer night feels cold as winter!`,
        line20: `{nick:string}, you're like a Sunday roast: worth waiting for all week!`,
        line21: `Jam first or cream first? You first, {nick:string}!`,
        line22: `{nick:string}, you're such a kitty that even Puss in Boots took his hat off to you!`,
        line23: `{nick:string}, even if you leave me on read, I'll frame those two blue ticks!`,
        line24: `Roses are red, violets are blue, {nick:string}, the whole Chelsea Flower Show has nothing on you!`,
        line25: `{nick:string}, you're not just a crumpet, you're the whole Bake Off tent!`,
        line26: `Here comes the sun, {nick:string}, and it's asking you for tips on how to shine!`
    },
    faq: '<strong>Questions and answers:</strong>\n\n{faq:string}\n\n<strong>If you have any questions, feel free to contact the bot author:</strong>\n- Email: {mail:string}',
    help: {
        items: {
            howToStart: {
                question: 'How do I start the game?',
                answer: '- Add the bot to the group.\n- Run /start.\n- Everyone who wants to play should run /join.\n- Once everyone has joined, run /run.\n- After that, the bot will automatically trigger a vote every 24 hours.'
            },
            rename: {
                question: `What happens if I change my nickname or name?`,
                answer: `Each player is tracked by a unique Telegram user ID.\nDuring every vote, and when lists are built with:\n/list and /top\nthe bot refreshes that player's current data in the database.\nSo no worries :)`
            },
            projects: {
                question: `Does the author have other projects?`,
                answer: `Yep, absolutely. Thanks for being curious :)\n\n<i>YouTube channel</i>:\n- {youtube:string}\n- {tgChannel:string}\n- {tgGroup:string}\n\n<i>Wishlist</i>:\n- {wishlistUrlTg:string}\n\n<i>ChatGPT Telegram bot</i>:\n- {chatGPTUrlGH:string}`
            },
            restore: {
                question: 'What if the group data was deleted by accident?',
                answer: '- /stop only pauses the game: players and scores stay, and /start resumes it.\n- Before /reset and /forget the bot automatically keeps a backup for 7 days.\n- An admin can run /restore to bring back the latest backup.\n- In groups write /stop, /reset, /forget and /restore with the @username of the bot, for example /stop@bot_username. In groups with several bots Telegram usually adds it automatically when you pick the command from the menu.'
            },
            inactivity: {
                question: 'Does the bot keep the group data if nobody plays?',
                answer: '- If there has been no draw for more than 3 months, the bot deletes the group data: players, scores and history. The Telegram group itself stays.\n- If there has never been a draw, the 3 months count from the day the bot was added.\n- /restore cannot bring this data back.\n- To keep the data, run a draw or pause the game with /stop and the bot name. Data of paused groups is not deleted.\n- To start again after the deletion, run /start.'
            },
            debug: {
                question:
                    'Something went wrong. What should I send to the bot author?',
                answer: 'A group admin should run /debug in the group where the problem happens and send the reply to the bot author. It shows technical details only: chat and user IDs, bot status, game state, player counts, the last winner and the backup. It never shows messages or the list of other players. You can also run /debug in a private chat with the bot to find out your own user ID.'
            }
        }
    },
    releases: {
        labels: {
            added: 'Added',
            updated: 'Changed',
            fixed: 'Fixed',
            removed: 'Removed',
            notes: 'Notes'
        },
        announcement: {
            title: 'The bot has been updated to version {version:string} 🎉',
            footer: 'All changes and previous versions: /releases'
        }
    }
};

export default en;
