/**
 * Picking and uploading attachments. Rules mirror the server (and the website): images / PDF / Word / PowerPoint,
 * ≤ 10 MB each, ≤ 3 per brief or message. Bytes go straight to storage with a presigned PUT; the API only
 * sees metadata.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File, UploadTask, UploadType } from 'expo-file-system';
import { Platform } from 'react-native';
import { ALLOWED_MIME, ApiError, LIMITS, type FileRef, type UploadTicket, type VizoApi } from '@vizo/shared';
import { isDemo } from './api';

type Mime = FileRef['type'];
/** `count` = over the 3-file cap, `size` = over 10 MB (or size unknown), `type` = not an allowed format. */
export type UploadErrorCode = 'count' | 'size' | 'type';

export interface PickedFile {
  uri: string;
  name: string;
  size: number;
  type: Mime;
}
export interface PickResult {
  files: PickedFile[];
  rejected: { name: string; code: UploadErrorCode }[];
}

const EXT: Record<string, Mime> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const isMime = (m: string | undefined): m is Mime => !!m && (ALLOWED_MIME as readonly string[]).includes(m);

/** Trust a declared allowed type; if the provider gave none (or a generic one) fall back to the extension. */
function mimeOf(name: string, declared?: string): Mime | undefined {
  const m = declared?.toLowerCase();
  if (isMime(m)) return m;
  if (m && m !== 'application/octet-stream') return undefined;
  return EXT[name.split('.').pop()?.toLowerCase() ?? ''];
}

/** No path separators / control chars; ≤ 200 chars (FileRef limit) keeping the extension. */
const cleanName = (n: string) => n.replace(/[\\/\u0000-\u001f\u007f]/g, '_').trim().slice(-200) || 'file';

function sizeOf(uri: string): number | undefined {
  try {
    return new File(uri).size ?? undefined;
  } catch {
    return undefined;
  }
}

/** Pure validation of picker output. `existing` = files already attached, so the 3-file cap is total. */
export function validatePick(
  assets: { uri: string; name: string; size?: number; mimeType?: string }[],
  existing = 0,
): PickResult {
  const out: PickResult = { files: [], rejected: [] };
  for (const a of assets) {
    const name = cleanName(a.name);
    const type = mimeOf(name, a.mimeType);
    const size = a.size ?? sizeOf(a.uri);
    const reject = (code: UploadErrorCode) => out.rejected.push({ name, code });
    if (!type) reject('type');
    else if (!size || size > LIMITS.fileBytes) reject('size');
    else if (existing + out.files.length >= LIMITS.files) reject('count');
    else out.files.push({ uri: a.uri, name, size, type });
  }
  return out;
}

/** System document picker restricted to the allowed formats. Cancelling returns an empty result. */
export async function pickFiles(opts: { existing?: number } = {}): Promise<PickResult> {
  const r = await DocumentPicker.getDocumentAsync({ type: [...ALLOWED_MIME], multiple: true, copyToCacheDirectory: true });
  return r.canceled ? { files: [], rejected: [] } : validatePick(r.assets, opts.existing);
}

/** Presigned URLs must be https (http only in dev builds, for a local MinIO). */
const safeTicket = (t: UploadTicket) => (/^https:\/\//i.test(t.url) || (__DEV__ && /^http:\/\//i.test(t.url)) ? t : null);

async function put(t: UploadTicket, f: PickedFile, onProgress?: (fraction: number) => void) {
  const headers = { 'Content-Type': f.type, ...t.headers };
  let status: number;
  try {
    if (Platform.OS === 'web') {
      const body = await (await fetch(f.uri)).blob();
      status = (await fetch(t.url, { method: 'PUT', headers, body })).status;
    } else {
      const file = new File(f.uri);
      if (!file.exists) throw new ApiError('invalid'); // cache was cleared: retrying can't help
      const task = new UploadTask(file, t.url, {
        httpMethod: 'PUT',
        uploadType: UploadType.BINARY_CONTENT,
        headers,
        mimeType: f.type,
        onProgress: (p) => onProgress?.(p.totalBytes > 0 ? Math.min(1, p.bytesSent / p.totalBytes) : 0),
      });
      status = (await task.uploadAsync()).status;
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('offline'); // network failure mid-transfer → retryable
  }
  if (status < 200 || status >= 300) throw new ApiError(status >= 500 || status === 408 ? 'server' : 'invalid', status);
  onProgress?.(1);
}

/** Presign via the API, PUT the bytes, return the FileRef to attach to a brief / message / project. Demo mode skips the PUT. */
export async function uploadPicked(
  api: VizoApi,
  file: PickedFile,
  purpose: 'brief' | 'project',
  projectId?: string,
  onProgress?: (fraction: number) => void,
): Promise<FileRef> {
  const { name, size, type } = file;
  const ticket = await api.presignUpload({ name, size, type, purpose }, projectId);
  if (isDemo) onProgress?.(1);
  else {
    const t = safeTicket(ticket);
    if (!t) throw new ApiError('invalid');
    await put(t, file, onProgress);
  }
  return { key: ticket.key, name, size, type };
}
