const mongoose = require('mongoose');

const PROJECT_STATUSES = ['Active', 'On Hold', 'Archived'];

const projectMemberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    addedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [100, 'Project name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      required: [true, 'Project description is required'],
      trim: true,
      minlength: [5, 'Project description must be at least 5 characters'],
      maxlength: [1000, 'Project description cannot exceed 1000 characters'],
    },
    key: {
      type: String,
      required: [true, 'Project key is required'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [
        /^[A-Z][A-Z0-9]{1,7}$/,
        'Project key must be 2-8 uppercase alphanumeric characters starting with a letter',
      ],
    },
    status: {
      type: String,
      enum: {
        values: PROJECT_STATUSES,
        message: 'Project status must be Active, On Hold, or Archived',
      },
      default: 'Active',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: {
      type: [projectMemberSchema],
      default: [],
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

projectSchema.index({ owner: 1 });
projectSchema.index({ 'members.user': 1 });
projectSchema.index({ status: 1 });

projectSchema.methods.hasMember = function hasMember(userId) {
  if (!userId) return false;
  const target = userId.toString();
  const ownerId = this.owner?._id ? this.owner._id.toString() : this.owner?.toString();
  if (ownerId === target) return true;

  return this.members.some((member) => {
    const memberId = member.user?._id ? member.user._id.toString() : member.user?.toString();
    return memberId === target;
  });
};

module.exports = {
  Project: mongoose.model('Project', projectSchema),
  PROJECT_STATUSES,
};
