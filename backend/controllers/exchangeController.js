const ExchangeRequest = require('../models/ExchangeRequest');
const SkillWallet = require('../models/SkillWallet');
const Dispute = require('../models/Dispute');
const SkillMatch = require('../models/SkillMatch');
const User = require('../models/User');
const mongoose = require('mongoose');

// @desc    Get user's wallet balance
// @route   GET /api/exchange/wallet
// @access  Private
exports.getWalletBalance = async (req, res) => {
  try {
    let wallet = await SkillWallet.findOne({ userId: req.user._id });
    
    if (!wallet) {
      // Create new wallet for user
      wallet = await SkillWallet.create({
        userId: req.user._id,
        balance: 10, // Welcome bonus
        lockedBalance: 0
      });
    }
    
    res.json({
      success: true,
      data: {
        balance: wallet.balance,
        lockedBalance: wallet.lockedBalance,
        lifetimeEarned: wallet.lifetimeEarned,
        lifetimeSpent: wallet.lifetimeSpent,
        lastActivity: wallet.lastActivity
      }
    });
  } catch (error) {
    console.error('Get wallet error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  }
};

// @desc    Get transaction history
// @route   GET /api/exchange/wallet/transactions
// @access  Private
exports.getTransactionHistory = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;
    
    const wallet = await SkillWallet.findOne({ userId: req.user._id });
    
    if (!wallet) {
      return res.json({
        success: true,
        data: { transactions: [], total: 0, page, limit }
      });
    }
    
    // Get all transactions with pagination
    const transactions = wallet.transactionHistory
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(skip, skip + limit);
    
    res.json({
      success: true,
      data: {
        transactions,
        total: wallet.transactionHistory.length,
        page,
        limit
      }
    });
  } catch (error) {
    console.error('Get transactions error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  }
};

// @desc    Create new exchange request
// @route   POST /api/exchange/request
// @access  Private
exports.createExchangeRequest = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const {
      providerId,
      offeringSkill,
      requestingSkill,
      coinValue,
      proposedTime,
      durationMinutes,
      mode = 'VIDEO',
      timezone = 'UTC'
    } = req.body;
    
    // Validate required fields
    if (!providerId || !offeringSkill || !requestingSkill || !coinValue || !proposedTime) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }
    
    // Check if users are different
    if (providerId === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot create exchange with yourself'
      });
    }
    
    // Verify provider exists
    const provider = await User.findById(providerId).session(session);
    if (!provider) {
      return res.status(404).json({
        success: false,
        message: 'Provider not found'
      });
    }
    
    // Check requester has sufficient balance
    const requesterWallet = await SkillWallet.findOne({ userId: req.user._id }).session(session);
    if (!requesterWallet || requesterWallet.balance < coinValue) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient balance for this exchange'
      });
    }
    
    // Create exchange request
    const exchangeRequest = await ExchangeRequest.create([{
      requesterId: req.user._id,
      providerId,
      offeringSkill: {
        skillId: offeringSkill.skillId,
        title: offeringSkill.title,
        estimatedHours: offeringSkill.estimatedHours || 1,
        description: offeringSkill.description
      },
      requestingSkill: {
        skillId: requestingSkill.skillId,
        title: requestingSkill.title,
        estimatedHours: requestingSkill.estimatedHours || 1,
        description: requestingSkill.description
      },
      coinValue,
      proposedTime: new Date(proposedTime),
      durationMinutes,
      mode,
      timezone,
      status: 'PENDING',
      escrowStatus: 'NONE'
    }], { session });
    
    await session.commitTransaction();
    
    // Populate user details
    await exchangeRequest[0].populate('requesterId', 'name avatar rating');
    await exchangeRequest[0].populate('providerId', 'name avatar rating');
    
    res.status(201).json({
      success: true,
      data: exchangeRequest[0]
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Create exchange error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  } finally {
    session.endSession();
  }
};

