import { useId } from 'react';
import { own } from '../i18n';

// The owner's assistants team in one style «Михраб» (approved 06.12.2026, mockup /mnt/project-files/team-style).
// Shared: the same pointed arch with a gold rim, faces drawn like Юсуф/Марьям (no eyes or nose), a faint 8-point star,
// a gold badge with the role sign. Own: the role colour and the role sign.
// A new assistant = one entry in TEAM below; everything else is drawn by <TeamFace id="…" />.

export type TeamSign = 'list' | 'pulse' | 'quill' | 'chat' | 'shield' | 'coin' | 'book' | 'heart' | 'globe' | 'mail' | 'horn' | 'seo' | 'scales' | 'play' | 'cap';
export type TeamLook = 'brother' | 'brother2' | 'brother3' | 'sister' | 'pair';
export interface TeamMember { name: string; role: string; c1: string; c2: string; sign: TeamSign; look: TeamLook }

export const TEAM: Record<string, TeamMember> = {
  // Хадиджа, the owner's own assistant and the secretary of the team (07.12.2026)
  khadija: { name: 'Хадиджа', role: 'твоя помощница', c1: '#8a3354', c2: '#4a1328', sign: 'list', look: 'sister' },
  hakim: { name: 'Хаким', role: 'техника', c1: '#2f5f86', c2: '#132a40', sign: 'pulse', look: 'brother' },
  katiba: { name: 'Марьям Катиба', role: 'круг и блог', c1: '#1f7a4d', c2: '#0b3f27', sign: 'quill', look: 'sister' },
  feedback: { name: 'Обращения', role: 'Юсуф и Марьям', c1: '#2f8f88', c2: '#14504c', sign: 'chat', look: 'pair' },
  fb: { name: 'Обращения', role: 'Юсуф и Марьям', c1: '#2f8f88', c2: '#14504c', sign: 'chat', look: 'pair' },
  asst: { name: 'Юсуф и Марьям', role: 'отвечают людям', c1: '#2f8f88', c2: '#14504c', sign: 'chat', look: 'pair' },
  amin: { name: 'Амин', role: 'почта', c1: '#b4583a', c2: '#6a2c1b', sign: 'mail', look: 'brother2' },
  mod: { name: 'Модератор', role: 'проверки', c1: '#6d6a8a', c2: '#2f2d45', sign: 'shield', look: 'brother' },
  // Хазин, the treasurer (hired 06.12.2026)
  // Хабар, the news of the Ummah (hired 06.12.2026)
  khabar: { name: 'Хабар', role: 'новости уммы', c1: '#5b6fb0', c2: '#22305e', sign: 'globe', look: 'brother' },
  // Башир, the marketer (hired 06.12.2026)
  bashir: { name: 'Башир', role: 'маркетолог', c1: '#2f9a8f', c2: '#0b4f4a', sign: 'horn', look: 'brother2' },
  // Рашид, SEO и GEO (hired 07.12.2026)
  // Сафир = соцсети since 08.12.2026 (src/safir.ts, components/AdminSafir.tsx, api/_safir.js, supabase/safir.sql).
  safir: { name: 'Сафир', role: 'соцсети', c1: '#c2416e', c2: '#7a1d43', sign: 'play', look: 'brother' },
  // Кутуби, the librarian (hired 09.12.2026): «чернила» plum, an open book
  kutubi: { name: 'Кутуби', role: 'библиотекарь', c1: '#9a5aa6', c2: '#43174f', sign: 'book', look: 'brother2' },
  // Муаллим, the teacher (hired 13.12.2026): deep teal, a scholar's cap
  muallim: { name: 'Муаллим', role: 'учитель: курсы', c1: '#2c8a86', c2: '#0e3d3f', sign: 'cap', look: 'brother3' },
  // Наставник, the personal helper for all services (in the team since 30.12.2026)
  mentor: { name: 'Наставник', role: 'личный помощник людей', c1: '#c99a3f', c2: '#6b4712', sign: 'list', look: 'brother' },
  rashid: { name: 'Рашид', role: 'SEO и GEO', c1: '#8a5fb8', c2: '#3d2260', sign: 'seo', look: 'brother' },
  // Мухтасиб, the moderator (hired 07.12.2026)
  muhtasib: { name: 'Мухтасиб', role: 'модератор', c1: '#8a5a24', c2: '#4a2c0c', sign: 'scales', look: 'brother3' },
  khazin: { name: 'Хазин', role: 'казна и оплаты', c1: '#a8792a', c2: '#5e4010', sign: 'coin', look: 'brother3' },
};

