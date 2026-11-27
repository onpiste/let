export interface NotionSyncResult {
  success: boolean;
  pageId?: string;
  databaseId?: string;
  error?: string;
  warnings?: string[]; // Warnings about data truncation or limitations
}

export interface ScraperTableData {
  fields: string[];
  data: Array<Record<string, unknown>>;
}

export interface NotionSettings {
  integrationToken: string;
  parentPageId?: string;
  databaseId?: string;
  lastValidated?: number;
}

export interface DatabaseEnsureResult {
  success: boolean;
  databaseId?: string;
  error?: string;
  created?: boolean;
  migrated?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  warnings?: string[];
}

export interface BatchSyncResult {
  success: number;
  failed: number;
  errors: string[];
}

export interface NotionBlock {
  object: "block";
  type: string;
  [key: string]: any;
}

export interface NotionParent {
  type: "page_id" | "database_id" | "workspace";
  page_id?: string;
  database_id?: string;
  workspace?: boolean;
}
