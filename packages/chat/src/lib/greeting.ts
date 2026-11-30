/** A time-of-day greeting for the empty chat and sign-in screens. */
export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still up?";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/**
 * The greeting with the user's name: "Good evening, Ann", and a question
 * keeps its mark at the end, "Still up, Ann?" (EmptyStateView.swift too).
 */
export function greetingFor(name: string) {
  const g = greeting();
  return g.endsWith("?") ? `${g.slice(0, -1)}, ${name}?` : `${g}, ${name}`;
}
