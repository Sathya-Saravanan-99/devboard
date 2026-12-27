import { Router } from 'express';
import { z } from 'zod';
import { projects } from '../lib/db.js';
import { HttpError, asyncHandler } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

const projectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).optional(),
});

function ownedProject(id: string, ownerId: string) {
  const project = projects.findOwned(id, ownerId);
  if (!project) throw new HttpError(404, 'Project not found');
  return project;
}

projectsRouter.get('/', asyncHandler(async (req, res) => {
  res.json({ data: projects.listByOwner(req.user!.id) });
}));

projectsRouter.post('/', asyncHandler(async (req, res) => {
  const input = projectSchema.parse(req.body);
  res.status(201).json({ data: projects.create(input.name, input.description, req.user!.id) });
}));

projectsRouter.get('/:id', asyncHandler(async (req, res) => {
  res.json({ data: ownedProject(req.params.id, req.user!.id) });
}));

projectsRouter.patch('/:id', asyncHandler(async (req, res) => {
  ownedProject(req.params.id, req.user!.id);
  const input = projectSchema.partial().parse(req.body);
  res.json({ data: projects.update(req.params.id, input) });
}));

projectsRouter.delete('/:id', asyncHandler(async (req, res) => {
  ownedProject(req.params.id, req.user!.id);
  projects.delete(req.params.id);
  res.status(204).send();
}));
