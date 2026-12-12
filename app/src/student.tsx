import './style.css';
import './i18n.extra';
import { createRoot } from 'react-dom/client';
import { StudentApp } from './games/StudentApp';
const m = /^\/[pt]\/([a-z0-9]{10})/.exec(location.pathname);
createRoot(document.getElementById('root')!).render(m ? <StudentApp id={m[1]} /> : <p style={{ padding: 20 }}>Spielen</p>);
