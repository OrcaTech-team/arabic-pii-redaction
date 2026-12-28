<p align="center">
  <img src="docs/banner.png" alt="Arabic PII Redaction by OrcaTech">
</p>

<p align="center">شيل بياناتك الشخصية قبل ما توصل لأي LLM · بروكسي متوافق مع OpenAI · توكنز عكسية · MIT</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1F6FA5" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white" alt="Node 18 or newer">
  <img src="https://img.shields.io/badge/tests-34%20passing-2ea44f" alt="34 tests passing">
  <img src="https://img.shields.io/badge/PRs-welcome-brightgreen" alt="PRs welcome">
  <a href="https://github.com/OrcaTech-team/arabic-pii-redaction/stargazers"><img src="https://img.shields.io/github/stars/OrcaTech-team/arabic-pii-redaction?style=social" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="#quick-start">البدء السريع</a> · <a href="#what">بيكشف إيه</a> · <a href="#bench">الأرقام</a> · <a href="README.md">English</a> · <a href="https://orcatech.online">OrcaTech</a>
</p>

<p align="center"><strong>Developed by the OrcaTech team</strong> · <a href="https://orcatech.online">orcatech.online</a></p>

# arabic-pii-redaction

**شيل البيانات الشخصية المصرية والسعودية والإماراتية قبل ما تتبعت لأي LLM — محليًا، عربي وإنجليزي، ومعاك طريق ترجع منه لو احتجت.**

من OrcaTech · MIT · Node 18+ · من غير أي dependency

<a id="quick-start"></a>

من فولدر جديد (أو بعد فك الزيب)، مفيش أي تثبيت:

```bash
node src/cli.js redact "العميل أحمد محمود، موبايل 01012345678"
```

```
العميل [[PII_NAME_1]]، موبايل [[PII_MOBILE_1]]
```

عايز الأمر القصير؟ `npm install -g .` مرة واحدة، وبعدها كل `arabic-pii-redaction …` تحت بيشتغل زي ما هو مكتوب (الأمثلة بالأمر القصير).

أدوات حجب البيانات الشخصية بتتعامل مع العربي كحاجة إضافية: صيغ التليفونات غلط، والنص العربي بيتلخبط، ومحدش بياخد باله من الرقم القومي (١٤ رقم) ولا الهوية السعودية (١٠ أرقام). الأداة دي بتبدأ من هنا.

![terminal](docs/terminal.png)

![before and after](docs/before-after.png)

---

<a id="what"></a>

## بيكشف إيه

| النوع | القاعدة | التحقق |
| --- | --- | --- |
| `EG_NID` | الرقم القومي المصري، ١٤ رقم، بيبدأ بـ ٢ أو ٣ | رقم التحقق المنشور + تاريخ الميلاد + كود المحافظة |
| `SA_ID` | الهوية السعودية والإقامة، ١٠ أرقام بتبدأ بـ ١ أو ٢ | رقم تحقق من عائلة Luhn |
| `AE_EID` | الهوية الإماراتية، `784` + ١٢ رقم | رقم تحقق Luhn |
| `MOBILE` | موبايلات مصر والسعودية والإمارات، محلي ودولي (`010…`، `+2010…`، `002010…`، `05…`، `+9665…`، `009665…`، `+9715…`) | البادئة والطول |
| `IBAN` | مصر (٢٩)، السعودية (٢٤)، الإمارات (٢٣) | mod-97 |
| `CARD` | من ١٣ لـ ١٩ رقم، بادئة ٣–٦ | Luhn |
| `NAME` | كلمتين عربيتين ورا بعض من قاموس الأسماء، ومعاهم المركّب زي `عبد الله` | قاموس فيه ٣٩٥ اسم |
| `ADDRESS` | علامة عنوان (`شارع`، `حي`، `برج`، `ميدان`، `طريق`) أو رقم عمارة جنب محافظة/مدينة معروفة | قاموس أماكن مصرية وسعودية وإماراتية |

الأرقام العربية (`٠١٢٣٤٥٦٧٨٩` و`۰۱۲۳۴۵۶۷۸۹`) بتتقري كأرقام، فالرقم القومي المكتوب بيها بيتكشف برضه.

## وضعين، والفرق بينهم

```bash
arabic-pii-redaction redact --file ticket.txt                     # توكنز عكسية في نفس الجلسة
arabic-pii-redaction redact --file ticket.txt --mode non-reversible
arabic-pii-redaction redact --file ticket.txt --strict            # اللي رقم تحققه سليم بس
```

- **عكسي** (الافتراضي): كل قيمة بتتحول لتوكن زي `[[PII_MOBILE_1]]` محفوظ في vault في الذاكرة بمدة صلاحية، فرد إجابة الموديل بترجع زي ما هي. مفيش أي حاجة بتتكتب على الديسك.
- **غير عكسي**: القيمة بتتحول لـ `[REDACTED:MOBILE]`. مفيش vault ومفيش رجوع.
- **strict**: بيحجب بس الأرقام اللي رقم تحققها سليم. أخطاء أقل، بس رقم مكتوب غلط ممكن يعدي.

## استخدمه بروكسي قدام أي API متوافق مع OpenAI

```bash
arabic-pii-redaction proxy --upstream https://api.openai.com --port 8787
```

```python
from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:8787/v1", api_key="sk-...")
client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "العميل أحمد محمود، موبايل 01012345678"}],
)
```

الطلب بيتحجب وهو خارج، والإجابة بترجع لأصلها وهي داخلة. الـstreaming (`stream: true`) شغال: التوكن لو اتقسم على جزئين في الـSSE بيتحجز ويتصلّح مرة واحدة، فالعميل ما بيشوفش نص توكن وما بيضيعش نص.

