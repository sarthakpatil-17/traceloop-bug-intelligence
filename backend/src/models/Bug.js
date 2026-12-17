const mongoose = require('mongoose');

const BUG_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
const BUG_PRIORITIES = ['Urgent', 'High', 'Normal', 'Low'];
const BUG_STATUSES = ['Open', 'In Progress', 'In Review', 'Resolved', 'Closed', 'Reopened'];

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimetype: { type: String, required: true },
    size: { type: Number, required: true },
    url: { type: String, required: true },
  },
  { _id: false }
);

const bugSchema = new mongoose.Schema(
  {
    bugKey: {
      type: String,
      required: [true, 'Bug identifier is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Bug title is required'],
      trim: true,
      minlength: [3, 'Bug title must be at least 3 characters'],
      maxlength: [180, 'Bug title cannot exceed 180 characters'],
    },
    description: {
      type: String,
      required: [true, 'Bug description is required'],
      trim: true,
      minlength: [10, 'Bug description must be at least 10 characters'],
      maxlength: [5000, 'Bug description cannot exceed 5000 characters'],
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
      index: true,
    },
    severity: {
      type: String,
      enum: {
        values: BUG_SEVERITIES,
        message: 'Severity must be Critical, High, Medium, or Low',
      },
      default: 'Medium',
    },
    priority: {
      type: String,
      enum: {
        values: BUG_PRIORITIES,
        message: 'Priority must be Urgent, High, Normal, or Low',
      },
      default: 'Normal',
    },
    status: {
      type: String,
      enum: {
        values: BUG_STATUSES,
        message: 'Invalid bug status',
      },
      default: 'Open',
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter is required'],
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    environment: {
      type: String,
      trim: true,
      maxlength: [150, 'Environment cannot exceed 150 characters'],
      default: 'Development',
    },
    stepsToReproduce: {
      type: String,
      required: [true, 'Steps to reproduce are required'],
      trim: true,
      maxlength: [4000, 'Steps to reproduce cannot exceed 4000 characters'],
    },
    expectedResult: {
      type: String,
      required: [true, 'Expected result is required'],
      trim: true,
      maxlength: [2000, 'Expected result cannot exceed 2000 characters'],
    },
    actualResult: {
      type: String,
      required: [true, 'Actual result is required'],
      trim: true,
      maxlength: [2000, 'Actual result cannot exceed 2000 characters'],
    },
    browserOs: {
      type: String,
      trim: true,
      maxlength: [150, 'Browser/OS info cannot exceed 150 characters'],
      default: '',
    },
    attachment: {
      type: attachmentSchema,
      default: null,
    },
    resolutionSummary: {
      type: String,
      trim: true,
      maxlength: [2000, 'Resolution summary cannot exceed 2000 characters'],
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

bugSchema.index({ project: 1, isDeleted: 1, status: 1 });
bugSchema.index({ assignee: 1, isDeleted: 1, status: 1 });
bugSchema.index({ severity: 1, priority: 1, isDeleted: 1 });
bugSchema.index({ createdAt: -1 });

module.exports = {
  Bug: mongoose.model('Bug', bugSchema),
  BUG_SEVERITIES,
  BUG_PRIORITIES,
  BUG_STATUSES,
};
