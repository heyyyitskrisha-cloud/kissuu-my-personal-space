export interface PreparedUpload {
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
  name: string;
}

const ALLOWED_NON_IMAGE_TYPES = new Set(['application/pdf', 'text/plain', 'text/csv']);
const MAX_FIRESTORE_FILE_BYTES = 600 * 1024; // ~600 KB keeps Firestore docs well under 1 MiB limit

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not process this image.'));
    img.src = src;
  });
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.floor((base64Len * 3) / 4);
}

function renderScaledJpeg(img: HTMLImageElement, maxSide: number, quality: number): string {
  let { width, height } = img;
  if (width > maxSide || height > maxSide) {
    if (width >= height) {
      height = Math.round((height * maxSide) / width);
      width = maxSide;
    } else {
      width = Math.round((width * maxSide) / height);
      height = maxSide;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function prepareFileForCloud(
  file: File,
  options?: { isAvatar?: boolean }
): Promise<PreparedUpload> {
  const name = file.name.slice(0, 140) || 'file';
  const isImage = file.type.startsWith('image/');

  if (options?.isAvatar) {
    if (!isImage) throw new Error('Please choose an image file for your profile photo.');
    const rawUrl = await readAsDataUrl(file);
    const img = await loadImageElement(rawUrl);
    const dataUrl = renderScaledJpeg(img, 192, 0.72);
    const sizeBytes = estimateDataUrlBytes(dataUrl);
    if (sizeBytes > 24000) {
      const smaller = renderScaledJpeg(img, 144, 0.6);
      return { dataUrl: smaller, mimeType: 'image/jpeg', sizeBytes: estimateDataUrlBytes(smaller), name };
    }
    return { dataUrl, mimeType: 'image/jpeg', sizeBytes, name };
  }

  if (isImage) {
    const rawUrl = await readAsDataUrl(file);
    const img = await loadImageElement(rawUrl);

    const attempts: Array<[number, number]> = [
      [1080, 0.76],
      [840, 0.66],
      [640, 0.56],
      [480, 0.48],
    ];
    for (const [maxSide, quality] of attempts) {
      const dataUrl = renderScaledJpeg(img, maxSide, quality);
      const sizeBytes = estimateDataUrlBytes(dataUrl);
      if (sizeBytes <= MAX_FIRESTORE_FILE_BYTES) {
        return { dataUrl, mimeType: 'image/jpeg', sizeBytes, name };
      }
    }
    throw new Error('This photo is still too large after compression. Please pick a smaller image.');
  }

  if (!ALLOWED_NON_IMAGE_TYPES.has(file.type)) {
    throw new Error('Supported files: JPG, PNG, WebP, GIF, PDF, TXT, or CSV.');
  }
  if (file.size > MAX_FIRESTORE_FILE_BYTES) {
    throw new Error('On the free cloud plan, non-image documents must be 600 KB or smaller.');
  }
  const dataUrl = await readAsDataUrl(file);
  return {
    dataUrl,
    mimeType: file.type,
    sizeBytes: file.size,
    name,
  };
}
