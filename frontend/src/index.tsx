import React from 'react';
import ReactDOM from 'react-dom/client';
import { AutoNavigator } from './components/AutoNavigator';
import { DemoBank } from './components/DemoBank';
import { useAutoRecorder } from './hooks/useAutoRecorder';

const DEMO_USER_ID = 'demo-user-1';

const App: React.FC = () => {
  useAutoRecorder(DEMO_USER_ID);

  return (
    <>
      {/* Demo bank application — simulates the real bank UI */}
      <DemoBank />

      {/* AutoNavigator panel — overlays on top (fixed position, right side) */}
      <AutoNavigator />
    </>
  );
};

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
