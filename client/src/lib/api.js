import axios from 'axios';
import { useAuth } from '@/stores/auth';

export const api = axios.create({ baseURL: '/api', timeout: 20_000 });

api.interceptors.request.use((request) => {
  const { token } = useAuth.getState();
  if (token) request.headers.Authorization = `Bearer ${token}`;
  return request;
});

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const { response } = error;
    const problem = new Error(
      response?.data?.error?.message ??
        (response ? 'The server could not handle that. Try again.' : 'Cannot reach the server. Check your connection.'),
    );
    problem.status = response?.status;
    problem.code = response?.data?.error?.code;
    if (problem.code === 'INVALID_TOKEN') useAuth.getState().clear();
    return Promise.reject(problem);
  },
);
