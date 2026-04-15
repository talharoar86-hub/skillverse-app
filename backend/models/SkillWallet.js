const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['EARN', 'SPEND', 'LOCK', 'UNLOCK', 'REFUND', 'ADMIN_ADJUSTMENT'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  balanceAfter: {
    type: Number,
    required: true
  },
  relatedExchangeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExchangeRequest',
    index: true
  },
  description: {
    type: String,
    required: true
  },
  metadata: {
    type: Map,
    of: String
  }
}, { _id: false });

const skillWalletSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true
  },
  balance: {
    type: Number,
    default: 0,
    min: 0,
    index: true // Index for quick balance checks
  },
  lockedBalance: {
    type: Number,
    default: 0,
    min: 0
  },
  lifetimeEarned: {
    type: Number,
    default: 0
  },
  lifetimeSpent: {
    type: Number,
    default: 0
  },
  transactionHistory: [transactionSchema],
  lastActivity: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes for performance
skillWalletSchema.index({ userId: 1, lastActivity: -1 });

// Pre-save hook to update lastActivity
skillWalletSchema.pre('save', function(next) {
  this.lastActivity = new Date();
  next();
});

// Instance method to add transaction safely
skillWalletSchema.methods.addTransaction = async function(type, amount, description, exchangeId = null, metadata = {}) {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    let newBalance = this.balance;
    let newLockedBalance = this.lockedBalance;

    switch (type) {
      case 'EARN':
        newBalance += amount;
        this.lifetimeEarned += amount;
        break;
      case 'SPEND':
        if (this.balance < amount) throw new Error('Insufficient balance');
        newBalance -= amount;
        this.lifetimeSpent += amount;
        break;
      case 'LOCK':
        if (this.balance < amount) throw new Error('Insufficient balance to lock');
        newBalance -= amount;
        newLockedBalance += amount;
        break;
      case 'UNLOCK':
        if (this.lockedBalance < amount) throw new Error('Nothing to unlock');
        newLockedBalance -= amount;
        newBalance += amount;
        break;
      case 'REFUND':
        if (this.lockedBalance < amount) throw new Error('Nothing to refund');
        newLockedBalance -= amount;
        newBalance += amount;
        break;
      case 'ADMIN_ADJUSTMENT':
        newBalance += amount; // Can be negative
        break;
      default:
        throw new Error('Invalid transaction type');
    }

    this.balance = newBalance;
    this.lockedBalance = newLockedBalance;

    this.transactionHistory.push({
      type,
      amount,
      balanceAfter: newBalance,
      relatedExchangeId: exchangeId,
      description,
      metadata
    });

    // Keep only last 50 transactions in main doc for performance
    if (this.transactionHistory.length > 50) {
      this.transactionHistory = this.transactionHistory.slice(-50);
    }

    await this.save({ session });
    await session.commitTransaction();
    
    return this;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

module.exports = mongoose.model('SkillWallet', skillWalletSchema);
