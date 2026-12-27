import { Router } from 'express';
import { z } from 'zod';
import { projects, tasks } from '../lib/db.js';
import { HttpError, asyncHandler } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  dueDate: z.string().datetime().optional(),
  projectId: z.string().min(1),
});
const listQuerySchema = z.object({
  projectId: z.string().optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

function ownedTask(id: string, ownerId: string) {
  const task = tasks.findOwned(id, ownerId);
  if (!task) throw new HttpError(404, 'Task not found');
  return task;
}

tasksRouter.get('/', asyncHandler(async (req, res) => {
  const q = listQuerySchema.parse(req.query);
  const { data, total } = tasks.list({ ownerId: req.user!.id, ...q });
  res.json({ data, pagination: { page: q.page, pageSize: q.pageSize, total } });
}));

tasksRouter.get('/stats/summary', asyncHandler(async (req, res) => {
  res.json({ data: tasks.summaryByStatus(req.user!.id) });
}));

tasksRouter.post('/', asyncHandler(async (req, res) => {
  const input = taskSchema.parse(req.body);
  if (!projects.findOwned(input.projectId, req.user!.id)) throw new HttpError(404, 'Project not found');
  res.status(201).json({ data: tasks.create(input) });
}));

tasksRouter.patch('/:id', asyncHandler(async (req, res) => {
  ownedTask(req.params.id, req.user!.id);
  const input = taskSchema.partial().omit({ projectId: true }).parse(req.body);
  res.json({ data: tasks.update(req.params.id, input) });
}));

tasksRouter.delete('/:id', asyncHandler(async (req, res) => {
  ownedTask(req.params.id, req.user!.id);
  tasks.delete(req.params.id);
  res.status(204).send();
}));
