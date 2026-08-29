import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl as awsGetSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';
import { env } from './env.js';

/**
 * Cliente S3 ÚNICO da aplicação.
 *
 * `endpoint` e `forcePathStyle` são o que fazem isto falar com o MinIO local.
 * Havia um segundo cliente em `modules/labs/labs.storage.ts` sem nenhum dos
 * dois: ele tentava alcançar a AWS de verdade, e o upload de laudo nunca
 * funcionou em desenvolvimento.
 */
export const s3Client = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  credentials: {
    accessKeyId: env.S3_ACCESS_KEY,
    secretAccessKey: env.S3_SECRET_KEY,
  },
  forcePathStyle: true,
});

/** Envia um objeto cifrado em repouso e devolve a chave. */
export async function uploadFile(
  key: string | undefined,
  body: Buffer | Uint8Array | string,
  contentType: string,
): Promise<string> {
  const fileKey = key || uuidv4();

  await s3Client.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: fileKey,
      Body: body,
      ContentType: contentType,
      // SSE-S3. O plano prevê SSE-KMS com rotação automática em produção —
      // ver README, "Limites conhecidos".
      ServerSideEncryption: 'AES256',
    }),
  );

  return fileKey;
}

/** URL pré-assinada de leitura, de vida curta. */
export async function getSignedUrl(key: string, expiresInSeconds = 900): Promise<string> {
  const command = new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key });
  return awsGetSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
}

export async function deleteFile(key: string): Promise<void> {
  await s3Client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
}
