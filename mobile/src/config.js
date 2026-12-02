// Variáveis EXPO_PUBLIC_* vêm do arquivo .env (veja .env.example).
// Sem .env, o app usa a API hospedada no Azure.
export const API_URL_PADRAO = 'https://app-cptm-api-2026.azurewebsites.net/api';
export const API_URL = process.env.EXPO_PUBLIC_API_URL || API_URL_PADRAO;
export const USAR_MOCK = process.env.EXPO_PUBLIC_USAR_MOCK === 'true';
