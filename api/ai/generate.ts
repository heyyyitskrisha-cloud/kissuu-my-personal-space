import { z } from 'zod';
import { generateReply } from '../_lib/ai.ts';
import {
  parseJsonBody,
  requireVerifiedFirebaseUser,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../_lib/auth.ts';

const schema = z.object({
  message: z.string().trim().min(1).max(6000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000),
      })
    )
    .max(40)
    .optional(),
  extraContext: z.string().max(12000).optional(),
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
    res.status(400).json({ error: 'Please type a message for KISSUU AI.' });
    return;
  }

  try {
    const reply = await generateReply({
      persona: {
        userName: parsed.data.userName || 'Friend',
        language: parsed.data.language || 'mixed',
        persona: parsed.data.persona || 'bestie',
      },
      history: parsed.data.history || [],
      userMessage: parsed.data.message,
      extraContext: parsed.data.extraContext,
    });
    res.status(200).json(reply);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to reach KISSUU AI right now.' });
  }
}
