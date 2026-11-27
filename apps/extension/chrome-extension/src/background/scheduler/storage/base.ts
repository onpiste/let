/**
 * Base storage abstraction for scheduler using Chrome Storage API directly
 * This is independent of packages/storage to avoid modifications to existing code
 */

export class SchedulerStorage {
  private storageArea: chrome.storage.StorageArea;

  constructor(storageType: "local" | "session" = "local") {
    this.storageArea = chrome.storage[storageType];
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const result = await this.storageArea.get([key]);
      return result[key] || null;
    } catch (error) {
      console.error(`[SchedulerStorage] Error getting ${key}:`, error);
      return null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    try {
      await this.storageArea.set({ [key]: value });
    } catch (error) {
      console.error(`[SchedulerStorage] Error setting ${key}:`, error);
      throw error;
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await this.storageArea.remove([key]);
    } catch (error) {
      console.error(`[SchedulerStorage] Error removing ${key}:`, error);
      throw error;
    }
  }

  async clear(): Promise<void> {
    try {
      await this.storageArea.clear();
    } catch (error) {
      console.error("[SchedulerStorage] Error clearing storage:", error);
      throw error;
    }
  }

  async getAll(): Promise<{ [key: string]: any }> {
    try {
      return await this.storageArea.get();
    } catch (error) {
      console.error("[SchedulerStorage] Error getting all items:", error);
      return {};
    }
  }

  onChanged(callback: (changes: { [key: string]: chrome.storage.StorageChange }) => void): void {
    this.storageArea.onChanged.addListener(callback);
  }

  offChanged(callback: (changes: { [key: string]: chrome.storage.StorageChange }) => void): void {
    this.storageArea.onChanged.removeListener(callback);
  }
}
