/// <reference types="vite/client" />
export {};
declare global {
  type TreeNode = { name:string; path:string; type:'file'|'folder'; children?:TreeNode[] };
  type ProjectInfo = { path:string; name:string; version:string; framework:string; scripts:Record<string,string>; packageManager:'npm'|'pnpm'|'yarn'|'unknown'; git:boolean; tree:TreeNode[] };
  interface Window { tapwebBuilder: {
    selectProject():Promise<ProjectInfo|null>; openProjectPath(path:string):Promise<ProjectInfo>;
    runProject(projectPath:string,script:string):Promise<{ok:boolean;message?:string}>; stopProject():Promise<{ok:boolean}>; installDependencies(projectPath:string):Promise<{ok:boolean;message?:string}>; ping():Promise<{ok:boolean;version:string}>;
    gitStatus(projectPath:string):Promise<{branch:string;files:{status:string;path:string}[]}>; gitDiff(projectPath:string,filePath:string):Promise<string>; gitCommit(projectPath:string,message:string):Promise<{ok:boolean;output:string}>; gitPull(projectPath:string):Promise<{ok:boolean;output:string}>; gitPush(projectPath:string):Promise<{ok:boolean;output:string}>; gitRestorePoint(projectPath:string):Promise<{ok:boolean;output:string}>;
    readFile(filePath:string):Promise<string>; writeFile(filePath:string,content:string):Promise<{ok:boolean}>;
    onLog(callback:(line:string)=>void):()=>void; onPreviewUrl(callback:(url:string)=>void):()=>void;
  }}
}
