// «Принять» a task of Рашид for Хабар or Башир (07.12.2026, mockup /mnt/project-files/rashid/tasks approved):
// Хабар gets it as a rule in «Навыки», Башир as a rule in «Голос». Both then follow it in every round.
import { khabarRemember } from './khabar';
import { bashirCfgSet, bashirLoad } from './bashir';
import { mhCfgSet, mhLoad } from './muhtasib';
import type { RsTo } from './rashid';

export async function rashidAccept(to: RsTo, t: string) {
  if (to === 'khabar') { await khabarRemember(t, 'от Рашида'); return; }
  if (to === 'muhtasib') {
    const s = await mhLoad(1);
    const rules = s?.cfg?.rules ?? [];
    const text = t.trim().slice(0, 600);
    if (text && !rules.some((r) => r.t === text)) await mhCfgSet({ rules: [...rules, { id: `r${Date.now().toString(36)}`, t: text, on: true, at: new Date().toISOString(), from: 'задача' }].slice(-30) });
    return;
  }
  if (to === 'bashir') {
    const s = await bashirLoad(1);
    const voice = s?.cfg?.voice ?? [];
    const text = t.trim().slice(0, 600);
    if (text && !voice.includes(text)) await bashirCfgSet({ voice: [...voice, text].slice(-20) });
  }
}
