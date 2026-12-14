export interface ParsedAudioTags {
  title?: string;
  artist?: string;
  album?: string;
  year?: string;
  coverDataUrl?: string;
}

function readSyncSafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function decodeTextFrame(data: Uint8Array): string {
  if (data.length <= 1) return '';
  const encoding = data[0];
  const payload = data.slice(1);
  try {
    if (encoding === 1 || encoding === 2) {
      return new TextDecoder('utf-16').decode(payload).replace(/\0/g, '').trim();
    }
    if (encoding === 3) {
      return new TextDecoder('utf-8').decode(payload).replace(/\0/g, '').trim();
    }
    return new TextDecoder('iso-8859-1').decode(payload).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

function parseApicFrame(data: Uint8Array): string | undefined {
  if (data.length < 10) return undefined;
  const encoding = data[0];
  let idx = 1;
  // Read null-terminated MIME type
  let mime = '';
  while (idx < data.length && data[idx] !== 0) {
    mime += String.fromCharCode(data[idx]);
    idx++;
  }
  idx++; // skip null
  if (idx >= data.length) return undefined;
  idx++; // skip picture type byte

  // Skip null-terminated description
  if (encoding === 1 || encoding === 2) {
    while (idx + 1 < data.length && !(data[idx] === 0 && data[idx + 1] === 0)) {
      idx += 2;
    }
    idx += 2;
  } else {
    while (idx < data.length && data[idx] !== 0) {
      idx++;
    }
    idx++;
  }
  if (idx >= data.length) return undefined;

  const imgBytes = data.slice(idx);
  if (imgBytes.length < 16) return undefined;
  const safeMime = mime.startsWith('image/') ? mime : 'image/jpeg';
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < imgBytes.length; i += chunk) {
    binary += String.fromCharCode(...imgBytes.subarray(i, i + chunk));
  }
  return `data:${safeMime};base64,${btoa(binary)}`;
}

/**
 * Lightweight ID3v2.3 / ID3v2.4 parser for MP3 files (title, artist, album, APIC cover).
 */
export async function extractId3Tags(file: File): Promise<ParsedAudioTags> {
  const result: ParsedAudioTags = {};
  try {
    const headerBuf = await file.slice(0, 10).arrayBuffer();
    const header = new Uint8Array(headerBuf);
    if (header.length < 10 || header[0] !== 0x49 || header[1] !== 0x44 || header[2] !== 0x33) {
      return result;
    }
    const version = header[3];
    const tagSize = readSyncSafeInt(header, 6);
    const maxRead = Math.min(tagSize + 10, 2 * 1024 * 1024); // cap at 2MB header scan
    const tagBuf = new Uint8Array(await file.slice(10, maxRead).arrayBuffer());

    let pos = 0;
    while (pos + 10 <= tagBuf.length) {
      const frameId = String.fromCharCode(
        tagBuf[pos],
        tagBuf[pos + 1],
        tagBuf[pos + 2],
        tagBuf[pos + 3]
      );
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

      const frameSize =
        version === 4
          ? readSyncSafeInt(tagBuf, pos + 4)
          : ((tagBuf[pos + 4] << 24) |
              (tagBuf[pos + 5] << 16) |
              (tagBuf[pos + 6] << 8) |
              tagBuf[pos + 7]) >>>
            0;

      if (frameSize <= 0 || pos + 10 + frameSize > tagBuf.length) break;
      const frameData = tagBuf.subarray(pos + 10, pos + 10 + frameSize);

      if (frameId === 'TIT2') result.title = decodeTextFrame(frameData);
      else if (frameId === 'TPE1') result.artist = decodeTextFrame(frameData);
      else if (frameId === 'TALB') result.album = decodeTextFrame(frameData);
      else if (frameId === 'TYER' || frameId === 'TDRC') {
        const y = decodeTextFrame(frameData).slice(0, 4);
        if (y) result.year = y;
      } else if (frameId === 'APIC' && !result.coverDataUrl) {
        result.coverDataUrl = parseApicFrame(frameData);
      }

      pos += 10 + frameSize;
    }
  } catch {
    // Gracefully fall back to filename
  }
  return result;
}

export function cleanTrackNameFromFile(fileName: string): { title: string; artist: string } {
  const base = fileName.replace(/\.[^/.]+$/, '').trim();
  const parts = base.split(' - ');
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim(),
      title: parts.slice(1).join(' - ').trim(),
    };
  }
  return { title: base || 'Faixa Sem Título', artist: 'Pasta Local' };
}
