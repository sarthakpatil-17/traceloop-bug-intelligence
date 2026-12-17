const mongoose = require('mongoose');

const ACTIVITY_TYPES = [
  'BUG_CREATED',
  'BUG_UPDATED',
  'BUG_ASSIGNED',
  'SEVERITY_CHANGED',
  'PRIORITY_CHANGED',
  'STATUS_CHANGED',
  'COMMENT_ADDED',
  'BUG_RESOLVED',
  'BUG_REOPENED',
  'BUG_DELETED',
  'PROJECT_CREATED',
  'MEMBER_ADDED',
  'MEMBER_REMOVED',
];

const activitySchema = new mongoose.Schema(
  {
    bug: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bug',
      default: null,
      index: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Actor is required'],
    },
    actionType: {
      type: String,
      enum: {
        values: ACTIVITY_TYPES,
        message: 'Invalid activity action type',
      },
      required: true,
    },
    description: {
      type: String,
      required: [true, 'Activity description is required'],
      trim: true,
      maxlength: [500, 'Activity description cannot exceed 500 characters'],
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

activitySchema.index({ bug: 1, createdAt: -1 });
activitySchema.index({ project: 1, createdAt: -1 });

module.exports = {
  Activity: mongoose.model('Activity', activitySchema),
  ACTIVITY_TYPES,
};
