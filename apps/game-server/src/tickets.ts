import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * Short-lived join/reconnect ticket: `<base64url(json claims)>.<base64url(HMAC-SHA256(body, secret))>`.
 * Laravel issues the same format in M6 (PHP: hash_hmac('sha256', $body, $secret, true)). Grants no admin API access
 * beyond starting a dev race when `admin` is set by the dev ticket endpoint.
 */
const ClaimsSchema = z.strictObject({
  v: z.literal(1),
  pid: z.string().min(1).max(64),
  name: z.string().min(1).max(30),
  race: z.string().min(1).max(64),
  exp: z.int(),
  admin: z.boolean().default(false),
  /** Watch-only: no chicken, no inputs (players outside the race, the admin). */
  spectator: z.boolean().default(false),
});
export type TicketClaims = z.output<typeof ClaimsSchema>;

const b64url = (buf: Buffer) => buf.toString('base64url');

export function signTicket(claims: z.input<typeof ClaimsSchema>, secret: string): string {
  const body = b64url(Buffer.from(JSON.stringify(claims)));
  return `${body}.${b64url(createHmac('sha256', secret).update(body).digest())}`;
}

export class TicketError extends Error {}

export function verifyTicket(token: unknown, secret: string, nowMs = Date.now()): TicketClaims {
  if (typeof token !== 'string' || token.length > 2048) throw new TicketError('missing ticket');
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) throw new TicketError('malformed ticket');
  const expected = createHmac('sha256', secret).update(body).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new TicketError('bad signature');
  let claims: TicketClaims;
  try {
    claims = ClaimsSchema.parse(JSON.parse(Buffer.from(body, 'base64url').toString('utf8')));
  } catch {
    throw new TicketError('invalid claims');
  }
  if (claims.exp * 1000 < nowMs) throw new TicketError('ticket expired');
  return claims;
}