// @desc    Get user's exchange requests
// @route   GET /api/exchange/requests
// @access  Private
exports.getExchangeRequests = async (req, res) => {
  try {
    const { status, type = 'all', page = 1, limit = 20 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    let query = {
      $or: [
        { requesterId: req.user._id },
        { providerId: req.user._id }
      ]
    };
    
    if (status) {
      query.status = status;
    }
    
    const requests = await ExchangeRequest.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('requesterId', 'name avatar rating')
      .populate('providerId', 'name avatar rating');
    
    const total = await ExchangeRequest.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        requests,
        total,
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });
  } catch (error) {
    console.error('Get exchanges error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  }
};

// @desc    Get potential exchange matches
// @route   GET /api/exchange/matches
// @access  Private
exports.getExchangeMatches = async (req, res) => {
  try {
    const { skillId, limit = 10 } = req.query;
    
    if (!skillId) {
      return res.status(400).json({
        success: false,
        message: 'Skill ID is required'
      });
    }
    
    const matches = await ExchangeRequest.findPotentialMatches(
      req.user._id,
      skillId,
      parseInt(limit)
    );
    
    res.json({
      success: true,
      data: matches
    });
  } catch (error) {
    console.error('Get matches error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  }
};

// @desc    Accept exchange request and lock escrow
// @route   POST /api/exchange/request/:id/accept
// @access  Private
exports.acceptExchangeRequest = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { id } = req.params;
    
    const exchange = await ExchangeRequest.findById(id).session(session);
    
    if (!exchange) {
      await session.abortTransaction();
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found'
      });
    }
    
    // Verify user is the provider
    if (exchange.providerId.toString() !== req.user._id.toString()) {
      await session.abortTransaction();
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }
    
    // Check status
    if (exchange.status !== 'PENDING') {
      await session.abortTransaction();
      return res.status(400).json({
        success: false,
        message: `Cannot accept exchange in ${exchange.status} status`
      });
    }
    
    // Check provider has sufficient balance
    const providerWallet = await SkillWallet.findOne({ userId: req.user._id }).session(session);
    if (!providerWallet || providerWallet.balance < exchange.coinValue) {
      await session.abortTransaction();
      return res.status(400).json({
        success: false,
        message: 'Insufficient balance to accept this exchange'
      });
    }
    
    // Lock coins from both parties
    const requesterWallet = await SkillWallet.findOne({ userId: exchange.requesterId }).session(session);
    
    await requesterWallet.addTransaction(
      'LOCK',
      exchange.coinValue,
      `Locked for exchange #${exchange._id}`,
      exchange._id,
      { providerId: req.user._id }
    );
    
    await providerWallet.addTransaction(
      'LOCK',
      exchange.coinValue,
      `Locked for exchange #${exchange._id}`,
      exchange._id,
      { requesterId: exchange.requesterId }
    );
    
    // Update exchange
    exchange.status = 'ACCEPTED';
    exchange.escrowStatus = 'LOCKED';
    exchange.lockedAmount = exchange.coinValue;
    exchange.addHistory('ACCEPTED', req.user._id, { acceptedAt: new Date() });
    
    await exchange.save({ session });
    
    await session.commitTransaction();
    
    res.json({
      success: true,
      message: 'Exchange accepted and escrow locked',
      data: exchange
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Accept exchange error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  } finally {
    session.endSession();
  }
};

// @desc    Reject exchange request
// @route   POST /api/exchange/request/:id/reject
// @access  Private
exports.rejectExchangeRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    
    const exchange = await ExchangeRequest.findById(id);
    
    if (!exchange) {
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found'
      });
    }
    
    // Verify user is the provider
    if (exchange.providerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }
    
    if (exchange.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `Cannot reject exchange in ${exchange.status} status`
      });
    }
    
    exchange.status = 'CANCELLED';
    exchange.addHistory('REJECTED', req.user._id, { reason });
    
    await exchange.save();
    
    res.json({
      success: true,
      message: 'Exchange request rejected',
      data: exchange
    });
  } catch (error) {
    console.error('Reject exchange error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  }
};

// @desc    Schedule exchange session
// @route   POST /api/exchange/request/:id/schedule
// @access  Private
exports.scheduleExchange = async (req, res) => {
  try {
    const { id } = req.params;
    const { scheduledTime, meetingLink, meetingProvider = 'JITSI', meetingRoomId } = req.body;
    
    const exchange = await ExchangeRequest.findById(id);
    
    if (!exchange) {
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found'
      });
    }
    
    // Verify user is part of exchange
    if (
      exchange.requesterId.toString() !== req.user._id.toString() &&
      exchange.providerId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }
    
    if (exchange.status !== 'ACCEPTED') {
      return res.status(400).json({
        success: false,
        message: `Cannot schedule exchange in ${exchange.status} status`
      });
    }
    
    exchange.scheduledTime = new Date(scheduledTime);
    if (meetingLink) exchange.meetingLink = meetingLink;
    exchange.meetingProvider = meetingProvider;
    if (meetingRoomId) exchange.meetingRoomId = meetingRoomId;
    exchange.status = 'SCHEDULED';
    exchange.addHistory('SCHEDULED', req.user._id, { scheduledTime });
    
    await exchange.save();
    
    res.json({
      success: true,
      message: 'Exchange scheduled successfully',
      data: exchange
    });
  } catch (error) {
    console.error('Schedule exchange error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  }
};

// @desc    Complete exchange and release escrow
// @route   POST /api/exchange/request/:id/complete
// @access  Private
exports.completeExchange = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { id } = req.params;
    const { confirmed } = req.body;
    
    const exchange = await ExchangeRequest.findById(id).session(session);
    
    if (!exchange) {
      await session.abortTransaction();
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found'
      });
    }
    
    // Verify user is part of exchange
    const isRequester = exchange.requesterId.toString() === req.user._id.toString();
    const isProvider = exchange.providerId.toString() === req.user._id.toString();
    
    if (!isRequester && !isProvider) {
      await session.abortTransaction();
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }
    
    if (exchange.status !== 'SCHEDULED' && exchange.status !== 'IN_PROGRESS') {
      await session.abortTransaction();
      return res.status(400).json({
        success: false,
        message: `Cannot complete exchange in ${exchange.status} status`
      });
    }
    
    // Update confirmation
    if (isRequester) {
      exchange.requesterConfirmed = confirmed;
    } else {
      exchange.providerConfirmed = confirmed;
    }
    
    // Check if both confirmed
    if (exchange.requesterConfirmed && exchange.providerConfirmed) {
      exchange.mutualConfirmation = true;
      exchange.status = 'COMPLETED';
      exchange.escrowStatus = 'RELEASED';
      exchange.completedAt = new Date();
      
      // Release escrow - both parties get their coins back
      const requesterWallet = await SkillWallet.findOne({ userId: exchange.requesterId }).session(session);
      const providerWallet = await SkillWallet.findOne({ userId: exchange.providerId }).session(session);
      
      await requesterWallet.addTransaction(
        'UNLOCK',
        exchange.coinValue,
        `Exchange completed - coins released #${exchange._id}`,
        exchange._id
      );
      
      await providerWallet.addTransaction(
        'UNLOCK',
        exchange.coinValue,
        `Exchange completed - coins released #${exchange._id}`,
        exchange._id
      );
      
      // Reward both parties with XP/coins (optional incentive)
      const rewardCoins = Math.floor(exchange.coinValue * 0.1); // 10% bonus
      
      await requesterWallet.addTransaction(
        'EARN',
        rewardCoins,
        `Completion bonus for exchange #${exchange._id}`,
        exchange._id
      );
      
      await providerWallet.addTransaction(
        'EARN',
        rewardCoins,
        `Completion bonus for exchange #${exchange._id}`,
        exchange._id
      );
      
      exchange.addHistory('COMPLETED', req.user._id, { completedAt: exchange.completedAt });
    } else {
      exchange.status = 'IN_PROGRESS';
      exchange.addHistory('CONFIRMATION_PENDING', req.user._id, { 
        confirmedBy: isRequester ? 'requester' : 'provider' 
      });
    }
    
    await exchange.save({ session });
    
    await session.commitTransaction();
    
    res.json({
      success: true,
      message: exchange.mutualConfirmation 
        ? 'Exchange completed successfully' 
        : 'Confirmation recorded, waiting for other party',
      data: exchange
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Complete exchange error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  } finally {
    session.endSession();
  }
};

