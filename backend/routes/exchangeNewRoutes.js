const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const {
  createExchangeRequest,
  getExchangeRequests,
  acceptExchangeRequest,
  rejectExchangeRequest,
  scheduleExchange,
  completeExchange,
  cancelExchange,
  raiseDispute,
  submitReview,
  getExchangeMatches,
  getWalletBalance,
  getTransactionHistory
} = require('../controllers/exchangeController');

// Wallet routes
router.get('/wallet', auth, getWalletBalance);
router.get('/wallet/transactions', auth, getTransactionHistory);

// Exchange request routes
router.post('/request', auth, createExchangeRequest);
router.get('/requests', auth, getExchangeRequests);
router.get('/matches', auth, getExchangeMatches);

router.post('/request/:id/accept', auth, acceptExchangeRequest);
router.post('/request/:id/reject', auth, rejectExchangeRequest);
router.post('/request/:id/schedule', auth, scheduleExchange);
router.post('/request/:id/complete', auth, completeExchange);
router.post('/request/:id/cancel', auth, cancelExchange);

// Review routes
router.post('/request/:id/review', auth, submitReview);

// Dispute routes
router.post('/request/:id/dispute', auth, raiseDispute);

module.exports = router;
