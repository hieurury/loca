/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_API_ADMIN_PREFIX: string
  readonly VITE_GOONG_API_KEY: string
  readonly VITE_GOONG_MAPTILES_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
