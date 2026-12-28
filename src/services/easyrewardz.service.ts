import axiosInstance from '@/lib/axios';
import { getMediaViewUrl } from '@/services/mediaApi';
import { toast } from 'sonner';

/**
 * In-memory blob URL cache to prevent duplicate requests for the same label image.
 */
const blobUrlCache = new Map<string, string>();

const getCacheKey = (fileName: string, date?: string) => {
  const clean = fileName?.trim() || '';
  return date ? `${clean}?date=${date}` : clean;
};

function makeCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
}

const crcTable = makeCrcTable();

export function calculateCrc32(data: Uint8Array): number {
  let crc = 0 ^ (-1);
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 0xFF];
  }
  return (crc ^ (-1)) >>> 0;
}

/**
 * Creates a standard uncompressed (STORE) ZIP archive Blob in-memory.
 * Perfect for images that are already compressed JPEGs.
 */
export function createZipBlob(files: { name: string; data: Uint8Array }[]): Blob {
  const parts: Uint8Array[] = [];
  const centralHeaders: Uint8Array[] = [];
  let offset = 0;
  const encoder = new TextEncoder();

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = file.data;
    const crc = calculateCrc32(dataBytes);
    const size = dataBytes.byteLength;

    // Local file header (30 bytes + name length)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    parts.push(localHeader, dataBytes);

    // Central directory file header (46 bytes + name length)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralHeaders.push(centralHeader);
    offset += localHeader.byteLength + size;
  }

  const centralSize = centralHeaders.reduce((acc, b) => acc + b.byteLength, 0);

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...parts, ...centralHeaders, eocd] as unknown as BlobPart[], { type: 'application/zip' });
}

/**
 * Configurable base URL for Easyrewardz label image previews.
 * If backend serves static public images, can be configured via NEXT_PUBLIC_EASYREWARDZ_IMAGE_BASE_URL.
 */
export const EASYREWARDZ_LABEL_BASE_URL =
  process.env.NEXT_PUBLIC_EASYREWARDZ_IMAGE_BASE_URL || '';

/**
 * Returns the fully qualified URL to preview or view an Easyrewardz converted label image.
 */
export function getEasyrewardzLabelImageUrl(fileName: string, date?: string): string {
  if (!fileName) return '';

  const cleanName = fileName.trim();
  const cacheKey = getCacheKey(cleanName, date);

  // If already cached as a blob URL, return it immediately
  if (blobUrlCache.has(cacheKey)) {
    return blobUrlCache.get(cacheKey)!;
  }

  // If already full URL or blob
  if (
    cleanName.startsWith('http://') ||
    cleanName.startsWith('https://') ||
    cleanName.startsWith('blob:') ||
    cleanName.startsWith('data:')
  ) {
    return cleanName;
  }

  // If custom base path is specified
  if (EASYREWARDZ_LABEL_BASE_URL) {
    const base = EASYREWARDZ_LABEL_BASE_URL.replace(/\/+$/, '');
    const path = cleanName.replace(/^\/+/, '');
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return `${base}/${path}${query}`;
  }

  // Fallback to default media server
  return getMediaViewUrl(cleanName);
}

export interface EasyrewardzFileItem {
  fileName: string;
}

