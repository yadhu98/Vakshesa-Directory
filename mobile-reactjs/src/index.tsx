import React from 'react';
import ReactDOM from 'react-dom/client';
// First, so the browser's early "install app" event is not missed.
import './install/installState';
import './theme/theme.css';
import './index.css';
import App from './App';
import { ThemeProvider } from './theme/ThemeProvider';
import reportWebVitals from './reportWebVitals';

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