const SIGN: Record<TeamSign, JSX.Element> = {
  cap: <path d="M2 9 L12 4.5 L22 9 L12 13.5 Z M6.5 11 V15.5 C8.5 17.5 15.5 17.5 17.5 15.5 V11 M21 9.5 V15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />,
  list: <><rect x="5" y="4" width="14" height="17" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M9 4 V2.5 H15 V4 M8.5 10 L10 11.5 L12.5 9 M14 10.5 H16 M8.5 15.5 L10 17 L12.5 14.5 M14 16 H16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></>,
  pulse: <polyline points="2,12 7,12 9,6 12,18 15,9 17,12 22,12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />,
  quill: <path d="M20 3 C12 4 7 9 6 17 L4 21 M6 17 C12 16 17 12 20 3 M9 14 L13 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  chat: <><path d="M4 5 H20 V15 H11 L6 19 V15 H4 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M8 10 H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>,
  shield: <><path d="M12 3 L19 6 V11 C19 16 16 19 12 21 C8 19 5 16 5 11 V6 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M9 12 L11 14 L15 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></>,
  coin: <><ellipse cx="12" cy="7" rx="7" ry="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M5 7 V12 C5 14 19 14 19 12 V7 M5 12 V17 C5 19 19 19 19 17 V12" fill="none" stroke="currentColor" strokeWidth="2" /></>,
  book: <path d="M4 5 C8 4 10 5 12 7 C14 5 16 4 20 5 V18 C16 17 14 18 12 19 C10 18 8 17 4 18 Z M12 7 V19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  heart: <path d="M12 20 C5 15 3 11 4.5 8 C6 5 10 5 12 8 C14 5 18 5 19.5 8 C21 11 19 15 12 20Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  mail: <><rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M4 7 L12 13 L20 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></>,
  horn: <><path d="M4 10 V14 H7 L15 18 V6 L7 10 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M18 9 C19.5 10.5 19.5 13.5 18 15 M8 14 L9 19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>,
  play: <><rect x="3.5" y="5" width="17" height="14" rx="3.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M10 9 L15.5 12 L10 15 Z" fill="currentColor" /></>,
  seo: <><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M15.3 15.3 L21 21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><polyline points="7,13 9.5,10.5 11,12 14,8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></>,
  scales: <><path d="M12 3 V20 M7 20 H17 M5 7 H19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M5 7 L2.5 13 H7.5 Z M19 7 L16.5 13 H21.5 Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></>,
  globe: <><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M4 12 H20 M12 4 C8 8 8 16 12 20 C16 16 16 8 12 4" fill="none" stroke="currentColor" strokeWidth="1.7" /></>,
};

const ARCH = 'M6 100 V46 C6 24 30 10 50 2 C70 10 94 24 94 46 V100 Z';
const STAR = '86.96,61.31 71.65,67.65 65.31,82.96 50,76.62 34.69,82.96 28.35,67.65 13.04,61.31 19.38,46 13.04,30.69 28.35,24.35 34.69,9.04 50,15.38 65.31,9.04 71.65,24.35 86.96,30.69 80.62,46';

const shade = (hex: string, f = 0.85) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(v * f).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
};

