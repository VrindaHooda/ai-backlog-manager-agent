declare module "./backlogAgent" {
  export class BacklogAgent {
    cleanup(): Promise<any>;
    fetch(request: Request): Promise<Response>;
  }
}