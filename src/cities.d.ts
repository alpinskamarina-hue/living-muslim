export interface City { slug: string; ru: string; inRu: string; en: string; lat: number; lng: number; tz: string; method: string; madhab: 'shafi' | 'hanafi'; group: string; cc: string; extra?: boolean }
export interface Country { cc: string; slug: string; ru: string; en: string; group: string; cities: City[] }
export const CITIES: City[];
export const CITY: Record<string, City>;
export const CITY_GROUPS: [string, string, string][];
export const COUNTRIES: Country[];
export const COUNTRY: Record<string, Country>;
export const COUNTRY_BY_CC: Record<string, Country>;
export function nearOf(c: City, n?: number): City[];
