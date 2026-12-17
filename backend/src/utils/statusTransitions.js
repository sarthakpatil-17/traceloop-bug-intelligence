const ApiError = require('./ApiError');

const ALLOWED_TRANSITIONS = {
  Open: ['In Progress', 'In Review', 'Resolved', 'Closed'],
  'In Progress': ['Open', 'In Review', 'Resolved'],
  'In Review': ['In Progress', 'Resolved', 'Open'],
  Resolved: ['Closed', 'Reopened'],
  Closed: ['Reopened'],
  Reopened: ['In Progress', 'In Review', 'Resolved'],
};

const ROLE_ALLOWED_TARGETS = {
  Admin: ['Open', 'In Progress', 'In Review', 'Resolved', 'Closed', 'Reopened'],
  Developer: ['Open', 'In Progress', 'In Review', 'Resolved'],
  Tester: ['Closed', 'Reopened'],
};

const validateStatusTransition = ({
  currentStatus,
  nextStatus,
  userRole,
  resolutionSummary,
}) => {
  if (currentStatus === nextStatus) {
    throw new ApiError(400, `Bug is already in "${nextStatus}" status`);
  }

  const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from "${currentStatus}" to "${nextStatus}". Allowed transitions: ${
        allowedNext.length ? allowedNext.join(', ') : 'none'
      }`
    );
  }

  const allowedForRole = ROLE_ALLOWED_TARGETS[userRole] || [];
  if (!allowedForRole.includes(nextStatus)) {
    throw new ApiError(
      403,
      `Users with role "${userRole}" cannot transition a bug to "${nextStatus}"`
    );
  }

  if (nextStatus === 'Resolved') {
    if (!resolutionSummary || resolutionSummary.trim().length < 5) {
      throw new ApiError(
        400,
        'A resolution summary (minimum 5 characters) is required when marking a bug as Resolved'
      );
    }
  }
};

module.exports = {
  ALLOWED_TRANSITIONS,
  ROLE_ALLOWED_TARGETS,
  validateStatusTransition,
};
