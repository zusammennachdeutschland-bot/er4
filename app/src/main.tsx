import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './App';
import './style.css';
import './expressive.css';
import './expressive2.css';
import { markReady } from './updater';

// رجوع من جوجل على الويب: التوكن بييجي في الـhash، والراوتر بيمسحه أول ما يشتغل.
// فبنحفظه هنا قبل أي رسم، وبعدين sync-drive بيقراه ويكمّل المزامنة.
if (typeof window !== 'undefined' && /(id_token|access_token)=/.test(window.location.hash)) {
    try { sessionStorage.setItem('er4.gsign.ret', window.location.hash); } catch { /* ignore */ }
}

// «التحديث جاهز» لازم يتقال للبلجن على طول قبل أي رسم — لو اتأخر البلجن بيرجّع النسخة القديمة لوحده.
void markReady();

createRoot(document.getElementById('root')!).render(<HashRouter><App /></HashRouter>);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => { void navigator.serviceWorker.register('sw.js'); });
}
