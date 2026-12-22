import { Router } from 'express';
import { authMiddleware, adminMiddleware } from '../middleware/auth';
import {
  adminOverview,
  adminRemoveGeminiKey,
  adminSaveGeminiKey,
  adminSaveSettings,
  adminSetPlan,
  chat,
  clearConversation,
  endSession,
  startSession,
  status,
  transcribe,
  tts,
} from '../controllers/assistantController';

const router = Router();

router.use(authMiddleware);

router.get('/status', status);
router.post('/session', startSession);
router.post('/session/end', endSession);
router.post('/session/clear', clearConversation);
router.post('/chat', chat);
router.post('/tts', tts);
router.post('/transcribe', transcribe);

router.get('/admin', adminMiddleware, adminOverview);
router.put('/admin/settings', adminMiddleware, adminSaveSettings);
router.put('/admin/members/:id', adminMiddleware, adminSetPlan);
router.put('/admin/gemini-key', adminMiddleware, adminSaveGeminiKey);
router.delete('/admin/gemini-key', adminMiddleware, adminRemoveGeminiKey);

export default router;
