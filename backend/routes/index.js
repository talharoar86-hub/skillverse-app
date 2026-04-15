const express = require('express');
const router = express.Router();

// Route files
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const postRoutes = require('./postRoutes');
const notificationRoutes = require('./notificationRoutes');
const exchangeNewRoutes = require('./exchangeNewRoutes');

// Basic Health Check (Direct)
router.get('/health', (req, res) => {
  res.json({ status: 'ok', source: 'router_index' });
});

// Mounting
router.use('/auth', authRoutes);
router.use('/user', userRoutes);
router.use('/posts', postRoutes);
router.use('/notifications', notificationRoutes);
router.use('/exchange', exchangeNewRoutes);

module.exports = router;
