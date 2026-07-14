import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

let mainWindow: BrowserWindow | null = null;
let selectedProject: string | null = null;
let projectProcess: ChildProcess | null = null;

function send(channel: string, value: string) { mainWindow?.webContents.send(channel, value); }
function detectPreviewUrl(line: string) {
  const clean = line.replace(/\u001b\[[0-9;]*m/g, '');
  const matches = clean.match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|(?:10|192\.168)\.\d{1,3}\.\d{1,3}\.\d{1,3}):\d+(?:\/[^\s]*)?/gi);
  if (!matches?.length) return;
  const preferred = matches.find(url => /localhost|127\.0\.0\.1|\[::1\]/i.test(url)) ?? matches[0];
  const normalized = preferred.replace('0.0.0.0', 'localhost').replace('[::1]', 'localhost');
  send('project:log', `Preview detected: ${normalized}\n`);
  send('project:preview-url', normalized);
}

async function exists(filePath: string) { return fs.access(filePath).then(() => true).catch(() => false); }

async function readTree(root: string, current = root, depth = 0): Promise<Array<{ name: string; path: string; type: 'file'|'folder'; children?: any[] }>> {
  if (depth > 3) return [];
  const ignored = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.vite']);
  const entries = await fs.readdir(current, { withFileTypes: true });
  const result = [] as Array<{ name: string; path: string; type: 'file'|'folder'; children?: any[] }>;
  for (const entry of entries.sort((a,b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))) {
    if (ignored.has(entry.name)) continue;
    const fullPath = path.join(current, entry.name);
    if (entry.isDirectory()) result.push({ name: entry.name, path: fullPath, type: 'folder', children: await readTree(root, fullPath, depth + 1) });
    else result.push({ name: entry.name, path: fullPath, type: 'file' });
  }
  return result;
}

