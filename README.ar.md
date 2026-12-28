<p align="center">
  <img src="docs/banner.png" srcset="docs/banner.png 1x, docs/banner@2x.png 2x" alt="arabic-pii-redaction من OrcaTech">
</p>

<p align="center">شيل البيانات الشخصية المصرية والسعودية والإماراتية قبل ما توصل لأي موديل: 18 نوع كيان، ست سياسات إخفاء، خزنة قابلة للاسترجاع، وبروكسي محلي متوافق مع OpenAI</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1F6FA5" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white" alt="Node 18 أو أحدث">
  <img src="https://img.shields.io/badge/tests-69%20passing-2ea44f" alt="69 اختبارًا ناجحًا">
  <img src="https://img.shields.io/badge/coverage-99%25%20lines-2ea44f" alt="تغطية 99%">
</p>

<p align="center"><strong>من فريق OrcaTech</strong> · <a href="https://orcatech.online">orcatech.online</a> · <a href="README.md">English</a></p>

# arabic-pii-redaction

```bash
npm install arabic-pii-redaction
npx pii scan "العميل سالم الحمادي، موبايل 01065701624"
npx pii redact "العميل سالم الحمادي، موبايل 01065701624" --policy token
```

```js
import { redactText, scan, createVault } from 'arabic-pii-redaction';

const text = 'العميل سالم الحمادي، موبايل 01065701624، بريد salem@example.com';

scan(text).counts;                       // { NAME: 1, MOBILE: 1, EMAIL: 1 }
redactText(text, { policy: 'label' }).text;
// 'العميل [NAME]، موبايل [MOBILE]، بريد [EMAIL]'

const vault = createVault();
const safe = redactText(text, { policy: 'token', vault });
vault.restore(safe.text);                // الجملة الأصلية تاني
```

<p align="center">
  <img src="docs/scan.png" alt="pii scan بيعرض كل نتيجة بمكانها في النص">
</p>

`scan` بيقول إيه اللي في النص وفين: النوع، ومكان البداية والنهاية، وهل الـchecksum اتفق، وأنهي recognizer لقاه. مش بيطبع القيمة كأنها آمنة، بيعرضلك المكان عشان تقرر.

## بيلاقي إيه

| النوع | إيه هو | بيتعرف إزاي |
| --- | --- | --- |
| `EG_NID` | الرقم القومي المصري | 14 رقم، شكل المحافظة وتاريخ الميلاد، ورقم تحقق |
| `SA_ID` | الهوية/الإقامة السعودية | 10 أرقام تبدأ بـ1 أو 2، Luhn |
| `AE_EID` | الهوية الإماراتية | `784-YYYY-NNNNNNN-C`، Luhn |
| `PASSPORT` | جواز مصري وسعودي | `A` + 8 أرقام، أو حرف + 7-8 أرقام |
| `TAX_ID` | الرقم الضريبي المصري | `123-456-789` أو 9 أرقام بعد كلمة ضريبي |
| `IBAN` | مصر والسعودية والإمارات | الطول لكل دولة + mod-97 |
| `CARD` | بطاقات الدفع | 13-19 رقم، Luhn، بمسافات أو شرطات |
| `MOBILE` | موبايلات مصر والسعودية والإمارات | محلي و`+20` و`0020` و`00966` و`00971` |
| `LANDLINE` | أرضي | أكواد 2/3/4x-9x (مصر)، 11-17 (السعودية)، 2-9 (الإمارات) |
| `EMAIL` | بريد إلكتروني | الجزء المحلي والدومين ووسم + |
| `URL` | لينكات | http وhttps وwww مع الـquery |
| `IP` | IPv4 وIPv6 | فحص النطاقات وضغط `::` |
| `DOB` | تاريخ ميلاد | `dd/mm/yyyy` و`yyyy-mm-dd` و`12 مارس 1985` |
| `GEO` | إحداثيات | خط عرض وخط طول مع بعض |
| `PLATE` | لوحة مصرية | ثلاث حروف عربية متباعدة و4 أرقام |
| `USERNAME` | حساب سوشيال | `@name` ومش جزء من بريد |
| `NAME` | اسم عربي | قائمة أسماء أولى وعائلات مع الألقاب |
| `ADDRESS` | عنوان عربي | علامة + مكان، رقم + مكان، مكان + رقم بريدي |

الأرقام العربية (`٠١٢٣`) بتتقري كإنجليزي من غير ما مكان أي حرف يتغير، فالرقم القومي المكتوب بالعربي بيتلقى برضه.

<p align="center">
  <img src="docs/types.png" alt="pii types بيعرض كل الأنواع بوصفها">
</p>

## ست سياسات، لأن boolean واحد مش كفاية