// @desc    Cancel exchange and refund escrow
// @route   POST /api/exchange/request/:id/cancel
// @access  Private
exports.cancelExchange = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { id } = req.params;
    const { reason } = req.body;
    
    const exchange = await ExchangeRequest.findById(id).session(session);
    
    if (!exchange) {
      await session.abortTransaction();
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found'
      });
    }
    
    // Verify user is part of exchange
    if (
      exchange.requesterId.toString() !== req.user._id.toString() &&
      exchange.providerId.toString() !== req.user._id.toString()
    ) {
      await session.abortTransaction();
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }
    
    if (['COMPLETED', 'CANCELLED'].includes(exchange.status)) {
      await session.abortTransaction();
      return res.status(400).json({
        success: false,
        message: `Cannot cancel exchange in ${exchange.status} status`
      });
    }
    
    // Refund if escrow was locked
    if (exchange.escrowStatus === 'LOCKED') {
      const requesterWallet = await SkillWallet.findOne({ userId: exchange.requesterId }).session(session);
      const providerWallet = await SkillWallet.findOne({ userId: exchange.providerId }).session(session);
      
      await requesterWallet.addTransaction(
        'REFUND',
        exchange.coinValue,
        `Exchange cancelled - refund #${exchange._id}`,
        exchange._id
      );
      
      await providerWallet.addTransaction(
        'REFUND',
        exchange.coinValue,
        `Exchange cancelled - refund #${exchange._id}`,
        exchange._id
      );
      
      exchange.escrowStatus = 'REFUNDED';
    }
    
    exchange.status = 'CANCELLED';
    exchange.addHistory('CANCELLED', req.user._id, { reason });
    
    await exchange.save({ session });
    
    await session.commitTransaction();
    
    res.json({
      success: true,
      message: 'Exchange cancelled and funds refunded',
      data: exchange
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Cancel exchange error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  } finally {
    session.endSession();
  }
};

