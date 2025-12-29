import { Agent, callable } from "agents";

export class BacklogAgent extends Agent {

async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/cleanup") {
      return Response.json(await this.cleanup());
    }

    return new Response("Not found", { status: 404 });
}

  onStart() {
    // initialize persistent memory if empty
    if (!this.state.lastCleanup) {
      this.setState({
        lastCleanup: null,
        closedIssues: [],
      });
    }
  }

  @callable()
  async cleanup() {
    const issues = await this.fetchIssues();
    const closed = [];

    for (const issue of issues) {
      const decision = await this.shouldClose(issue);

      if (decision.close) {
        closed.push({
          id: issue.id,
          title: issue.title,
          reason: decision.reason,
        });
      }
    }

    this.setState({
      ...this.state,
      lastCleanup: new Date().toISOString(),
      closedIssues: [...this.state.closedIssues, ...closed],
    });

    return {
      status: "success",
      cleanedAt: this.state.lastCleanup,
      closedCount: closed.length,
      closed,
    };
  }

  async fetchIssues() {
    const issues = await import("./mockIssues.json");
    return issues.default;
  }

async shouldClose(issue) {
    // keep the simple rules you already had
    if (issue.assignee) return { close: false };
    if (issue.priority === "high") return { close: false };

    // TEMP: no AI call in local dev, just close low-priority issues
    const shouldClose = issue.priority === "low";

    return {
        close: shouldClose,
        reason: "Stubbed decision in local dev (no AI call).",
    };
}

}