import { request } from './api';

export type UploadedFile = { id: string; url?: string; original_filename?: string; content_type?: string };

/** POST files/base64: the upload route every phone-app photo goes through. `data` is bare base64. */
export function uploadBase64(
  token: string | null,
  data: string,
  meta: { file_name: string; type: string; subject_id?: string; subject_type?: string }
): Promise<UploadedFile> {
  return request<UploadedFile>('files/base64', { method: 'POST', token, body: { data, ...meta } });
}
