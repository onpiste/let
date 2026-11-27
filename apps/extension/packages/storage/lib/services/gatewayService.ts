/**
 * GatewayService - Centralized Gateway management
 * Handles all Gateway-related operations including authentication, configuration, and URL management
 */

import { AuthGuard } from "../auth/authGuard";
import { API_URL } from "../constants";
import { llmProviderStore, type ProviderConfig, ProviderTypeEnum } from "../settings/llmProviders";
import type { UseCaseEnum } from "../settings/types";

export class GatewayService {
  private static instance: GatewayService;

  private constructor() {}

  static getInstance(): GatewayService {
    if (!GatewayService.instance) {
      GatewayService.instance = new GatewayService();
    }
    return GatewayService.instance;
  }

  /**
   * Check if a URL is a Gateway URL
   */
  isGatewayUrl(url: string | undefined): boolean {
    if (!url) {
      return false;
    }
    // Match both /api/gateway and /api/gateway/ patterns
    return url.includes("/api/gateway");
  }

  /**
   * Get authentication headers for Gateway requests
   * @returns Headers object with authentication token
   */
  async getAuthHeaders(): Promise<Record<string, string>> {
    const token = await AuthGuard.requireAuth();

    return {
      "X-Onpiste-Auth-Token": `Bearer ${token}`,
    };
  }

  /**
   * Get authentication headers for Gateway requests (returns empty if not authenticated)
   * This is useful for optional authentication scenarios
   */
  async getAuthHeadersIfAvailable(): Promise<Record<string, string>> {
    const token = await AuthGuard.getTokenIfAvailable();

    if (!token) {
      return {};
    }

    return {
      "X-Onpiste-Auth-Token": `Bearer ${token}`,
    };
  }

  /**
   * Prepare provider configuration for Gateway usage
   * Modifies the provider config to use Gateway URL if needed
   */
  async prepareProviderForGateway(providerConfig: ProviderConfig): Promise<ProviderConfig> {
    // Use gateway for OpenRouter provider
    if (providerConfig.type === ProviderTypeEnum.OpenRouter) {
      return {
        ...providerConfig,
        baseUrl: `${API_URL}/api/gateway`,
      };
    }

    return providerConfig;
  }

  /**
   * Configure headers for Gateway LLM requests
   * Handles authentication and provider API key passing
   * @param useCase - The use case for this API call
   */
  async configureGatewayHeaders(
    providerConfig: ProviderConfig,
    useCase: UseCaseEnum,
    existingHeaders: Record<string, string> = {},
  ): Promise<Record<string, string>> {
    const isGateway = this.isGatewayUrl(providerConfig.baseUrl);

    if (!isGateway) {
      return existingHeaders;
    }

    // Get user authentication token
    const authHeaders = await this.getAuthHeaders();

    // Merge headers
    const headers: Record<string, string> = {
      ...existingHeaders,
      ...authHeaders,
    };

    // Pass use case via custom header (gateway will use it for model selection)
    headers["X-Use-Case"] = useCase;

    // Pass provider API key via custom header (gateway will extract and use it)
    if (providerConfig.apiKey) {
      headers["X-Provider-API-Key"] = providerConfig.apiKey;
    }

    return headers;
  }

  /**
   * Ensure Gateway provider is initialized
   * This method calls getAllProviders which internally ensures the Gateway provider exists
   */
  async ensureGatewayProvider(): Promise<void> {
    // Check if user is authenticated
    const isAuthenticated = await AuthGuard.isAuthenticated();
    if (!isAuthenticated) {
      throw new Error("Authentication required to use Gateway");
    }

    // Call getAllProviders which internally calls ensureGatewayProvider
    await llmProviderStore.getAllProviders();
  }

  /**
   * Get the API key placeholder for Gateway requests
   * Gateway doesn't use traditional API key authentication
   */
  getGatewayApiKeyPlaceholder(): string {
    return "onpiste-user-token";
  }
}

// Export singleton instance
export const gatewayService = GatewayService.getInstance();
