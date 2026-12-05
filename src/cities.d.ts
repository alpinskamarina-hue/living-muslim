export interface City { slug: string; ru: string; inRu: string; en: string; lat: number; lng: number; tz: string; method: string; madhab: 'shafi' | 'hanafi'; group: string }
export const CITIES: City[];
export const CITY: Record<string, City>;
export const CITY_GROUPS: [string, string, string][];
