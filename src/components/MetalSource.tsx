import { metalSources } from '../metalSrc';
/** The source of the metal prices and of the rate of this currency, with links. */
export const MetalSource = ({ en, cur }: { en: boolean; cur: string }) => <>{metalSources(en, cur).map((s, k) => (
  <span key={s.url}>{k > 0 && '. '}{s.what}: <a href={s.url} style={{ color: 'var(--green-2)' }} target="_blank" rel="noopener noreferrer">{s.name}</a></span>
))}</>;
