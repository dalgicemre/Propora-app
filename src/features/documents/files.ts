/**
 * Property documents and photos.
 *
 *  - Signed in: uploaded to the private "property-files" Supabase Storage
 *    bucket under "<user id>/<property id>/…". Storage policies only let a
 *    user read and write inside their own folder; files are opened through
 *    short-lived signed URLs.
 *  - Guest: copied into the app's private document directory on the device.
 */
import { useQuery } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { useAuth } from '@/data/auth';
import { newId } from '@/data/ids';
import { supabase } from '@/data/supabase';
import type { PropertyDocument } from '@/domain/types';

export const BUCKET = 'property-files';
/** Must match the bucket's file size limit in the storage migration. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const SIGNED_URL_SECONDS = 300;
const LOCAL_PREFIX = 'local:';

export interface PickedFile {
  readonly uri: string;
  readonly name: string;
  readonly mimeType?: string;
  readonly size?: number;
}

export class FileTooLargeError extends Error {
  constructor() {
    super('File exceeds the size limit.');
  }
}

export async function pickDocumentFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp'],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const a = result.assets[0];
  return a ? { uri: a.uri, name: a.name, mimeType: a.mimeType, size: a.size } : null;
}

export async function pickPhoto(): Promise<PickedFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (result.canceled) return null;
  const a = result.assets[0];
  if (!a) return null;
  return { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize };
}

function safeName(name: string): string {
  return name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'file';
}

/** Stores a picked file and returns the storage path to save on the document record. */
export async function storeFile(file: PickedFile, propertyId: string): Promise<string> {
  if (file.size !== undefined && file.size > MAX_FILE_BYTES) throw new FileTooLargeError();
  const userId = useAuth.getState().session?.user.id;
  const name = `${newId()}-${safeName(file.name)}`;

  if (userId && supabase) {
    const path = `${userId}/${propertyId}/${name}`;
    const body = Platform.OS === 'web' ? await (await fetch(file.uri)).blob() : await new File(file.uri).arrayBuffer();
    const { error } = await supabase.storage.from(BUCKET).upload(path, body, {
      contentType: file.mimeType,
      upsert: false,
    });
    if (error) throw error;
    return path;
  }

  if (Platform.OS === 'web') return `${LOCAL_PREFIX}${file.uri}`;
  const dir = new Directory(Paths.document, 'property-files', propertyId);
  dir.create({ intermediates: true, idempotent: true });
  const destination = new File(dir, name);
  await new File(file.uri).copy(destination);
  return `${LOCAL_PREFIX}${destination.uri}`;
}

function isLocal(path: string) {
  return path.startsWith(LOCAL_PREFIX);
}

/** The on-device URI of a guest-mode file, or null for a file in cloud storage. */
export function localFileUri(path: string): string | null {
  return isLocal(path) ? path.slice(LOCAL_PREFIX.length) : null;
}

/** A URL or file URI that can display or open the stored file. */
export async function fileUrl(path: string): Promise<string> {
  if (isLocal(path)) return path.slice(LOCAL_PREFIX.length);
  if (!supabase) throw new Error('Storage is not configured.');
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}

export function useFileUrl(path: string | undefined) {
  return useQuery({
    queryKey: ['file-url', path],
    queryFn: () => fileUrl(path!),
    enabled: !!path,
    // Refresh before the signed URL expires.
    staleTime: (SIGNED_URL_SECONDS - 60) * 1000,
  });
}

export async function openDocument(doc: PropertyDocument): Promise<void> {
  const url = await fileUrl(doc.storagePath);
  if (isLocal(doc.storagePath) && Platform.OS !== 'web') {
    await Sharing.shareAsync(url, { mimeType: doc.mimeType, dialogTitle: doc.name });
    return;
  }
  await WebBrowser.openBrowserAsync(url);
}

/** Deletes the stored files for these documents. Missing files are ignored. */
export async function removeFiles(docs: readonly PropertyDocument[]): Promise<void> {
  const remote = docs.filter((d) => !isLocal(d.storagePath)).map((d) => d.storagePath);
  if (remote.length && supabase) {
    const { error } = await supabase.storage.from(BUCKET).remove(remote);
    if (error) throw error;
  }
  if (Platform.OS === 'web') return;
  for (const d of docs.filter((x) => isLocal(x.storagePath))) {
    try {
      const f = new File(d.storagePath.slice(LOCAL_PREFIX.length));
      if (f.exists) f.delete();
    } catch {
      // Already gone.
    }
  }
}