async function readProject(projectPath: string) {
  const packageJsonPath = path.join(projectPath, 'package.json');
  const raw = await fs.readFile(packageJsonPath, 'utf8');
  const packageJson = JSON.parse(raw) as { name?: string; version?: string; scripts?: Record<string, string>; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const allDeps = { ...packageJson.dependencies, ...packageJson.devDependencies };
  let framework = 'Node project';
  if (allDeps.vite) framework = allDeps.react ? 'React + Vite' : allDeps.vue ? 'Vue + Vite' : 'Vite';
  else if (allDeps.next) framework = 'Next.js';
  else if (allDeps['@angular/core']) framework = 'Angular';
  else if (allDeps.vue) framework = 'Vue';
  else if (allDeps.electron) framework = allDeps.react ? 'Electron + React' : 'Electron';

  const packageManager = await exists(path.join(projectPath, 'pnpm-lock.yaml')) ? 'pnpm' : await exists(path.join(projectPath, 'yarn.lock')) ? 'yarn' : await exists(path.join(projectPath, 'package-lock.json')) ? 'npm' : 'unknown';
  const git = await exists(path.join(projectPath, '.git'));
  const tree = await readTree(projectPath);
  return { path: projectPath, name: packageJson.name ?? path.basename(projectPath), version: packageJson.version ?? '0.0.0', framework, scripts: packageJson.scripts ?? {}, packageManager, git, tree };
}

function executableFor(packageManager: string) {
  if (packageManager === 'pnpm') return 'pnpm';
  if (packageManager === 'yarn') return 'yarn';
  return 'npm';
}

function quoteWindowsArgument(value: string) {
  if (/^[A-Za-z0-9_./:@\\-]+$/.test(value)) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

function spawnProjectCommand(command: string, args: string[]) {
  const common = {
    cwd: selectedProject ?? undefined,
    shell: false,
    env: { ...process.env, FORCE_COLOR: '0' },
    windowsHide: true,
  };

  if (process.platform !== 'win32') return spawn(command, args, common);

  const commandProcessor = process.env.ComSpec || 'C:\\Windows\\System32\\cmd.exe';
  const commandLine = [command, ...args].map(quoteWindowsArgument).join(' ');
  return spawn(commandProcessor, ['/d', '/q', '/c', commandLine], common);
}


function gitExec(args: string[]): Promise<string> {
  const cwd = selectedProject;
  if (!cwd) return Promise.reject(new Error('No project selected.'));
  return new Promise((resolve,reject)=>{
    execFile('git', args, { cwd, windowsHide:true, maxBuffer:4_000_000 }, (error: Error | null, stdout: string, stderr: string)=>{
      if(error) reject(new Error((stderr||error.message).trim())); else resolve(stdout.trim());
    });
  });
}

async function gitStatus() {
  const branch = await gitExec(['branch','--show-current']).catch(()=> '');
  const raw = await gitExec(['status','--porcelain=v1']);
  const files = raw ? raw.split(/\r?\n/).filter(Boolean).map(line => {
    const indexStatus = line[0] ?? ' ';
    const worktreeStatus = line[1] ?? ' ';
    const rawPath = line.slice(3).trim();
    const filePath = rawPath.includes(' -> ') ? rawPath.split(' -> ').pop()! : rawPath;
    return {
      status: `${indexStatus}${worktreeStatus}`,
      indexStatus,
      worktreeStatus,
      path: filePath,
      staged: indexStatus !== ' ' && indexStatus !== '?',
      untracked: indexStatus === '?' && worktreeStatus === '?',
    };
  }) : [];
  const aheadBehind = await gitExec(['rev-list','--left-right','--count','HEAD...@{upstream}']).catch(()=> '0\t0');
  const [behind='0', ahead='0'] = aheadBehind.split(/\s+/);
  return { branch: branch || 'detached', files, ahead: Number(ahead)||0, behind: Number(behind)||0 };
}

async function gitBranches() {
  const current = await gitExec(['branch','--show-current']).catch(()=> '');
  const raw = await gitExec(['for-each-ref','--format=%(refname:short)','refs/heads']);
  return { current: current || 'detached', branches: raw ? raw.split(/\r?\n/).filter(Boolean) : [] };
}

async function gitHistory() {
  const raw = await gitExec(['log','-n','30','--date=iso-strict','--pretty=format:%H%x1f%h%x1f%an%x1f%ad%x1f%s']);
  return raw ? raw.split(/\r?\n/).map(line => {
    const [hash, shortHash, author, date, subject] = line.split('\x1f');
    return { hash, shortHash, author, date, subject };
  }) : [];
}


async function stopProjectProcess() {
  if (!projectProcess?.pid) return;
  const pid = projectProcess.pid;
  if (process.platform === 'win32') {
    await new Promise<void>((resolve) => {
      const killer = spawn('taskkill.exe', ['/pid', String(pid), '/t', '/f'], { windowsHide: true });
      killer.once('exit', () => resolve());
      killer.once('error', () => resolve());
    });
  } else {
    projectProcess.kill('SIGTERM');
  }
  projectProcess = null;
}

async function runCommand(command: string, args: string[]) {
  if (!selectedProject) throw new Error('No project selected.');
  await stopProjectProcess();
  send('project:log', `\nStarting in: ${selectedProject}\nCommand: ${command} ${args.join(' ')}\n`);
  projectProcess = spawnProjectCommand(command, args);
  send('project:log', `Process created${projectProcess.pid ? ` (PID ${projectProcess.pid})` : ''}. Waiting for output...\n`);
  const handle = (data: Buffer) => { const text = data.toString(); send('project:log', text); detectPreviewUrl(text); };
  projectProcess.stdout?.on('data', handle);
  projectProcess.stderr?.on('data', handle);
  projectProcess.on('error', error => {
    send('project:log', `\nUnable to start process: ${error.message}\n`);
    projectProcess = null;
  });
  projectProcess.on('exit', code => { send('project:log', `\nProcess exited with code ${code ?? 'unknown'}.\n`); projectProcess = null; });
}

async function createWindow() {
  mainWindow = new BrowserWindow({ width: 1500, height: 960, minWidth: 1050, minHeight: 700, backgroundColor: '#08110d', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  if (!app.isPackaged) await mainWindow.loadURL('http://localhost:5173'); else await mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
}

ipcMain.handle('project:select', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
  if (result.canceled || !result.filePaths[0]) return null;
  selectedProject = result.filePaths[0];
  try { return await readProject(selectedProject); } catch { selectedProject = null; throw new Error('This folder does not contain a readable package.json file.'); }
});
ipcMain.handle('project:open-path', async (_event, projectPath: string) => { selectedProject = projectPath; return readProject(projectPath); });
ipcMain.handle('builder:ping', async () => ({ ok:true, version:'Developer Preview 0.4.5' }));
ipcMain.handle('project:run', async (_event, projectPath: string, script: string) => {
  selectedProject = projectPath;
  if (!selectedProject) return { ok:false, message:'Choose a project first.' };
  if (!/^[A-Za-z0-9:_-]+$/.test(script)) return { ok:false, message:'That script name is not supported.' };
  try {
    const project = await readProject(selectedProject);
    await runCommand(executableFor(project.packageManager), ['run', script]);
    return { ok:true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to start project.';
    send('project:log', `\nUnable to start process: ${message}\n`);
    return { ok:false, message };
  }
});
ipcMain.handle('project:install', async (_event, projectPath: string) => {
  selectedProject = projectPath;
  if (!selectedProject) return { ok:false, message:'Choose a project first.' };
  try {
    const project = await readProject(selectedProject);
    await runCommand(executableFor(project.packageManager), ['install']);
    return { ok:true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to install dependencies.';
    send('project:log', `\nUnable to start install: ${message}\n`);
    return { ok:false, message };
  }
});
ipcMain.handle('project:stop', async () => { await stopProjectProcess(); return { ok:true }; });

ipcMain.handle('git:status', async (_event, projectPath:string) => { selectedProject=projectPath; return gitStatus(); });
ipcMain.handle('git:branches', async (_event, projectPath:string) => { selectedProject=projectPath; return gitBranches(); });
ipcMain.handle('git:history', async (_event, projectPath:string) => { selectedProject=projectPath; return gitHistory(); });
ipcMain.handle('git:diff', async (_event, projectPath:string, filePath:string, staged=false) => { selectedProject=projectPath; return gitExec(staged ? ['diff','--cached','--',filePath] : ['diff','--',filePath]); });
ipcMain.handle('git:stage', async (_event, projectPath:string, filePaths:string[]) => { selectedProject=projectPath; if(!filePaths.length) return {ok:true}; await gitExec(['add','--',...filePaths]); return {ok:true}; });
ipcMain.handle('git:unstage', async (_event, projectPath:string, filePaths:string[]) => { selectedProject=projectPath; if(!filePaths.length) return {ok:true}; await gitExec(['restore','--staged','--',...filePaths]).catch(()=>gitExec(['reset','HEAD','--',...filePaths])); return {ok:true}; });
ipcMain.handle('git:commit', async (_event, projectPath:string, message:string) => { selectedProject=projectPath; if(!message.trim()) throw new Error('Commit message required.'); const out=await gitExec(['commit','-m',message.trim()]); return {ok:true,output:out}; });
ipcMain.handle('git:pull', async (_event, projectPath:string) => { selectedProject=projectPath; return {ok:true,output:await gitExec(['pull','--ff-only'])}; });
ipcMain.handle('git:push', async (_event, projectPath:string) => { selectedProject=projectPath; return {ok:true,output:await gitExec(['push'])}; });
ipcMain.handle('git:switch-branch', async (_event, projectPath:string, branch:string) => { selectedProject=projectPath; if(!/^[A-Za-z0-9._\/-]+$/.test(branch)) throw new Error('Invalid branch name.'); return {ok:true,output:await gitExec(['switch',branch])}; });
ipcMain.handle('git:create-branch', async (_event, projectPath:string, branch:string) => { selectedProject=projectPath; if(!/^[A-Za-z0-9._\/-]+$/.test(branch)) throw new Error('Invalid branch name.'); return {ok:true,output:await gitExec(['switch','-c',branch])}; });
ipcMain.handle('git:restore-point', async (_event, projectPath:string) => { selectedProject=projectPath; await gitExec(['add','-A']); const msg=`TapWeb Builder restore point ${new Date().toISOString()}`; const out=await gitExec(['commit','-m',msg]).catch(e=>String(e.message).includes('nothing to commit')?'Nothing to commit.':Promise.reject(e)); return {ok:true,output:out}; });

ipcMain.handle('file:read' , async (_event, filePath: string) => {
  if (!selectedProject || !path.resolve(filePath).startsWith(path.resolve(selectedProject))) throw new Error('File is outside the selected project.');
  const stat = await fs.stat(filePath);
  if (stat.size > 2_000_000) throw new Error('File is too large to edit in Builder.');
  return fs.readFile(filePath, 'utf8');
});
ipcMain.handle('file:write', async (_event, filePath: string, content: string) => {
  if (!selectedProject || !path.resolve(filePath).startsWith(path.resolve(selectedProject))) throw new Error('File is outside the selected project.');
  await fs.writeFile(filePath, content, 'utf8');
  return { ok: true };
});


app.whenReady().then(createWindow).catch(error => console.error('Unable to create Builder window:', error));
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) void createWindow(); });

