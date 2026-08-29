import crypto from 'node:crypto';
import { uploadFile, getSignedUrl, deleteFile } from '../../config/storage.js';

export interface StoredDocument {
  s3Key: string;
  hash: string;
  sizeBytes: number;
}

/**
 * Grava o laudo em PDF no object storage.
 *
 * Delega ao cliente único de `config/storage.ts`. Este módulo mantinha um
 * `S3Client` próprio, sem `endpoint` nem `forcePathStyle`, que ignorava o
 * MinIO e tentava falar com a AWS.
 */
export async function storeLabPdf(
  patientId: string,
  reportId: string,
  pdfBase64: string,
  mimeType = 'application/pdf',
): Promise<StoredDocument> {
  const buffer = Buffer.from(pdfBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('PDF vazio ou base64 inválido.');
  }

  const hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const s3Key = `labs/${patientId}/${reportId}.pdf`;

  await uploadFile(s3Key, buffer, mimeType);

  return { s3Key, hash, sizeBytes: buffer.length };
}

export async function getLabPdfUrl(s3Key: string, expiresIn = 900): Promise<string> {
  return getSignedUrl(s3Key, expiresIn);
}

export async function deleteLabPdf(s3Key: string): Promise<void> {
  return deleteFile(s3Key);
}
