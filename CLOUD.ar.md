# تسجيل eLibrary وربط الحسابات السحابية

اختر مزوّدًا واحدًا للتجربة الأولى. يُسجّل مالك eLibrary التطبيق مرة واحدة لدى كل مزوّد يريده. يسجّل مستخدم المكتبة الدخول بحسابه الشخصي ويمنح الموافقة من صفحة المزوّد. لا يحتاج مستخدمو التطبيق إلى مفاتيح مطوّر بعد ضبط النسخة العامة.

## عناوين النسخة المنشورة

| الحقل | القيمة الدقيقة |
| --- | --- |
| اسم التطبيق | `eLibrary` |
| عنوان التطبيق وعودة OAuth لمايكروسوفت ودروب بوكس وإيفرنوت | `https://eisashamsi.github.io/eLibrary/` |
| أصل JavaScript لدى Google | `https://eisashamsi.github.io` |
| النطاق المسموح لدى Apple | `eisashamsi.github.io` |

احتفظ بحالة الأحرف والشرطة الأخيرة في رابط العودة، ولا تضف رقم الإصدار أو أي معاملات استعلام. عند تغيير النطاق حدّث التسجيلات وأصل بوابة Evernote. استخدم نطاقًا مخصصًا تملكه قبل الإطلاق العام إن طلب المزوّد إثبات الملكية أو إذا كانت مشاريع أخرى على الأصل نفسه غير موثوقة. تشترك صفحات الأصل نفسه في مساحة تخزين المتصفح.

## بعد التسجيل

