import catalog from '../../../config/languages.json';
export const languages = catalog;
export type LanguageCode = 'en-IN' | 'hi-IN' | 'bn-IN' | 'gu-IN' | 'kn-IN' | 'ml-IN' | 'mr-IN' | 'od-IN' | 'pa-IN' | 'ta-IN' | 'te-IN';
export function language(code?: string) {
  return languages.find(item => item.code === code) || { code: 'auto', name: 'Auto-detect', native: 'Auto-detect', locale: 'und' };
}
