import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import UpdateNotice from './UpdateNotice';
import './recruit.css';
import CrashMessage from '../utils/CrashMessage';
import { moveToHttps } from '../utils/moveToHttps';

moveToHttps();
// Another website could show the portal inside itself and trick people into clicking. Then only a link is shown.
const alone = window.top === window.self;
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {alone ? <><UpdateNotice /><CrashMessage><App /></CrashMessage></> : <main className="page narrow"><p><a href="/recruit/" target="_blank" rel="noreferrer">Open the recruitment portal</a></p></main>}
  </React.StrictMode>,
);
