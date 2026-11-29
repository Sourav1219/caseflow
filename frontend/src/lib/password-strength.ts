/**
 * A rough strength estimate for the meter. It only guides typing: Django's password validators make
 * the real decision (length, common passwords, all digits, too close to the user's details).
 */
export interface Strength {
  /** 0 (empty) to 4. */
  score: 0 | 1 | 2 | 3 | 4;
  label: "" | "Too short" | "Weak" | "Fair" | "Good" | "Strong";
}

export function passwordStrength(password: string): Strength {
  if (!password) return { score: 0, label: "" };
  if (password.length < 8) return { score: 1, label: "Too short" };

  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((rule) => rule.test(password)).length;
  let points = kinds + (password.length >= 12 ? 1 : 0) + (password.length >= 16 ? 1 : 0);
  // Few distinct characters or an obvious word doesn't make a strong password.
  if (new Set(password).size < 5 || /password|12345678|qwerty|caseflow/i.test(password)) points = 1;

  if (points <= 2) return { score: 1, label: "Weak" };
  if (points === 3) return { score: 2, label: "Fair" };
  if (points === 4) return { score: 3, label: "Good" };
  return { score: 4, label: "Strong" };
}
