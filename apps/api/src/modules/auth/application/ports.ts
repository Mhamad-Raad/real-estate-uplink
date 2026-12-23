import type { Locale } from '../../../shared/kernel/locale.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import type { RateLimitRule } from '../../../shared/kernel/rate-limit.ts';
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

/** Cookies the gateway wants the browser to set or clear, passed back untouched. */
export type CookieWrites = readonly string[];

export type GatewaySignIn =
  | { readonly kind: 'invalid' }
  | { readonly kind: 'disabled' }
  | { readonly kind: 'twoFactorRequired'; readonly cookies: CookieWrites }
  | { readonly kind: 'signedIn'; readonly session: SessionInfo; readonly cookies: CookieWrites };

export type GatewayTwoFactor =
  | { readonly kind: 'invalid' }
  | { readonly kind: 'expired'; readonly reason: 'expired' | 'tooManyTries' }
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
  /** Names the sign-in waiting for its code (from its cookie), or null when there is none. */
  readonly challengeOf: (cookies: AuthCookies) => string | null;
  readonly verifyTwoFactor: (input: {
    readonly cookies: AuthCookies;
    readonly method: 'totp' | 'backup';
    readonly code: string;
  }) => Promise<GatewayTwoFactor>;
  /** The session the cookies belong to, with any refreshed cookie; null when there is none. */
  readonly session: (
    cookies: AuthCookies,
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
  }) => Promise<{ readonly kind: 'invalid' } | { readonly kind: 'ok'; readonly staffId: string }>;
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
  readonly countActiveOwners: () => Promise<number>;
  /** Owners, active or not. */
  readonly countOwners: () => Promise<number>;
  /** Locks the owner rows, so two first-owner runs cannot both pass the check. */
  readonly lockOwners: () => Promise<void>;
  /** Ends every session of the member at once. */
  readonly endSessions: (staffId: string) => Promise<void>;
  readonly endSession: (sessionId: string) => Promise<void>;
};

/** Counts failures (wrong passwords) per subject in fixed windows. */
export type FailureCounter = {
  readonly count: (rule: RateLimitRule, subject: string) => Promise<number>;
  /** Returns the count including this failure. */
  readonly record: (rule: RateLimitRule, subject: string) => Promise<number>;
};

/** Where the set-password links in emails point: a page of the dashboard. */
export type PasswordLinks = {
  readonly passwordPage: (token: string) => string;
};
