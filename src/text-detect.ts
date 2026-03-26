const textDecoder = new TextDecoder("utf-8", { fatal: true });

export function isTextLikely(sample: Uint8Array): boolean {
  for (const byte of sample) {
    if (byte === 0x00) {
      return false;
    }

    if (byte < 0x09 || (byte > 0x0d && byte < 0x20)) {
      return false;
    }
  }

  try {
    textDecoder.decode(sample);
    return true;
  } catch {
    return false;
  }
}
