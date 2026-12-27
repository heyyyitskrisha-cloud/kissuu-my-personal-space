import { z } from 'zod';
import { generateDiaryDraft } from '../_lib/ai.ts';
import {
  parseJsonBody,
  requireVerifiedFirebaseUser,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../_lib/auth.ts';

const schema = z.object({
  text: z.string().trim().min(1).max(8000),
  userName: z.string().max(80).optional(),
  language: z.string().max(20).optional(),
  persona: z.string().max(30).optional(),
});

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const user = await requireVerifiedFirebaseUser(req, res);
  if (!user) return;

  const parsed = schema.safeParse(parseJsonBody(req.body));
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide thoughts to turn into a diary entry.' });
    return;
  }

  try {
    const draft = await generateDiaryDraft({
      persona: {
        userName: parsed.data.userName || 'Friend',
        language: parsed.data.language || 'mixed',
        persona: parsed.data.persona || 'bestie',
      },
      rawText: parsed.data.text,
    });
    res.status(200).json({ draft });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'AI formatting failed.' });
  }
}
