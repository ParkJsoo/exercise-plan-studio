import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import './style.css';
import { Session, RequireReport, RequireConsent } from './Session';
import { HomePage } from './pages/HomePage';
import { ReportPage } from './pages/ReportPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { ConsultationPage } from './pages/ConsultationPage';
import { PlanPage } from './pages/PlanPage';

const router = createBrowserRouter([{
  Component: Session,
  children: [
    { index: true, Component: HomePage },
    { Component: RequireConsent, children: [
      { path: 'report', Component: ReportPage },
      { Component: RequireReport, children: [
        { path: 'analysis', Component: AnalysisPage },
        { path: 'consult', Component: ConsultationPage },
        { path: 'plan', Component: PlanPage },
        { path: 'plan/options', Component: PlanPage },
        { path: 'plan/adjust', Component: PlanPage },
        { path: 'plan/week', Component: PlanPage },
        { path: 'plan/delivery', Component: PlanPage },
      ] },
    ] },
    { path: '*', element: <Navigate to="/" replace/> },
  ],
}]);

createRoot(document.getElementById('root')!).render(<RouterProvider router={router} useTransitions={false}/>);
