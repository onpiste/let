import type { User } from "@cot/shared";

/**
 * Who is signed in, and the way out. Sign-out lives here rather than in the
 * chat's top bar, as in the Account section of `SettingsView.swift`.
 */
export function AccountSettings({
  user,
  onSignOut
}: {
  user: User;
  onSignOut: () => void;
}) {
  return (
    <section className="card">
      <h2>Account</h2>
      <ul className="list">
        <li>
          <div>
            <div className="font-medium">Signed in as</div>
            <div className="muted small">{user.email}</div>
          </div>
          <button className="link-btn danger" onClick={onSignOut}>
            Sign out
          </button>
        </li>
      </ul>
    </section>
  );
}
