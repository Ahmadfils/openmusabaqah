// Browser-only: resize and re-encode a passport photo to a compact JPEG data URL.

const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.82;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

async function loadImageSource(file: File): Promise<{
    image: CanvasImageSource;
    width: number;
    height: number;
    cleanup: () => void;
}> {
    if (typeof createImageBitmap === 'function') {
        try {
            const bitmap = await createImageBitmap(file);
            return {
                image: bitmap,
                width: bitmap.width,
                height: bitmap.height,
                cleanup: () => bitmap.close(),
            };
        } catch {
            // Fall through to the <img> decoder (some browsers refuse certain formats).
        }
    }
    const url = URL.createObjectURL(file);
    try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
            const element = new Image();
            element.onload = () => resolve(element);
            element.onerror = () => reject(new Error('Unable to read this image'));
            element.src = url;
        });
        return {
            image,
            width: image.naturalWidth,
            height: image.naturalHeight,
            cleanup: () => URL.revokeObjectURL(url),
        };
    } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
    }
}

export async function compressParticipantPhoto(file: File): Promise<string> {
    if (!file.type.startsWith('image/')) {
        throw new Error('Choose an image file (JPEG, PNG or WebP)');
    }
    if (file.size > MAX_SOURCE_BYTES) {
        throw new Error('Image is too large (maximum 25 MB)');
    }
    const source = await loadImageSource(file);
    try {
        if (!source.width || !source.height) throw new Error('Unable to read this image');
        const scale = Math.min(1, MAX_DIMENSION / Math.max(source.width, source.height));
        const width = Math.max(1, Math.round(source.width * scale));
        const height = Math.max(1, Math.round(source.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Image compression is not supported in this browser');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.drawImage(source.image, 0, 0, width, height);
        return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    } finally {
        source.cleanup();
    }
}
