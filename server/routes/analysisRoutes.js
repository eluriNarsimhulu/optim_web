import { Router } from 'express';
import {
  createAnalysis,
  deleteAnalysis,
  getAnalysisById,
  listAnalyses,
} from '../controllers/analysisController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadFundusImage } from '../middleware/upload.js';

const router = Router();

router.use(requireAuth);

router.get('/', listAnalyses);
router.post('/', uploadFundusImage.single('image'), createAnalysis);
router.get('/:id', getAnalysisById);
router.delete('/:id', deleteAnalysis);

export default router;

