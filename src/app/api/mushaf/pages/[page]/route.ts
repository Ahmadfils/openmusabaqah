import { requireUser } from '@/lib/access';
import { handleRoute, HttpError } from '@/lib/http';
import { acquirePage } from '@/lib/mushaf/acquire';
import { getMushafEdition, getMushafPage, isMushafEnabled } from '@/lib/mushaf/server';
import { contentTypeForFormat } from '@/lib/mushaf/keys';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: Promise<{ page: string }> }) {
    return handleRoute(async () => {
        if (!isMushafEnabled()) throw new HttpError(404, 'Mushaf reader is disabled');
        await requireUser();

        const { page: raw } = await context.params;
        const page = Number(raw);
        if (!Number.isInteger(page) || !getMushafPage(page)) {
            throw new HttpError(400, 'Page must be an integer between 1 and 604');
        }

        const acquired = await acquirePage(page);
        const edition = getMushafEdition();
        const body = acquired.bytes.buffer.slice(
            acquired.bytes.byteOffset,
            acquired.bytes.byteOffset + acquired.bytes.byteLength,
        ) as ArrayBuffer;

        return new Response(body, {
            status: 200,
            headers: {
                'content-type': contentTypeForFormat(edition.format),
                'content-length': String(acquired.bytes.length),
                'cache-control': 'private, max-age=31536000, immutable',
                'x-mushaf-page': String(page),
                'x-mushaf-edition': edition.id,
                'x-mushaf-version': edition.version,
                'x-mushaf-format': edition.format,
                'x-mushaf-source': acquired.source,
                'x-mushaf-storage': acquired.storage,
                'x-mushaf-sha256': acquired.sha256,
                etag: `"${acquired.sha256}"`,
            },
        });
    });
}
