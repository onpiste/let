// Internal types for the Cot extension's MCP server
export interface BrowserState {
  currentTab?: {
    id: number;
    url: string;
    title: string;
    active: boolean;
  };
  allTabs?: Array<{
    id: number;
    url: string;
    title: string;
    active: boolean;
  }>;
  windowInfo?: {
    width: number;
    height: number;
  };
  timestamp: number;
}

interface RpcRequest {
  id?: string;
  method: string;
  params?: any;
}

interface RpcResponse {
  id?: string;
  result?: any;
  error?: any;
}

type RpcRequestOptions = Record<string, any>;

interface Resource {
  uri: string;
  name: string;
  mimeType: string;
  description: string;
  read(): Promise<{
    contents: Array<{ uri: string; mimeType: string; text: string }>;
  }>;
}

interface Tool<Args = any> {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
  execute: (
    args: Args
  ) => Promise<import("@modelcontextprotocol/sdk/types.js").CallToolResult>;
}
