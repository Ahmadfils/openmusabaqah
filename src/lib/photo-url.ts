export function participantPhotoUrl(
    participantId: string,
    photoKey?: string | null,
    photoUpdatedAt?: string | Date | null,
): string | null {
    if (!photoKey) return null;
    const stamp = photoUpdatedAt ? new Date(photoUpdatedAt).getTime() : null;
    return `/api/participants/${participantId}/photo${stamp ? `?v=${stamp}` : ''}`;
}

export function participantPhotoDownloadUrl(url: string): string {
    return `${url}${url.includes('?') ? '&' : '?'}download=1`;
}
