/// <reference types="vite/client" />
export {};
declare global {
  type TreeNode = { name:string; path:string; type:'file'|'folder'; children?:TreeNode[] };
  type ProjectInfo = { path:string; name:string; version:string; framework:string; scripts:Record<string,string>; packageManager:'npm'|'pnpm'|'yarn'|'unknown'; git:boolean; tree:TreeNode[] };
  type GitFile = { status:string; indexStatus:string; worktreeStatus:string; path:string; staged:boolean; untracked:boolean };
  type GitCommit = { hash:string; shortHash:string; author:string; date:string; subject:string };
  interface Window { tapwebBuilder: {
    selectProject():Promise<ProjectInfo|null>; openProjectPath(path:string):Promise<ProjectInfo>;
    runProject(projectPath:string,script:string):Promise<{ok:boolean;message?:string}>; stopProject():Promise<{ok:boolean}>; installDependencies(projectPath:string):Promise<{ok:boolean;message?:string}>; ping():Promise<{ok:boolean;version:string}>;
    gitStatus(projectPath:string):Promise<{branch:string;files:GitFile[];ahead:number;behind:number}>;
    gitBranches(projectPath:string):Promise<{current:string;branches:string[]}>; gitHistory(projectPath:string):Promise<GitCommit[]>;
    gitDiff(projectPath:string,filePath:string,staged?:boolean):Promise<string>; gitStage(projectPath:string,filePaths:string[]):Promise<{ok:boolean}>; gitUnstage(projectPath:string,filePaths:string[]):Promise<{ok:boolean}>;
    gitCommit(projectPath:string,message:string):Promise<{ok:boolean;output:string}>; gitPull(projectPath:string):Promise<{ok:boolean;output:string}>; gitPush(projectPath:string):Promise<{ok:boolean;output:string}>;
    gitSwitchBranch(projectPath:string,branch:string):Promise<{ok:boolean;output:string}>; gitCreateBranch(projectPath:string,branch:string):Promise<{ok:boolean;output:string}>; gitRestorePoint(projectPath:string):Promise<{ok:boolean;output:string}>;
    readFile(filePath:string):Promise<string>; writeFile(filePath:string,content:string):Promise<{ok:boolean}>;
    onLog(callback:(line:string)=>void):()=>void; onPreviewUrl(callback:(url:string)=>void):()=>void;
  }}
}
