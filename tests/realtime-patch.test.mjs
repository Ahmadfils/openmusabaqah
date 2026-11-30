import assert from 'node:assert/strict';
import test from 'node:test';

import { applyJudgeWorkspacePatch } from '../src/lib/realtime-patch.ts';

function makeWorkspace() {
    return {
        liveState: {
            currentParticipantId: 'p1',
            currentGroupId: 'g1',
            currentBatchNumber: 2,
            status: 'judging',
        },
        judgeCount: 3,
        participants: [
            {
                id: 'p1',
                name: 'Active',
                groupId: 'g1',
                batchNumber: 2,
                isJudged: false,
                judged: false,
                submittedCount: 1,
                complete: false,
                average: null,
                reopenedAt: null,
                judgedAt: null,
                myScore: { points: 42 },
                judgeScores: [{ points: 42 }],
            },
            {
                id: 'p2',
                name: 'Other',
                groupId: 'g1',
                batchNumber: null,
                isJudged: true,
                judged: true,
                submittedCount: 3,
                complete: true,
                average: 80,
                reopenedAt: null,
                judgedAt: '2026-01-01T00:00:00.000Z',
                myScore: { points: 80 },
                judgeScores: [{ points: 80 }],
            },
        ],
        batches: [
            { groupId: 'g1', batchNumber: 1, isUsed: false, questions: [{ id: 'q1' }] },
            { groupId: 'g1', batchNumber: 2, isUsed: false, questions: [{ id: 'q2' }] },
            { groupId: 'g2', batchNumber: 2, isUsed: false, questions: [{ id: 'q3' }] },
        ],
    };
}

function makePatch(overrides = {}) {
    return {
        v: 1,
        competitionId: 'c1',
        revision: '2026-01-01T00:00:10.000Z',
        updatedAt: '2026-01-01T00:00:10.000Z',
        payload: {
            state: {
                currentParticipantId: 'p1',
                currentGroupId: 'g1',
                currentBatchNumber: 2,
                status: 'completed',
            },
            judgeCount: 3,
            participant: {
                id: 'p1',
                groupId: 'g1',
                batchNumber: 2,
                submittedCount: 3,
                complete: true,
                average: 88,
                isJudged: true,
            },
        },
        ...overrides,
    };
}

test('merges active participant progress and keeps the workspace intact', () => {
    const workspace = makeWorkspace();
    const next = applyJudgeWorkspacePatch(workspace, makePatch());

    assert.equal(next.liveState.status, 'completed');
    assert.equal(next.liveState.currentParticipantId, 'p1');
    assert.equal(next.participants[0].submittedCount, 3);
    assert.equal(next.participants[0].complete, true);
    assert.equal(next.participants[0].average, 88);
    assert.equal(next.participants[0].isJudged, true);
    assert.equal(next.participants[0].judged, true);
    assert.equal(next.participants[0].myScore, workspace.participants[0].myScore);
    assert.equal(next.participants[0].judgeScores, workspace.participants[0].judgeScores);
    assert.equal(next.participants[1], workspace.participants[1]);
    assert.equal(next.batches[0], workspace.batches[0]);
    assert.equal(next.batches[2], workspace.batches[2]);
});

test('marks only the completed group batch as used and keeps its questions', () => {
    const workspace = makeWorkspace();
    const next = applyJudgeWorkspacePatch(workspace, makePatch());

    assert.equal(next.batches[1].isUsed, true);
    assert.equal(next.batches[1].questions, workspace.batches[1].questions);
    assert.equal(next.batches[2].isUsed, false);
});

test('does not insert a participant outside a group-filtered workspace', () => {
    const workspace = makeWorkspace();
    const patch = makePatch();
    patch.payload.participant.id = 'p9';

    const next = applyJudgeWorkspacePatch(workspace, patch);

    assert.equal(next.liveState.status, 'completed');
    assert.equal(next.participants, workspace.participants);
    assert.equal(next.batches, workspace.batches);
});

test('clears myScore and applies a reopened participant change', () => {
    const workspace = makeWorkspace();
    const patch = makePatch({
        payload: {
            state: { currentParticipantId: null, currentBatchNumber: null, status: 'inactive' },
            judgeCount: 3,
            participant: null,
        },
        participantChange: {
            id: 'p2',
            isJudged: false,
            judgedAt: null,
            reopenedAt: '2026-01-02T00:00:00.000Z',
            batchNumber: null,
            updatedAt: '2026-01-02T00:00:00.000Z',
        },
    });

    const next = applyJudgeWorkspacePatch(workspace, patch);

    assert.equal(next.participants[1].isJudged, false);
    assert.equal(next.participants[1].judged, false);
    assert.equal(next.participants[1].reopenedAt, '2026-01-02T00:00:00.000Z');
    assert.equal(next.participants[1].batchNumber, null);
    assert.equal(next.participants[1].myScore, null);
    assert.equal(next.participants[0], workspace.participants[0]);
});

test('keeps myScore when the participant change is not a reopen', () => {
    const workspace = makeWorkspace();
    const patch = makePatch({
        payload: {
            state: { currentParticipantId: null, currentBatchNumber: null, status: 'inactive' },
            judgeCount: 3,
            participant: null,
        },
        participantChange: {
            id: 'p2',
            isJudged: true,
            judgedAt: '2026-01-03T00:00:00.000Z',
            reopenedAt: null,
            batchNumber: 2,
            updatedAt: '2026-01-03T00:00:00.000Z',
        },
    });

    const next = applyJudgeWorkspacePatch(workspace, patch);

    assert.equal(next.participants[1].judged, true);
    assert.equal(next.participants[1].judgedAt, '2026-01-03T00:00:00.000Z');
    assert.equal(next.participants[1].batchNumber, 2);
    assert.equal(next.participants[1].myScore, workspace.participants[1].myScore);
});

test('returns null for a missing workspace', () => {
    assert.equal(applyJudgeWorkspacePatch(null, makePatch()), null);
});