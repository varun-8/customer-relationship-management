import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';
import './styles/premium.css';
import './styles/forms.css';
import './styles/tables.css';
import './styles/pages-polish.css';
import './styles/settings.css';
import './styles/customer-detail.css';
import './styles/sidebar.css';

// Apply cached performance mode synchronously before React renders to avoid blur/animation flash on low-end PCs
try {
  const cachedPerf = localStorage.getItem('vasantham_perf_mode');
  if (cachedPerf === 'lite' || cachedPerf === 'standard') {
    document.documentElement.setAttribute('data-perf-mode', cachedPerf);
  }
} catch { /* ignore */ }

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
