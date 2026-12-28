import { PDFDocument } from 'pdf-lib';

/**
 * Merge multiple PDF Blobs into a single PDF Blob in the given order.
 * Preserves each page's original dimensions cleanly across differing layouts (e.g. 1x1 + 1x4).
 */
export async function mergePdfBlobs(blobs: Blob[]): Promise<Blob> {
  const validBlobs = blobs.filter((b) => b && b.size > 0);
  if (validBlobs.length === 0) {
    throw new Error('No PDF documents provided to merge.');
  }
  if (validBlobs.length === 1) {
    return new Blob([validBlobs[0]], { type: 'application/pdf' });
  }

  const mergedPdf = await PDFDocument.create();

  for (const blob of validBlobs) {
    const buffer = await blob.arrayBuffer();
    const srcPdf = await PDFDocument.load(buffer);
    const copiedPages = await mergedPdf.copyPages(srcPdf, srcPdf.getPageIndices());
    for (const page of copiedPages) {
      mergedPdf.addPage(page);
    }
  }

  const mergedBytes = await mergedPdf.save();
  const byteCopy = new Uint8Array(mergedBytes);
  return new Blob([byteCopy], { type: 'application/pdf' });
}

/**
 * Open a PDF Blob in a new tab or trigger a direct browser file download.
 */
export function deliverPdfBlob(
  blob: Blob,
  fileName: string,
  options?: { autoDownload?: boolean }
): void {
  const pdfBlob =
    blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
  const blobUrl = window.URL.createObjectURL(pdfBlob);

  const triggerDownload = () => {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (options?.autoDownload) {
    triggerDownload();
  } else {
    const pdfWindow = window.open(blobUrl, '_blank');
    if (!pdfWindow) {
      triggerDownload();
    }
  }

  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
}
