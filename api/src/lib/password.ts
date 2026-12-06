import bcrypt from 'bcryptjs';

const ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 11;

/** Compared against when an account doesn't exist, so timing doesn't leak which emails exist. */
export const DUMMY_HASH = bcrypt.hashSync('chorewheel-dummy-password', ROUNDS);

export const hashSecret = (plain: string) => bcrypt.hash(plain, ROUNDS);
export const verifySecret = (plain: string, hash: string | null | undefined) =>
  bcrypt.compare(plain, hash ?? DUMMY_HASH).then((ok) => ok && Boolean(hash));
