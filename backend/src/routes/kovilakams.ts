import { Router } from 'express';
import { authMiddleware, adminMiddleware } from '../middleware/auth';
import { listPublic, getImage, listAll, create, update, remove, reorder } from '../controllers/kovilakamController';

const router = Router();

// Public: the landing page is shown before sign-in.
router.get('/', listPublic);

// Admin management (must be registered before '/:id/image').
router.get('/admin', authMiddleware, adminMiddleware, listAll);
router.post('/', authMiddleware, adminMiddleware, create);
router.patch('/reorder', authMiddleware, adminMiddleware, reorder);
router.put('/:id', authMiddleware, adminMiddleware, update);
router.delete('/:id', authMiddleware, adminMiddleware, remove);

router.get('/:id/image', getImage);

export default router;
