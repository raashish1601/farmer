const express = require('express');
const router = express.Router();
const {
  createPool,
  getNearbyPools,
  joinPool,
  leavePool,
  getMyPools,
  updatePoolStatus,
  getOptimizedRoute,
  getSuggestedPools,
  matchFarmerToPool
} = require('../controllers/poolingController');
const { protect } = require('../middlewares/authMiddleware');
const { authorize } = require('../middlewares/roleMiddleware');
const {
  validatePool,
  validateObjectId,
  validatePincodeQuery,
  handleValidationErrors
} = require('../utils/validators');

// All pooling routes require authentication and farmer role
router.use(protect, authorize('farmer'));

router.post('/create', validatePool, handleValidationErrors, createPool);
router.get('/nearby', validatePincodeQuery, handleValidationErrors, getNearbyPools);
router.get('/my-pools', getMyPools);
router.get('/route/:id', validateObjectId, handleValidationErrors, getOptimizedRoute);
router.get('/suggestions', getSuggestedPools);
router.post('/match', matchFarmerToPool);
router.post('/join/:id', validateObjectId, handleValidationErrors, joinPool);
router.delete('/leave/:id', validateObjectId, handleValidationErrors, leavePool);
router.put('/status/:id', validateObjectId, handleValidationErrors, updatePoolStatus);

module.exports = router;
