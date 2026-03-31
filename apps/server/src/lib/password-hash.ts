interface BcryptLike {
  hash(data: string, saltOrRounds: string | number): Promise<string>;
  compare(data: string, encrypted: string): Promise<boolean>;
}

// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcryptjs = require("bcryptjs") as BcryptLike;

let bcryptImpl: BcryptLike = bcryptjs;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const nativeBcrypt = require("bcrypt") as BcryptLike;
  bcryptImpl = nativeBcrypt;
} catch {
  bcryptImpl = bcryptjs;
}

export function hashPassword(value: string, rounds = 10) {
  return bcryptImpl.hash(value, rounds);
}

export function comparePassword(value: string, hash: string) {
  return bcryptImpl.compare(value, hash);
}
