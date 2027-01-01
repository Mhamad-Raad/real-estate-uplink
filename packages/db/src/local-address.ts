const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

// A connection string can name its server in the query too (`?host=…`), which wins over the host
// part, so such an address never counts as local.
const HOST_PARAMS = ['host', 'hostaddr'];

/** Whether a server's address (database, storage, mail) is on this computer. */
export const isLocalAddress = ({ hostname, searchParams }: URL) =>
  LOCAL_HOSTS.has(hostname) && !HOST_PARAMS.some((name) => searchParams.has(name));
