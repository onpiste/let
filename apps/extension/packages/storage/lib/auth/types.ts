/** The signed-in Runlet user (AUTH_ROUTES.me). */
export interface UserProfile {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
}

/**
 * Extension authentication data stored locally
 */
export interface ExtensionAuthData {
  token: string;
  tokenExpiry: number; // Unix timestamp in milliseconds
  userProfile: UserProfile | null;
  lastSync: number; // Unix timestamp in milliseconds
}

/**
 * Default auth state when not authenticated
 */
export const DEFAULT_AUTH_DATA: ExtensionAuthData = {
  token: "",
  tokenExpiry: 0,
  userProfile: null,
  lastSync: 0
};
