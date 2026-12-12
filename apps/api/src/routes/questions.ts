import { Router } from 'express';
import { registerQuestionMutationRoutes } from './questions/mutations.js';
import { registerQuestionQueryRoutes } from './questions/queries.js';
import { registerQuestionValidationRoutes } from './questions/validation.js';
import { registerQuestionVersionRoutes } from './questions/versions.js';

export const questionsRouter = Router({ mergeParams: true });

// Register mutation routes first so static paths (/bulk-status, /bulk-regenerate) precede /:questionId
registerQuestionMutationRoutes(questionsRouter);
registerQuestionQueryRoutes(questionsRouter);
registerQuestionVersionRoutes(questionsRouter);
registerQuestionValidationRoutes(questionsRouter);
