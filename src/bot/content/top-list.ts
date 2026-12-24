import { escapeHtml } from '../utils/strings';

export interface PrintablePlayer {
    player: {
        displayName: string;
    };
    member: {
        score: number;
    };
}

export const formatTopList = (players: PrintablePlayer[]) => {
    return players
        .slice(0, 10)
        .map((player, index) => {
            if (index === 0) {
                return `${index + 1}. <strong>${escapeHtml(player.player.displayName)}</strong>: ${player.member.score} 👸`;
            }

            return `${index + 1}. ${escapeHtml(player.player.displayName)}: ${player.member.score}`;
        })
        .join('\n');
};
