// Temporary download links for finished portraits.
//
// A portrait is kept on disk until its link expires, so a restart does not break a
// link a visitor has already scanned. The file is named by a hash of the token:
// neither the token nor anything about the visitor is written down.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, parse } from 'node:path';

export const TOKEN = /^[A-Za-z0-9_-]{32,64}$/;

const remove = (path) => {
  try {
    unlinkSync(path);
  } catch {
    // missing, or in use on Windows: the next prune takes it
  }
};

/**
 * The download pages read portraits through { info(token), image(token) }. This gives
 * them the temporary files above (used for samples, and when no archive is set up).
 */
export function fileStore(shares) {
  return {
    async info(token) {
      const found = shares.get(token);
      return found ? { expires: found[1].expires, placeholder: Boolean(found[1].placeholder) } : null;
    },
    async image(token) {
      const found = shares.get(token);
      try {
        return found ? readFileSync(found[0]) : null;
      } catch {
        return null;
      }
    },
  };
}

export class Shares {
  constructor(directory, ttlSeconds) {
    this.directory = directory;
    this.ttl = ttlSeconds;
    mkdirSync(directory, { recursive: true });
  }

  #paths(token) {
    const name = createHash('sha256').update(token).digest('hex');
    return [join(this.directory, `${name}.png`), join(this.directory, `${name}.json`)];
  }

  /** Returns [token, the time the link stops working, in seconds]. */
  create(image, placeholder) {
    this.prune();
    const token = randomBytes(32).toString('base64url');
    const [picture, meta] = this.#paths(token);
    const expires = Date.now() / 1000 + this.ttl;
    const temporary = `${parse(picture).dir}/${parse(picture).name}.tmp`;
    writeFileSync(temporary, image);
    renameSync(temporary, picture);
    writeFileSync(meta, JSON.stringify({ expires, placeholder }));
    return [token, expires];
  }

  /** [picture path, info] while the link works, otherwise null. */
  get(token) {
    if (!TOKEN.test(token)) return null;
    const [picture, meta] = this.#paths(token);
    let info;
    try {
      info = JSON.parse(readFileSync(meta, 'utf8'));
    } catch {
      return null;
    }
    if (info.expires <= Date.now() / 1000 || !existsSync(picture)) {
      this.#remove(meta);
      return null;
    }
    return [picture, info];
  }

  /** Deletes every expired portrait, and anything left half written. */
  prune() {
    const now = Date.now() / 1000;
    let files = [];
    try {
      files = readdirSync(this.directory);
    } catch {
      return;
    }
    for (const file of files.filter((f) => f.endsWith('.json'))) {
      const meta = join(this.directory, file);
      let expired;
      try {
        expired = JSON.parse(readFileSync(meta, 'utf8')).expires <= now;
      } catch {
        expired = true;
      }
      if (expired) this.#remove(meta);
    }
    for (const file of readdirSync(this.directory).filter((f) => f.endsWith('.png') || f.endsWith('.tmp'))) {
      const stray = join(this.directory, file);
      try {
        const sibling = join(this.directory, `${parse(file).name}.json`);
        if (!existsSync(sibling) && statSync(stray).mtimeMs / 1000 < now - 60) unlinkSync(stray);
      } catch {
        // ignore
      }
    }
  }

  #remove(meta) {
    remove(`${meta.slice(0, -5)}.png`);
    remove(meta);
  }
}
