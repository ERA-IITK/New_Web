// What a password needs. The same rules are set in Supabase, under Authentication > Sign In / Providers > Email.
export const MIN = 10;
export const RULE = `At least ${MIN} characters, with a small letter, a capital letter, a number and a symbol such as ! or -.`;
const PARTS = [[/[a-z]/, 'a small letter'], [/[A-Z]/, 'a capital letter'], [/[0-9]/, 'a number'], [/[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/, 'a symbol such as ! or -']];

/** What is still missing, as a sentence. Empty when the password is fine. */
export function missingIn(password) {
  const missing = PARTS.filter(([has]) => !has.test(password)).map(([, name]) => name);
  if (password.length < MIN) missing.unshift(`${MIN - password.length} more character${MIN - password.length > 1 ? 's' : ''}`);
  if (!missing.length) return '';
  const last = missing.pop();
  return `Your password still needs ${missing.length ? `${missing.join(', ')} and ` : ''}${last}.`;
}
