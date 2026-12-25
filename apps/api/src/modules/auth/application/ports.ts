import type { Locale } from '../../../shared/kernel/locale.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import type { RateLimitRule } from '../../../shared/kernel/rate-limit.ts';
import type { ChallengeEnd } from '../domain/auth-errors.ts';
import type { KnownDevice } from '../domain/known-device.ts';
import type { Pause } from '../domain/pause-policy.ts';
import type { StaffAccount } from '../domain/staff-account.ts';

export type SessionInfo = {
  readonly id: string;
  readonly staffId: string;
  readonly signedInAt: Date;
  readonly expiresAt: Date;
};

/**
 * The browser's sign-in state as it arrived (its Cookie header). Use cases pass it through
 * untouched; only the gateway reads it.
 */
export type AuthCookies = { readonly header: string | null };

/**
 * How a session read treats a session near its idle end. `refresh: false` reads it as it is, for
 * callers that cannot pass a new cookie on to the browser (the dashboard's server renders).
 */
export type SessionRead = { readonly refresh: boolean };

/** Cookies the gateway wants the browser to set or clear, passed back untouched. */
export type CookieWrites = readonly string[];

export type GatewaySignIn =
  | { readonly kind: 'invalid' }
  | { readonly kind: 'disabled' }
  | { readonly kind: 'twoFactorRequired'; readonly cookies: CookieWrites }
  | { readonly kind: 'signedIn'; readonly session: SessionInfo; readonly cookies: CookieWrites };

/** A sign-in waiting for its code: who it is for, and only its own cookie. */
export type Challenge = {
  /** Names this sign-in, for counting its wrong codes. */
  readonly key: string;
  readonly staffId: string;
  readonly cookies: AuthCookies;
};

export type GatewayTwoFactor =
  | { readonly kind: 'invalid' }
  | { readonly kind: 'expired'; readonly reason: ChallengeEnd }
  /** Another request with the same sign-in finished first. */
  | { readonly kind: 'taken' }
  | { readonly kind: 'disabled' }
  | { readonly kind: 'signedIn'; readonly session: SessionInfo; readonly cookies: CookieWrites };

export type TwoFactorStart =
  | { readonly kind: 'wrongPassword' }
  | { readonly kind: 'alreadyEnabled' }
  | {
      readonly kind: 'started';
      readonly totpUri: string;
      readonly backupCodes: readonly string[];
    };

export type PasswordCheck<T> = { readonly kind: 'wrongPassword' } | ({ readonly kind: 'ok' } & T);

/**
 * Sign-in, sessions and two-factor, done by the auth library. It checks passwords and codes and
 * keeps sessions; the rules about who may do what stay in the use cases.
 */
export type AuthGateway = {
  readonly signIn: (input: {
    readonly email: string;
    readonly password: string;
    readonly userAgent: string | null;
  }) => Promise<GatewaySignIn>;
  /** The sign-in waiting for its code (from its cookie), or null when there is none or it ended. */
  readonly challengeOf: (cookies: AuthCookies) => Promise<Challenge | null>;
  /** Ends a sign-in waiting for its code, so its cookie no longer works. */
  readonly endChallenge: (challenge: Challenge) => Promise<void>;
  readonly verifyTwoFactor: (input: {
    readonly challenge: Challenge;
    readonly method: 'totp' | 'backup';
    readonly code: string;
  }) => Promise<GatewayTwoFactor>;
  /** The session the cookies belong to, with any refreshed cookie; null when there is none. */
  readonly session: (
    cookies: AuthCookies,
    read: SessionRead,
  ) => Promise<{ readonly session: SessionInfo; readonly cookies: CookieWrites } | null>;
  readonly signOut: (cookies: AuthCookies) => Promise<CookieWrites>;
  readonly startTwoFactor: (cookies: AuthCookies, password: string) => Promise<TwoFactorStart>;
  readonly confirmTwoFactor: (
    cookies: AuthCookies,
    code: string,
  ) => Promise<{ readonly kind: 'invalid' } | { readonly kind: 'ok'; cookies: CookieWrites }>;
  readonly disableTwoFactor: (
    cookies: AuthCookies,
    password: string,
  ) => Promise<PasswordCheck<{ readonly cookies: CookieWrites }>>;
  /** Whether the code is right for the signed-in member's app (no other effect). */
  readonly checkTotp: (cookies: AuthCookies, code: string) => Promise<boolean>;
  /** Whether the backup code is one of the signed-in member's; a right one is spent. */
  readonly spendBackupCode: (cookies: AuthCookies, code: string) => Promise<boolean>;
  readonly checkPassword: (staffId: string, password: string) => Promise<boolean>;
  /** New backup codes; the old ones stop working. */
  readonly newBackupCodes: (
    cookies: AuthCookies,
    password: string,
  ) => Promise<PasswordCheck<{ readonly backupCodes: readonly string[] }>>;
  /** A new app secret kept aside; the current one works until the new one is confirmed. */
  readonly startReplaceTotp: (
    staff: Pick<StaffAccount, 'id' | 'email'>,
    ttlSeconds: number,
  ) => Promise<{ readonly totpUri: string }>;
  /** Swaps in the waiting secret when the code is right for it. */
  readonly confirmReplaceTotp: (staffId: string, code: string) => Promise<boolean>;
  /** Changes the password and ends every other session of the member. */
  readonly changePassword: (
    cookies: AuthCookies,
    input: { readonly currentPassword: string; readonly newPassword: string },
  ) => Promise<PasswordCheck<{ readonly cookies: CookieWrites }>>;
  /** A single-use token that sets the member's password; only its hash is kept. */
  readonly issuePasswordToken: (staffId: string, ttlSeconds: number) => Promise<string>;
  /** Spends the token, sets the password and ends every session of the member. */
  readonly resetPassword: (input: {
    readonly token: string;
    readonly newPassword: string;
  }) => Promise<
    | { readonly kind: 'invalid' }
    /** `hadPassword` is false for an invite's first password. */
    | { readonly kind: 'ok'; readonly staffId: string; readonly hadPassword: boolean }
  >;
};

