import axios from 'axios';

const apiOrigin = import.meta.env.VITE_API_ORIGIN?.replace(/\/+$/, '');

const api = axios.create({
  baseURL: apiOrigin
    ? `${apiOrigin}/api`
    : import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

// Attach the JWT to every call; bounce to login when it expires.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('reqflow_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && window.location.pathname !== '/login') {
      localStorage.removeItem('reqflow_token');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export function apiError(err, fallback = 'Something went wrong') {
  const e = err?.response?.data?.error;
  if (!e) return err?.message === 'Network Error' ? 'Cannot reach the ReqFlow API. Is the server running?' : fallback;
  if (e.code === 'VALIDATION_ERROR' && Array.isArray(e.details) && e.details.length) {
    return e.details.map((d) => d.message).join('. ');
  }
  return e.message || fallback;
}

export default api;
