import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { loadRemoteMails } from './remote';

// 先從 Cloudflare D1 載入信件（失敗則用本機資料），再載入介面，確保各模組讀到的是資料庫內容
loadRemoteMails().then(async () => {
  // 部署剛換版時舊頁面可能抓不到新檔名，自動重新整理一次
  const { default: App } = await import('./App').catch((e) => {
    if (!sessionStorage.getItem('rework.reloaded')) { sessionStorage.setItem('rework.reloaded', '1'); location.reload(); }
    throw e;
  });
  sessionStorage.removeItem('rework.reloaded');
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
