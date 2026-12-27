import{l as e}from"./formats-C6ee8L9A.js";var t=[/^(?:ما|ماذا|لماذا|لم|كيف|متى|اين|هل|اي|اية|كم|بماذا|ماهي|ماهو|لمَ|ماسبب|قارن|ناقش|وضح|اشرح|فسر|حلل|استنتج|استخلص|لخص|تلخيص|خلاصة|اقترح|رشح|اذكر|بين لي|اوجه|الفرق بين|مقارنة بين|من هو|من هي|من كتب|من الف|من مؤلف|اريد|احتاج|ابحث عن|اعرض لي|كتب عن|مراجع عن|مصادر عن)(?:\s|$)/u,/^(?:what|who|whose|which|where|when|why|how|can you|could you|do i|is there|are there|explain|compare|contrast|summari[sz]e|describe|suggest|recommend|find me|tell me|show me|give me|books about|books on|difference between|i want|i need)\b/u,/^(?:quel(?:le)?s?|que|qui|qu['’]|comment|pourquoi|combien|ou|quand|est-ce|explique|comparer?|resume[rz]?|recommande|livres sur|je cherche|montre|donne)\b/u,/^(?:que|como|cuando|quien(?:es)?|donde|cu[aá]les?|cual|por que|cuanto|explica|compara|resume|recomienda|libros sobre|busco|muestra|dime)\b/u,/^(?:was|warum|wann|welche|wie|wer|wieso|vergleiche|o que|porque|por que|quais|resuma|почему|как|какие|что|кто|چرا|چگونه|کیا|क्या|क्यों|कैसे|neden|nasıl)(?:\s|$)/u,/^(?:什么|请|为什么|如何|怎样|なぜ|どうして|どの|どんな|왜|어떻게)|(?:ですか|ますか|について教えて|是什么|是什么原因|인가요)$/u,/(?:^|\s)(?:التي تتناول|يتحدث عن|تتحدث عن|تتناول موضوع|اوجه الاختلاف|اوجه الشبه|الفرق بين|عن موضوع|do you recommend|can i find|would you recommend)(?:\s|$)/u],n=t=>e(String(t||``).normalize(`NFC`)).replace(/\s+/g,` `);function r(e){let r=n(e);if(!r||/^(?:isbn|issn|doi)\b|^[\d\sXx.-]+$|^https?:\/\//i.test(r))return!1;let i=r.normalize(`NFD`).replace(/\p{Script=Latin}\p{M}+/gu,e=>e[0]);return a(r)!==`answer`||/^(?:احصر|حدد|اجمع|اعرض|list|identify|recense|enumera|من فضلك|ساعدني|هل يمكنك|ما اثر|اسباب|تاثير|العلاقة بين|please|could we|tell us|expliquez|pourriez-vous|me interesa|quisiera)\s/u.test(i)||/[؟?？¿؛;]/.test(r)||t.some(e=>e.test(i))}function i(e,t,i){let a=n(e);return!a||!r(a)&&(i||a.split(` `).length<3||/\d|https?:\/\//.test(a))?!1:!t.some(e=>[`title`,`work`,`author`,`translator`,`publisher`,`series`,`isbn`,`barcode`].some(t=>e[t]&&n(e[t])===a))}function a(e){let t=n(e).toLowerCase().normalize(`NFD`).replace(/\p{Script=Latin}\p{M}+/gu,e=>e[0]).normalize(`NFC`);return/(?:^|[^\p{L}])(?:قارن|قارني|مقارنه|مقارنة|الفرق بين|الاختلاف بين|الفروق بين|اوجه الشبه|compare|comparer|comparaison|difference between|differences between|difference entre|compara|comparar|comparacion|diferencias? entre|contrast|versus|vs|vergleiche|сравни)(?!\p{L})|比較|比较|对比|비교/u.test(t)?`compare`:/(?:^|[^\p{L}])(?:لخص|تلخيص|ملخص|خلاصة|خلاصه|summari[sz]e|summary|resume[rz]?|resumen|sintetiza|zusammenfassung|кратко)(?!\p{L})|要約|总结|摘要|요약/u.test(t)?`summary`:`answer`}var o=e=>e.normalize(`NFKC`).toLowerCase().replace(/[أآإٱ]/g,`ا`).replace(/[\u064b-\u065f\u0670ـ]/g,``).replace(/\p{Script=Latin}\p{M}*/gu,e=>e.normalize(`NFD`).replace(/\p{M}/gu,``)).replace(/[٠-٩۰-۹]/g,e=>String(e.charCodeAt(0)%16)),s=e=>o(e).replace(/^(?:وال|ال)(?=\p{Script=Arabic}{3})/u,``),c=new Map;for(let e of`عقلانية rationalism rationalisme racionalismo
تجريبية empiricism empirisme empirismo
واقعية realism realisme realismo
مثالية idealism idealisme idealismo
وجودية existentialism existentialisme existencialismo
تخطيط تخطيطية planning planification planificación planeamiento 計画 规划
استراتيجي إستراتيجية استراتيجية استراتيجيات strategic strategy strategies stratégique stratégie estratégico estratégica estrategia 戦略 战略
وطني وطنية national nationale nacional
الأندلس أندلسي أندلسية andalusia andalus andalousie andalucia
تاريخ تاريخية history historical histoire historia 歴史 历史 इतिहास
حضارة حضارات civilization civilisation civilizacion 文明
اقتصاد اقتصادية economics economy economie economia 経済 经济
تجارة تجارية trade commerce comercio 貿易
بحر بحار بحرية ملاحة maritime navigation seafaring maritimo
لؤلؤ لآلئ لؤلؤة pearls pearling pearl perles perlas
إمارات إماراتي إماراتية uae emirates emirats emiratos
شارقة sharjah charjah
دبي dubai dubay
تعليم تدريس تربية تربوي learning teaching education pedagogy pedagogie educacion enseñanza 教育 शिक्षा
طفل أطفال طفولة صغار children child childhood enfance enfants infancia niños 児童
نفس سيكولوجيا psychology psychologie psicologia
قلق توتر anxiety anxiete ansiedad
طب طبية medicine medical medecine medicina 医学
صحة صحية health sante salud
بيئة بيئية ecology environment environnement ecologie ambiente ecologia
مناخ climate climat clima 気候
طاقة energy energie energia
زراعة زراعية farming agriculture agricultura
مياه ماء water eau agua
فضاء كون فلك نجوم astronomy astronomie astronomia cosmos universe 宇宙
رياضيات حساب mathematics math mathematiques matematicas 数学
ذكاء intelligence inteligencia
اصطناعي صناعي artificial artificielle
حاسوب كمبيوتر حوسبة computing computer informatique computacion
برمجة programming programmation programacion
فلسفة فلسفي فلسفية philosophy philosophie filosofia 哲学
اجتماع اجتماعية sociology sociologie sociologia
سياسة سياسي سياسية politics political politique politica
قانون تشريع قوانين law legislation droit derecho
عمارة معماري معمارية architecture arquitectura
فن فنون فنية art arts arte artes
أدب أدبي أدبية literature litterature literatura 文学
رواية روايات روائي novel novels roman romans novela novelas 小説
شعر قصائد قصيدة ديوان poetry poems poesie poesia 詩
سيرة تراجم سير biography biographies biographie biografia
ترجمة ترجمات translation traduction traduccion 翻訳
لغة لغات لسانيات linguistics language langues linguistique lengua linguistica
مكتبة مكتبات library libraries bibliotheque bibliotecas biblioteca 図書館
سفر رحلات رحلة travel voyages viajes
دين أديان religion religions
إسلام إسلامي إسلامية islam islamic islamique islamica
تراث موروث heritage patrimoine patrimonio
جليد ice glace hielo 氷 冰
ذوبان melting melt fonte deshielo
حرارة temperature temperatura 温度
ارتفاع ترتفع rise rising hausse aumento
أسباب سبب يسبب بسبب نتيجة cause causes because raison razones causa causas 原因
حروب حرب war wars guerre guerras guerra`.split(`
`)){let t=e.split(` `).map(s);for(let e of t)c.set(e,t)}var l=new Set(`ما ماذا هل اين اي علم من التي الذي عن في على الى بين و كيف اريد لدي عندي املك املكها مكتبي مكتبتي ابحث اعرض لي اهم افضل تتناول تتحدث حول موضوع يخص هذا هذه كتاب كتب مراجع مصادر اعمال بحث لبحث بحثي قائمة مراجع اقترح تنصحني بقراءتها قارن مقارنة
احصر حصرا اعرض حدد اجمع تناقش يناقش موضوع مدار تتحدث تتضمن تتعلق تتناول list identify discussing address dealing recense recenser traitent abordent enumera enumere tratan abordan اسباب سبب causes cause causa causas raison razones فضلك يمكنك لخص تلخيص ملخص خلاصة قارن مقارنة اوجه فرق فروق اختلاف شبه اشرح وضح لماذا متى بماذا ناقش يتناول تتناول تحدث اعطني مصادر مراجع حول احدث لي
please why how when where who can could you explain summarize summarise summary discuss difference differences between versus vs contrast with to tell give
ocurre con quelles quelle quel pourquoi comment quand qui explique expliquez comparez comparer comparaison entre resume resumer por favor como cuando donde explica compara comparar resumen diferencias diferencia
what which do i have my in on about of and for are is the a an show me find books book library references suggest compare recommend reading list
je l d quels quelles les des sur dans ma de du la le un une et livres livre quels que tengo libros sobre mi en los las el y acerca del biblioteca bibliotheque`.split(/\s+/).map(s)),u=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+|[\p{L}\p{N}\p{M}]+/gu,d=e=>Array.from(e.matchAll(u),e=>s(e[0]));function f(e,t=!0,n=``){let r=d(t?e.replace(/^(?:请|为什么|如何|怎样|なぜ|どうして|比较|总结)+/u,``).replace(/(?:ですか|ますか|について教えて|是什么|について要約)[？?。]*$/u,``):e).filter(t=>t!==`ai`||!/ai[- ]je/i.test(e)),i=[...new Set(r.filter(e=>e&&!l.has(e)).map(e=>t&&e.startsWith(`و`)&&c.has(e.slice(1))&&!c.has(e)?e.slice(1):e))],a=i.length?i:[...new Set(r.filter(Boolean))],o=new Map,s=new Set;function u(e,t){o.has(e)||o.set(e,t),a.includes(e)||s.add(e)}for(let e of a)u(e,e);if(t){for(let e of a)for(let t of c.get(e)||[])u(t,e);if(a.length)for(let e of d(n).filter(e=>e&&!l.has(e)))u(e,a[0])}return{keys:a,lookup:o,expanded:[...s],cjk:[...o.keys()].filter(e=>/\p{Script=Han}/u.test(e))}}function p(e){let t=new Map,n=new Map,r,i;return{scan:function(a,o,c,l=0,d=!1){if(!a)return;let f=l||o===`notes`||o===`contents`,p=new Map;for(let m of String(a).matchAll(u)){let u=s(m[0]);!e.lookup.has(u)&&u.startsWith(`و`)&&e.lookup.has(u.slice(1))&&(u=u.slice(1));let h=e.lookup.has(u)?[u]:e.cjk.length&&/\p{Script=Han}/u.test(u)?e.cjk.filter(e=>u.includes(e)):[];for(let s of h){let u=e.lookup.get(s),h=s===u,g=c+(h?5:0),_={key:u,text:String(a),field:o,page:l,ocr:d,from:m.index,to:m.index+m[0].length,value:g,direct:h};if(f){p.delete(u),p.set(u,_);for(let[e,t]of p){if(_.to-t.from<=290)break;p.delete(e)}if(p.size&&p.size>=(i?.coverage||0)){let e=p.values().next().value,t=p.size*1e3+c*10+[...p.values()].filter(e=>e.direct).length*3-(_.to-e.from)/100;(!i||t>i.rank)&&(i={...e,coverage:p.size,rank:t,end:_.to,concepts:[...p.keys()]})}}(t.get(u)||0)>=g||(t.set(u,g),n.set(u,_),(!r||r.value<g)&&(r=_))}}},result:function(){if(r)return{best:r,support:i,coverage:t.size,proofs:[...n.values()],score:[...t.values()].reduce((e,t)=>e+t,0)}}}}function m(e){let t=new Map,n=0;return{observe(r,i){let a=new Set;i&&n++;for(let n of[r.title,r.work,r.series].filter(Boolean).join(` `).matchAll(u)){let r=s(n[0]);if(r.length<2||a.has(r)||l.has(r)||e.lookup.has(r)||!/[\p{L}]/u.test(r))continue;a.add(r),t.has(r)||t.set(r,{name:n[0],n:0,hits:0});let o=t.get(r);o.n++,i&&o.hits++}},top(){return[...t.values()].filter(e=>e.hits>=2).map(e=>({...e,score:e.hits/Math.sqrt(n*e.n)})).sort((e,t)=>t.score-e.score||t.hits-e.hits).slice(0,6)}}}function h(t,n){if(!n?.ids.length)return;let r=e(t).replace(/[؟?!.]+$/,``).trim(),i=/(?:اول (?:كتابين|اثنين|مرجعين)|الاول والثاني|بينهما|first two|both of them|deux premiers|dos primeros)/u.test(r),o=a(r)===`compare`,s=a(r)===`summary`,c=/(?:منها|منهم|فيها|بينها|بينهم|عنها|هذين|هذه الكتب|لخصها|قارنها|المراجع السابقة|these|them|those|of the results|ces livres|lesquels|entre eux|estos libros|de ellos|estas obras)/u.test(r),l=/^(?:وماذا عن|ماذا عن|وما عن|what about|how about|et pour|et sur|y sobre|y en)\s+/iu,u=/(?:غير المقروء|لم اقرا|unread|non lus|sin leer)/u.test(r);if(!((o||s)&&n.selected?.length&&/(?:المختار|المحدد|selected|sélectionn|seleccionad)/iu.test(r))&&!i&&!c&&!l.test(r)&&!/^(?:لخص|قارن|compare|summarize|resume|compara|resumen|غير المقروءة فقط|unread only)$/u.test(r))return;let d=l.test(r)?r.replace(l,``):``,f=n.selected?.length&&/(?:المختار|المحدد|selected|sélectionn|seleccionad)/iu.test(r);return{topic:[n.topic,d].filter(Boolean).join(` `).slice(-320),extra:d,ids:f?n.selected:i?n.ids.slice(0,2):n.ids,unread:u,mode:o||r.startsWith(`قارن`)?`compare`:s||r.startsWith(`لخص`)?`summary`:`answer`}}function g(t){let n=t.map(({text:t})=>{let n=f(t).keys.filter(e=>e.length>2&&!/\p{N}/u.test(e)),r=new Map;for(let n of e(t).matchAll(/(\d+(?:[.,]\d+)?)\s*(%|٪|km|kg|°c|كلم|كم|متر|عاما|سنة|years?|ans|años)(?!\p{L})/gu))r.set(n[2].replace(`٪`,`%`),n[1]);return{words:n,values:r,negative:/(?:^|\s)(?:لا|لم|ليس|ليست|لن|not|never|no|pas|jamais|nunca)(?:\s|$)/iu.test(t)}}),r=[];for(let e=0;e<n.length;e++)for(let i=e+1;i<n.length;i++){if(t[e].b===t[i].b)continue;let a=n[e],o=n[i],s=a.words.filter(e=>o.words.includes(e));if(!s.length)continue;let c=[...a.values].some(([e,t])=>o.values.has(e)&&t!==o.values.get(e));r.push({ref:`[`+(e+1)+`] ↔ [`+(i+1)+`]`,shared:s.slice(0,4),flag:c||s.length>=2&&a.negative!==o.negative})}return r.sort((e,t)=>Number(t.flag)-Number(e.flag)).slice(0,5)}export{f as a,p as i,h as n,i as o,m as r,a as s,g as t};