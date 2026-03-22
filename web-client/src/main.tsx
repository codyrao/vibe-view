import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Polyfill Object.hasOwn for browsers that don't support it (ES2022)
if (!Object.hasOwn) {
  (Object as any).hasOwn = function (obj: object, prop: string | symbol) {
    return Object.prototype.hasOwnProperty.call(obj, prop);
  };
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
