import { Router } from 'express';
import { authMiddleware } from '../middleware/auth';
import { list, markSeen } from '../controllers/notificationController';

const router = Router();
router.use(authMiddleware);
router.get('/', list);
router.post('/seen', markSeen);

export default router;
