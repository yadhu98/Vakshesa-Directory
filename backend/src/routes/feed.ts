import { Router } from 'express';
import { authMiddleware, adminMiddleware } from '../middleware/auth';
import { list, create, remove, toggleLike, listPending, review } from '../controllers/feedController';

const router = Router();

router.use(authMiddleware);
router.get('/', list);
router.get('/pending', adminMiddleware, listPending);
// Photos arrive as data URLs inside the JSON body (global limit: 10 MB).
router.post('/', create);
router.post('/:id/like', toggleLike);
router.patch('/:id/review', adminMiddleware, review);
router.delete('/:id', remove);

export default router;
