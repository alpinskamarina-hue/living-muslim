// What Хаким noticed, as one plain line for «Нужно от тебя» (28.12.2026, макет clear-cards). His full report with the
// technical words stays in the card under «Подробнее». own = only Ильгиз can do it himself.
import type { Inc } from './components/AdminHakim';

interface Words { q: string; p: string; no: string; own?: boolean }
const WHAT: Record<string, string> = {
  site: 'сайт', app: 'приложение', db: 'база, где хранятся круги и чаты', auth: 'вход в приложение', ai: 'Марьям и Юсуф', api: 'помощники и распознавание фото и голоса', mail: 'письма людям',
  push: 'уведомления людям', tg: 'сообщения в Telegram', maps: 'карты', captcha: 'защита от роботов', posthog: 'счётчик действий в приложении', ga: 'счётчик Google', yt: 'видео в курсах', sitemap: 'список страниц для Google',
  deploy: 'обновление сайта', domain: 'адрес сайта', dns: 'настройки почты', sql: 'часть новых функций', errors: 'экран у некоторых людей',
};
export function incPlain(i: Pick<Inc, 'k' | 'level' | 'info'>): Words | null {
  if (i.k === 'owner_push') return { q: 'Включи уведомления Штаба на телефоне', p: 'Сейчас они не приходят ни на один твой телефон. Открой Штаб на телефоне и нажми «Включить пуши здесь».', no: 'срочное на телефон не придёт', own: true };
  if (i.k === 'ai_money') return { q: 'Пополни счёт Claude', p: 'Деньги на нём кончаются. Без них замолчат Марьям, Юсуф и вся команда.', no: 'помощники перестанут отвечать', own: true };
  if (i.k === 'mail_codes') return { q: String(i.info?.head || 'Письма с кодом не доходят'), p: `${String(i.info?.say || '')} Чинить тебе не нужно: внутри готов отчёт, перешли его Claude.`.trim(), no: 'Хаким проверяет дальше и напишет, когда починится' };
  const slow = i.k.startsWith('slow:');
  const w = WHAT[slow ? i.k.slice(5) : i.k];
  if (!w) return null;
  const who = String(i.info?.who || '');
  const p = `${who ? `Кого касается: ${who}. ` : ''}Чинить тебе не нужно: внутри готов отчёт, перешли его Claude.`;
  if (slow) return { q: `Медленно работает: ${w}`, p, no: 'Хаким проверяет дальше' };
  if (i.k === 'errors') return { q: 'У некоторых людей ломается экран', p: 'Чинить тебе не нужно: внутри готов отчёт, перешли его Claude.', no: 'Хаким проверяет дальше' };
  return { q: `${i.level === 'red' ? 'Не работает' : 'Есть замечание'}: ${w}`, p, no: 'Хаким проверяет дальше и напишет, когда починится' };
}
