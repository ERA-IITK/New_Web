import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './site/App.jsx';
import './site/styles.css';
import CrashMessage from './utils/CrashMessage.jsx';
import { countVisits } from './utils/countVisit.js';
import { moveToHttps } from './utils/moveToHttps.js';

moveToHttps();
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CrashMessage><App /></CrashMessage>
  </React.StrictMode>,
);
countVisits();
