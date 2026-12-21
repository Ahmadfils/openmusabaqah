import 'server-only';

import { prisma } from '@/lib/prisma';
import type { BackupSnapshot } from '@/lib/backup-format';

export async function restoreBackupSnapshot(snapshot: BackupSnapshot) {
    const { data } = snapshot;

    await prisma.$transaction(
        async (tx) => {
            await tx.liveState.deleteMany();
            await tx.judgeScore.deleteMany();
            await tx.judgeAssignment.deleteMany();
            await tx.participant.deleteMany();
            await tx.question.deleteMany();
            await tx.group.deleteMany();
            await tx.competition.deleteMany();
            await tx.user.deleteMany();
            await tx.organization.deleteMany();
            await tx.emailLog.deleteMany();
            await tx.newsletterSubscriber.deleteMany();
            await tx.cmsSection.deleteMany();
            await tx.cmsHero.deleteMany();
            await tx.cmsCta.deleteMany();
            await tx.cmsMilestone.deleteMany();
            await tx.cmsStat.deleteMany();
            await tx.cmsTestimonial.deleteMany();
            await tx.cmsTeamMember.deleteMany();
            await tx.cmsGalleryItem.deleteMany();
            await tx.cmsPartner.deleteMany();
            await tx.cmsContact.deleteMany();

            if (data.organization.length) await tx.organization.createMany({ data: data.organization });
            if (data.user.length) await tx.user.createMany({ data: data.user });
            if (data.competition.length) await tx.competition.createMany({ data: data.competition });
            if (data.group.length) await tx.group.createMany({ data: data.group });
            if (data.question.length) await tx.question.createMany({ data: data.question });
            if (data.participant.length) await tx.participant.createMany({ data: data.participant });
            if (data.judgeAssignment.length) {
                await tx.judgeAssignment.createMany({ data: data.judgeAssignment });
            }
            if (data.judgeScore.length) await tx.judgeScore.createMany({ data: data.judgeScore });
            if (data.liveState.length) await tx.liveState.createMany({ data: data.liveState });
            if (data.newsletterSubscriber.length) {
                await tx.newsletterSubscriber.createMany({ data: data.newsletterSubscriber });
            }
            if (data.emailLog.length) await tx.emailLog.createMany({ data: data.emailLog });
            if (data.cmsSection.length) await tx.cmsSection.createMany({ data: data.cmsSection });
            if (data.cmsHero.length) await tx.cmsHero.createMany({ data: data.cmsHero });
            if (data.cmsCta.length) await tx.cmsCta.createMany({ data: data.cmsCta });
            if (data.cmsMilestone.length) await tx.cmsMilestone.createMany({ data: data.cmsMilestone });
            if (data.cmsStat.length) await tx.cmsStat.createMany({ data: data.cmsStat });
            if (data.cmsTestimonial.length) {
                await tx.cmsTestimonial.createMany({ data: data.cmsTestimonial });
            }
            if (data.cmsTeamMember.length) {
                await tx.cmsTeamMember.createMany({ data: data.cmsTeamMember });
            }
            if (data.cmsGalleryItem.length) {
                await tx.cmsGalleryItem.createMany({ data: data.cmsGalleryItem });
            }
            if (data.cmsPartner.length) await tx.cmsPartner.createMany({ data: data.cmsPartner });
            if (data.cmsContact.length) await tx.cmsContact.createMany({ data: data.cmsContact });
        },
        { timeout: 120_000, maxWait: 15_000 },
    );
}
