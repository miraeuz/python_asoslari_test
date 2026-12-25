# Python Academy — 2-boʻlim: Python asoslari (imtihon va mashq)

React + TypeScript + Vite ilovasi. GitHub Pages: `https://miraeuz.github.io/python_asoslari_test/`

## Rejimlar
| | **Imtihon** | **Namuna (mashq)** |
|---|---|---|
| Boshlash | Telegram orqali yuborilgan bir martalik 6 xonali kod | Kodsiz |
| Vaqt | 3 qism × 60 daqiqa, qolgan vaqt keyingi qismga qoʻshiladi | Vaqtsiz |
| Javob | Natija oxirida | Har savoldan keyin darhol "Tekshirish" + izoh, cheksiz urinish |
| Natija | Telegramga xabar + `result.json` | Faqat ekranda |
| Savollar | `src/data/exam.json` | `src/data/sample.json` |

## Savol turlari
`single_choice`, `multiple_choice`, `true_false`, `output` (natijani yozing), `fill_blank`, va yangilari:
- `order` — aralashib ketgan kod qatorlarini toʻgʻri tartibga qoʻying (faqat bitta tartib dasturni xatosiz ishlatadi — generator tekshiradi);
- `match` — 4 ta kodni 4 ta natija bilan juftlang;
- `find_line` — xatoga olib keladigan qatorni toping.

## Savol oilalari (variantlar)
Har bir savol — "oila". Oila a'zolari bir xil tuzilmada, lekin qiymatlari/nomlari boshqacha. Har bir talabaga oiladan **bitta tasodifiy a'zo** tushadi, shuning uchun qoʻshni talabalarda javoblar mos kelmaydi. Variantlarning javoblari kodni **ishga tushirib** hisoblangan. Banklarda `family` (oila raqami) va `variant` maydonlari bor.

## Masalalar
Har bir masalada kamida 5 ta test (2 tasi koʻrinadi, qolganlari yashirin). Masala faqat **barcha** testlar oʻtsa hisoblanadi. Testlar `src/data/exam.json` ichida `tests` maydonida.

## Telegram sozlash
1. @BotFather orqali yangi bot yarating, tokenni oling. Botni oʻqituvchi chatiga/guruhiga qoʻshing.
2. GitHub repo → Settings → Secrets and variables → Actions → quyidagilarni qoʻshing: `VITE_TG_BOT_TOKEN`, `VITE_TG_CHAT_ID`.
3. Actions → "Deploy to GitHub Pages" → Run workflow.

⚠️ Bu statik sayt: token va yashirin testlar brauzer kodida koʻrinishi mumkin. Alohida bot ishlating va imtihondan keyin tokenni `/revoke` qiling. Kod bilan kirish — "tezlik toʻsigʻi", haqiqiy xavfsizlik emas.

## Ishga tushirish
```bash
npm ci
npm run dev            # http://localhost:5173
npm run validate:bank  # exam.json va sample.json tekshiruvi
npm run typecheck && npm run build
```
`main` ga push → avtomatik deploy. Boshqa shoxlarga push → `CI (tekshiruv)`: bank tekshiruvi, tur tekshiruvi, build va brauzerda (Playwright) toʻliq test (`e2e/e2e.py`).
