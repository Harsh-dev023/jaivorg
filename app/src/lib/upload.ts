import { File, UploadTask, UploadType } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { api, NetworkError } from '../api/client';

export type UploadPurpose = 'profile' | 'work' | 'forest_photo' | 'field_sketch' | 'post_photo' | 'knowledge' | 'knowledge_thumb';

const MAX_WIDTH = 1600;

/** Shrinks camera photos (often 4-12 MB) to ~300 KB JPEGs before they leave the phone. */
export async function compressImage(uri: string, width?: number) {
  const actions = !width || width > MAX_WIDTH ? [{ resize: { width: MAX_WIDTH } }] : [];
  const result = await manipulateAsync(uri, actions, { compress: 0.7, format: SaveFormat.JPEG });
  return result.uri;
}

async function sizeOf(uri: string): Promise<{ size: number; blob?: Blob }> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return { size: blob.size, blob };
  }
  return { size: new File(uri).size ?? 1 };
}

/** Pre-signed upload straight to object storage; returns the object key. */
export async function uploadToStorage(
  uri: string,
  purpose: UploadPurpose,
  onProgress?: (fraction: number) => void,
  contentType = 'image/jpeg',
): Promise<string> {
  const { size, blob } = await sizeOf(uri);
  const presign = await api.post<{ key: string; upload_url: string; headers: Record<string, string> }>('/api/uploads/presign/', {
    purpose,
    content_type: contentType,
    size: Math.max(1, size),
  });
  if (Platform.OS === 'web') {
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', presign.upload_url);
      Object.entries(presign.headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
      xhr.onerror = () => reject(new NetworkError());
      xhr.send(blob ?? null);
    });
  } else {
    const task = new UploadTask(new File(uri), presign.upload_url, {
      httpMethod: 'PUT',
      uploadType: UploadType.BINARY_CONTENT,
      headers: presign.headers,
      onProgress: ({ bytesSent, totalBytes }) => totalBytes && onProgress?.(bytesSent / totalBytes),
    });
    let result;
    try {
      result = await task.uploadAsync();
    } catch {
      throw new NetworkError();
    }
    if (result.status >= 300) throw new Error(`Upload failed (${result.status})`);
  }
  onProgress?.(1);
  return presign.key;
}
