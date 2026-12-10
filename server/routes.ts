import express, { type Router } from 'express';
import { createAiAndTagsRouter } from './routes/aiAndTagsRoutes';
import { createInvestigationRouter } from './routes/investigationRoutes';
import { createReportsAndProfileRouter } from './routes/reportsRoutes';
import type { FindItBackendStore } from './store';

/**
 * Composes domain-specific Express routers into the unified `/api` router.
 */
export function createApiRouter(store: FindItBackendStore, isProd: boolean): Router {
  const router = express.Router();
  router.use(createReportsAndProfileRouter(store, isProd));
  router.use(createInvestigationRouter(store));
  router.use(createAiAndTagsRouter(store));
  return router;
}
