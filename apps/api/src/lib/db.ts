import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

/**
 * Data layer.
 *
 * SQLite (via Node's built-in `node:sqlite`, Node 22+) keeps the project
 * runnable anywhere with zero setup — no database server, no native build.
 * All SQL lives in this file behind small repository functions, so swapping
 * in MySQL/PostgreSQL (or an ORM such as Prisma, which the author uses at
 * work) only means reimplementing this module, not touching the routes.
 */

export interface UserRow {
  id: string; name: string; email: string; passwordHash: string;
  createdAt: string; updatedAt: string;
}
export interface ProjectRow {
  id: string; name: string; description: string | null; ownerId: string;
  createdAt: string; updatedAt: string; taskCount?: number;
}
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export interface TaskRow {
  id: string; title: string; description: string | null;
  status: TaskStatus; priority: TaskPriority; dueDate: string | null;
  projectId: string; createdAt: string; updatedAt: string;
}

const dbPath = process.env.DATABASE_PATH ?? 'devboard.db';
export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    createdAt TEXT NOT NULL DEFAULT (datetime('now')),
    updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    ownerId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    createdAt TEXT NOT NULL DEFAULT (datetime('now')),
    updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(ownerId);
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO','IN_PROGRESS','DONE')),
    priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW','MEDIUM','HIGH')),
    dueDate TEXT,
    projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    createdAt TEXT NOT NULL DEFAULT (datetime('now')),
    updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(projectId);
  CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
`);

const now = () => new Date().toISOString();
export const newId = () => randomUUID();

export const users = {
  findByEmail: (email: string) =>
    db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined,
  findById: (id: string) =>
    db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined,
  create(name: string, email: string, passwordHash: string): UserRow {
    const row: UserRow = { id: newId(), name, email, passwordHash, createdAt: now(), updatedAt: now() };
    db.prepare(
      'INSERT INTO users (id, name, email, passwordHash, createdAt, updatedAt) VALUES (?,?,?,?,?,?)',
    ).run(row.id, row.name, row.email, row.passwordHash, row.createdAt, row.updatedAt);
    return row;
  },
};

export const projects = {
  listByOwner: (ownerId: string) =>
    db.prepare(`
      SELECT p.*, COUNT(t.id) AS taskCount
      FROM projects p LEFT JOIN tasks t ON t.projectId = p.id
      WHERE p.ownerId = ? GROUP BY p.id ORDER BY p.createdAt DESC
    `).all(ownerId) as unknown as ProjectRow[],
  findOwned: (id: string, ownerId: string) =>
    db.prepare('SELECT * FROM projects WHERE id = ? AND ownerId = ?')
      .get(id, ownerId) as ProjectRow | undefined,
  create(name: string, description: string | undefined, ownerId: string): ProjectRow {
    const row: ProjectRow = {
      id: newId(), name, description: description ?? null, ownerId,
      createdAt: now(), updatedAt: now(),
    };
    db.prepare(
      'INSERT INTO projects (id, name, description, ownerId, createdAt, updatedAt) VALUES (?,?,?,?,?,?)',
    ).run(row.id, row.name, row.description, row.ownerId, row.createdAt, row.updatedAt);
    return row;
  },
  update(id: string, fields: { name?: string; description?: string }): ProjectRow {
    const current = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as unknown as ProjectRow;
    const next = { ...current, ...fields, updatedAt: now() };
    db.prepare('UPDATE projects SET name = ?, description = ?, updatedAt = ? WHERE id = ?')
      .run(next.name, next.description, next.updatedAt, id);
    return next;
  },
  delete: (id: string) => db.prepare('DELETE FROM projects WHERE id = ?').run(id),
};

export interface TaskFilter {
  ownerId: string; projectId?: string; status?: TaskStatus;
  search?: string; page: number; pageSize: number;
}

export const tasks = {
  list(filter: TaskFilter): { data: TaskRow[]; total: number } {
    const clauses = ['p.ownerId = ?'];
    const params: (string | number)[] = [filter.ownerId];
    if (filter.projectId) { clauses.push('t.projectId = ?'); params.push(filter.projectId); }
    if (filter.status) { clauses.push('t.status = ?'); params.push(filter.status); }
    if (filter.search) { clauses.push('t.title LIKE ?'); params.push(`%${filter.search}%`); }
    const where = clauses.join(' AND ');
    const total = (db.prepare(
      `SELECT COUNT(*) AS n FROM tasks t JOIN projects p ON p.id = t.projectId WHERE ${where}`,
    ).get(...params) as { n: number }).n;
    const data = db.prepare(`
      SELECT t.* FROM tasks t JOIN projects p ON p.id = t.projectId
      WHERE ${where} ORDER BY t.status ASC, t.createdAt DESC LIMIT ? OFFSET ?
    `).all(...params, filter.pageSize, (filter.page - 1) * filter.pageSize) as unknown as TaskRow[];
    return { data, total };
  },
  findOwned: (id: string, ownerId: string) =>
    db.prepare(`
      SELECT t.* FROM tasks t JOIN projects p ON p.id = t.projectId
      WHERE t.id = ? AND p.ownerId = ?
    `).get(id, ownerId) as TaskRow | undefined,
  create(input: {
    title: string; description?: string; status?: TaskStatus;
    priority?: TaskPriority; dueDate?: string; projectId: string;
  }): TaskRow {
    const row: TaskRow = {
      id: newId(), title: input.title, description: input.description ?? null,
      status: input.status ?? 'TODO', priority: input.priority ?? 'MEDIUM',
      dueDate: input.dueDate ?? null, projectId: input.projectId,
      createdAt: now(), updatedAt: now(),
    };
    db.prepare(`
      INSERT INTO tasks (id, title, description, status, priority, dueDate, projectId, createdAt, updatedAt)
      VALUES (?,?,?,?,?,?,?,?,?)
    `).run(row.id, row.title, row.description, row.status, row.priority,
      row.dueDate, row.projectId, row.createdAt, row.updatedAt);
    return row;
  },
  update(id: string, fields: Partial<Omit<TaskRow, 'id' | 'projectId' | 'createdAt'>>): TaskRow {
    const current = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as unknown as TaskRow;
    const next = { ...current, ...fields, updatedAt: now() };
    db.prepare(`
      UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?,
        dueDate = ?, updatedAt = ? WHERE id = ?
    `).run(next.title, next.description, next.status, next.priority, next.dueDate, next.updatedAt, id);
    return next;
  },
  delete: (id: string) => db.prepare('DELETE FROM tasks WHERE id = ?').run(id),
  summaryByStatus(ownerId: string): Record<TaskStatus, number> {
    const rows = db.prepare(`
      SELECT t.status AS status, COUNT(*) AS n
      FROM tasks t JOIN projects p ON p.id = t.projectId
      WHERE p.ownerId = ? GROUP BY t.status
    `).all(ownerId) as unknown as { status: TaskStatus; n: number }[];
    const summary: Record<TaskStatus, number> = { TODO: 0, IN_PROGRESS: 0, DONE: 0 };
    for (const row of rows) summary[row.status] = row.n;
    return summary;
  },
};
