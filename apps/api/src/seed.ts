import bcrypt from 'bcryptjs';
import { projects, tasks, users } from './lib/db.js';

const email = 'demo@devboard.local';
let user = users.findByEmail(email);
if (!user) {
  user = users.create('Demo User', email, await bcrypt.hash('demo-password', 12));
}
if (projects.listByOwner(user.id).length === 0) {
  const project = projects.create('Getting started', 'Sample project created by the seed script.', user.id);
  tasks.create({ title: 'Explore the board', status: 'TODO', priority: 'HIGH', projectId: project.id });
  tasks.create({ title: 'Create your first project', status: 'IN_PROGRESS', projectId: project.id });
  tasks.create({ title: 'Register an account', status: 'DONE', projectId: project.id });
}
console.log(`Seeded demo user: ${email} / demo-password`);
