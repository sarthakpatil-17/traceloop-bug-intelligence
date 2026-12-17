const { Bug } = require('../models/Bug');
const { env } = require('../config/env');

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'should', 'can', 'could', 'may', 'might', 'this',
  'that', 'these', 'those', 'it', 'its', 'when', 'where', 'while', 'after', 'before', 'into',
  'not', 'no', 'nor', 'too', 'very', 'just', 'then', 'than', 'so', 'up', 'out', 'about',
]);

const tokenize = (text) => {
  if (!text || typeof text !== 'string') return new Set();
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word));
  return new Set(tokens);
};

const jaccardSimilarity = (setA, setB) => {
  if (setA.size === 0 && setB.size === 0) return 0;
  let intersectionCount = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersectionCount += 1;
    }
  }
  const unionCount = setA.size + setB.size - intersectionCount;
  return unionCount === 0 ? 0 : intersectionCount / unionCount;
};

/**
 * Computes transparent text-similarity suggestions against unresolved bugs in a project.
 * Never rejects a bug submission; returns advisory matches above the configured threshold.
 */
const findPossibleDuplicates = async ({
  projectId,
  title,
  description = '',
  threshold,
  limit = 5,
}) => {
  const effectiveThreshold =
    threshold !== undefined
      ? Math.min(0.9, Math.max(0.1, Number(threshold)))
      : env.duplicateSimilarityThreshold;

  const inputTitleTokens = tokenize(title);
  const inputCombinedTokens = tokenize(`${title} ${description}`);

  if (inputCombinedTokens.size === 0) {
    return {
      threshold: effectiveThreshold,
      matches: [],
    };
  }

  const candidates = await Bug.find({
    project: projectId,
    isDeleted: false,
    status: { $nin: ['Resolved', 'Closed'] },
  })
    .select('bugKey title description status severity priority createdAt')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  const matches = [];
  for (const bug of candidates) {
    const candidateTitleTokens = tokenize(bug.title);
    const candidateCombinedTokens = tokenize(`${bug.title} ${bug.description}`);

    const titleScore = jaccardSimilarity(inputTitleTokens, candidateTitleTokens);
    const combinedScore = jaccardSimilarity(inputCombinedTokens, candidateCombinedTokens);
    const score = Number((0.55 * titleScore + 0.45 * combinedScore).toFixed(4));

    if (score >= effectiveThreshold) {
      matches.push({
        _id: bug._id,
        bugKey: bug.bugKey,
        title: bug.title,
        status: bug.status,
        severity: bug.severity,
        priority: bug.priority,
        createdAt: bug.createdAt,
        similarityScore: score,
        similarityPercent: Math.round(score * 100),
        isSuggestion: true,
      });
    }
  }

  matches.sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    threshold: effectiveThreshold,
    matches: matches.slice(0, limit),
  };
};

module.exports = {
  tokenize,
  jaccardSimilarity,
  findPossibleDuplicates,
};
