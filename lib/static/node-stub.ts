/**
 * Stand-in for Node-only modules (fs, dns, net, pg …) in the browser build.
 * Code paths that need them are never taken there; if one is, it fails loudly.
 */
const unavailable: Record<string, unknown> = new Proxy(
  {},
  {
    get: (_t, prop) => {
      if (prop === "__esModule") return false;
      return () => {
        throw new Error(`${String(prop)} is not available in the browser version of Cortex`);
      };
    },
  },
);
export default unavailable;
