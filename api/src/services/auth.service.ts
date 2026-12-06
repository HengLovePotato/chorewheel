import { randomInt } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { households, members, type Household, type Member } from '../db/schema.js';
import { AppError } from '../lib/errors.js';
import { hashSecret, verifySecret } from '../lib/password.js';
import { isValidTimeZone } from '../lib/dates.js';

const CODE_WORDS = [
  'MAPLE',
  'CEDAR',
  'RIVER',
  'OTTER',
  'MANGO',
  'COMET',
  'PEBBLE',
  'TULIP',
  'BADGER',
  'LOTUS',
  'ROBIN',
  'KOALA',
];

export function generateInviteCode(): string {
  const word = CODE_WORDS[randomInt(CODE_WORDS.length)] ?? 'HOME';
  return `${word}-${String(randomInt(10_000)).padStart(4, '0')}`;
}

export interface SignupInput {
  householdName: string;
  displayName: string;
  email: string;
  password: string;
  timezone?: string;
}

const invalidCredentials = () =>
  new AppError('invalid_credentials', 'Those sign-in details do not match');

export class AuthService {
  constructor(private readonly db: Database) {}

  async signup(input: SignupInput): Promise<{ member: Member; household: Household }> {
    const email = input.email.trim().toLowerCase();
    const timezone = input.timezone ?? 'UTC';
    if (!isValidTimeZone(timezone)) {
      throw new AppError('validation_failed', 'Unknown time zone', {
        timezone: 'Unknown time zone',
      });
    }
    const existing = await this.db
      .select({ id: members.id })
      .from(members)
      .where(sql`lower(${members.email}) = ${email}`)
      .limit(1);
    if (existing.length > 0) {
      throw new AppError('conflict', 'An account with that email already exists', {
        email: 'Already registered',
      });
    }
    const passwordHash = await hashSecret(input.password);

    return this.db.transaction(async (tx) => {
      let household: Household | undefined;
      // Invite codes are random; retry on the rare collision.
      for (let attempt = 0; attempt < 5 && !household; attempt++) {
        [household] = await tx
          .insert(households)
          .values({
            name: input.householdName.trim(),
            inviteCode: generateInviteCode(),
            timezone,
          })
          .onConflictDoNothing({ target: households.inviteCode })
          .returning();
      }
      if (!household) throw new Error('Could not allocate an invite code');

      const [member] = await tx
        .insert(members)
        .values({
          householdId: household.id,
          role: 'parent',
          displayName: input.displayName.trim(),
          email,
          passwordHash,
        })
        .returning();
      return { member: member!, household };
    });
  }

  async login(emailRaw: string, password: string): Promise<Member> {
    const email = emailRaw.trim().toLowerCase();
    const [member] = await this.db
      .select()
      .from(members)
      .where(sql`lower(${members.email}) = ${email}`)
      .limit(1);
    // Always run a hash comparison so response time doesn't reveal which emails exist.
    const ok = await verifySecret(password, member?.passwordHash);
    if (!member || !ok) throw invalidCredentials();
    return member;
  }

  async kidLogin(inviteCode: string, displayName: string, pin: string): Promise<Member> {
    const [row] = await this.db
      .select({ member: members })
      .from(members)
      .innerJoin(households, eq(households.id, members.householdId))
      .where(
        and(
          eq(households.inviteCode, inviteCode.trim().toUpperCase()),
          sql`lower(${members.displayName}) = ${displayName.trim().toLowerCase()}`,
          eq(members.role, 'child'),
        ),
      )
      .limit(1);
    const ok = await verifySecret(pin, row?.member.pinHash);
    if (!row || !ok) throw invalidCredentials();
    return row.member;
  }

  async findMember(id: string): Promise<Member | undefined> {
    const [member] = await this.db.select().from(members).where(eq(members.id, id)).limit(1);
    return member;
  }
}
