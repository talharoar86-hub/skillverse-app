const mongoose = require('mongoose');

const disputeSchema = new mongoose.Schema({
  // Reference to exchange
  exchangeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExchangeRequest',
    required: true,
    unique: true,
    index: true
  },
  
  // Parties involved
  raisedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  againstUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Dispute details
  reason: {
    type: String,
    enum: [
      'NO_SHOW',
      'POOR_QUALITY',
      'FRAUD',
      'TECHNICAL_ISSUE',
      'INAPPROPRIATE_BEHAVIOR',
      'SKILL_MISMATCH',
      'TIME_WASTAGE',
      'OTHER'
    ],
    required: true
  },
  description: {
    type: String,
    required: true,
    maxlength: 2000
  },
  evidence: [{
    type: String, // URLs to screenshots, recordings, etc.
    validate: {
      validator: function(v) {
        return !v || /^https?:\/\//.test(v);
      },
      message: 'Evidence must be a valid URL'
    }
  }],
  
  // Status tracking
  status: {
    type: String,
    enum: ['OPEN', 'UNDER_REVIEW', 'AWAITING_EVIDENCE', 'RESOLVED', 'CLOSED'],
    default: 'OPEN',
    index: true
  },
  priority: {
    type: String,
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    default: 'MEDIUM'
  },
  
  // Resolution
  resolution: {
    winner: {
      type: String,
      enum: ['REQUESTER', 'PROVIDER', 'SPLIT', 'NONE']
    },
    refundAmount: {
      type: Number,
      min: 0
    },
    penaltyApplied: {
      type: Boolean,
      default: false
    },
    adminNote: String,
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User' // Admin who resolved
    },
    resolvedAt: Date
  },
  
  // Communication thread
  messages: [{
    from: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    message: String,
    attachments: [String],
    timestamp: { type: Date, default: Date.now },
    isAdmin: { type: Boolean, default: false }
  }],
  
  // Timeline
  escalatedAt: Date,
  firstResponseAt: Date,
 slaDeadline: Date // Service Level Agreement deadline
  
}, {
  timestamps: true
});

// Indexes for performance
disputeSchema.index({ status: 1, createdAt: -1 });
disputeSchema.index({ raisedBy: 1, createdAt: -1 });
disputeSchema.index({ againstUser: 1, createdAt: -1 });
disputeSchema.index({ priority: 1, status: 1 });

// Pre-save to set SLA deadline (48 hours for critical, 7 days for others)
disputeSchema.pre('save', function(next) {
  if (this.isNew && !this.slaDeadline) {
    const hours = this.priority === 'CRITICAL' ? 48 : 168; // 7 days = 168 hours
    this.slaDeadline = new Date(Date.now() + hours * 60 * 60 * 1000);
  }
  next();
});

// Instance method to add message
disputeSchema.methods.addMessage = async function(from, message, isAdmin = false, attachments = []) {
  this.messages.push({
    from,
    message,
    attachments,
    timestamp: new Date(),
    isAdmin
  });
  
  // Update first response time if this is the first admin response
  if (isAdmin && !this.firstResponseAt) {
    this.firstResponseAt = new Date();
  }
  
  this.markModified('messages');
  await this.save();
};

// Instance method to resolve dispute
disputeSchema.methods.resolve = async function(winner, refundAmount, adminNote, resolvedBy, penaltyApplied = false) {
  this.status = 'RESOLVED';
  this.resolution = {
    winner,
    refundAmount,
    penaltyApplied,
    adminNote,
    resolvedBy,
    resolvedAt: new Date()
  };
  
  await this.save();
};

// Static method to get open disputes count for a user
disputeSchema.statics.getOpenDisputesCount = async function(userId) {
  return await this.countDocuments({
    $or: [
      { raisedBy: userId },
      { againstUser: userId }
    ],
    status: { $in: ['OPEN', 'UNDER_REVIEW', 'AWAITING_EVIDENCE'] }
  });
};

module.exports = mongoose.model('Dispute', disputeSchema);
