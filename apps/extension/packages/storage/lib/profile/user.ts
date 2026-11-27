import { createStorage } from "../base/base";
import { StorageEnum } from "../base/enums";
import type { BaseStorage } from "../base/types";

// Interface for local user profile configuration
export interface LocalUserProfile {
  userId: string;
}

export type UserStorage = BaseStorage<LocalUserProfile> & {
  createProfile: (profile: Partial<LocalUserProfile>) => Promise<void>;
  updateProfile: (profile: Partial<LocalUserProfile>) => Promise<void>;
  getProfile: () => Promise<LocalUserProfile>;
  getUserId: () => Promise<string>;
};

// Default profile
export const DEFAULT_USER_PROFILE: LocalUserProfile = {
  userId: "unknown",
};

const storage = createStorage<LocalUserProfile>("user-profile", DEFAULT_USER_PROFILE, {
  storageEnum: StorageEnum.Local,
  liveUpdate: true,
});

export const userStore: UserStorage = {
  ...storage,

  async createProfile(profile: Partial<LocalUserProfile>) {
    const fullProfile = {
      ...DEFAULT_USER_PROFILE,
      ...profile,
    };
    await storage.set(fullProfile);
  },

  async updateProfile(profile: Partial<LocalUserProfile>) {
    const currentProfile = (await storage.get()) || DEFAULT_USER_PROFILE;
    await storage.set({
      ...currentProfile,
      ...profile,
    });
  },
  async getProfile() {
    const profile = await storage.get();
    return profile || DEFAULT_USER_PROFILE;
  },
  async getUserId() {
    const profile = await this.getProfile();
    if (!profile.userId) {
      const newUserId = crypto.randomUUID();
      await this.updateProfile({ userId: newUserId });
      return newUserId;
    }
    return profile.userId;
  },
};