function Brother({ skin, beard, shirt, kufi = true }: { skin: string; beard: string; shirt: string; kufi?: boolean }) {
  return (
    <>
      <path d="M16 100 C18 80 33 71 50 71 C67 71 82 80 84 100Z" fill={shirt} />
      <path d="M42 72 L50 80 L58 72" stroke="#f4f1e8" strokeWidth="2" fill="none" />
      <rect x="43" y="58" width="14" height="14" fill={skin} />
      <ellipse cx="50" cy="44" rx="17" ry="21" fill={skin} />
      <ellipse cx="33.5" cy="45" rx="2.6" ry="4.5" fill={skin} /><ellipse cx="66.5" cy="45" rx="2.6" ry="4.5" fill={skin} />
      <path d="M33 44 C33 62 40 74 50 76 C60 74 67 62 67 44 C64 54 58 58 50 58 C42 58 36 54 33 44Z" fill={beard} />
      <path d="M44 56 Q50 53 56 56" stroke={beard} strokeWidth="3" fill="none" strokeLinecap="round" />
      {kufi
        ? <><path d="M33 33 C33 19 67 19 67 33 Z" fill="#f4f1e8" /><path d="M34 30.5 H66" stroke="#d9b25f" strokeWidth="1.4" strokeDasharray="2 2" /></>
        : <path d="M33 38 C32 20 68 20 67 38 C64 30 58 28 50 28 C42 28 36 30 33 38Z" fill={beard} />}
    </>
  );
}
function Sister({ skin, hijab }: { skin: string; hijab: string }) {
  return (
    <>
      <path d="M14 100 C16 76 30 66 50 66 C70 66 84 76 86 100Z" fill={hijab} />
      <path d="M28 50 C26 24 38 14 50 14 C62 14 74 24 72 50 C72 64 64 74 50 76 C36 74 28 64 28 50Z" fill={hijab} />
      <ellipse cx="50" cy="46" rx="14" ry="18" fill={skin} />
      <path d="M36 34 C40 27 60 27 64 34" stroke="#f1d896" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </>
  );
}
function Figure({ look, c2 }: { look: TeamLook; c2: string }) {
  switch (look) {
    case 'brother': return <Brother skin="#e6c3a3" beard="#2a1d14" shirt={shade(c2)} />;
    case 'brother2': return <Brother skin="#c99572" beard="#1c140e" shirt={shade(c2)} />;
    case 'brother3': return <Brother skin="#f1d3b8" beard="#4a3322" shirt={shade(c2)} kufi={false} />;
    case 'sister': return <Sister skin="#a8754c" hijab={shade(c2, 0.75)} />;
    case 'pair': return (
      <>
        <g transform="translate(-16 10) scale(.82)"><Brother skin="#f1d3b8" beard="#3b2a1e" shirt="#f4f1e8" /></g>
        <g transform="translate(32 12) scale(.8)"><Sister skin="#a8754c" hijab="#1f5a45" /></g>
      </>
    );
  }
}

/** One assistant in the «Михраб» arch. status: ok (green) / wait (amber) / sleep (grey) dot, shown from 32px. */
export function TeamFace({ id, size = 40, status, className = '' }: { id: string; size?: number; status?: 'ok' | 'wait' | 'sleep'; className?: string }) {
  const m = TEAM[id] ?? TEAM.hakim;
  const uid = id + useId().replace(/[^a-zA-Z0-9]/g, '');
  const badge = size >= 30; // the role sign is unreadable below ~30px; the colour still tells who it is
  return (
    <svg className={`team-face ${className}`} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`${own(m.name)} · ${own(m.role)}`}>
      <defs>
        <radialGradient id={`tg${uid}`} cx="35%" cy="30%" r="80%"><stop offset="0" stopColor={m.c1} /><stop offset="1" stopColor={m.c2} /></radialGradient>
        <clipPath id={`tc${uid}`}><path d={ARCH} /></clipPath>
      </defs>
      <g clipPath={`url(#tc${uid})`}>
        <rect width="100" height="100" fill={`url(#tg${uid})`} />
        <polygon points={STAR} fill="none" stroke="#d9b25f" strokeWidth="1" opacity=".35" />
        <Figure look={m.look} c2={m.c2} />
      </g>
      <path d={ARCH} fill="none" stroke="#d9b25f" strokeWidth={size < 30 ? 4 : 2.4} />
      {badge && (
        <>
          <circle cx="74" cy="82" r="15" fill="#d9b25f" stroke="var(--surface, #fffbf4)" strokeWidth="3" />
          <g transform="translate(65 73) scale(.75)" color={m.c2}>{SIGN[m.sign]}</g>
        </>
      )}
      {status && size >= 32 && (
        <circle cx="86" cy="30" r="8" fill={status === 'ok' ? '#2fa36b' : status === 'wait' ? '#e0a030' : '#b8ad9c'} stroke="var(--surface, #fffbf4)" strokeWidth="3" />
      )}
    </svg>
  );
}
