// src/utils/navigationGuard.ts

/**
 * Navigation guard function for intercepting navigation operations
 * Simplified version that directly executes the navigation callback
 * @param callback Navigation callback function
 */
export function guardNavigation(callback: () => void): void {
  // Execute navigation directly
  callback();
}
