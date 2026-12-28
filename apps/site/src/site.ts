/**
 * What the public pages say about this deployment. Change these when you
 * fork Runlet; the domain comes from apps/server/wrangler.jsonc.
 */
export const SITE = {
  name: "Runlet",
  tagline: "Your own AI assistant",
  description:
    "Runlet is a personal AI assistant you own: it remembers what matters, reminds you, reads your email and uses your browser, on the web, iPhone, Telegram and Chrome. It runs in your own Cloudflare account.",
  /** Where "Get the extension" points; empty hides the button. */
  extensionUrl: "",
  /** The source, for "Fork it on GitHub"; empty hides it. */
  repoUrl: "https://github.com/onpiste/let",
  /** Shown on the legal pages. */
  contactEmail: "",
  /**
   * Google Tag Manager container (GTM-XXXXXXX), set at build time with
   * PUBLIC_GTM_ID. Empty: no tag manager, no third-party scripts.
   */
  gtmId: import.meta.env.PUBLIC_GTM_ID ?? ""
} as const;

/** The app's Google sign-in (AUTH_ROUTES.login in @runlet/shared). */
export const SIGN_IN = "/auth/login";
