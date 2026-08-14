# R2 Football Games — World Update

الإصدار يحافظ على محرك R2 القديم ويضيف طبقة Ultimate Team والتقدم والنشاط والسوق والمكافآت.

## الملفات
- `index.html` الواجهة
- `styles.css` التصميم
- `data.js` قاعدة اللاعبين والأحداث
- `app.js` محرك الألعاب والمزاد وDeal/No Deal
- `upgrade.js` Ultimate Team والسوق والمهام والنشاط والحفظ والمكافآت
- `online.js` خادم WebSocket والغرف الأونلاين
- `sound.js` المؤثرات
- `package.json` تشغيل السيرفر على 8080

## تشغيل الغرفة الأونلاين
```bash
npm install
npm start
```
السيرفر يستخدم المنفذ `8080` افتراضيًا.

## GitHub Pages
الواجهة الأمامية تعمل كملفات ثابتة، لكن الغرف الأونلاين تحتاج تشغيل `online.js` على سيرفر Node يدعم WebSocket؛ رفع الملفات فقط إلى GitHub Pages لا يشغّل Node.

## المراكز
### Pro Max 11
GK / LB / CB / CB / RB / CM / CM / CAM / RW / LW / ST

### الملعب الخماسي
GK / CB / CM / CAM / ST

### Deal or No Deal
GK / DEF / CM / CAM / ATT مع 4 صناديق لكل لاعب ولكل مركز ومحاولتين.