1. افتح [التطبيق](https://eisashamsi.github.io/eLibrary/) على الجهاز الأول. صدّر نسخة احتياطية من الكتب قبل أول دمج.
2. اختر «التضبيطات» ثم «ما الذي تريد مزامنته؟». قد تتضمن العناصر الصور والأسعار وسجل البحث وعمليات الحذف. احتفظ بسجل البحث محليًا إن لم ترغب في مشاركته.
3. من «المزامنة بحساب سحابي» اختر المزوّد. افصل المجلد المتزامن أولًا إن سبق ربطه. الصق المعرّفات العامة في «إعداد المطوّر» إن لم تُضبط للنسخة العامة. تُحفظ على هذا المتصفح فقط. لا تستعمل معرّفات حصلت عليها من جهة مجهولة.
4. اختر «يدوي» للتجربة ثم «تسجيل الدخول». اسمح بالنوافذ المنبثقة. راجع هوية الحساب والصلاحيات قبل الموافقة. اضغط «مزامنة الآن» وانتظر حالة النجاح. ينشئ التطبيق وجهة مخصّصة تلقائيًا، ولا يطلب اختيار أي مجلد شخصي آخر.
5. على جهاز ثانٍ فارغ استخدم التطبيق نفسه ومعرّفات التسجيل نفسها والحساب نفسه والخيارات نفسها. زامن وتحقّق من وصول مقتنى تجريبي وتعديل عكسي. تجنّب استيراد المكتبة نفسها مستقلةً على الجهازين، فقد تتكرر النسخ. يُعتمد آخر تعديل لكل مقتنى بحسب توقيت الجهاز.
6. غيّر التوقيت حسب رغبتك. عند التغيير يُجدول الإرسال بعد ثانية من التعديل ويُفحص الحساب كل ٣٠ ثانية أثناء ظهور التطبيق. عند الفتح تجري دورة بعد الاتصال أو إعادة التحميل مع بقاء الجلسة صالحة. في الوضع اليدوي اضغط زر المزامنة في كل مرة. لا يعمل التطبيق في الخلفية بعد إغلاقه.

## Google Drive

معرّف Google مدمج في [نسخة eLibrary المنشورة](https://eisashamsi.github.io/eLibrary/). اختر «التضبيطات» ثم «المزامنة بحساب سحابي» ثم Google Drive واضغط «تسجيل الدخول». إذا كان المشروع في وضع Testing فيجب أن يكون حسابك ضمن Test users. خطوات التسجيل التالية تخص مالك التطبيق عند إعداد مشروع جديد.

1. من [Google Cloud Console](https://console.cloud.google.com/) أنشئ مشروعًا ثم فعّل [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com).
2. افتح Google Auth Platform. أكمل Branding باسم التطبيق وبريد الدعم والتواصل. في Audience اختر External للحسابات الشخصية وأضف بريدك ضمن Test users في وضع Testing.
3. ضمن Data Access أضف `https://www.googleapis.com/auth/drive.file` حتى يتعامل التطبيق مع ملفاته. يستخدم التطبيق مجلدًا باسم eLibrary في جذر My Drive.
4. ضمن [Clients](https://console.cloud.google.com/auth/clients) اختر Create client ثم Web application. أضف أصل JavaScript أعلاه في Authorized JavaScript origins من دون مسار. يستخدم التطبيق نافذة Google Identity Services المنبثقة.
5. انسخ **Client ID** المنتهي عادةً بـ `.apps.googleusercontent.com` إلى حقل Google. لا تنسخ Client Secret. راجع متطلبات النشر والتحقق وسياسة الخصوصية قبل توسيع الوصول.

[دليل إنشاء العميل](https://developers.google.com/workspace/guides/create-credentials) · [نموذج التفويض](https://developers.google.com/identity/oauth2/web/guides/use-token-model) · [صلاحيات Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

## Microsoft OneDrive

معرّف Microsoft مدمج في النسخة المنشورة. اختر OneDrive ضمن «المزامنة بحساب سحابي» وسجّل الدخول. الخطوات التالية لمالك نسخة مستقلة.

1. افتح [Microsoft Entra](https://entra.microsoft.com/) ثم App registrations ثم New registration. قد تحتاج إلى صلاحية إنشاء التطبيقات في مستأجر Entra.
2. اختر Accounts in any organizational directory and personal Microsoft accounts ليتوافق التسجيل مع نقطة الدخول common. أضف رابط العودة أعلاه بمنصة **Single-page application (SPA)**.
3. في API permissions أضف Microsoft Graph ثم Delegated permissions وحدّد `User.Read` و`Files.ReadWrite.AppFolder`. قد تطلب جهة العمل موافقة المسؤول.
4. من Overview انسخ **Application (client) ID**. لا تنشئ سرًا للمتصفح ولا تفعّل Implicit grant. تُخزّن الملفات في مجلد التطبيق الخاص في Apps داخل OneDrive. قد لا تعرض الخدمة حصة التخزين بهذه الصلاحيات.

[مجلد التطبيق](https://learn.microsoft.com/graph/onedrive-sharepoint-appfolder) · [التفويض مع PKCE](https://learn.microsoft.com/entra/identity-platform/v2-oauth2-auth-code-flow)

## Dropbox

1. افتح [App Console](https://www.dropbox.com/developers/apps) واختر Create app ثم Scoped access ثم **App folder**. اختر اسمًا فريدًا.
2. في Permissions فعّل `account_info.read` و`files.metadata.read` و`files.content.read` و`files.content.write` ثم Submit.
3. أضف رابط العودة في Settings ضمن OAuth 2 وRedirect URIs. انسخ **App key** فقط. لا تستخدم App secret أو Generated access token.
4. جرّب بحساب المطوّر وراجع حدود وضع التطوير قبل النشر. تُحفظ البيانات داخل مجلد التطبيق في Apps باسم التسجيل الفعلي.

[دليل OAuth الرسمي](https://developers.dropbox.com/oauth-guide)

## Apple iCloud عبر CloudKit

يتعامل الربط المباشر مع قاعدة iCloud الخاصة بالمستخدم. إذا كنت تريد مجلدًا مرئيًا داخل iCloud Drive فاستخدم خيار «مجلد متزامن أو نقل يدوي» بدلًا منه.

1. تحتاج إلى فريق في [Apple Developer](https://developer.apple.com/account/) يتيح CloudKit وصلاحيات إدارة الحاويات. أنشئ App ID صريحًا لتطبيق iOS أو macOS وفعّل iCloud وCloudKit واربط حاوية فريدة بالتطبيق، مثل `iCloud.com.yourdomain.eLibrary`. قد تحتاج إلى إعداد التطبيق في Xcode.
2. في [CloudKit Console](https://icloud.developer.apple.com/) اختر الحاوية ثم بيئة Development. أنشئ نوع السجل `LibrarySnapshot` وحقلًا باسم `snapshot` من النوع Asset وفهرس QUERYABLE للاسم `recordName` المستعمل في الاستعلام. أبقِ البيانات في قاعدة المستخدم الخاصة.
3. انشر المخطط إلى Production عبر Deploy Schema Changes. تستخدم النسخة المنشورة بيئة الإنتاج. لا تنتقل بيانات الاختبار تلقائيًا.
4. من Tokens & Keys أنشئ **Web API Token** للاستخدام مع CloudKit JS، وقيّد Allowed Origins بنطاق التطبيق المذكور أعلاه. اختر Post Message واترك Discoverability معطلًا. تأكد من إنشاء الرمز في بيئة Production. لا تستخدم مفتاح Server-to-Server أو ملف p8.
5. تستخدم هذه النسخة الحاوية `iCloud.com.eisashamsi.eLibrary`. لإعداد النشر التلقائي، أضف رمز الويب المقيّد بأصل الموقع إلى أسرار GitHub Actions باسم `CLOUDKIT_API_TOKEN` واختر GitHub Actions مصدرًا لـ Pages. شغّل Publish eLibrary من الفرع main بعد تغيير الرمز. يبقى الرمز خارج ملفات المصدر لكنه يظهر في تطبيق المتصفح المنشور. لا تستخدم رمز دخول مستخدم أو مفتاح خادم.
6. إذا لم يتضمن البناء الرمز، فأدخله في «إعداد المطوّر» على جهازك. ابدأ الربط ثم اضغط زر Apple الذي يظهر. أعد الدخول بعد إعادة تحميل الصفحة إذا انتهت الجلسة. لا يلزم إعداد Sign in with Apple OAuth منفصل لهذا المسار.

[CloudKit JS](https://developer.apple.com/documentation/cloudkitjs) · [إنشاء رمز الويب](https://developer.apple.com/documentation/cloudkit/obtaining-an-api-token-for-an-icloud-container)

## Evernote التجريبي

تعتمد النسخة على [Evernote MCP](https://dev.evernote.com/mcp) التجريبي. التسجيل ديناميكي عبر OAuth ولا يوجد معرّف ثابت يطلبه المستخدم. لا تطلب مفتاح EDAM القديم. يُطلب الوصول للقراءة والإنشاء والكتابة، وهو أوسع من مجلد تطبيق. راجع نطاق الموافقة. لا تستخدم الحساب الرئيسي قبل تجربة نسخة صغيرة غير حساسة.

1. اختر Evernote ثم سجّل الدخول. يحاول التطبيق تسجيل العميل تلقائيًا. إذا لم يتوفر MCP لحسابك أو تغيّرت أدواته أو رفض المزوّد طلبات المتصفح فقد يتعذر الربط.
2. لم يسمح فحص CORS من نطاق النسخة المنشورة بالاتصال المباشر أثناء الاختبار. لذلك يحتاج مالك التطبيق إلى بوابة HTTPS يسيطر عليها. من [Cloudflare Workers](https://dash.cloudflare.com/) أنشئ Worker ثم اختر Edit code وضع محتوى [evernote-worker.js](evernote-worker.js) ثم Deploy. تحقّق من أصل الموقع داخل الملف وقيّد الوصول والطلبات وعطّل تسجيل محتوى الطلبات ورموز التفويض. لا تستخدم بوابة من جهة مجهولة، فالبيانات والتفويض يمران بها.
3. ضع رابط البوابة المنشورة فقط في `evernoteGateway` بملف [provider-config.js](provider-config.js) وأعد البناء والنشر. لا يستضيف GitHub Pages خادم Worker. البوابة اختيارية ولم تُنشر ضمن الموقع.
4. ينشئ التطبيق ملاحظة مضغوطة بعنوان يبدأ بـ `ELibrarySync` لكل جهاز. لا تغيّر محتواها يدويًا. قد تمنع حدود حجم الملاحظة أو صيغة ردود الأدوات المزامنة خصوصًا للصور الكبيرة. عند التعذر يمكن إرفاق ملف المزامنة يدويًا.

[التسجيل الديناميكي](https://dev.evernote.com/mcp/authentication) · [الأدوات](https://dev.evernote.com/mcp/tools) · [القيود](https://dev.evernote.com/mcp/limitations)

## ما يلزم لتفعيل النسخة العامة

يمكن لمالك المشروع وضع المعرّفات العامة أعلاه في [provider-config.js](provider-config.js) ثم تشغيل الاختبارات وإعادة نشر التطبيق، أو إدخالها محليًا للتجربة أولًا. لا تضع في الملف أو المحادثة أي كلمة مرور أو Client Secret أو رموز وصول أو تحديث أو مفاتيح خاصة. لا تنشر بيانات المستخدم أو ملفات المزامنة في المستودع.

## حدود الجلسة والخصوصية

- تحتفظ النسخة الحالية برمز التفويض قصير العمر في جلسة التبويب، ويستخدم Apple جلسة CloudKit مؤقتة. قد تحتاج إلى تسجيل الدخول مجددًا عند انتهاء التفويض أو إغلاق التبويب. فصل الحساب ينهي الربط محليًا ويبقي الملفات. لإلغاء المنح نهائيًا استخدم صفحة إدارة التطبيقات لدى المزوّد.
- الملفات غير مشفّرة من طرف التطبيق. يحتفظ كل جهاز بنسخة خاصة به من العناصر المختارة ضمن الحساب. قائمة الأجهزة تعرض معرّفات مختصرة للنسخ المحفوظة، ولا تعني أن الأجهزة متصلة الآن. تُعرض المساحة المتاحة حين يعيدها المزوّد. آخر نجاح يخص الجلسة الحالية.
- لا تربط الحساب نفسه بمكتبتين مختلفتين تريد إبقاءهما منفصلتين. لا تؤدّي إزالة اختيار عنصر إلى محو النسخ الموجودة على أجهزة أخرى. تأكد من اكتمال المزامنة قبل إغلاق التطبيق، واحتفظ بنسخ احتياطية مستقلة.
