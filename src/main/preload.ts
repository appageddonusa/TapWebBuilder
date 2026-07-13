import { contextBridge, ipcRenderer } from 'electron';
export type TreeNode = { name:string; path:string; type:'file'|'folder'; children?:TreeNode[] };
export type ProjectInfo = { path:string; name:string; version:string; framework:string; scripts:Record<string,string>; packageManager:'npm'|'pnpm'|'yarn'|'unknown'; git:boolean; tree:TreeNode[] };
contextBridge.exposeInMainWorld('tapwebBuilder', {
  selectProject: ():Promise<ProjectInfo|null> => ipcRenderer.invoke('project:select'),
  openProjectPath: (projectPath:string):Promise<ProjectInfo> => ipcRenderer.invoke('project:open-path', projectPath),
  runProject: (projectPath:string, script:string) => ipcRenderer.invoke('project:run', projectPath, script),
  stopProject: () => ipcRenderer.invoke('project:stop'),
  installDependencies: (projectPath:string) => ipcRenderer.invoke('project:install', projectPath),
  ping: () => ipcRenderer.invoke('builder:ping'),
  readFile: (filePath:string):Promise<string> => ipcRenderer.invoke('file:read', filePath),
  gitStatus: (projectPath:string) => ipcRenderer.invoke('git:status', projectPath),
  gitDiff: (projectPath:string,filePath:string) => ipcRenderer.invoke('git:diff', projectPath,filePath),
  gitCommit: (projectPath:string,message:string) => ipcRenderer.invoke('git:commit', projectPath,message),
  gitPull: (projectPath:string) => ipcRenderer.invoke('git:pull', projectPath),
  gitPush: (projectPath:string) => ipcRenderer.invoke('git:push', projectPath),
  gitRestorePoint: (projectPath:string) => ipcRenderer.invoke('git:restore-point', projectPath),
  writeFile: (filePath:string, content:string):Promise<{ok:boolean}> => ipcRenderer.invoke('file:write', filePath, content),
  onLog: (callback:(line:string)=>void) => { const listener=(_e:Electron.IpcRendererEvent,line:string)=>callback(line); ipcRenderer.on('project:log',listener); return ()=>ipcRenderer.removeListener('project:log',listener); },
  onPreviewUrl: (callback:(url:string)=>void) => { const listener=(_e:Electron.IpcRendererEvent,url:string)=>callback(url); ipcRenderer.on('project:preview-url',listener); return ()=>ipcRenderer.removeListener('project:preview-url',listener); }
});
