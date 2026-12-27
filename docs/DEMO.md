# Agent Head Office in 30 seconds

[Watch the captioned demo (MP4)](./screenshots/agent-head-office.mp4) · [Installation options](./INSTALLATION.md)

**Can you spot the failed tool call?** Follow a simulated e-commerce team as it works on duplicate webhook deliveries. The clip replays 43 simulator events in the v1.1.1 interface. Its nine agents, token counts, costs and outcomes are examples.

## Try it from source

Use Git, Node.js 22.5+ and npm 10+ with a WebGL2 browser. For a sample-only recording, use a clean OS account without agent logs or running agent processes. A browser profile alone cannot isolate server-side discovery.

```sh
git clone --branch v1.1.1 --depth 1 https://github.com/Huseyinpehlivan/agent-head-office.git
cd agent-head-office
npm ci
npm run build
npm start
```

1. Open [the dashboard](http://127.0.0.1:1453). Look for **PehlivanCore HeadOffice** in the header. Select **Office Simulation** once. No API key, hooks or log import is needed.
2. Choose **ecommerce-platform** if another session is selected. Watch the desks fill up. Click an agent to open the Inspector.
3. Around 12 seconds, open **Agent Flow Graph**. Follow one branch from the manager to a tool.
4. Switch to **Parallel Timeline** to compare overlapping tasks. After 26 seconds, check **Analytics & Charts** for the failed call. Use **Event Stream** to investigate the error.
5. Press Ctrl+C in the server terminal. If the dashboard never loads, check [server health](http://127.0.0.1:1453/api/health). If port 1453 is occupied, run `npm start -- --port 1454` and use port 1454 in both URLs.

| 3D office | Agent flow |
| --- | --- |
| ![Simulated agents at desks](screenshots/demo-office.png) | ![Manager, agents and tool calls](screenshots/demo-flow.png) |
| Parallel timeline | End-of-run analytics |
| ![Task intervals by agent](screenshots/demo-timeline.png) | ![Simulated tool usage and failure count](screenshots/demo-analytics.png) |

[Report a reproducible problem](https://github.com/Huseyinpehlivan/agent-head-office/issues/new) with your OS, Node and npm versions, browser, first failing step, expected result and redacted error. Please omit private paths, prompts, credentials and session exports.
