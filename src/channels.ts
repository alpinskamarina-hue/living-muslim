// «Хозяева каналов» (14.12.2026): the channels of Living Muslim and the assistant who owns each one.
// The same list (with the letter patterns) is in api/_channels.js — keep both in step.
import { AGENTS, type AgentId } from './hq';

export type Channel = { id: string; name: string; owner: AgentId; help: AgentId[] };
export const CHANNELS: Channel[] = [
  { id: 'youtube', name: 'YouTube', owner: 'safir', help: ['rashid'] },
  { id: 'instagram', name: 'Instagram', owner: 'safir', help: [] },
  { id: 'meta', name: 'Facebook · Meta', owner: 'safir', help: [] },
  { id: 'telegram', name: 'Telegram', owner: 'safir', help: ['hakim'] },
  { id: 'tiktok', name: 'TikTok', owner: 'safir', help: [] },
  { id: 'gsc', name: 'Google Search Console', owner: 'rashid', help: ['hakim'] },
  { id: 'bing', name: 'Bing Webmaster', owner: 'rashid', help: [] },
  { id: 'yandex', name: 'Яндекс Вебмастер', owner: 'rashid', help: [] },
  { id: 'launch', name: 'Product Hunt · запуски', owner: 'bashir', help: ['safir', 'rashid'] },
  { id: 'communities', name: 'Reddit · X', owner: 'bashir', help: [] },
  { id: 'money', name: 'Оплаты', owner: 'khazin', help: ['hakim'] },
  { id: 'play', name: 'Google Play', owner: 'hakim', help: ['khadija'] },
  { id: 'site', name: 'Сайт и сервисы', owner: 'hakim', help: [] },
];
export const channelByName = (name?: string | null): Channel | null => CHANNELS.find((c) => c.name === name) || null;
export const ownerName = (c: Channel | null) => (c ? AGENTS.find((a) => a.id === c.owner)?.name || c.owner : '');
