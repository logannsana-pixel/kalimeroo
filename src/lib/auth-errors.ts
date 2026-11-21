/** Translate backend auth errors into clear French messages. */
export const authErrorMessage = (message: string): string => {
  const m = message.toLowerCase();
  if (m.includes("already registered") || m.includes("already exists")) return "Ce compte existe déjà. Connectez-vous.";
  if (m.includes("weak") || m.includes("password should be")) return "Au moins 6 caractères.";
  if (m.includes("rate limit") || m.includes("too many")) return "Trop de tentatives. Patientez quelques minutes puis réessayez.";
  if (m.includes("invalid login")) return "Identifiant ou mot de passe incorrect.";
  if (m.includes("email not confirmed")) return "Compte pas encore confirmé.";
  if (m.includes("network") || m.includes("fetch")) return "Connexion internet instable. Réessayez.";
  return "Une erreur est survenue. Réessayez.";
};

export type PasswordStrength = { score: 0 | 1 | 2 | 3; label: string; ok: boolean };
export const passwordStrength = (pw: string): PasswordStrength => {
  if (!pw) return { score: 0, label: "", ok: false };
  if (pw.length < 6) return { score: 0, label: "Au moins 6 caractères", ok: false };
  return { score: 3, label: "", ok: true };
};
