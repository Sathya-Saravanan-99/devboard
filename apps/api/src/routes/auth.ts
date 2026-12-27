import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { users } from '../lib/db.js';
import { HttpError, asyncHandler } from '../lib/errors.js';
import { requireAuth, signToken } from '../middleware/auth.js';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(128),
});
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

function publicUser(user: { id: string; name: string; email: string }) {
  return { id: user.id, name: user.name, email: user.email };
}

authRouter.post('/register', asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  if (users.findByEmail(input.email)) throw new HttpError(409, 'An account with this email already exists');
  const user = users.create(input.name, input.email, await bcrypt.hash(input.password, 12));
  res.status(201).json({ user: publicUser(user), token: signToken(user) });
}));

authRouter.post('/login', asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = users.findByEmail(input.email);
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new HttpError(401, 'Invalid email or password');
  }
  res.json({ user: publicUser(user), token: signToken(user) });
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = users.findById(req.user!.id);
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ user: publicUser(user) });
}));
