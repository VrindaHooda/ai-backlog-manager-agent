declare module "./backlogAgent.js" {
  export class BacklogAgent {
    constructor(...args: any[]);
    fetch(request: Request): Promise<Response>;
  }
}