اللوج فيه أعداد ووقت بس:

```json
{"ts":"2026-12-28T05:07:18.339Z","status":200,"stream":false,"redactions":{"NAME":1,"MOBILE":1},"vaultSize":2,"ms":2}
```

فحص الصحة: `GET /health`.

## استخدمه كمكتبة

```js
import { redactText, redactRequest, restoreResponse, createVault } from 'arabic-pii-redaction';

const vault = createVault();
const redacted = redactText('موبايل 01012345678', { vault });
// redacted.text      -> 'موبايل [[PII_MOBILE_1]]'
// redacted.counts    -> { MOBILE: 1 }

restoreResponse(redacted.text, vault); // 'موبايل 01012345678'

// أو احجب جسم طلب OpenAI كامل
const { body, counts } = redactRequest({ messages: [{ role: 'user', content: '…' }] }, { vault });
```

`detect(text)` بيرجع المقاطع (`type`، `start`، `end`، `valid`) لو عايز تبني pipeline بتاعك.

<a id="bench"></a>

## الدقة

كل رقم تحت جاي من `npm run bench` على `fixtures/corpus.jsonl`، والكوربس بيتولد من `scripts/build-corpus.mjs`. الكوربس فيه ٥٨ مستند و١١٠ قيمة معلّمة: تذاكر دعم مصرية، سجلات سعودية وإماراتية، فواتير فيها كروت وعناوين، رسايل عربي/إنجليزي مختلطة، عقود، عشرة مستندات مليانة أرقام لازم ما تتلمسش، واتناشر حالة صعبة متعمولة بأخذ رقم سليم وتغيير رقم واحد فيه عشان رقم التحقق يبوظ.

الوضع الافتراضي:

| | precision | recall | F1 |
| --- | --- | --- | --- |
| كل الأنواع | ٩٠.٢٪ | ١٠٠٪ | ٩٤.٨٪ |

الوضع الصارم (`--strict`):

| | precision | recall | F1 |
| --- | --- | --- | --- |
| كل الأنواع | ١٠٠٪ | ٩٤.٥٪ | ٩٧.٢٪ |

الـ١٢ حالة اللي بتتحجب غلط في الوضع الافتراضي هي بالظبط الحالات الصعبة: أرقام شكلها رقم قومي أو كارت بس رقم التحقق بتاعها باظ. وده المقصود في أداة حجب — الحجب الزيادة أرخص من التسريب — و`--strict` موجود لما الدقة تبقى أهم.

`npm test` بيثبّت الأرقام دي: ٣٤ تست، فيهم حدود الكوربس، وتوكن متقسم على جزئين SSE، وقواعد رقم التحقق للتلات بلاد.

### اللي الأرقام مش بتغطيه

- **الأسماء اللي برّه القاموس بتفوت.** على `fixtures/holdout.jsonl` (خمس مستندات مكتوبة بإيد بأسماء مش في القاموس)، الأرقام المنظمة ١٢/١٢ والأسماء ٠/٥. الـrecall ١٠٠٪ في الكوربس الأساسي جزء منه إن الكوربس بيستخدم نفس قاموس الأسماء. الاستخدام الحقيقي محتاج قاموس من بياناتك، أو موديل NER قدامه.
- **الكوربس متولّد صناعيًا.** القيم متولدة بقواعد رقم التحقق المنشورة، مش مجموعة من ناس حقيقيين، فالأرقام شكلها حقيقي بس محدش بياناته الحقيقية.
- **اللهجات مش متغطية.** الكشف قواعد وقواميس، مش موديل لغوي.

## حدود معروفة

- الـvault في الذاكرة. لو أعدت تشغيل البروكسي التوكنز ما ترجعش (وده مقصود — مفيش أي حاجة بتتخزن).
- بيفهم صيغة SSE بتاعة OpenAI بس (`data: {…}` وجواها `choices[].delta.content`). أي صيغة streaming تانية بتعدي زي ما هي.
- البروكسي بيشتغل HTTP. حطه ورا حاجة بتعمل TLS لو هيخرج برّه localhost.
- كاشف الأسماء والعناوين قاموس. دقيق في اللي يعرفه وأعمى عن اللي ما يعرفهوش.

## الأوامر

```
arabic-pii-redaction redact [text] [--file FILE] [--mode reversible|non-reversible] [--strict] [--no-names] [--no-addresses] [--json]
arabic-pii-redaction proxy --upstream URL [--port 8787] [--mode …] [--strict] [--no-names] [--no-addresses]
arabic-pii-redaction bench [--corpus FILE] [--strict] [--json]
arabic-pii-redaction demo
arabic-pii-redaction types
```

متغيرات البيئة: `PORT`، `ARABIC_PII_UPSTREAM`.

## التطوير

```bash
cd arabic-pii-redaction   # بعد git clone أو فك الزيب
npm test          # ٣٤ تست، من غير أي تثبيت
npm run bench     # precision و recall على الكوربس
npm run demo      # قبل وبعد على تذكرة واحدة
node scripts/build-corpus.mjs   # يعيد توليد fixtures/corpus.jsonl (بنفس النتيجة كل مرة)
node scripts/build-holdout.mjs  # يعيد توليد fixtures/holdout.jsonl
node scripts/make-images.mjs    # يعيد توليد HTML اللي وراه docs/*.png
```

مفيش build step، مفيش dependencies وقت التشغيل، ومفيش أي اتصال بالشبكة غير الـupstream بتاع البروكسي.

## الترخيص

MIT © OrcaTech

---

<p align="center">
  <img src="docs/mark.png" alt="OrcaTech" width="44" height="44"><br>
  <strong>Developed by the OrcaTech team</strong> · <a href="https://orcatech.online">orcatech.online</a>
</p>
