export interface TYPE_PROVIDER {
  id?: string;
  streaming?: boolean;
  responseContentPath?: string;
  isCustom?: boolean;
  curl: string;
}

export interface AIProvider {
  key: string;
  name: string;
  models: ProviderModel[];
}

export interface ProviderModel {
  name: string;
  input_price: number;
  output_price: number;
}

export interface ProviderConfig {
  id: string;
  provider_key: string;
  display_name: string;
  provider_type: "builtin" | "custom";
  model?: string;
  base_url?: string;
  response_content_path: string;
  supports_streaming: boolean;
  supports_images: boolean;
  is_active: boolean;
  variables: Record<string, string>;
  has_api_key: boolean;
  created_at: string;
  updated_at: string;
}

export interface SelectedProvider {
  provider_key: string;
  model: string;
  api_key?: string;
  base_url?: string;
  curl_template?: string;
  response_content_path?: string;
  variables?: Record<string, string>;
}
