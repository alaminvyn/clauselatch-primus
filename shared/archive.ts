import northernOriginal from '../evidence/011331-2026.primus.json' with { type: 'json' };
import northernAmended from '../evidence/017981-2026.primus.json' with { type: 'json' };
import essexOriginal from '../evidence/071377-2025.primus.json' with { type: 'json' };
import essexTerminated from '../evidence/014615-2026.primus.json' with { type: 'json' };
import manchesterOriginal from '../evidence/009845-2026.primus.json' with { type: 'json' };
import manchesterAmended from '../evidence/014535-2026.primus.json' with { type: 'json' };
import { verifyProof } from './verification.ts';

export const archive = Object.fromEntries(Object.entries({
  '011331-2026': northernOriginal, '017981-2026': northernAmended,
  '071377-2025': essexOriginal, '014615-2026': essexTerminated,
  '009845-2026': manchesterOriginal, '014535-2026': manchesterAmended,
}).map(([id, raw]) => [id, verifyProof(raw, id)]));