export type NewStaff = {
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly locale: Locale;
};

/** Staff rows. Writes go on the open transaction. */
export type StaffRepository = {
  readonly findById: (id: string) => Promise<StaffAccount | null>;
  readonly findByEmail: (email: string) => Promise<StaffAccount | null>;
  /** Null when the email is taken. */
  readonly create: (staff: NewStaff) => Promise<StaffAccount | null>;
  /** Null when the version is not the current one. */
  readonly update: (
    id: string,
    version: number,
    change: { readonly role: StaffRole; readonly isActive: boolean },
  ) => Promise<StaffAccount | null>;
  /** Real owners only: sample rows never count. */
  readonly countActiveOwners: () => Promise<number>;
  /** Real owners, active or not. */
  readonly countOwners: () => Promise<number>;
  /** Real, active owners, for emails about the team. */
  readonly listActiveOwners: () => Promise<readonly StaffAccount[]>;
  /** Locks the owner rows, so two first-owner runs cannot both pass the check. */
  readonly lockOwners: () => Promise<void>;
  /** Ends every session of the member at once. */
  readonly endSessions: (staffId: string) => Promise<void>;
  readonly endSession: (sessionId: string) => Promise<void>;
  /** Ends every session of the member but the one given. */
  readonly endOtherSessions: (staffId: string, keepSessionId: string) => Promise<void>;
  /** Ends every link and waiting sign-in of the member: reset, invite, code step, trusted device. */
  readonly endLinks: (staffId: string) => Promise<void>;
  /** Forgets every browser the member signed in from (raises their device epoch). */
  readonly forgetDevices: (staffId: string) => Promise<void>;
};

/** The known-device cookie: signed, so only the API can make one. */
export type KnownDevices = {
  /** The device the cookie names, when its signature is right; null otherwise. */
  readonly read: (cookies: AuthCookies) => KnownDevice | null;
  /** A new cookie for this browser, after a full sign-in. */
  readonly remember: (member: {
    readonly id: string;
    readonly deviceEpoch: number;
  }) => CookieWrites;
};

export type AttemptHit = { readonly hits: number; readonly windowStart: Date };

/**
 * Wrong-secret counts and pauses per limit and subject. Writes go to the database directly: a
 * failed attempt must count even when its request is undone.
 */
export type AttemptStore = {
  readonly pauseOf: (rule: RateLimitRule, subject: string) => Promise<Pause | null>;
  /** Counts one attempt in the current window, in one statement; returns the count and window. */
  readonly hit: (rule: RateLimitRule, subject: string) => Promise<AttemptHit>;
  /** Gives back an attempt that turned out right, in the window it was counted in. */
  readonly refund: (rule: RateLimitRule, subject: string, windowStart: Date) => Promise<void>;
  readonly savePause: (rule: RateLimitRule, subject: string, pause: Pause) => Promise<void>;
  /** Forgets the subject's counts and pauses (after a password reset). */
  readonly clear: (rule: RateLimitRule, subject: string) => Promise<void>;
};

/** Marks that can be taken once until they expire (a used authenticator code). */
export type OneUseMarks = {
  /** True for the first taker; false while someone else's mark is still live. */
  readonly take: (key: string, seconds: number) => Promise<boolean>;
  /** Lets the mark be taken again at once. */
  readonly release: (key: string) => Promise<void>;
};

/** Where the set-password links in emails point: a page of the dashboard. */
export type PasswordLinks = {
  readonly passwordPage: (token: string) => string;
};