// @desc    Raise dispute for exchange
// @route   POST /api/exchange/request/:id/dispute
// @access  Private
exports.raiseDispute = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { id } = req.params;
    const { reason, description, evidence = [] } = req.body;
    
    const exchange = await ExchangeRequest.findById(id).session(session);
    
    if (!exchange) {
      await session.abortTransaction();
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found'
      });
    }
    
    // Verify user is part of exchange
    if (
      exchange.requesterId.toString() !== req.user._id.toString() &&
      exchange.providerId.toString() !== req.user._id.toString()
    ) {
      await session.abortTransaction();
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }
    
    // Check if dispute already exists
    const existingDispute = await Dispute.findOne({ exchangeId: id }).session(session);
    if (existingDispute) {
      await session.abortTransaction();
      return res.status(400).json({
        success: false,
        message: 'Dispute already exists for this exchange'
      });
    }
    
    // Determine against whom
    const againstUser = exchange.requesterId.toString() === req.user._id.toString()
      ? exchange.providerId
      : exchange.requesterId;
    
    // Create dispute
    const dispute = await Dispute.create([{
      exchangeId: id,
      raisedBy: req.user._id,
      againstUser,
      reason,
      description,
      evidence,
      status: 'OPEN'
    }], { session });
    
    // Update exchange
    exchange.status = 'DISPUTED';
    exchange.disputeId = dispute[0]._id;
    exchange.addHistory('DISPUTED', req.user._id, { disputeId: dispute[0]._id, reason });
    
    await exchange.save({ session });
    
    await session.commitTransaction();
    
    res.status(201).json({
      success: true,
      message: 'Dispute raised successfully',
      data: dispute[0]
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Raise dispute error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  } finally {
    session.endSession();
  }
};

// @desc    Submit review for completed exchange
// @route   POST /api/exchange/request/:id/review
// @access  Private
exports.submitReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;
    
    const exchange = await ExchangeRequest.findById(id);
    
    if (!exchange) {
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found'
      });
    }
    
    // Verify user is part of exchange
    const isRequester = exchange.requesterId.toString() === req.user._id.toString();
    
    if (!isRequester && exchange.providerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }
    
    if (exchange.status !== 'COMPLETED') {
      return res.status(400).json({
        success: false,
        message: 'Can only review completed exchanges'
      });
    }
    
    // Check if already reviewed
    if (isRequester && exchange.requesterReview?.submittedAt) {
      return res.status(400).json({
        success: false,
        message: 'You have already submitted a review'
      });
    }
    
    if (!isRequester && exchange.providerReview?.submittedAt) {
      return res.status(400).json({
        success: false,
        message: 'You have already submitted a review'
      });
    }
    
    // Submit review
    if (isRequester) {
      exchange.requesterReview = {
        rating,
        comment,
        submittedAt: new Date(),
        isPublic: false // Will be made public after both submit or timeout
      };
    } else {
      exchange.providerReview = {
        rating,
        comment,
        submittedAt: new Date(),
        isPublic: false
      };
    }
    
    // Check if both reviews submitted
    if (exchange.requesterReview?.submittedAt && exchange.providerReview?.submittedAt) {
      exchange.requesterReview.isPublic = true;
      exchange.providerReview.isPublic = true;
    }
    
    await exchange.save();
    
    res.json({
      success: true,
      message: 'Review submitted successfully',
      data: exchange
    });
  } catch (error) {
    console.error('Submit review error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error', 
      error: error.message 
    });
  }
};
