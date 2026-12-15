import { Router } from 'express';
import {
  createPatient,
  deletePatient,
  getPatientById,
  listPatients,
  updatePatient,
} from '../controllers/patientController.js';
import { getPatientAnalyses } from '../controllers/analysisController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listPatients);
router.post('/', createPatient);
router.get('/:id', getPatientById);
router.put('/:id', updatePatient);
router.delete('/:id', deletePatient);
router.get('/:id/analyses', getPatientAnalyses);

export default router;

