import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './utils.css';

/**
 * Регистрация service worker — офлайн-режим и установка приложения (PWA).
 *
 * Только production-сборка: в dev-сервере Vite файл sw.js не собирается, а
 * горячая перезагрузка модулей и кэш из-под service worker только мешают.
 * Адрес берётся от base (на GitHub Pages — /cooking-timer/sw.js), поэтому
 * scope worker-а совпадает с каталогом сайта; сам адрес и путь собирает
 * vite.config.mjs (плагин kitchen-timer:service-worker).
 */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      // Ошибку не показываем: без service worker приложение работает как обычный сайт.
      .catch(() => {});
  });
}

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