export const easyrewardzService = {
  /**
   * Get cached blob URL if available
   */
  getCachedBlobUrl(fileName: string, date?: string): string | undefined {
    return blobUrlCache.get(getCacheKey(fileName, date));
  },

  /**
   * Fetch image from authenticated endpoint:
   * GET /courier/pdf/image/{fileName}?date={date}
   * Headers: accept: image/jpeg, Authorization: Bearer XXX
   */
  async fetchLabelImageBlobUrl(fileName: string, date?: string): Promise<string> {
    const cleanName = fileName.trim();
    const cacheKey = getCacheKey(cleanName, date);
    if (blobUrlCache.has(cacheKey)) {
      return blobUrlCache.get(cacheKey)!;
    }

    const endpoint = date
      ? `/courier/pdf/image/${encodeURIComponent(cleanName)}?date=${encodeURIComponent(date)}`
      : `/courier/pdf/image/${encodeURIComponent(cleanName)}`;

    const response = await axiosInstance.get(endpoint, {
      headers: {
        accept: 'image/jpeg',
      },
      responseType: 'blob',
    });

    const blob = new Blob([response.data], { type: 'image/jpeg' });
    const blobUrl = URL.createObjectURL(blob);
    blobUrlCache.set(cacheKey, blobUrl);
    return blobUrl;
  },

  /**
   * Download single label image using:
   * GET /courier/pdf/image/{fileName}?date={date}
   */
  async downloadLabelImage(fileName: string, date?: string): Promise<void> {
    const cleanName = fileName.trim();
    const toastId = toast.loading(`Downloading ${cleanName}...`);

    try {
      let blobUrl = this.getCachedBlobUrl(cleanName, date);

      if (!blobUrl) {
        blobUrl = await this.fetchLabelImageBlobUrl(cleanName, date);
      }

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = cleanName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success(`Downloaded ${cleanName}`, { id: toastId });
    } catch (err: any) {
      console.error(`Failed to download ${cleanName}:`, err);
      const errMsg = err.response?.data?.message || `Failed to download ${cleanName}.`;
      toast.error(errMsg, { id: toastId });
    }
  },

  /**
   * Batch download multiple label images sequentially
   */
  async downloadMultipleImages(fileNames: string[], date?: string): Promise<void> {
    if (!fileNames || fileNames.length === 0) return;

    const count = fileNames.length;
    const toastId = toast.loading(`Starting download for ${count} label images...`);

    let successCount = 0;
    for (let i = 0; i < count; i++) {
      const fileName = fileNames[i];
      try {
        let blobUrl = this.getCachedBlobUrl(fileName, date);
        if (!blobUrl) {
          blobUrl = await this.fetchLabelImageBlobUrl(fileName, date);
        }

        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        successCount++;

        // Brief delay between downloads to prevent browser throttling
        if (i < count - 1) {
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
      } catch (e) {
        console.warn(`Failed downloading ${fileName}:`, e);
      }
    }

    toast.success(`Downloaded ${successCount} of ${count} label images.`, { id: toastId });
  },

  /**
   * Bundles all label images into a single .zip archive in memory and downloads it locally.
   */
  async downloadZip(
    fileNames: string[],
    zipFilename: string = 'Easyrewardz_Labels.zip',
    date?: string
  ): Promise<void> {
    if (!fileNames || fileNames.length === 0) {
      toast.error('No label images available to download.');
      return;
    }

    const count = fileNames.length;
    const toastId = toast.loading(`Preparing ZIP archive for ${count} label images...`);

    try {
      const fileEntries: { name: string; data: Uint8Array }[] = [];
      const batchSize = 6;

      for (let i = 0; i < count; i += batchSize) {
        const chunk = fileNames.slice(i, i + batchSize);
        await Promise.all(
          chunk.map(async (fileName) => {
            const cleanName = fileName.trim();
            try {
              let arrayBuffer: ArrayBuffer;
              const cachedBlobUrl = this.getCachedBlobUrl(cleanName, date);

              if (cachedBlobUrl) {
                const blobResp = await fetch(cachedBlobUrl);
                arrayBuffer = await blobResp.arrayBuffer();
              } else {
                const endpoint = date
                  ? `/courier/pdf/image/${encodeURIComponent(cleanName)}?date=${encodeURIComponent(date)}`
                  : `/courier/pdf/image/${encodeURIComponent(cleanName)}`;

                const response = await axiosInstance.get(endpoint, {
                  headers: {
                    accept: 'image/jpeg',
                  },
                  responseType: 'arraybuffer',
                });
                arrayBuffer = response.data;

                try {
                  const blob = new Blob([arrayBuffer], { type: 'image/jpeg' });
                  const blobUrl = URL.createObjectURL(blob);
                  blobUrlCache.set(getCacheKey(cleanName, date), blobUrl);
                } catch (_) {}
              }

              fileEntries.push({
                name: cleanName,
                data: new Uint8Array(arrayBuffer),
              });
            } catch (err) {
              console.warn(`Failed fetching image for zip: ${cleanName}`, err);
            }
          })
        );

        const currentLoaded = Math.min(i + batchSize, count);
        toast.loading(`Zipping label images: ${currentLoaded} / ${count}...`, { id: toastId });
      }

      if (fileEntries.length === 0) {
        toast.error('Could not fetch any images to zip. Please verify connection.', { id: toastId });
        return;
      }

      toast.loading(`Building ZIP file (${fileEntries.length} images)...`, { id: toastId });

      const zipBlob = createZipBlob(fileEntries);
      const downloadUrl = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = zipFilename.endsWith('.zip') ? zipFilename : `${zipFilename}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      toast.success(`Successfully downloaded ${fileEntries.length} label images in "${link.download}"!`, { id: toastId });
    } catch (err: any) {
      console.error('Failed to create and download zip:', err);
      const msg = err.response?.data?.message || 'Failed to download zip file.';
      toast.error(msg, { id: toastId });
    }
  },

  /**
   * Convert PDF to individual label images
   * POST /courier/pdf/convert
   */
  async convertPdf(file: File) {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post<{
      success: boolean;
      message: string;
      data: string[];
      timestamp?: string;
    }>('/courier/pdf/convert', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data;
  },

  /**
   * Stream files report in NDJSON format
   * GET /courier/pdf/files/stream?startDate={startDate}&endDate={endDate}&format=NDJSON
   */
  async fetchFilesStream(startDate: string, endDate: string): Promise<string[]> {
    const response = await axiosInstance.get<string>('/courier/pdf/files/stream', {
      params: {
        startDate,
        endDate,
        format: 'NDJSON',
      },
      headers: {
        Accept: '*/*',
      },
      responseType: 'text',
      transformResponse: [(data) => data],
    });

    const raw = response.data;
    if (!raw) return [];

    const fileNames: string[] = [];
    const lines = String(raw).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        if (parsed && typeof parsed === 'object') {
          if (parsed.fileName) {
            fileNames.push(String(parsed.fileName).trim());
          } else if (parsed.name) {
            fileNames.push(String(parsed.name).trim());
          }
        } else if (typeof parsed === 'string') {
          fileNames.push(parsed.trim());
        }
      } catch {
        if (line) {
          fileNames.push(line);
        }
      }
    }

    return fileNames;
  },

  /**
   * Download Excel report
   * GET /courier/pdf/files/stream?startDate={startDate}&endDate={endDate}&format=EXCEL
   */
  async downloadExcel(startDate: string, endDate: string): Promise<void> {
    const response = await axiosInstance.get('/courier/pdf/files/stream', {
      params: {
        startDate,
        endDate,
        format: 'EXCEL',
      },
      headers: {
        Accept: '*/*',
      },
      responseType: 'blob',
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Easyrewardz_Upload_Report_${startDate}_${endDate}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};
