import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '@/layouts/AppLayout';

// The desk is a single page; it switches between its six views with hash routing (#dashboard,
// #calendar, …) internally, exactly as the original workbook app did.
const WorkdeskPage = lazy(() => import('@/pages/WorkdeskPage'));

const page = (el: React.ReactNode) => <Suspense fallback={<div className="h-64" />}>{el}</Suspense>;

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: page(<WorkdeskPage />) },
      { path: '*', element: page(<WorkdeskPage />) },
    ],
  },
]);
