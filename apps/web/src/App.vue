<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, tokenStore, type Project, type Task, type TaskStatus, type User } from './api';

const user = ref<User | null>(null);
const projects = ref<Project[]>([]);
const tasks = ref<Task[]>([]);
const selectedProjectId = ref<string>('');
const error = ref('');

const authMode = ref<'login' | 'register'>('login');
const name = ref('');
const email = ref('demo@devboard.local');
const password = ref('demo-password');
const newProject = ref('');
const newTask = ref('');

const columns: { status: TaskStatus; label: string }[] = [
  { status: 'TODO', label: 'To do' },
  { status: 'IN_PROGRESS', label: 'In progress' },
  { status: 'DONE', label: 'Done' },
];

const byStatus = computed(() => {
  const grouped: Record<TaskStatus, Task[]> = { TODO: [], IN_PROGRESS: [], DONE: [] };
  for (const task of tasks.value) grouped[task.status].push(task);
  return grouped;
});

async function run(fn: () => Promise<void>) {
  error.value = '';
  try { await fn(); } catch (e) { error.value = e instanceof Error ? e.message : 'Something went wrong'; }
}

async function loadBoard() {
  projects.value = (await api.projects()).data;
  if (!selectedProjectId.value && projects.value.length) {
    selectedProjectId.value = projects.value[0].id;
  }
  tasks.value = selectedProjectId.value ? (await api.tasks(selectedProjectId.value)).data : [];
}

async function submitAuth() {
  await run(async () => {
    const result = authMode.value === 'login'
      ? await api.login(email.value, password.value)
      : await api.register(name.value, email.value, password.value);
    tokenStore.set(result.token);
    user.value = result.user;
    await loadBoard();
  });
}

function logout() {
  tokenStore.clear();
  user.value = null;
  projects.value = [];
  tasks.value = [];
  selectedProjectId.value = '';
}

async function addProject() {
  if (!newProject.value.trim()) return;
  await run(async () => {
    const { data } = await api.createProject(newProject.value.trim());
    newProject.value = '';
    selectedProjectId.value = data.id;
    await loadBoard();
  });
}

async function addTask() {
  if (!newTask.value.trim() || !selectedProjectId.value) return;
  await run(async () => {
    await api.createTask(newTask.value.trim(), selectedProjectId.value);
    newTask.value = '';
    await loadBoard();
  });
}

async function move(task: Task, status: TaskStatus) {
  await run(async () => { await api.updateTaskStatus(task.id, status); await loadBoard(); });
}

async function remove(task: Task) {
  await run(async () => { await api.deleteTask(task.id); await loadBoard(); });
}

onMounted(() => run(async () => {
  if (!tokenStore.get()) return;
  user.value = (await api.me()).user;
  await loadBoard();
}));
</script>

<template>
  <main>
    <header>
      <h1>DevBoard</h1>
      <div v-if="user" class="user">
        <span>{{ user.name }} ({{ user.email }})</span>
        <button @click="logout">Log out</button>
      </div>
    </header>

    <p v-if="error" class="error">{{ error }}</p>

    <section v-if="!user" class="card auth">
      <h2>{{ authMode === 'login' ? 'Log in' : 'Create account' }}</h2>
      <form @submit.prevent="submitAuth">
        <input v-if="authMode === 'register'" v-model="name" placeholder="Name" required />
        <input v-model="email" type="email" placeholder="Email" required />
        <input v-model="password" type="password" placeholder="Password" required />
        <button type="submit">{{ authMode === 'login' ? 'Log in' : 'Register' }}</button>
      </form>
      <button class="link" @click="authMode = authMode === 'login' ? 'register' : 'login'">
        {{ authMode === 'login' ? 'Need an account? Register' : 'Already registered? Log in' }}
      </button>
      <p class="hint">Seeded demo login is prefilled — run <code>npm run db:seed</code> first.</p>
    </section>

    <section v-else>
      <div class="toolbar">
        <select v-model="selectedProjectId" @change="loadBoard">
          <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
        <form @submit.prevent="addProject">
          <input v-model="newProject" placeholder="New project name" />
          <button type="submit">Add project</button>
        </form>
        <form @submit.prevent="addTask">
          <input v-model="newTask" placeholder="New task title" />
          <button type="submit" :disabled="!selectedProjectId">Add task</button>
        </form>
      </div>

      <p v-if="!projects.length" class="hint">No projects yet — create your first one above.</p>

      <div class="board">
        <div v-for="col in columns" :key="col.status" class="column">
          <h3>{{ col.label }} ({{ byStatus[col.status].length }})</h3>
          <article v-for="task in byStatus[col.status]" :key="task.id" class="card task">
            <strong>{{ task.title }}</strong>
            <span class="badge">{{ task.priority }}</span>
            <div class="actions">
              <button v-for="target in columns.filter(c => c.status !== task.status)" :key="target.status"
                @click="move(task, target.status)">→ {{ target.label }}</button>
              <button @click="remove(task)">Delete</button>
            </div>
          </article>
        </div>
      </div>
    </section>
  </main>
</template>
