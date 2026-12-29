import { ThemeToggle } from "@cot/chat/components/theme-toggle";

/** Light or dark, kept in this browser. iOS follows the system instead. */
export function AppearanceSettings() {
  return (
    <section className="card">
      <h2>Appearance</h2>
      <ul className="list">
        <li>
          <div>
            <div className="font-medium">Theme</div>
            <div className="muted small">Light or dark, on this browser.</div>
          </div>
          <ThemeToggle />
        </li>
      </ul>
    </section>
  );
}
