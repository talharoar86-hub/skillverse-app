const mongoose = require('mongoose');

const exchangeRequestSchema = new mongoose.Schema({
  // Participants
  requesterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  // Skills being exchanged
  offeringSkill: {
    skillId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Skill',
      required: true
    },
    title: { type: String, required: true },
    estimatedHours: { type: Number, required: true, min: 0.5 },
    description: String
  },
  requestingSkill: {
    skillId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Skill',
      required: true
    },
    title: { type: String, required: true },
    estimatedHours: { type: Number, required: true, min: 0.5 },
    description: String
  },

  // Status tracking
  status: {
    type: String,
    enum: [
      'PENDING',
      'ACCEPTED',
      'SCHEDULED',
      'IN_PROGRESS',
      'COMPLETED',
      'DISPUTED',
      'CANCELLED',
      'EXPIRED'
    ],
    default: 'PENDING',
    index: true
  },
  
  escrowStatus: {
    type: String,
    enum: ['NONE', 'LOCKED', 'RELEASED', 'REFUNDED', 'PARTIAL_REFUND'],
    default: 'NONE',
    index: true
  },

  // Financial details
  coinValue: {
    type: Number,
    required: true,
    min: 1,
    description: 'Number of coins locked from each party'
  },
  lockedAmount: {
    type: Number,
    default: 0
  },

  // Scheduling
  proposedTime: {
    type: Date,
    required: true
  },
  durationMinutes: {
    type: Number,
    required: true,
    min: 15
  },
  timezone: {
    type: String,
    default: 'UTC'
  },
  scheduledTime: Date,
  
  // Session details
  mode: {
    type: String,
    enum: ['VIDEO', 'AUDIO', 'CHAT', 'IN_PERSON'],
    default: 'VIDEO'
  },
  meetingLink: String,
  meetingProvider: {
    type: String,
    enum: ['ZOOM', 'GOOGLE_MEET', 'JITSI', 'CUSTOM'],
    default: 'JITSI'
  },
  meetingRoomId: String,
  
  // Completion tracking
  completionCode: {
    type: String,
    sparse: true
  },
  mutualConfirmation: {
    type: Boolean,
    default: false
  },
  requesterConfirmed: {
    type: Boolean,
    default: false
  },
  providerConfirmed: {
    type: Boolean,
    default: false
  },
  completedAt: Date,

  // Reviews (blind until both submitted or 7 days passed)
  requesterReview: {
    rating: { type: Number, min: 1, max: 5 },
    comment: String,
    submittedAt: Date,
    isPublic: { type: Boolean, default: false }
  },
  providerReview: {
    rating: { type: Number, min: 1, max: 5 },
    comment: String,
    submittedAt: Date,
    isPublic: { type: Boolean, default: false }
  },

  // Dispute handling
  disputeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Dispute',
    sparse: true
  },
  
  // Audit trail
  version: {
    type: Number,
    default: 1
  },
  history: [{
    action: String,
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    timestamp: { type: Date, default: Date.now },
    metadata: Map
  }]
}, {
  timestamps: true
});

// Indexes for performance
exchangeRequestSchema.index({ requesterId: 1, createdAt: -1 });
exchangeRequestSchema.index({ providerId: 1, createdAt: -1 });
exchangeRequestSchema.index({ status: 1, proposedTime: 1 });
exchangeRequestSchema.index({ 'offeringSkill.skillId': 1, status: 1 });
exchangeRequestSchema.index({ 'requestingSkill.skillId': 1, status: 1 });

// Compound index for matching queries
exchangeRequestSchema.index({ 
  'requestingSkill.skillId': 1, 
  'offeringSkill.skillId': 1, 
  status: 1 
});

// Pre-save to update version and history
exchangeRequestSchema.pre('save', function(next) {
  if (this.isModified()) {
    this.version += 1;
    this.history.push({
      action: 'UPDATE',
      performedBy: this._id, // Will be overridden by app logic
      timestamp: new Date(),
      metadata: { modifiedPaths: Object.keys(this.modifiedPaths()) }
    });
  }
  next();
});

// Static method to find potential matches
exchangeRequestSchema.statics.findPotentialMatches = async function(userId, skillId, limit = 10) {
  return await this.aggregate([
    {
      $match: {
        providerId: { $ne: userId },
        'requestingSkill.skillId': skillId,
        status: { $in: ['PENDING', 'ACCEPTED'] }
      }
    },
    {
      $lookup: {
        from: 'users',
        localField: 'providerId',
        foreignField: '_id',
        as: 'provider'
      }
    },
    { $unwind: '$provider' },
    {
      $project: {
        _id: 1,
        requesterId: 1,
        providerId: 1,
        offeringSkill: 1,
        requestingSkill: 1,
        proposedTime: 1,
        status: 1,
        'provider.name': 1,
        'provider.avatar': 1,
        'provider.rating': 1
      }
    },
    { $limit: limit }
  ]);
};

// Instance method to add history entry
exchangeRequestSchema.methods.addHistory = function(action, performedBy, metadata = {}) {
  this.history.push({
    action,
    performedBy,
    timestamp: new Date(),
    metadata
  });
  this.markModified('history');
};

module.exports = mongoose.model('ExchangeRequest', exchangeRequestSchema);
