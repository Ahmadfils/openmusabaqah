import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import JudgeConsole from './JudgeConsole';

export const dynamic = 'force-dynamic';

export default async function JudgePage() {
    const user = await getSession();
    if (!user) redirect('/login');

    return (
        <JudgeConsole
            mushafEnabled={process.env.MUSHAF_ENABLED !== 'false'}
            user={{
                username: user.username,
                displayName: user.displayName,
                role: user.role,
                homeHref:
                    user.role === 'ADMIN' ? '/admin' : user.role === 'SUPERADMIN' ? '/superadmin' : null,
            }}
        />
    );
}
