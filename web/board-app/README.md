# سبورة المكالمة (Excalidraw)

صفحة صغيرة بتعرض Excalidraw (رخصة MIT) جوّه المكالمة على نفس النطاق.
الحالة بتتحفظ في localStorage باسم الغرفة، فكل حصة ليها سبورتها وبتفضل في حدودها.

## البناء والنشر
```
cd web/board-app
npm install
npm run build          # يطلع dist بمسار /board/
# الناتج بيتنسخ في مجلد النشر:
cp -r dist/* /tmp/site/board/
```
صفحة المكالمة (`web/call.html`) بتفتح `/board/#<room>` جوّه iframe نفس-الأصل،
والدوسات بتمشي من الطالب للمضيف عبر قناة البيانات (pointerdown/move/up).
