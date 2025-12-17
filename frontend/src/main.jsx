import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'

// Error Trap: Catch errors and display them
window.onerror = function (message, source, lineno, colno, error) {
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML += `<div style="color:red; padding:20px; border:1px solid red; background:#fff0f0;">
        <h3>Client Error:</h3>
        <p>${message}</p>
        <pre>${error?.stack || 'No stack'}</pre>
        <p>Source: ${source}:${lineno}</p>
      </div>`;
  }
};

try {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <BrowserRouter>
      <App />
    </BrowserRouter>
  )
} catch (e) {
  console.error("Mount Error:", e);
  document.body.innerHTML += `<div style="color:red; padding:20px;"><h1>Mount Error</h1><p>${e.message}</p></div>`;
}
