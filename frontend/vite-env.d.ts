interface ImportMetaEnv { readonly DEV: boolean; readonly VITEST?: boolean; readonly VITE_GAS_URL?: string; readonly VITE_API_SECRET?: string; readonly VITE_MOCK?: string }
interface ImportMeta { readonly env: ImportMetaEnv }
