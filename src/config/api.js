/**
 * Base URL of the TODOLISTAPI backend.
 *
 * The React Native app hardcoded this to a LAN IP:
 *   export const BASE_URL = "http://192.168.18.62:5000/api";
 *
 * On the web the same value is kept as the default, but it is now overridable
 * through a Vite env var so the build can point at a different host without a
 * code change. Set VITE_API_BASE_URL in .env — see .env.example.
 *
 * NOTE: the backend enables CORS with AllowAnyOrigin/AnyHeader/AnyMethod, so
 * browser requests from any origin are accepted as-is. If you serve this app
 * over HTTPS you must also serve the API over HTTPS, otherwise the browser
 * will block the request as mixed content.
 */
export const BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://192.168.56.1:5299/api';

export default BASE_URL;
