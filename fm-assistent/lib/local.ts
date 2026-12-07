// Lokale modus: de site draait alleen op deze pc (127.0.0.1) en heeft dan geen inlog nodig.
// Werkt nooit op Vercel, ook niet als de variabele daar per ongeluk staat.
export const localMode = () => process.env.FM_LOCAL_ONLY === "1" && !process.env.VERCEL;

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
export const isLocalHost = (host: string | null) => !!host && LOCAL_HOSTS.has(host.replace(/:\d+$/, ""));
