const mongoose = require('mongoose');

const skillMatchSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  matchedUsers: [{
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true
    },
    matchScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100
    },
    matchType: {
      type: String,
      enum: ['DIRECT_SWAP', 'CHAIN_MATCH', 'ONE_WAY', 'GROUP'],
      default: 'DIRECT_SWAP'
    },
    commonInterests: [String],
    offeringSkillMatch: {
      skillId: mongoose.Schema.Types.ObjectId,
      title: String,
      compatibility: Number // 0-100
    },
    requestingSkillMatch: {
      skillId: mongoose.Schema.Types.ObjectId,
      title: String,
      compatibility: Number // 0-100
    },
    availabilityOverlap: {
      type: Number,
      default: 0, // Percentage
      min: 0,
      max: 100
    },
    timezoneCompatibility: {
      type: String,
      enum: ['SAME', 'CLOSE', 'FAR', 'OPPOSITE'],
      default: 'FAR'
    },
    lastInteraction: Date,
    exchangeCount: {
      type: Number,
      default: 0
    },
    averageRating: {
      type: Number,
      min: 1,
      max: 5
    },
    isBlocked: {
      type: Boolean,
      default: false
    },
    lastCalculated: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Metadata
  totalMatches: {
    type: Number,
    default: 0
  },
  lastRecalculated: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
skillMatchSchema.index({ userId: 1, lastRecalculated: -1 });
skillMatchSchema.index({ 'matchedUsers.targetUserId': 1 });
skillMatchSchema.index({ 'matchedUsers.matchScore': -1 });

// Ensure unique userId
skillMatchSchema.index({ userId: 1 }, { unique: true });

// Pre-save to update total matches and lastRecalculated
skillMatchSchema.pre('save', function(next) {
  if (this.isModified('matchedUsers')) {
    this.totalMatches = this.matchedUsers.filter(u => !u.isBlocked).length;
    this.lastRecalculated = new Date();
  }
  next();
});

// Instance method to add or update a match
skillMatchSchema.methods.updateMatch = async function(targetUserId, matchData) {
  const existingIndex = this.matchedUsers.findIndex(
    m => m.targetUserId.toString() === targetUserId.toString()
  );
  
  const matchEntry = {
    targetUserId,
    lastCalculated: new Date(),
    ...matchData
  };
  
  if (existingIndex > -1) {
    // Update existing
    this.matchedUsers[existingIndex] = {
      ...this.matchedUsers[existingIndex],
      ...matchEntry
    };
  } else {
    // Add new
    this.matchedUsers.push(matchEntry);
  }
  
  await this.save();
  return this;
};

// Instance method to get top matches
skillMatchSchema.methods.getTopMatches = function(limit = 10, minScore = 50) {
  return this.matchedUsers
    .filter(m => !m.isBlocked && m.matchScore >= minScore)
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, limit);
};

// Static method to find users needing skill
skillMatchSchema.statics.findUsersNeedingSkill = async function(skillId, excludeUserId, limit = 20) {
  const matches = await this.aggregate([
    {
      $match: {
        userId: { $ne: excludeUserId }
      }
    },
    {
      $unwind: '$matchedUsers'
    },
    {
      $match: {
        'matchedUsers.targetUserId': excludeUserId,
        'matchedUsers.requestingSkillMatch.skillId': skillId,
        'matchedUsers.isBlocked': false
      }
    },
    {
      $project: {
        userId: '$userId',
        matchScore: '$matchedUsers.matchScore',
        offeringSkill: '$matchedUsers.offeringSkillMatch',
        availabilityOverlap: '$matchedUsers.availabilityOverlap'
      }
    },
    {
      $sort: { matchScore: -1 }
    },
    {
      $limit: limit
    }
  ]);
  
  return matches;
};

module.exports = mongoose.model('SkillMatch', skillMatchSchema);
