import './index.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { Toaster } from 'sonner';
import { App } from '@/App';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Let requests run without a connection, so the service worker can answer them.
      networkMode: 'offlineFirst',
      staleTime: 5_000,
      // Trying again does not help when the request itself is wrong.
      retry: (count, error) => count < 2 && !(error.status >= 400 && error.status < 500),
    },
  },
});

// Not in development, where saved files would hide code changes.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><App /></BrowserRouter>
      <Toaster theme="light" position="top-center" richColors />
    </QueryClientProvider>
  </StrictMode>,
);
