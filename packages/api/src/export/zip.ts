// The zip a download comes in; text stored as UTF-8.
import {strToU8, zipSync} from 'fflate';

export function zipFiles(
  files: Record<string, string | Uint8Array>
): Uint8Array {
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, content]) => [
        name,
        typeof content === 'string' ? strToU8(content) : content,
      ])
    )
  );
}
