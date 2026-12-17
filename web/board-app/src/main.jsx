import React from 'react';
import { createRoot } from 'react-dom/client';
import ExcalidrawLib from '@excalidraw/excalidraw/dist/excalidraw.production.min.js';

// سبورة الرسم جوّه المكالمة: Excalidraw مفتوح المصدر (MIT) — رسم حر، كتابة، وتصدير صورة.
// الحالة بتتحفظ في التخزين المحلي للمتصفح بس، وباسم الغرفة، فبتفضل في حدود الحصة وبس.
const Excalidraw = ExcalidrawLib.Excalidraw || ExcalidrawLib.default || ExcalidrawLib;

function App() {
    const room = (location.hash || '').replace('#', '') || 'local';
    const storeKey = 'er4.board.' + room;
    let initial = null;
    try { initial = JSON.parse(localStorage.getItem(storeKey) || 'null'); } catch (e) { initial = null; }
    return (
        <div style={{ position: 'absolute', inset: 0 }}>
            <Excalidraw
                theme="dark"
                langCode="ar-SA"
                initialData={initial || undefined}
                onChange={(elements, state) => {
                    try { localStorage.setItem(storeKey, JSON.stringify({ elements, appState: { viewBackgroundColor: state.viewBackgroundColor } })); } catch (e) { /* ممتلئ أو مقفول */ }
                }}
            />
        </div>
    );
}

createRoot(document.getElementById('root')).render(<App />);
