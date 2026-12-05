const [command, ...args] = process.argv.slice(2);
if (args.includes("--include-drafts")) process.env.BATTLURIA_INCLUDE_DRAFTS = "1";

const cli = args.filter(arg => arg !== "--include-drafts");
const portIndex = cli.indexOf("--port");
const hostIndex = cli.indexOf("--host");
const port = portIndex === -1 ? undefined : Number(cli[portIndex + 1]);
const host = hostIndex === -1 ? undefined : cli[hostIndex + 1] ?? true;
const serverOptions = { port, host };

const { build, createServer, preview } = await import("vite");

switch (command) {
  case "dev": {
    const server = await createServer({ server: serverOptions });
    await server.listen();
    server.printUrls();
    break;
  }
  case "preview": {
    await build();
    const server = await preview({ preview: serverOptions });
    server.printUrls();
    break;
  }
  case "build":
    await build();
    break;
  default:
    throw new Error("Use dev, preview or build.");
}
