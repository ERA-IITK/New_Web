import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './site/App.jsx';
import './site/styles.css';
import { countVisits } from './utils/countVisit.js';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
countVisits();