| السياسة | الناتج | تستخدمها في إيه |
| --- | --- | --- |
| `label` | `[EMAIL]` | لوجات وتذاكر وأي حاجة إنسان بيقراها |
| `mask` | `s***@e***.com` | محادثات دعم محتاجة الشكل |
| `hash` | `EMAIL:f5d5dc4a` | تحليلات محتاجة تربط صفوف من غير ما تشوف القيمة |
| `token` | `[[PII_EMAIL_1]]` | محادثة موديل محتاجة تفضل مفهومة |
| `remove` | (لا شيء) | تصدير مش المفروض يحمل الحقل |
| `keep` | القيمة | أنواع انت قررت إنها مش بيانات شخصية |

```json
{
  "default": "mask",
  "types": { "EMAIL": "hash", "NAME": "label" },
  "allow": ["URL"],
  "salt": "سر الفريق",
  "labels": { "EMAIL": "بريد" }
}
```

<p align="center">
  <img src="docs/redact.png" alt="نفس الجملة بأربع سياسات">
</p>

## القياس على كوربس مُعلَّم

`fixtures/corpus.jsonl` فيه 58 مستند و110 قيمة معلّمة بالإيد. `npm run bench`:

```
documents : 58 (7213 characters)
labels    : 110 · predicted: 122
overall   : precision 90.2% · recall 100.0% · f1 94.8%
           tp 110 · fp 12 · fn 0
speed     : 229.0 µs per KB
```

ومع `--strict` (اللي الـchecksum بتاعه صح بس): precision 99.0% وrecall 94.5%. الـ12 false positive كلهم أرقام مراجع داخلية شكلها زي الرقم القومي ورقم تحققها غلط، وإخفاؤها هو المطلوب. التفاصيل لكل نوع في [docs/benchmark.md](docs/benchmark.md).

<p align="center">
  <img src="docs/bench.png" alt="pii bench بيقيّم الكوربس لكل نوع">
</p>

## البروكسي: إخفاء خارج، واسترجاع داخل

```bash
OPENAI_BASE_URL=http://127.0.0.1:8787/v1 npx pii proxy --upstream https://api.openai.com/v1
```

البروكسي بيخفي جسم الطلب بسياسة `token`، يبعته، ويرجّع التوكنات في الرد. المزوّد عمره ما يشوف القيمة، وعميلك بيوصله القيمة تاني، وكل طلب بيتسجل بعدد الأنواع (مش القيم). وأي جسم مش JSON بيتبعت زي ما هو مع سطر في اللوج بدل ما يترمي.

## سطر الأوامر

```bash
pii scan "text"
pii scan --file in.txt --json
pii redact "text" --policy mask
pii redact "text" --config pii.json --out clean.txt
pii types
pii policy --config pii.json
pii bench --strict
pii demo
pii proxy --upstream URL
```

أكواد الخروج: `0` نظيف، `1` فيه نتائج مع `--fail-on-findings`، `2` خطأ استخدام. وكل أمر بياخد `--json`.

## بوابة الجودة

```bash
npm run lint            # eslint
npm run types           # tsc --checkJs صارم
npm test                # 69 اختبارًا
npm run test:coverage   # 99% سطور
node scripts/check-corpus.mjs
```

الاختبارات بتشغّل سيرفر HTTP محلي حقيقي للبروكسي، وبتنادي الـCLI الحقيقي في كل أمر، وبتقيّم الكوربس المعلّم. والـCI بيشغّل lint وtypes والاختبارات على Node 18 و20 و22، وبعدها بيعمل pack وينصّب الحزمة في مجلد نضيف ويشغّل الأمر منها.

## الحدود

- الـname recognizer قائمة أسماء. الاسم المكتوب بتهجئة غريبة أو اسم أجنبي بالعربي بيتفوّت، وده الفرق المعروف.
- مصر والسعودية والإمارات مغطاة بالـchecksums وصيغ التليفون؛ باقي الدول العربية على الأنماط العامة بس.
- الكشف حتمي وبلا إنترنت: مفيش موديل في مسار الكشف.
- `keep` متاح ومسجّل، مش ممنوع: الفريق ممكن يقرر إن نوع مش بيانات شخصية، والتقرير بيوضح القرار في كل نتيجة.
- البروكسي بيتعامل مع جسم JSON. استرجاع البث لكل قطعة موجود في `createRestorer`، والـCLI لسه مش موصّله.

## الرخصة

MIT — راجع [LICENSE](LICENSE).

---

<p align="center"><strong>من فريق OrcaTech</strong> · <a href="https://orcatech.online">orcatech.online</a> · MIT</p>

<p align="center"><a href="docs/mark-dark.svg">العلامة</a> · <a href="docs/mark-light.svg">العلامة (فاتحة)</a> · <a href="docs/icon-512.png">الأيقونة</a> · <a href="docs/social-preview.png">صورة المشاركة</a></p>
