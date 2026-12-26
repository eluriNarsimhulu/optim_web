import { Router } from 'express';
import {
  createAnalysis,
  deleteAnalysis,
  getAnalysisById,
  getUploadSignature,
  listAnalyses,
  streamAnalysisImage,
} from '../controllers/analysisController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadFundusImage } from '../middleware/upload.js';

const router = Router();

// Image proxy verifies its own short-lived scoped token or session cookie + doctor ownership.
router.get('/:id/images/:kind', streamAnalysisImage);

router.use(requireAuth);

router.post('/upload-signature', getUploadSignature);
router.get('/', listAnalyses);
router.post('/', uploadFundusImage.single('image'), createAnalysis);
router.get('/:id', getAnalysisById);
router.delete('/:id', deleteAnalysis);

export default router;
