const MINUTE = 60_000;
let last = 0;

/**
 * A public form can send emails to anybody, and fynk suspends trial accounts that send many in a short time. So this
 * demo creates at most one contract a minute. It counts per server process: use a real rate limit and a captcha
 * before you put a form like this online.
 */
export function isAllowed(): boolean {
  const now = Date.now();
  if (now - last < MINUTE) return false;
  last = now;
  return true;
}
