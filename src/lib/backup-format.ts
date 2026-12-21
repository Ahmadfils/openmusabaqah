import type { Prisma } from '@prisma/client';

export const BACKUP_FORMAT = 'openmusabaqa-backup';
export const BACKUP_VERSION = 1;

export type BackupData = {
    organization: Prisma.OrganizationCreateManyInput[];
    user: Prisma.UserCreateManyInput[];
    competition: Prisma.CompetitionCreateManyInput[];
    judgeAssignment: Prisma.JudgeAssignmentCreateManyInput[];
    group: Prisma.GroupCreateManyInput[];
    question: Prisma.QuestionCreateManyInput[];
    participant: Prisma.ParticipantCreateManyInput[];
    judgeScore: Prisma.JudgeScoreCreateManyInput[];
    newsletterSubscriber: Prisma.NewsletterSubscriberCreateManyInput[];
    emailLog: Prisma.EmailLogCreateManyInput[];
    cmsSection: Prisma.CmsSectionCreateManyInput[];
    cmsHero: Prisma.CmsHeroCreateManyInput[];
    cmsCta: Prisma.CmsCtaCreateManyInput[];
    cmsMilestone: Prisma.CmsMilestoneCreateManyInput[];
    cmsStat: Prisma.CmsStatCreateManyInput[];
    cmsTestimonial: Prisma.CmsTestimonialCreateManyInput[];
    cmsTeamMember: Prisma.CmsTeamMemberCreateManyInput[];
    cmsGalleryItem: Prisma.CmsGalleryItemCreateManyInput[];
    cmsPartner: Prisma.CmsPartnerCreateManyInput[];
    cmsContact: Prisma.CmsContactCreateManyInput[];
    liveState: Prisma.LiveStateCreateManyInput[];
};

export const BACKUP_MODEL_KEYS: (keyof BackupData)[] = [
    'organization',
    'user',
    'competition',
    'judgeAssignment',
    'group',
    'question',
    'participant',
    'judgeScore',
    'newsletterSubscriber',
    'emailLog',
    'cmsSection',
    'cmsHero',
    'cmsCta',
    'cmsMilestone',
    'cmsStat',
    'cmsTestimonial',
    'cmsTeamMember',
    'cmsGalleryItem',
    'cmsPartner',
    'cmsContact',
    'liveState',
];

export type BackupSnapshot = {
    format: typeof BACKUP_FORMAT;
    version: typeof BACKUP_VERSION;
    generatedAt?: string;
    generatedBy?: unknown;
    omitted?: unknown;
    counts?: Record<string, number>;
    data: BackupData;
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateBackupSnapshot(
    value: unknown,
): { ok: true; snapshot: BackupSnapshot } | { ok: false; error: string } {
    if (!isRecord(value)) return { ok: false, error: 'Backup file must contain a JSON object' };
    if (value.format !== BACKUP_FORMAT) {
        return { ok: false, error: 'Unsupported backup file. Download a fresh backup from the superadmin portal.' };
    }
    if (value.version !== BACKUP_VERSION) {
        return { ok: false, error: `Unsupported backup version: ${String(value.version)}` };
    }
    if (!isRecord(value.data)) return { ok: false, error: 'Backup file is missing its data section' };
    if (value.counts !== undefined && !isRecord(value.counts)) {
        return { ok: false, error: 'Backup file has an invalid counts section' };
    }

    const data = value.data;
    for (const key of BACKUP_MODEL_KEYS) {
        const rows = data[key];
        if (!Array.isArray(rows)) {
            return { ok: false, error: `Backup file is missing the ${key} table` };
        }
        if (!rows.every(isRecord)) {
            return { ok: false, error: `Backup file has invalid rows in the ${key} table` };
        }
        if (value.counts !== undefined) {
            const expected = (value.counts as Record<string, unknown>)[key];
            if (expected !== undefined && expected !== rows.length) {
                return { ok: false, error: `Backup count mismatch for ${key}` };
            }
        }
    }

    const users = data.user as Record<string, unknown>[];
    if (!users.some((user) => user.role === 'SUPERADMIN')) {
        return {
            ok: false,
            error: 'Backup does not contain a SUPERADMIN account; refusing to restore a database that would lock you out',
        };
    }

    return { ok: true, snapshot: value as unknown as BackupSnapshot };
}
