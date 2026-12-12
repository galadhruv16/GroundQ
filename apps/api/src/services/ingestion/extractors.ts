import { PDFParse } from 'pdf-parse';
import {
  extractPagesFromDocx,
  extractPagesFromPptx,
} from '../office-extractor.js';
import type { ExtractedPage } from './chunker.js';

/**
 * Extracts page-by-page text from a PDF buffer.
 */
export async function extractPagesFromPdf(buffer: Buffer): Promise<{
  pages: ExtractedPage[];
  totalPages: number;
}> {
  const parser = new PDFParse({ data: buffer });
  try {
    const textResult = await parser.getText();
    const pages: ExtractedPage[] = textResult.pages.map((p) => ({
      pageNumber: p.num,
      text: p.text.trim(),
    }));

    return {
      pages,
      totalPages: textResult.total,
    };
  } finally {
    await parser.destroy();
  }
}

export interface DocumentExtractionResult {
  pages: ExtractedPage[];
  parserVersion: string;
  totalPages: number;
}

/**
 * Routes a downloaded document buffer to the appropriate local extractor.
 * Rejects images, scanned/non-selectable PDFs, and legacy binary Office formats (.doc / .ppt).
 */
export async function extractDocumentPages(params: {
  buffer: Buffer;
  fileExt: string;
  mimeType: string;
  onStage?: (stage: string) => Promise<void>;
}): Promise<DocumentExtractionResult> {
  const { buffer, fileExt, mimeType, onStage } = params;

  if (
    fileExt === 'doc' ||
    fileExt === 'ppt' ||
    mimeType === 'application/msword' ||
    mimeType === 'application/vnd.ms-powerpoint'
  ) {
    throw new Error(
      `Legacy binary Office format (.${fileExt || 'doc/ppt'}) is not supported. Please convert and upload as modern DOCX, PPTX, or selectable PDF.`,
    );
  }

  if (
    fileExt === 'pptx' ||
    mimeType.includes('presentationml') ||
    mimeType.includes('presentation')
  ) {
    await onStage?.('PARSING_PRESENTATION');
    console.log(
      `[resource-processor] Extracting slides from presentation (${buffer.length} bytes)...`,
    );
    const presResult = extractPagesFromPptx(buffer);
    return {
      pages: presResult.pages,
      parserVersion: 'pptx-slide-parser-v1',
      totalPages: presResult.totalPages,
    };
  }

  if (fileExt === 'docx' || mimeType.includes('wordprocessingml')) {
    await onStage?.('PARSING_DOCX');
    console.log(
      `[resource-processor] Extracting text from Word document (${buffer.length} bytes)...`,
    );
    const docResult = extractPagesFromDocx(buffer);
    return {
      pages: docResult.pages,
      parserVersion: 'docx-parser-v1',
      totalPages: docResult.totalPages,
    };
  }

  if (
    ['png', 'jpg', 'jpeg', 'webp'].includes(fileExt) ||
    mimeType.startsWith('image/')
  ) {
    throw new Error(
      'Image resource processing requires local OCR, which is not available in GroundQ. Please upload digital text documents (selectable PDF, DOCX, or PPTX).',
    );
  }

  await onStage?.('EXTRACTING_TEXT');
  console.log(
    `[resource-processor] Extracting pages from PDF buffer (${buffer.length} bytes)...`,
  );
  const digitalResult = await extractPagesFromPdf(buffer);
  const digitalChars = digitalResult.pages.reduce(
    (sum, p) => sum + p.text.length,
    0,
  );

  console.log(
    `[resource-processor] Digital text extraction result: ${digitalResult.totalPages} pages, ${digitalChars} characters`,
  );

  if (
    digitalChars < 50 ||
    digitalChars / (digitalResult.totalPages || 1) < 10
  ) {
    throw new Error(
      `Scanned or non-selectable PDF detected (${digitalChars} digital characters extracted across ${digitalResult.totalPages} pages). Local OCR is not available in GroundQ. Please upload a selectable digital text PDF, DOCX, or PPTX document.`,
    );
  }

  return {
    pages: digitalResult.pages,
    parserVersion: 'pdf-parse-v1',
    totalPages: digitalResult.totalPages,
  };
}
