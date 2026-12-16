import 'server-only';

import { prisma } from '@/lib/prisma';
import { HttpError } from '@/lib/http';
import { summarizeScores } from '@/lib/scoring';
import { activeJudgeCount } from '@/lib/participants';
import { participantPhotoUrl } from '@/lib/photo-url';
import type { LeaderboardGroup, LeaderboardRow } from '@/lib/types';

export const UNASSIGNED_GROUP_ID = 'unassigned';

export async function buildLeaderboard(
    competitionId: string,
    options: { pointsVisible: boolean; groupId?: string | null },
) {
    const [competition, groups, groupCounts, unassignedCount, judgeCount] = await Promise.all([
        prisma.competition.findUnique({
            where: { id: competitionId },
            select: {
                id: true,
                name: true,
                slug: true,
                status: true,
                leaderboardVisibility: true,
                showParticipantPhotos: true,
                organization: { select: { name: true } },
            },
        }),
        prisma.group.findMany({
            where: { competitionId },
            select: { id: true, name: true },
            orderBy: { createdAt: 'asc' },
        }),
        prisma.participant.groupBy({
            by: ['groupId'],
            where: { competitionId, status: 'APPROVED' },
            _count: { _all: true },
        }),
        prisma.participant.count({ where: { competitionId, status: 'APPROVED', groupId: null } }),
        activeJudgeCount(competitionId),
    ]);

    if (!competition) throw new HttpError(404, 'Competition not found');

    const counts = new Map(groupCounts.map((row) => [row.groupId, row._count._all]));
    const groupList: LeaderboardGroup[] = groups.map((group) => ({
        id: group.id,
        name: group.name,
        count: counts.get(group.id) ?? 0,
    }));
    if (unassignedCount > 0) {
        groupList.push({ id: UNASSIGNED_GROUP_ID, name: 'Unassigned', count: unassignedCount });
    }

    const requestedGroupId = options.groupId ?? null;
    if (
        requestedGroupId &&
        requestedGroupId !== UNASSIGNED_GROUP_ID &&
        !groups.some((group) => group.id === requestedGroupId)
    ) {
        throw new HttpError(400, 'The selected group does not belong to this competition');
    }

    const selectedGroupId =
        requestedGroupId ??
        groups.find((group) => (counts.get(group.id) ?? 0) > 0)?.id ??
        groups[0]?.id ??
        (unassignedCount > 0 ? UNASSIGNED_GROUP_ID : null);

    const participants = selectedGroupId
        ? await prisma.participant.findMany({
              where: {
                  competitionId,
                  status: 'APPROVED',
                  ...(selectedGroupId === UNASSIGNED_GROUP_ID
                      ? { groupId: null }
                      : { groupId: selectedGroupId }),
              },
              select: {
                  id: true,
                  name: true,
                  registrationCode: true,
                  photoKey: true,
                  photoUpdatedAt: true,
                  status: true,
                  isJudged: true,
                  reopenedAt: true,
                  group: { select: { id: true, name: true } },
                  judgeScores: {
                      select: {
                          points: true,
                          updatedAt: true,
                          judge: { select: { role: true } },
                      },
                      orderBy: { updatedAt: 'asc' },
                  },
              },
              orderBy: { name: 'asc' },
          })
        : [];

    const rows: LeaderboardRow[] = participants.map((participant) => {
        const summary = summarizeScores(participant.judgeScores, {
            reopenedAt: participant.reopenedAt,
            judgeCount,
            judged: participant.isJudged,
        });

        return {
            id: participant.id,
            name: participant.name,
            photoUrl: competition.showParticipantPhotos
                ? participantPhotoUrl(participant.id, participant.photoKey, participant.photoUpdatedAt)
                : null,
            registrationCode: participant.registrationCode,
            groupId: participant.group?.id ?? null,
            groupName: participant.group?.name ?? null,
            status: participant.status,
            submittedCount: summary.submittedCount,
            judgeCount: summary.judgeCount,
            complete: summary.complete,
            judged: participant.isJudged,
            average: options.pointsVisible && participant.isJudged ? summary.average : null,
            pointsVisible: options.pointsVisible,
            rank: null,
        };
    });

    if (options.pointsVisible) {
        rows.sort((left, right) => {
            if (left.judged !== right.judged) return left.judged ? -1 : 1;
            if (left.average !== null && right.average !== null && left.average !== right.average) {
                return right.average - left.average;
            }
            if (left.average !== null && right.average === null) return -1;
            if (left.average === null && right.average !== null) return 1;
            return left.name.localeCompare(right.name);
        });
        let rank = 0;
        for (const row of rows) {
            if (!row.judged || row.average === null) continue;
            rank += 1;
            row.rank = rank;
        }
    } else {
        rows.sort((left, right) => left.name.localeCompare(right.name));
    }

    return {
        competition: {
            id: competition.id,
            name: competition.name,
            slug: competition.slug,
            status: competition.status,
            leaderboardVisibility: competition.leaderboardVisibility,
            showParticipantPhotos: competition.showParticipantPhotos,
            organizationName: competition.organization.name,
        },
        groups: groupList,
        selectedGroupId,
        rows,
        judgeCount,
        updatedAt: new Date().toISOString(),
    };
}
