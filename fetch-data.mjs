#!/usr/bin/env node
/**
 * showtime-kora — تحديث بيانات الموقع بدون أي تدخل
 * ------------------------------------------------------------------
 * بيكتب ملفين جوه الريبو:
 *   data/schedule.json   المباريات (مقسّمة على البطولات)
 *   data/standings.json  جداول الترتيب
 *   data/news.json       عناوين الأخبار (اليوم السابع: عنوان + وصف قصير + رابط المصدر)
 *
 * من غير أي مكتبات خارجية — Node 20 فيه fetch جاهز.
 * لو بطولة فشلت، باقي البطولات بتكمل عادي، والملف القديم بيتحفظ للبطولة دي
 * بدل ما يتمسح.
 *
 * التشغيل:  node fetch-data.mjs              (كل حاجة)
 *           node fetch-data.mjs --news-only  (الأخبار بس)
 */

import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";


/* ------------------------------------------------------------------ */
/* قاموس أسماء الفرق بالعربي (من ar-teams)                              */
/* ------------------------------------------------------------------ */
// Generated 2026-12-01. status after // : WD = Arabic label from Wikidata/ar-wiki, REVIEW = check, TRANSLIT = my transliteration not an official name, UNRESOLVED
const AR_TEAMS = {
  // ---- Europa League (Dec 9-11 matchday; nothing in the Nov30-Dec8 window)
  "AC Milan": "إيه سي ميلان",  // WD
  "AFC Bournemouth": "بورنموث",  // WD
  "AZ Alkmaar": "إي زد ألكمار",  // WD
  "Anderlecht": "رويال أندرلخت",  // WD
  "Ararat-Armenia": "أرارات أرمينيا",  // TRANSLIT
  "Bayer Leverkusen": "باير 04 ليفركوزن",  // WD
  "Benfica": "بنفيكا",  // WD
  "Besiktas": "بشكتاش",  // WD
  "Celta Vigo": "سيلتا فيغو",  // WD
  "Celtic": "سلتيك",  // WD
  "Crystal Palace": "كريستال بالاس",  // WD
  "Dinamo Zagreb": "دينامو زغرب",  // WD
  "Ferencvaros": "فيرينتسفاروشي",  // WD
  "Hapoel Be'er": "هبوعيل بئر السبع",  // WD
  "Jagiellonia Bialystok": "ياغيلونيا بياويستوك",  // WD
  "Juventus": "يوفنتوس",  // WD
  "Lech Poznan": "لخ بوزنان",  // WD
  "Levski Sofia": "ليفسكي صوفيا",  // WD
  "Lillestrom": "ليلستروم",  // WD
  "Lyon": "أولمبيك ليون",  // WD
  "Marseille": "أولمبيك مرسيليا",  // WD
  "NEC Nijmegen": "إن إي سي نيميخن",  // WD
  "NK Celje": "تساليه",  // WD
  "OFI Crete": "أوفي كريت",  // WD
  "Olympiacos": "أولمبياكوس",  // WD
  "Omonia Nicosia": "أومونيا",  // WD
  "RB Salzburg": "ريد بل سالزبورغ",  // WD
  "Real Sociedad": "ريال سوسيداد",  // WD
  "SK Sturm Graz": "شتورم غراتس",  // WD
  "Sparta Prague": "سبارتا براغ",  // WD
  "Stade Rennais": "ستاد رين",  // WD
  "Sunderland": "سندرلاند",  // WD
  "TSG Hoffenheim": "هوفنهايم",  // WD
  "Torreense": "تورينسي",  // WD
  "Union St.-Gilloise": "سانت خيلويزي",  // WD
  "Viktoria Plzen": "فكتوريا بلزن",  // WD
  // ---- Conference League (Dec 9-11 matchday; nothing in window)
  "AGF": "آرهوس جمناستيك فورينينغ",  // WD
  "AS Monaco": "موناكو",  // WD
  "Ajax Amsterdam": "أياكس أمستردام",  // WD
  "Atalanta": "أتالانتا",  // WD
  "Borac Banja Luka": "بوراتس بانيا لوكا",  // WD
  "Braga": "سبورتينغ براغا",  // WD
  "Brighton & Hove Albion": "برايتون أند هوف ألبيون",  // WD
  "CSKA Sofia": "سسكا صوفيا",  // WD
  "Egnatia": "إغناتيا",  // WD
  "F.C. København": "كوبنهاغن",  // WD
  "FC Lugano": "لوغانو",  // WD
  "FC Midtjylland": "ميتييلاند",  // WD
  "FC Nordsjælland": "نوردشيلاند",  // WD
  "FC Thun": "ثون",  // WD
  "FC Twente": "تفينتي أنشخيدة",  // WD
  "Getafe": "خيتافي",  // WD
  "Hajduk Split": "هايدوك سبليت",  // WD
  "Heart of Midlothian": "هارت أوف ميدلوثيان",  // WD
  "Iberia 1999": "إيبيريا 1999",  // TRANSLIT; renamed from Saburtalo, wd label is old
  "Inter D'Escaldes": "إنتر إسكالديس",  // TRANSLIT
  "Jablonec": "يابلونتس",  // WD
  "KAA Gent": "خنت",  // WD
  "Kairat Almaty": "كايرات",  // WD
  "Kauno Zalgiris": "كانو-زالجيريس",  // WD
  "KuPS Kuopio": "كووبيون بالوسيورا",  // WD
  "Lincoln Red Imps": "لينكولن ريد إيمبس",  // WD
  "Mjällby AIF": "ميالبو",  // WD
  "Pafos": "بافوس",  // WD
  "Panathinaikos": "باناثينايكوس",  // WD
  "Red Star Belgrade": "النجم الأحمر بلغراد",  // WD
  "Riga FC": "ريغا",  // WD
  "SC Freiburg": "فرايبورغ",  // WD
  "SK Brann": "بران",  // WD
  "Sint-Truidense": "سينت ترويدن",  // WD
  "Trabzonspor": "طرابزون سبور",  // WD
  "Universitatea Craiova": "يونيفرسيتاتيا كرايوفا",  // WD
  // ---- DFB-Pokal
  "Bayer Leverkusen": "باير 04 ليفركوزن",  // WD
  "Bayern Munich": "بايرن ميونخ",  // WD
  "Borussia Dortmund": "بوروسيا دورتموند",  // WD
  "Borussia Mönchengladbach": "بوروسيا مونشنغلادباخ",  // WD
  "Dynamo Dresden": "دينامو درسدن",  // WD
  "Eintracht Frankfurt": "آينتراخت فرانكفورت",  // WD
  "FC Augsburg": "آوغسبورغ",  // WD
  "FC Cologne": "كولن",  // WD
  "Hertha Berlin": "هرتا برلين",  // WD
  "Holstein Kiel": "هولشتاين كيل",  // WD
  "Kaiserslautern": "كايزرسلاوترن",  // WD
  "RB Leipzig": "آر بي لايبزيغ",  // WD
  "SC Freiburg": "فرايبورغ",  // WD
  "SV Darmstadt 98": "دارمشتات 98",  // WD
  "VfB Stuttgart": "شتوتغارت",  // WD
  "VfL Bochum": "بوخوم",  // WD
  // ---- Coupe de France (no matches in window, no teams)
  // ---- Copa del Rey
  "Alavés": "ديبورتيفو ألافيس",  // WD
  "Albacete": "ألباسيتي",  // WD
  "Almería": "ألميريا",  // WD
  "Amorebieta": "أموريبايتا",  // WD
  "Antequera CF": "أنتيقرة",  // REVIEW wd historic Arabic spelling
  "Arosa": "أروسا",  // TRANSLIT
  "Athletic Club": "أتلتيك بلباو",  // REVIEW wd spells أثلتيك
  "Atlético Paso": "أتلتيكو باسو",  // TRANSLIT
  "Burgos": "بورغوس",  // WD
  "CD Extremadura": "ديبورتيفو إكستريمادورا",  // WD
  "CD Sabadell": "ساباديل",  // WD
  "CE Europa": "أوروبا",  // WD
  "Castellón": "كاستييون",  // WD
  "Celta Vigo": "سيلتا فيغو",  // WD
  "Ceuta": "سبتة",  // WD
  "Coria": "كوريا",  // TRANSLIT
  "Cultural Leonesa": "كولتورال ليونيسا",  // WD
  "Cádiz": "قادش",  // WD
  "Deportivo": "ديبورتيفو لاكورونيا",  // WD
  "Eibar": "إيبار",  // WD
  "Elche": "إلتشي",  // WD
  "Eldense": "إلدنس",  // WD
  "FC Andorra": "أندورا",  // WD
  "FC Cartagena": "قرطاجنة",  // REVIEW wd historic Arabic spelling
  "Getafe": "خيتافي",  // WD
  "Gimnástica Torrelavega": "جيمناستيسيا توريلافيجا",  // REVIEW wd
  "Girona": "جيرونا",  // WD
  "Granada": "غرناطة",  // WD
  "Huesca": "ويسكا",  // WD
  "Las Palmas": "لاس بالماس",  // WD
  "Leganés": "ليغانيس",  // WD
  "Levante": "ليفانتي",  // WD
  "Mallorca": "ريال مايوركا",  // WD
  "Mirandés": "ميرانديس",  // WD
  "Málaga": "ملقا",  // WD
  "Numancia": "نومانسيا",  // WD
  "Osasuna": "أوساسونا",  // WD
  "Ponferradina": "بونفيرادينا",  // WD
  "Portugalete": "بورتغاليتي",  // TRANSLIT
  "Racing Santander": "راسينغ سانتاندير",  // WD
  "Rayo Majadahonda": "رايو ماخاداهوندا",  // WD
  "Rayo Vallecano": "رايو فايكانو",  // WD
  "Real Betis": "ريال بيتيس",  // WD
  "Real Jaen CF": "ريال جيان",  // WD
  "Real Valladolid": "ريال بلد الوليد",  // WD
  "Real Zaragoza": "ريال سرقسطة",  // WD
  "Real Ávila": "ريال آبلة",  // REVIEW wd
  "Reus FC Reddis": "ريوس ريديس",  // TRANSLIT
  "Sant Andreu": "سان أندرو",  // REVIEW wd
  "Sestao": "سيستاو ريفر",  // WD
  "Sevilla": "إشبيلية",  // WD
  "Sporting Gijón": "ريال سبورتينغ خيخون",  // WD
  "Tenerife": "تينيريفي",  // WD
  "Valencia": "فالنسيا",  // WD
  "Villarreal": "فياريال",  // WD
  "Zamora CF": "سمورة",  // REVIEW wd historic Arabic spelling
  // ---- Coppa Italia
  "Como": "كومو",  // WD
  "Cremonese": "كريمونيزي",  // WD
  "Genoa": "جنوى",  // WD
  "Internazionale": "إنتر ميلان",  // WD
  "Juventus": "يوفنتوس",  // WD
  "Sassuolo": "ساسولو",  // WD
  // ---- AFC Champions League Elite
  "Al Ahli": "الأهلي السعودي",  // WD + qualifier to avoid Al Ahly clash
  "Al Ain": "العين",  // WD
  "Al Hilal": "الهلال",  // WD short (Saudi)
  "Al Ittihad": "الاتحاد",  // WD short (Saudi)
  "Al Nassr": "النصر",  // WD short
  "Al Qadsiah": "القادسية",  // WD short (Saudi)
  "Al Sadd": "السد",  // WD short
  "Al Wasl": "الوصل",  // WD
  "Al-Gharafa": "الغرافة",  // WD
  "Al-Quwa Al-Jawiya": "القوة الجوية",  // WD
  "Al-Shamal": "الشمال",  // WD
  "Beijing Guoan": "بكين غوان",  // REVIEW wd label has old sponsor
  "Buriram United": "بوريرام يونايتد",  // WD
  "Cong An Ha Noi": "كونغ آن هانوي",  // WD
  "Daejeon Hana Citizen FC": "دايجون هانا سيتزن",  // WD
  "Esteghlal FC": "استقلال طهران",  // WD
  "Gamba Osaka": "غامبا أوساكا",  // WD
  "Jeonbuk Hyundai Motors": "جونبك هيونداي موتورز",  // WD
  "Johor Darul Ta'zim": "جوهر دار التعظيم",  // WD
  "Kashima Antlers": "كاشيما أنتلرز",  // WD
  "Kashiwa Reysol": "كاشيوا ريسول",  // WD
  "Kyoto Sanga": "كيوتو سانغا",  // WD
  "Neftchi Fergana": "نيفتشي فرغانة",  // WD
  "Newcastle Jets": "نيوكاسل جيتس",  // REVIEW wd label is old name
  "Pakhtakor": "باختاكور",  // WD short
  "Pohang Steelers": "بوهانغ ستيلرز",  // WD
  "Port FC": "بورت",  // WD
  "Ratchaburi FC": "راتشابوري",  // REVIEW wd label has sponsor
  "Shabab Al Ahli": "شباب الأهلي",  // WD
  "Shanghai Port FC": "شنغهاي بورت",  // REVIEW wd label is old sponsor name
  "Tractor": "تراكتور",  // WD
  "Vissel Kobe": "فيسيل كوبه",  // WD
  // ---- CAF Champions League
  "Al Hilal Omdurman": "الهلال السوداني",  // REVIEW media usage; wd label is just الهلال
  "Club Africain": "النادي الإفريقي",  // WD
  "Colombe Sportiv Du Dja Et Lobo": "كولومب سبورتيف دو دجا إي لوبو",  // TRANSLIT
  "Esperance Sportive de Tunis": "الترجي الرياضي التونسي",  // WD
  "FC Nouadhibou": "نواذيبو",  // WD
  "Horoya": "هورويا",  // WD
  "MC Alger": "مولودية الجزائر",  // WD
  "Maghreb As De Fès": "المغرب الفاسي",  // WD
  "Orlando Pirates": "أورلاندو بيراتس",  // WD
  "Petro de Luanda": "بترو إتليتيكو",  // WD
  "Pyramids FC": "بيراميدز",  // WD
  "RSB Berkane": "نهضة بركان",  // WD
  "Simba SC": "سيمبا",  // WD
  "Wiliete SC": "ويليتي",  // TRANSLIT
  "Young Africans": "يانغ أفريكانز",  // WD
  "Zamalek": "الزمالك",  // WD
  // ---- CAF Confederation Cup
  "AS FAR": "الجيش الملكي",  // WD short
  "AS Maniema Union": "مانيما يونيون",  // WD
  "ASKO Kara": "أسكو كارا",  // WD
  "Al Ahli Tripoli": "الأهلي طرابلس",  // WD
  "Al Ahly": "الأهلي",  // WD short (Egyptian)
  "Associação Black Bulls": "بلاك بولز",  // WD
  "Azam FC": "عزام يونايتد",  // WD
  "CD Primeiro de Agosto": "بريميرو دي أغوستو",  // WD
  "CR Belouizdad": "شباب بلوزداد",  // WD
  "Club Sportif Sfaxien": "النادي الرياضي الصفاقسي",  // WD
  "Douanes": "UNRESOLVED",  // UNRESOLVED: country unknown, candidates AS Douanes (Senegal, wd اتحاد دوانس) or AS Douanes (Togo)
  "Durban City": "ديربان سيتي",  // TRANSLIT; club renamed from Maritzburg United, wd label is old
  "Raja Casablanca": "الرجاء",  // WD short
  "Red Arrows": "ريد أروس",  // WD
  "Réal Bamako": "ريال باماكو",  // WD
  "Singida Black Stars": "سينجيدا بلاك ستارز",  // TRANSLIT
  "USM Alger": "اتحاد الجزائر",  // WD
  // ---- Egypt Capital Cup (TheSportsDB 5185, round 3, 1-3 Dec)
  "Abou Qir Fertilizers": "أبو قير للأسمدة",  // WD
  "Al Ittihad Alexandria": "الاتحاد السكندري",  // WD short
  "Al-Mokawloon al-Arab": "المقاولون العرب",  // WD
  "Asyut Petroleum": "بترول أسيوط",  // WD
  "Ceramica Cleopatra": "سيراميكا كيلوباترا",  // WD
  "ENPPI": "إنبي",  // WD
  "El Gouna": "الجونة",  // WD
  "Ghazl El Mahalla": "غزل المحلة",  // WD
  "Modern Sport": "مودرن سبورت",  // WD
  "National Bank of Egypt": "البنك الأهلي",  // WD short
  "Petrojet": "بتروجيت",  // WD
  "Pyramids": "بيراميدز",  // WD
  "Smouha": "سموحة",  // WD
  "Tala'ea El Gaish": "طلائع الجيش",  // WD
  "Wadi Degla": "وادي دجلة",  // WD
  "ZED": "زد",  // WD
  // ---- Egyptian Premier League (Wikipedia 2026–27 spellings → نفس أسماء المباريات)
  "Abou Qir": "أبو قير للأسمدة",  // WD
  "Al Masry": "المصري",  // WD short
  "Al Mokawloon Al Arab": "المقاولون العرب",  // WD
  "El Qanah": "القناة",  // WD
  "El Sharkia Enppi": "إنبي",  // WD — نفس الاسم اللي المباريات بتكتبه
  "Montakhab El Suez Petrojet": "بتروجيت",  // WD
  // ---- FIFA U-17 World Cup (ESPN strings end in ' U17'; pattern: country + تحت 17 سنة; country names are standard Arabic, from my knowledge, not API-verified)
  "Algeria U17": "الجزائر تحت 17 سنة",  // COUNTRY-STD
  "Argentina U17": "الأرجنتين تحت 17 سنة",  // COUNTRY-STD
  "Australia U17": "أستراليا تحت 17 سنة",  // COUNTRY-STD
  "Belgium U17": "بلجيكا تحت 17 سنة",  // COUNTRY-STD
  "Brazil U17": "البرازيل تحت 17 سنة",  // COUNTRY-STD
  "Chile U17": "تشيلي تحت 17 سنة",  // COUNTRY-STD
  "China U17": "الصين تحت 17 سنة",  // COUNTRY-STD
  "Colombia U17": "كولومبيا تحت 17 سنة",  // COUNTRY-STD
  "Croatia U17": "كرواتيا تحت 17 سنة",  // COUNTRY-STD
  "Dominican Republic U17": "جمهورية الدومينيكان تحت 17 سنة",  // COUNTRY-STD
  "Ecuador U17": "الإكوادور تحت 17 سنة",  // COUNTRY-STD
  "Egypt U17": "مصر تحت 17 سنة",  // COUNTRY-STD
  "France U17": "فرنسا تحت 17 سنة",  // COUNTRY-STD
  "Greece U17": "اليونان تحت 17 سنة",  // COUNTRY-STD
  "Italy U17": "إيطاليا تحت 17 سنة",  // COUNTRY-STD
  "Ivory Coast U17": "ساحل العاج تحت 17 سنة",  // COUNTRY-STD
  "Japan U17": "اليابان تحت 17 سنة",  // COUNTRY-STD
  "Mali U17": "مالي تحت 17 سنة",  // COUNTRY-STD
  "Mexico U17": "المكسيك تحت 17 سنة",  // COUNTRY-STD
  "Morocco U17": "المغرب تحت 17 سنة",  // COUNTRY-STD
  "Mozambique U17": "موزمبيق تحت 17 سنة",  // COUNTRY-STD
  "Republic of Ireland U17": "أيرلندا تحت 17 سنة",  // COUNTRY-STD
  "Saudi Arabia U17": "السعودية تحت 17 سنة",  // COUNTRY-STD
  "Senegal U17": "السنغال تحت 17 سنة",  // COUNTRY-STD
  "Serbia U17": "صربيا تحت 17 سنة",  // COUNTRY-STD
  "South Korea U17": "كوريا الجنوبية تحت 17 سنة",  // COUNTRY-STD
  "Spain U17": "إسبانيا تحت 17 سنة",  // COUNTRY-STD
  "Tajikistan U17": "طاجيكستان تحت 17 سنة",  // COUNTRY-STD
  "Uganda U17": "أوغندا تحت 17 سنة",  // COUNTRY-STD
  "Uruguay U17": "أوروغواي تحت 17 سنة",  // COUNTRY-STD
  "Uzbekistan U17": "أوزبكستان تحت 17 سنة",  // COUNTRY-STD
  "Venezuela U17": "فنزويلا تحت 17 سنة",  // COUNTRY-STD
  // ---- إضافات (أسماء كانت بتظهر إنجليزي)
  "SC Paderborn 07": "بادربورن 07",  // REVIEW
  "Le Mans": "لو مان",  // REVIEW
  "Feyenoord Rotterdam": "فينورد روتردام",  // REVIEW
  "Amed SFK": "أميد سبور",  // REVIEW
  "Erzurum BB": "أرضروم سبور",  // REVIEW
  "Çorum FK": "تشوروم سبور",  // REVIEW
};
/* أسماء إضافية بالعربي من قواميس الصفحة (نفس شكل AR_TEAMS) */
const NAME_EXTRA = {
  "AEK Athens": "آيك أثينا",
  "AS Roma": "روما",
  "Abha": "أبها",
  "Ajax": "اياكس",
  "Al Diriyah": "الدرعية",
  "Al Shabab": "الشباب",
  "Al-Ahli": "الأهلي السعودي",
  "Al-Ettifaq": "الاتفاق",
  "Al-Faisaly": "الفيصلي",
  "Al-Fateh": "الفتح",
  "Al-Fayha": "الفيحاء",
  "Al-Hazem": "الحزم",
  "Al-Hilal": "الهلال",
  "Al-Ittihad": "الاتحاد",
  "Al-Khaleej": "الخليج",
  "Al-Kholood": "الخلود",
  "Al-Najma": "النجمة",
  "Al-Nassr": "النصر",
  "Al-Okhdood": "الأخدود",
  "Al-Orobah": "العروبة",
  "Al-Qadsiah": "القادسية",
  "Al-Raed": "الرائد",
  "Al-Riyadh": "الرياض",
  "Al-Taawoun": "التعاون",
  "Alanyaspor": "ألانيا سبور",
  "Alaves": "ألافيس",
  "Almeria": "ألميريا",
  "Amed": "آمد",
  "Angers": "أنجيه",
  "Anglet Genets": "أنجليه جنيتس",
  "Angouleme": "أنغوليم",
  "Antalyaspor": "أنطاليا سبور",
  "Arsenal": "أرسنال",
  "Aston Villa": "أستون فيلا",
  "Athletic Bilbao": "أتلتيك بلباو",
  "Atletico Madrid": "أتلتيكو مدريد",
  "Augsburg": "أوغسبورغ",
  "Auxerre": "أوكسير",
  "Baladeyet El Mahalla": "بلديهالمحله",
  "Barcelona": "برشلونة",
  "Biesheim": "بيسهايم",
  "Bodo Glimt": "بودو غليمت",
  "Bodrumspor": "بودروم سبور",
  "Bologna": "بولونيا",
  "Borussia Monchengladbach": "بوروسيا مونشنغلادباخ",
  "Bournemouth": "بورنموث",
  "Brentford": "برينتفورد",
  "Brest": "بريست",
  "Brighton": "برايتون",
  "Burnley": "بيرنلي",
  "Cagliari": "كالياري",
  "Caykur Rizespor": "ريزه سبور",
  "Chassieu Declines FC": "شاسيو ديكلين",
  "Chelsea": "تشيلسي",
  "Club Brugge": "كلوب بروج",
  "Coventry City": "كوفنتري سيتي",
  "Damac": "ضمك",
  "Darmstadt 98": "دارمشتات98",
  "Deportivo La Coruna": "ديبورتيفو لاكورونيا",
  "ESA Linas-Montlhery": "إي إس إيه لينا مونثليري",
  "El Sekka El Hadid": "السكهالحديد",
  "Espanyol": "إسبانيول",
  "Esperance": "الترجي",
  "Everton": "إيفرتون",
  "Eyupspor": "أيوب سبور",
  "FC Koln": "كولن",
  "FC Limonest": "ليمونست",
  "Fatih Karagumruk": "فاتح كراغمروك",
  "Fenerbahce": "فنربخشة",
  "Feyenoord": "فينورد",
  "Fiorentina": "فيورنتينا",
  "Freiburg": "فرايبورغ",
  "Frejus": "فريجوس",
  "Frosinone": "فروزينوني",
  "Fulham": "فولهام",
  "Galatasaray": "غلطة سراي",
  "Gaziantep FK": "غازي عنتاب",
  "Genclerbirligi": "جنجلربيرليغي",
  "Goztepe": "غوزتبه",
  "Hamburger SV": "هامبورغ",
  "Hannover 96": "هانوفر",
  "Hapoel Beer Sheva": "هابويل بئر السبع",
  "Haras El Hodoud": "حرسالحدود",
  "Hauts Lyonnais": "أو ليونيه",
  "Heidenheim": "هايدنهايم",
  "Hellas Verona": "هيلاس فيرونا",
  "Hoffenheim": "هوفنهايم",
  "Hull City": "هال سيتي",
  "Inter Milan": "إنتر ميلان",
  "Ipswich Town": "إيبسويتش تاون",
  "Ismaily": "الاسماعيلي",
  "Istanbul Basaksehir": "باشاك شهير",
  "Karabukspor": "كارابوكسبور",
  "Kasimpasa": "قاسم باشا",
  "Kayserispor": "قيصري سبور",
  "Kocaelispor": "كوجالي سبور",
  "Konyaspor": "قونيا سبور",
  "LASK Linz": "لاسك لينز",
  "La Tamponnaise": "لا تامبونيز",
  "Lazio": "لاتسيو",
  "Le Havre": "لوهافر",
  "Lecce": "ليتشي",
  "Leeds United": "ليدز يونايتد",
  "Leicester City": "ليستر سيتي",
  "Les Ulis": "ليه أولي",
  "Lille": "ليل",
  "Liverpool": "ليفربول",
  "Lorient": "لوريان",
  "Maghreb de Fes": "المغرب الفاسي",
  "Mainz": "ماينز",
  "Malaga": "ملقا",
  "Manchester City": "مانشستر سيتي",
  "Manchester United": "مانشستر يونايتد",
  "Metz": "ميتز",
  "Millwall": "ميلوول",
  "Monaco": "موناكو",
  "Monza": "مونزا",
  "NEOM": "نيوم",
  "Nantes": "نانت",
  "Napoli": "نابولي",
  "Newcastle": "نيوكاسل",
  "Newcastle United": "نيوكاسل يونايتد",
  "Nottingham Forest": "نوتنغهام فورست",
  "Nueillaubiers": "نويلوبيه",
  "OGC Nice": "نيس",
  "Oberlauterbach": "أوبرلاوترباخ",
  "PSV Eindhoven": "آيندهوفن",
  "Paderborn": "بادربورن",
  "Palermo": "باليرمو",
  "Paris FC": "باريس إف سي",
  "Paris Saint-Germain": "باريس سان جيرمان",
  "Parma": "بارما",
  "Pisa": "بيزا",
  "Porto": "بورتو",
  "Primeiro de Agosto": "بريميرو دي أغوستو",
  "RC Lens": "لانس",
  "Racing Besancon": "راسينغ بيزانسون",
  "Racing Chambery": "راسينغ شامبيري",
  "Racing de Santander": "راسينغ سانتاندير",
  "Raja": "الرجاء",
  "Rangers": "رينجرز",
  "Real Madrid": "ريال مدريد",
  "Real Oviedo": "ريال أوفييدو",
  "Reims": "ريمس",
  "Rennes": "رين",
  "Rochefort FC": "روشفور",
  "Roma": "روما",
  "SV Elversberg": "إلفرسبيرغ",
  "Sabah FK": "صباح",
  "Saint-Die Kellermann": "سان دييه كيلرمان",
  "Saint-Etienne": "سانت إتيان",
  "Samsunspor": "سامسون سبور",
  "Schalke 04": "شالكه",
  "Shakhtar Donetsk": "شاختار دونيتسك",
  "Sivasspor": "سيفاس سبور",
  "Slavia Prague": "سلافيا براغ",
  "Slovan Bratislava": "سلوفان براتيسلافا",
  "Sochaux": "سوشو",
  "Southampton": "ساوثهامبتون",
  "Sporting CP": "سبورتينغ لشبونة",
  "St Paul en Jarez": "سان بول أون جارير",
  "St. Pauli": "سانت باولي",
  "Stade Bordelais": "ستاد بوردولي",
  "Strasbourg": "ستراسبورغ",
  "Talange": "تالانج",
  "Torino": "تورينو",
  "Tottenham": "توتنهام",
  "Toulouse": "تولوز",
  "Troyes": "تروا",
  "US Marseille Endoume": "مرسيليا إندوم",
  "Udinese": "أودينيزي",
  "Union Berlin": "يونيون برلين",
  "Venezia": "فينيسيا",
  "VfL Wolfsburg": "فولفسبورغ",
  "Viking FK": "فايكنغ",
  "Werder Bremen": "فيردر بريمن",
  "West Ham": "وستهام",
  "West Ham United": "وست هام يونايتد",
  "Wolverhampton Wanderers": "وولفرهامبتون",
  "Wydad": "الوداد"
};
const AR_ALL = Object.assign({}, AR_TEAMS, NAME_EXTRA);
const AR_INV = (() => { const o = {}; Object.keys(AR_ALL).forEach(e => { const a = AR_ALL[e]; if (e && a && !o[a]) o[a] = e; }); return o; })();



const ROOT = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(ROOT, "data");
const SCHEDULE_FILE = join(DATA_DIR, "schedule.json");
const STANDINGS_FILE = join(DATA_DIR, "standings.json");
const NEWS_FILE = join(DATA_DIR, "news.json");

const TZ = "Africa/Cairo";
const SEASON = new Date().getFullYear();   // موسم ESPN للسنه اللي بنجيب فيها الهدافين
const DAYS_BACK = 45;     // 45 يوم لورا: كفاية ٥ جولات كاملة (فيه بريكات دولية) عشان صفحة الفريق تلاقي آخر 5 نتايج حقيقية — الصفحة الرئيسية لسه بتشيل اللي أقدم من يومين
const DAYS_AHEAD = 7;     // لحد ٧ أيام قدام
const SDB_KEY = "123";    // مفتاح TheSportsDB المجاني
const MIN_TABLE_ROWS = 8; // أقل من كده الجدول ناقص ومش بنكتبه
const UA = "showtime-kora-data/1.0 (+https://taher141.github.io/showtime-kora/)";
const PAUSE = 120;        // فاصل صغير بين الطلبات

/* ------------------------------------------------------------------ */
/* البطولات                                                            */
/* groups: true  = نظام مجموعات، مفيش جدول واحد فمش بنجيب ترتيب          */
/* noTable: true = كأس، ملوش جدول ترتيب                                  */
/* sdb           = رقم البطولة في TheSportsDB (بديل لو ESPN وقع)         */
/* ------------------------------------------------------------------ */
const COMPETITIONS = [
  { ar: "الدوري الإنجليزي", espn: "eng.1" },
  { ar: "الدوري الإسباني", espn: "esp.1" },
  { ar: "الدوري الإيطالي", espn: "ita.1" },
  { ar: "الدوري الألماني", espn: "ger.1" },
  { ar: "الدوري الفرنسي", espn: "fra.1" },
  { ar: "دوري أبطال أوروبا", espn: "uefa.champions", ucl: true },
  { ar: "الدوري المصري", espn: "egy.1", sdb: "4829" },
  { ar: "الدوري السعودي", espn: "ksa.1" },
  { ar: "الدوري التركي", espn: "tur.1" },
  { ar: "الدوري الأوروبي", espn: "uefa.europa" },
  { ar: "دوري المؤتمرات الأوروبي", espn: "uefa.europa.conf" },
  { ar: "كأس عاصمة مصر", sdb: "5185" },
  { ar: "كأس ألمانيا", espn: "ger.dfb_pokal", noTable: true },
  { ar: "كأس فرنسا", espn: "fra.coupe_de_france", noTable: true },
  { ar: "كأس إسبانيا", espn: "esp.copa_del_rey", noTable: true },
  { ar: "كأس إيطاليا", espn: "ita.coppa_italia", noTable: true },
  /* كؤوس وسوبرات كانت ناقصة — نفس الأسماء اللي في الصفحة بالحرف عشان الدمج يشتغل */
  { ar: "كأس إنجلترا", espn: "eng.fa", sdb: "4482", noTable: true },
  { ar: "كأس الرابطة الإنجليزية", espn: "eng.league_cup", sdb: "4570", noTable: true },
  { ar: "كأس دوري البطولة الإنجليزية", espn: "eng.trophy", sdb: "4847", groups: true },
  { ar: "كأس الملك", espn: "ksa.kings.cup", sdb: "5649", noTable: true },
  { ar: "السوبر الإسباني", espn: "esp.super_cup", sdb: "4511", noTable: true },
  { ar: "السوبر الإيطالي", espn: "ita.super_cup", noTable: true },
  { ar: "الدرع الألماني", espn: "ger.super_cup", noTable: true },
  { ar: "الدرع الفرنسي", espn: "fra.super_cup", noTable: true },
  { ar: "كأس السوبر الأوروبي", espn: "uefa.super_cup", noTable: true },
  { ar: "السوبر السعودي", sdb: "5650", noTable: true },
  { ar: "دوري أبطال آسيا النخبة", espn: "afc.champions", groups: true },
  { ar: "دوري أبطال أفريقيا", espn: "caf.champions", groups: true },
  { ar: "الكونفدرالية الأفريقية", espn: "caf.confed", groups: true },
];

/* ------------------------------------------------------------------ */
/* تواريخ القاهرة — نفس منطق الصفحة (fxCairo / fxTz)                    */
/* ------------------------------------------------------------------ */
const sleep = ms => new Promise(r => setTimeout(r, ms));

const DTF = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

function cairoParts(ms) {
  const o = {};
  for (const p of DTF.formatToParts(new Date(ms))) o[p.type] = p.value;
  return o;
}
function cairoLocal(ms) {
  const p = cairoParts(ms);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
function cairoDay(ms) {
  const p = cairoParts(ms);
  return `${p.year}-${p.month}-${p.day}`;
}
function cairoOffset(local) {
  const g = Date.parse(local + ":00Z");
  if (isNaN(g)) return "+02:00";
  for (const o of [2, 3]) if (cairoLocal(g - o * 36e5) === local) return "+0" + o + ":00";
  return "+02:00";
}

/* ------------------------------------------------------------------ */
/* طلبات الشبكة                                                        */
/* ------------------------------------------------------------------ */
async function getJSON(url) {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(1200 * attempt);
    let res;
    try {
      res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" } });
    } catch (e) {
      last = new Error("network: " + ((e && e.message) || e));
      continue;
    }
    if (res.status === 429) { last = new Error("HTTP 429 (rate limited)"); continue; }
    if (!res.ok) throw new Error("HTTP " + res.status);
    try { return await res.json(); }
    catch { last = new Error("bad JSON"); continue; }
  }
  throw last || new Error("request failed");
}

/* ------------------------------------------------------------------ */
/* شكل صف المباراة — نفس اللي الصفحة بتبنيه بالظبط                      */
/* {home, away, homeLogo, awayLogo, league, time, channel,             */
/*  commentator, note, scoreHome, scoreAway, sources}                  */
/* time = 2026-12-05T20:00:00+02:00  (توقيت القاهرة + الفرق)            */
/* ------------------------------------------------------------------ */
const SKIP_ESPN = /POSTPONED|CANCELED|CANCELLED|ABANDONED|SUSPENDED|FORFEIT/i;   // المباريات دي مش بتتكتب خالص
const SKIP_SDB = /postponed|cancel|abandon/i;
const FIN_SDB = /finished|^ft$|^aet$|^pen$/i;                                   // خلصت: بتتكتب بنتيجتها النهائية

/* اسم الفريق بالعربي من ملف ar-teams.mjs.
   لو الاسم مش موجود، أو قيمته UNRESOLVED، بيفضل الإنجليزي زي ما هو. */
const arTeam = name => {
  const v = AR_TEAMS[name];
  return v && v !== "UNRESOLVED" ? v : name;
};

function baseRow(comp, local) {
  return {
    home: "", away: "", homeLogo: "", awayLogo: "",
    league: comp.ar,
    time: local + ":00" + cairoOffset(local),
    channel: "", commentator: "", note: "",
    scoreHome: null, scoreAway: null,
    sources: []
  };
}

function espnRow(ev, comp, fromDay, toDay) {
  const c = (ev.competitions && ev.competitions[0]) || {};
  const st = (c.status && c.status.type) || (ev.status && ev.status.type) || {};
  if (SKIP_ESPN.test(String(st.name || ""))) return null;
  // المباراة اللي خلصت بتتكتب بنتيجتها النهائية (ended + scoreHome + scoreAway). اللي شغالة دلوقتي بتفضل من غير نتيجة، عشان الملف بيتحدّث كل ٣ ساعات ونتيجة قديمة تبان غلط.
  const finished = st.completed === true || st.state === "post";

  const list = c.competitors || [];
  const h = list.find(x => x.homeAway === "home");
  const a = list.find(x => x.homeAway === "away");
  if (!h || !a) return null;

  const home = (h.team && (h.team.displayName || h.team.name)) || "";
  const away = (a.team && (a.team.displayName || a.team.name)) || "";
  if (!home || !away) return null;
  if (/^TBD/i.test(home) || /^TBD/i.test(away)) return null;

  const ms = Date.parse(ev.date || c.date || c.startDate);
  if (isNaN(ms)) return null;

  const local = cairoLocal(ms), day = local.slice(0, 10);
  if (day < fromDay || day > toDay) return null;

  const row = baseRow(comp, local);
  row.home = arTeam(home);
  row.away = arTeam(away);
  row.homeLogo = (h.team && h.team.logo) || "";
  row.awayLogo = (a.team && a.team.logo) || "";
  if (ev.id && comp.espn) { row.eid = String(ev.id); row.eslug = comp.espn; }
  if (finished) {
    const sh = parseInt(h.score, 10), sa = parseInt(a.score, 10);
    if (isNaN(sh) || isNaN(sa)) return null;
    row.scoreHome = sh; row.scoreAway = sa; row.ended = true;
    return row;
  }
  if (st.state === "in") return row;   // شغالة: بتظهر من غير نتيجة
  if (c.timeValid === false || st.name === "STATUS_TBD") row.note = "الموعد مبدئي";
  return row;
}

function sdbRow(e, comp, fromDay, toDay) {
  if (!e) return null;
  if (e.strSport && e.strSport !== "Soccer") return null;
  const stt = String(e.strStatus || "");
  const fin = FIN_SDB.test(stt) && !SKIP_SDB.test(stt);
  if (!fin && SKIP_SDB.test(stt)) return null;
  if (!e.strHomeTeam || !e.strAwayTeam) return null;
  if (/^TBD/i.test(e.strHomeTeam) || /^TBD/i.test(e.strAwayTeam)) return null;

  let ms = NaN;
  if (e.strTimestamp) {
    let t = String(e.strTimestamp);
    if (!/(Z|[+-]\d\d:\d\d)$/i.test(t)) t += "Z";
    ms = Date.parse(t);
  }
  if (isNaN(ms) && e.dateEvent) ms = Date.parse(e.dateEvent + "T" + (e.strTime || "00:00:00") + "Z");
  if (isNaN(ms)) return null;

  const local = cairoLocal(ms), day = local.slice(0, 10);
  if (day < fromDay || day > toDay) return null;

  const row = baseRow(comp, local);
  row.home = arTeam(e.strHomeTeam);
  row.away = arTeam(e.strAwayTeam);
  row.homeLogo = e.strHomeTeamBadge || "";
  row.awayLogo = e.strAwayTeamBadge || "";
  if (fin) {
    const sh = parseInt(e.intHomeScore, 10), sa = parseInt(e.intAwayScore, 10);
    if (isNaN(sh) || isNaN(sa)) return null;
    row.scoreHome = sh; row.scoreAway = sa; row.ended = true;
    return row;
  }
  if (!e.strTime || e.strTime === "00:00:00") row.note = "الموعد مبدئي";
  return row;
}

/* ------------------------------------------------------------------ */
/* مباريات بطولة واحدة                                                 */
/* ------------------------------------------------------------------ */
async function fixturesFor(comp, days, fromDay, toDay) {
  const rows = [], seen = new Map(), errors = [];
  let ok = 0, via = comp.espn ? "ESPN" : "TheSportsDB";

  const push = (row, key) => {
    if (!row) return;
    if (key) {
      if (seen.has(key)) {
        // نفس المباراة جت مرتين (مثلاً من "الجاية" ومن "الجولة"): لو النسخة الجديدة خلصت بنتيجتها
        // والقديمة لسه من غير نتيجة، بنستبدلها. قبل كده الأولى كانت بتكسب ونتيجة الماتش بتضيع.
        const i = seen.get(key);
        if (row.ended && !rows[i].ended) rows[i] = row;
        return;
      }
      seen.set(key, rows.length);
    }
    rows.push(row);
  };

  if (comp.espn) {
    for (const d of days) {
      let j = null;
      try {
        j = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/soccer/${comp.espn}/scoreboard?dates=${d.ymd}`);
        ok++;
      } catch (e) {
        const msg = (e && e.message) || String(e);
        errors.push(d.local + ": " + msg);
        // 400/404 معناها إن البطولة دي مش مدعومة عند ESPN — مش مستاهل نكمل باقي الأيام
        if (/HTTP 4\d\d/.test(msg) && !/429/.test(msg)) break;
        continue;
      }
      for (const ev of (j && j.events) || []) push(espnRow(ev, comp, fromDay, toDay), ev.id || null);
      await sleep(PAUSE);
    }
  }

  // ESPN وقع تماماً (زي الدوري المصري) → نجرب TheSportsDB لو عندنا رقمها
  if (!rows.length && ok === 0 && comp.sdb) {
    try {
      const j = await getJSON(`https://www.thesportsdb.com/api/v1/json/${SDB_KEY}/eventsnextleague.php?id=${comp.sdb}`);
      const rounds = new Set(); let season = "";
      const noteRound = e => { const r = parseInt(e && e.intRound, 10); if (r > 0) rounds.add(r); if (e && e.strSeason) season = e.strSeason; };
      for (const e of (j && j.events) || []) { push(sdbRow(e, comp, fromDay, toDay), e.idEvent || null); noteRound(e); }
      ok = 1;
      via = "TheSportsDB";
      // النتايج الأخيرة (النسخة المجانية بترجّع مباراة أو اتنين بس، فده بيغطي جزء مش كله)
      try {
        const jp = await getJSON(`https://www.thesportsdb.com/api/v1/json/${SDB_KEY}/eventspastleague.php?id=${comp.sdb}`);
        for (const e of (jp && jp.events) || []) { push(sdbRow(e, comp, fromDay, toDay), e.idEvent || null); noteRound(e); }
      } catch (e) { errors.push("TheSportsDB past: " + ((e && e.message) || String(e))); }
      // النتايج الكاملة: eventsround بيرجّع الجولة كلها بنتايجها (أكمل بكتير من past اللي بيرجّع ماتش واحد).
      // بنجيب الجولة اللي فيها آخر/أقرب ماتش والجولة اللي قبلها واللي بعدها، والفلتر بتاع الأيام بيشيل اللي برّه النطاق.
      try {
        const want = new Set();
        rounds.forEach(r => { want.add(r - 1); want.add(r); want.add(r + 1); });
        for (const r of [...want].filter(r => r > 0).sort((a, b) => a - b)) {
          if (!season) break;
          await sleep(4000);   // eventsround على المفتاح المجاني بيتحدد بسرعة، فبنمشي براحة ونعيد لو رجّع 429
          let done = false, lastErr = null;
          for (let t = 0; t < 4 && !done; t++) {
            if (t) await sleep(20000 * t);
            try {
              const jr = await getJSON(`https://www.thesportsdb.com/api/v1/json/${SDB_KEY}/eventsround.php?id=${comp.sdb}&r=${r}&s=${encodeURIComponent(season)}`);
              for (const e of (jr && jr.events) || []) push(sdbRow(e, comp, fromDay, toDay), e.idEvent || null);
              done = true;
            } catch (e) { lastErr = e; if (!/429|JSON|network/.test((e && e.message) || "")) break; }
          }
          if (!done) errors.push(`TheSportsDB round ${r}: ` + ((lastErr && lastErr.message) || "failed"));
        }
      } catch (e) { errors.push("TheSportsDB rounds: " + ((e && e.message) || String(e))); }
    } catch (e) {
      errors.push("TheSportsDB: " + ((e && e.message) || String(e)));
    }
  }

  rows.sort((x, y) => (x.time < y.time ? -1 : x.time > y.time ? 1 : 0));
  return { rows, errors, ok, via };
}

/* ------------------------------------------------------------------ */
/* الترتيب                                                             */
/* ------------------------------------------------------------------ */
function zonesFromDesc(descs) {
  const out = [];
  let cur = null;
  descs.forEach(d0 => {
    const d = String(d0 || "");
    let lab = "";
    if (/relegation/i.test(d)) lab = /play/i.test(d) ? "ملحق الهبوط" : "هبوط";
    else if (/champions league/i.test(d)) lab = "أبطال أوروبا";
    else if (/europa league/i.test(d)) lab = "الدوري الأوروبي";
    else if (/conference/i.test(d)) lab = "المؤتمر الأوروبي";
    if (lab) { if (cur && cur[0] === lab) cur[1]++; else { cur = [lab, 1]; out.push(cur); } }
    else cur = null;
  });
  return out.map(a => a[0] + ":" + a[1]);
}

/* جدول ثابت للبطولات اللي ESPN مابيديهاش ترتيب خالص (الدوري المصري: كل مسارات ESPN بترجع 400).
   المصدر: ويكيبيديا (الدوري المصري الممتاز 2026–27) + الميدان، جدول الجولة 8، آخر تحديث 16 نوفمبر 2026.
   بيستخدم بس لو ESPN فشل أو رجّع جدول ناقص — أول ما مصدر حقيقي يرجع، بيتكتب هو. */
const STATIC_STANDINGS = {
  "الدوري المصري": {
    n: "الدوري المصري",
    u: "2026-11-16",
    z: [],
    r: [
      "بيراميدز|8|8|0|0|15|24",
      "الأهلي|8|6|2|0|9|20",
      "الزمالك|8|6|1|1|7|19",
      "سيراميكا كيلوباترا|8|6|0|2|7|18",
      "الاتحاد السكندري|8|4|2|2|3|14",
      "مودرن سبورت|8|4|1|3|2|13",
      "المقاولون العرب|8|3|2|3|3|11",
      "البنك الأهلي|8|3|2|3|0|11",
      "سموحة|8|3|2|3|0|11",
      "زد|8|3|2|3|-1|11",
      "بتروجيت|8|2|3|3|-2|9",
      "المصري|8|2|3|3|-2|9",
      "القناة|8|1|5|2|-2|8",
      "طلائع الجيش|8|2|2|4|-6|8",
      "وادي دجلة|8|1|4|3|-2|7",
      "إنبي|8|2|1|5|-5|7",
      "غزل المحلة|8|2|1|5|-7|7",
      "بترول أسيوط|8|1|3|4|-4|6",
      "أبو قير للأسمدة|8|1|1|6|-9|4",
      "الجونة|8|0|3|5|-6|3"
    ]
  }
};

/* ------------------------------------------------------------------ */
/* الدوري المصري: ESPN مابيغطيهوش، فالترتيب من LiveScore وبعده FilGoal      */
/* (لو الاتنين وقعوا بنكمل زي الأول: الجدول الثابت/المحفوظ)                  */
/* ------------------------------------------------------------------ */
const EG_AR = {"Pyramids FC":"بيراميدز","El Zamalek":"الزمالك","Zamalek":"الزمالك","Al Ahly":"الأهلي","Ceramica Cleopatra":"سيراميكا كيلوباترا","Al-Ittihad Alexandria":"الاتحاد السكندري","Al Ittihad Alexandria":"الاتحاد السكندري","Al Mokawloon Al Arab":"المقاولون العرب","Modern Sport FC":"مودرن سبورت","Al Masry":"المصري","National Bank":"البنك الأهلي","Smouha SC":"سموحة","ZED FC":"زد","ENPPI":"إنبي","Ghazl Al Mehalla":"غزل المحلة","Petrojet":"بتروجيت","El Geish":"طلائع الجيش","Wadi Degla FC":"وادي دجلة","Olympic El Qanah FC":"القناة","Asyut Petroleum":"بترول أسيوط","Abo Qir Semad":"أبو قير للأسمدة","El Gounah":"الجونة"};
const EG_AR_K = {};
Object.keys(EG_AR).forEach(k => { EG_AR_K[k.toLowerCase().replace(/[^a-z]/g, "")] = EG_AR[k]; });
const egAr = n => EG_AR_K[String(n || "").toLowerCase().replace(/[^a-z]/g, "")] || "";

async function egTableLivescore() {
  const j = await getJSON("https://prod-cdn-public-api.livescore.com/v1/api/app/competition/94/leagueTable?locale=en");
  const st = j && j.Stages && j.Stages[0];
  if (!st || String(st.Cnm) !== "Egypt") throw new Error("livescore: مش مرحلة مصر");
  const L = (st.LeagueTable && st.LeagueTable.L && st.LeagueTable.L[0]) || {};
  const tb = (L.Tables || []).find(t => Number(t.LTT) === 1);   /* الجدول الكلي (مش داخل/خارج) */
  const t = (tb && tb.team) || [];
  if (t.length < 16) throw new Error("livescore: جدول ناقص (" + t.length + ")");
  const n = x => { const v = parseInt(x, 10); return isNaN(v) ? 0 : v; };
  const rows = t.slice().sort((a, b) => n(a.rnk) - n(b.rnk)).map(x => ({ name: egAr(x.Tnm), p: n(x.pld), w: n(x.win), d: n(x.drw), l: n(x.lst), gd: n(x.gd), pts: n(x.pts) }));
  if (rows.some(r => !r.name)) throw new Error("livescore: اسم نادي مش معروف");
  if (rows.every(r => !r.p)) throw new Error("livescore: كله صفر");
  if (rows.some((r, i) => r.w + r.d + r.l !== r.p)) throw new Error("livescore: أرقام مش متسقة");
  return rows;
}

async function egTableFilgoal() {
  const url = "https://www.filgoal.com/championships/1667/standings/%D8%A7%D9%84%D8%AF%D9%88%D8%B1%D9%8A-%D8%A7%D9%84%D9%85%D8%B5%D8%B1%D9%8A";
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; showtime-kora-data/1.0)" } });
  if (!res.ok) throw new Error("filgoal: HTTP " + res.status);
  const tx = (await res.text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const re = /(\d{1,2}) ([^\d<>]{2,40}?) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) بطاقات صفراء/g;
  const fix = x => x.trim().replace("كليوباترا", "كيلوباترا").replace("بتروجت", "بتروجيت").replace(/^الشرقية\s+/, "").replace(/^م\.\s*الس\S*ويس\s+/, "");
  const rows = []; let m;
  while ((m = re.exec(tx))) rows.push({ r: +m[1], name: fix(m[2]), p: +m[3], w: +m[6], l: +m[7], d: +m[8], gd: +m[9] - +m[10], pts: +m[11] });
  if (rows.length < 16 || rows.length > 24) throw new Error("filgoal: عدد الصفوف " + rows.length);
  rows.sort((a, b) => a.r - b.r);
  rows.forEach((x, i) => { if (x.r !== i + 1 || x.w + x.d + x.l !== x.p) throw new Error("filgoal: أرقام مش متسقة"); });
  return rows;
}

/* بيرجّع جدول مصر الجديد، أو null لو المصدرين وقعوا */
async function egTable() {
  const errs = [];
  for (const [name, fn] of [["LiveScore", egTableLivescore], ["FilGoal", egTableFilgoal]]) {
    try {
      const rows = await fn();
      const r = rows.map(x => [x.name, x.p, x.w, x.d, x.l, x.gd, x.pts].join("|"));
      console.log("• ترتيب الدوري المصري من " + name + ": " + r.length + " فريق");
      return { n: "الدوري المصري", u: cairoDay(Date.now()), z: [], r };
    } catch (e) { errs.push(name + ": " + ((e && e.message) || e)); }
  }
  console.log("• ترتيب الدوري المصري: المصدرين وقعوا (" + errs.join(" | ") + ")");
  return null;
}

async function standingsFor(comp) {
  if (comp.ar === "الدوري المصري") {
    const eg = await egTable();
    if (eg) return { table: eg };
  }
  if (comp.groups) return { skip: "نظام مجموعات — اتخطّى" };
  if (comp.noTable) return { skip: "كأس — مفيش جدول" };
  if (!comp.espn) return { skip: "مفيش مصدر ترتيب — اتخطّى" };

  /* لو ESPN وقع أو رجّع جدول ناقص، والبطولة ليها جدول ثابت، بنستخدم الثابت بدل ما نسيبها فاضية */
  const stat = STATIC_STANDINGS[comp.ar] || null;
  const skipOrStatic = why => (stat ? { table: stat } : { skip: why });

  let j = null;
  try {
    j = await getJSON(`https://site.api.espn.com/apis/v2/sports/soccer/${comp.espn}/standings`);
  } catch (e) {
    if (stat) return { table: stat };
    throw e;
  }

  const tables = [];
  for (const c of (j && j.children) || []) {
    const e = c && c.standings && c.standings.entries;
    if (e && e.length) tables.push(e);
  }
  const root = j && j.standings && j.standings.entries;
  if (root && root.length) tables.push(root);

  if (!tables.length) return skipOrStatic("مفيش جدول");
  if (tables.length > 1) return { skip: "نظام مجموعات (" + tables.length + " جداول) — اتخطّى" };

  const entries = tables[0].slice();
  if (entries.length < MIN_TABLE_ROWS) return skipOrStatic("جدول ناقص (" + entries.length + " فرق) — اتخطّى");

  const num = (e, names) => {
    for (const n of names) {
      const a = (e.stats || []).find(x => x.name === n);
      if (a && a.value !== undefined && a.value !== null) return Math.trunc(Number(a.value)) || 0;
    }
    return 0;
  };

  entries.sort((a, b) => (num(a, ["rank"]) || 999) - (num(b, ["rank"]) || 999));

  const r = entries.map(e => [
    (e.team && (e.team.displayName || e.team.name)) || "",
    num(e, ["gamesPlayed"]), num(e, ["wins"]), num(e, ["ties", "draws"]),
    num(e, ["losses"]), num(e, ["pointDifferential", "goalDifference"]), num(e, ["points"])
  ].join("|"));

  let z = zonesFromDesc(entries.map(e => e.note && e.note.description));
  if (!z.length && comp.ucl) z = ["دور الـ16:8", "الملحق:16", "خروج:12"];

  return { table: { n: comp.ar, u: cairoDay(Date.now()), z, r } };
}

/* ------------------------------------------------------------------ */
/* كتابة الملفات — صف واحد لكل مباراة، عشان الـ diff يبان نضيف          */
/* ------------------------------------------------------------------ */
function formatSchedule(updated, competitions, scorers) {
  const blocks = Object.keys(competitions).map(k => {
    const arr = competitions[k];
    const body = arr.length ? arr.map(m => "      " + JSON.stringify(m)).join(",\n") + "\n" : "";
    return "    " + JSON.stringify(k) + ": [\n" + body + "    ]";
  });
  const sc = scorers || {};
  const scBlocks = Object.keys(sc).map(k => "    " + JSON.stringify(k) + ": " + (sc[k] ? JSON.stringify(sc[k]) : "null"));
  return '{\n  "updated": ' + JSON.stringify(updated) + ',\n  "competitions": {\n' +
    blocks.join(",\n") + '\n  },\n  "sc": {\n' + scBlocks.join(",\n") + "\n  },\n" +
    '  "names": ' + JSON.stringify({ ar: AR_ALL, en: AR_INV }) + "\n}\n";
}

function formatStandings(updated, tables) {
  const blocks = tables.map(t => {
    const body = t.r.length ? t.r.map(x => "        " + JSON.stringify(x)).join(",\n") + "\n" : "";
    return "    {\n" +
      '      "n": ' + JSON.stringify(t.n) + ',\n' +
      '      "u": ' + JSON.stringify(t.u) + ',\n' +
      '      "z": ' + JSON.stringify(t.z) + ',\n' +
      '      "r": [\n' + body + "      ]\n    }";
  });
  return '{\n  "updated": ' + JSON.stringify(updated) + ',\n  "tables": [\n' + blocks.join(",\n") + "\n  ]\n}\n";
}

async function previous() {
  const out = { schedule: {}, standings: [], rawSchedule: null, rawStandings: null };
  try {
    const raw = await readFile(SCHEDULE_FILE, "utf8");
    out.rawSchedule = raw;
    const j = JSON.parse(raw);
    if (j && j.competitions && typeof j.competitions === "object") out.schedule = j.competitions;
  } catch { /* أول تشغيل */ }
  try {
    const raw = await readFile(STANDINGS_FILE, "utf8");
    out.rawStandings = raw;
    const j = JSON.parse(raw);
    if (j && Array.isArray(j.tables)) out.standings = j.tables;
  } catch { /* أول تشغيل */ }
  return out;
}

/* بنقارن الملف الجديد بالقديم من غير خانة updated، عشان مفيش commit فاضي */
function sameExceptUpdated(oldRaw, newBody) {
  if (!oldRaw) return false;
  const m = oldRaw.match(/"updated":\s*"([^"]+)"/);
  if (!m) return false;
  return oldRaw === newBody.replace('"__UPDATED__"', JSON.stringify(m[1]));
}

function stamp(body, updated) {
  return body.replace('"__UPDATED__"', JSON.stringify(updated));
}

/* ------------------------------------------------------------------ */
/* الأخبار — عنوان + وصف قصير + اسم المصدر + رابط، ومن غير صور            */
/*                                                                      */
/* المصدر: اليوم السابع (RSS قسم كرة القدم). بنكتب العنوان زي ما هو،      */
/* وأول جملة من الوصف اللي المصدر نفسه بيبعتها، واسم المصدر، ورابط الخبر.  */
/* مفيش صور ولا نص كامل ولا ترجمة ولا تعديل على العنوان.                  */
/* لو الموقع بقى تجاري (إعلانات مثلاً)، الأفضل تتفق معاهم أو تقفل الأخبار  */
/* بـ NEWS_ENABLED = false (وساعتها data/news.json بيتمسح).              */
/* ------------------------------------------------------------------ */
const NEWS_ENABLED = true;    /* مفتوحة: توتو اختار عناوين اليوم السابع من غير صور */
const NEWS_MAX = 40;
const NEWS_PER_SOURCE = 20;   /* سقف كل مصدر قبل الخلط */
const NEWS_MAX_AGE_DAYS = 3;
/* مصدرين: اليوم السابع (مصري + عربي) وسكاي نيوز عربية رياضة (عالمي) */
const NEWS_SOURCES = [
  { s: "اليوم السابع", url: "https://www.youm7.com/rss/SectionRss?SectionID=298" },
  { s: "سكاي نيوز عربية", url: "https://www.skynewsarabia.com/rss/sport.xml" }
];

const xmlText = v => String(v || "")
  .replace(/^\s*<!\[CDATA\[/, "").replace(/\]\]>\s*$/, "")
  .replace(/&lt;/g, "\u0001").replace(/&gt;/g, "\u0002")
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#0?39;/g, "'").replace(/&amp;/g, "&")
  .replace(/\u0001/g, "<").replace(/\u0002/g, ">")
  .replace(/\s+/g, " ").trim();

/* فك أي كيان رقمي فاضل (&#8217; / &#x2019;) وبعدين شيل تاجات الـ HTML */
const decodeNum = s => String(s || "")
  .replace(/&#x([0-9a-fA-F]+);/g, (m, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return " "; } })
  .replace(/&#(\d+);/g, (m, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch { return " "; } });

/* CDATA الأول، بعدين التاجات، بعدين فك الكيانات — الترتيب مهم */
const plainText = v => decodeNum(xmlText(String(v || "")
  .replace(/<!\[CDATA\[/g, " ").replace(/\]\]>/g, " ")
  .replace(/<[^>]*>/g, " ")))
  .replace(/\s+/g, " ").trim();

async function getText(url) {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(1200 * attempt);
    let res;
    try { res = await fetch(url, { headers: { "user-agent": UA, accept: "application/rss+xml, application/xml, text/xml" } }); }
    catch (e) { last = new Error("network: " + ((e && e.message) || e)); continue; }
    if (res.status === 429) { last = new Error("HTTP 429 (rate limited)"); continue; }
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.text();
  }
  throw last || new Error("request failed");
}

/* الدوريات: بنطابق اسم الفريق أو البطولة في العنوان، وأول مطابقة بتكسب */
const NEWS_LEAGUES = [
  ["الدوري المصري", /الأهلي|الزمالك|بيراميدز|المصري|إنبي|سموحة|طلائع الجيش|الإسماعيلي|الاتحاد السكندري|المحلة|فاركو|البنك الأهلي|غزل|بتروجت|الدوري المصري|منتخب مصر|حوريا|كوناكري/],
  ["الدوري الإنجليزي", /ليفربول|مانشستر|أرسنال|تشيلسي|توتنهام|نيوكاسل|أستون فيلا|إيفرتون|وست هام|كريستال بالاس|الدوري الإنجليزي|بريميرليج/],
  ["الدوري الإسباني", /ريال مدريد|برشلونة|أتلتيكو|إشبيلية|فالنسيا|بيتيس|ريال سوسيداد|الدوري الإسباني|الليجا/],
  ["الدوري الإيطالي", /يوفنتوس|إنتر ميلان|ميلان|نابولي|روما|لاتسيو|أتلانتا|الدوري الإيطالي|الكالتشيو/],
  ["الدوري الألماني", /بايرن|دورتموند|ليفركوزن|لايبزيج|شتوتجارت|فرانكفورت|البوندسليجا|الدوري الألماني/],
  ["الدوري الفرنسي", /باريس سان جيرمان|مارسيليا|ليون|موناكو|الدوري الفرنسي|ليج 1/],
  ["الدوري السعودي", /الهلال|النصر|الاتحاد|الشباب|الفتح|دوري روشن|الدوري السعودي/],
  ["دوري أبطال أوروبا", /دوري أبطال أوروبا|أبطال أوروبا|تشامبيونز/],
  ["دوري أبطال أفريقيا", /دوري أبطال أفريقيا|أبطال أفريقيا/],
  ["الدوري التركي", /غلطة سراي|فنربخشة|بشكتاش|طرابزون|الدوري التركي/]
];

const newsLeague = text => {
  for (const [name, re] of NEWS_LEAGUES) if (re.test(text)) return name;
  return "";
};

/* وصف قصير: أول جملة لو طولها معقول، وإلا أول ~160 حرف */
function shortDesc(title, raw) {
  let d = plainText(raw).replace(/المصدر\s*:\s*اليوم السابع/g, " ").replace(/\s+/g, " ").trim();
  if (title && d.includes(title)) d = d.replace(title, " ").replace(/\s+/g, " ").trim();
  if (!d) return "";
  const first = d.split(/(?<=[.!؟])\s+/)[0].trim();
  if (first.length >= 40 && first.length <= 200) return first;
  if (d.length <= 160) return d;
  return d.slice(0, 160).replace(/\s+\S*$/, "") + "…";
}

/* تاريخ الخبر في تغذية اليوم السابع عربي: "الخميس، 03 ديسمبر 2026 01:13 م" */
const AR_MONTHS = {
  "يناير": 1, "فبراير": 2, "مارس": 3, "ابريل": 4, "أبريل": 4, "مايو": 5, "يونيو": 6,
  "يوليو": 7, "اغسطس": 8, "أغسطس": 8, "سبتمبر": 9, "اكتوبر": 10, "أكتوبر": 10,
  "نوفمبر": 11, "ديسمبر": 12
};

const plainDigits = s => String(s || "")
  .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0));

function newsDate(raw) {
  const s = plainDigits(plainText(raw)).replace(/[،,]/g, " ");
  const m = s.match(/(\d{1,2})\s+([^\d\s]+)\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*(ص|م|AM|PM|am|pm)?/);
  if (m && AR_MONTHS[m[2]]) {
    let h = +m[4];
    const ap = (m[6] || "").toLowerCase();
    if ((ap === "م" || ap === "pm") && h < 12) h += 12;
    if ((ap === "ص" || ap === "am") && h === 12) h = 0;
    const pad = n => String(n).padStart(2, "0");
    const local = `${m[3]}-${pad(AR_MONTHS[m[2]])}-${pad(+m[1])}T${pad(h)}:${pad(+m[5])}`;
    const ms = Date.parse(local + cairoOffset(local));
    if (!isNaN(ms)) return ms;
  }
  const d = Date.parse(s);
  return isNaN(d) ? NaN : d;
}

async function newsFrom(src, now) {
  const xml = await getText(src.url);
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1];
    const t = plainText((b.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
    const l = plainText((b.match(/<link>([\s\S]*?)<\/link>/) || [])[1]).replace(/\s+/g, "");
    const d = newsDate((b.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1]);
    if (!t || !/^https:\/\//.test(l) || isNaN(d)) continue;
    if (now - d > NEWS_MAX_AGE_DAYS * 864e5 || d - now > 864e5) continue;
    const desc = shortDesc(t, (b.match(/<description>([\s\S]*?)<\/description>/) || [])[1]);
    out.push({ t, d: desc, s: src.s, l, g: "خبر", n: newsLeague(t + " " + desc), p: new Date(d).toISOString() });
  }
  return out;
}

function formatNews(updated, items) {
  const body = items.length ? items.map(x => "    " + JSON.stringify(x)).join(",\n") + "\n" : "";
  return '{\n  "updated": ' + JSON.stringify(updated) + ',\n  "source": ' + JSON.stringify(NEWS_SOURCES[0].s) +
    ',\n  "items": [\n' + body + "  ]\n}\n";
}

async function previousNews() {
  try {
    const raw = await readFile(NEWS_FILE, "utf8");
    const j = JSON.parse(raw);
    return { raw, items: Array.isArray(j.items) ? j.items : [] };
  } catch { return { raw: null, items: [] }; }
}

/* كتابة الأخبار: لو المصدر وقع بنسيب الملف القديم زي ما هو */
async function runNews(now) {
  if (!NEWS_ENABLED) { try { await rm(NEWS_FILE, { force: true }); } catch (e) {} return; }
  const prevNews = await previousNews();
  /* كل مصدر لوحده، وبعدين نخلط بالتبادل عشان أخبار العالم تبان مش مصري بس */
  const lists = [];
  let okSrc = 0;
  for (const src of NEWS_SOURCES) {
    try {
      const arr = (await newsFrom(src, now)).sort((a, b) => (a.p < b.p ? 1 : a.p > b.p ? -1 : 0)).slice(0, NEWS_PER_SOURCE);
      lists.push(arr); okSrc++;
      console.log(`• أخبار ${src.s}: ${arr.length} عنوان`);
    } catch (e) { console.log(`• أخبار ${src.s}: فشل — ${(e && e.message) || e}`); }
    await sleep(PAUSE);
  }
  if (!okSrc) { console.log("• أخبار: المصدر وقع، الملف القديم اتحفظ"); return; }
  let items = [];
  for (let k = 0; items.length < NEWS_MAX; k++) {
    let added = false;
    for (const L of lists) { if (L[k]) { items.push(L[k]); added = true; if (items.length >= NEWS_MAX) break; } }
    if (!added) break;
  }
  const seen = new Set();
  items = items.filter(x => (seen.has(x.l) ? false : (seen.add(x.l), true)));
  const body = formatNews("__UPDATED__", items);
  const same = sameExceptUpdated(prevNews.raw, body);
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(NEWS_FILE, same ? prevNews.raw : stamp(body, new Date().toISOString()), "utf8");
  console.log(`• أخبار: ${items.length} عنوان من ${NEWS_SOURCES.map(s => s.s).join(" + ")}`);
  console.log(`✓ ${NEWS_FILE}${same ? "  (مفيش تغيير)" : ""}`);
}

/* ------------------------------------------------------------------ */
/* التشغيل                                                             */
/* ------------------------------------------------------------------ */
/* هدافو البطولة: ESPN leaders (الأرقام: أهداف). بيرجّع [{n:اسم, t:فريق, g:أهداف}] أو null لو المصدر مش متاح */
async function scorersFor(comp) {
  if (!comp.espn) return null;
  const base = `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${comp.espn}/seasons/${SEASON}/types/1/leaders`;
  let j = null;
  try { j = await getJSON(base); } catch (e) { return null; }
  const cat = ((j && j.categories) || []).find(c => c.name === "goalsLeaders" || c.name === "goals");
  if (!cat || !(cat.leaders || []).length) return null;
  const teams = {};
  try {
    const tj = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/soccer/${comp.espn}/teams`);
    ((((tj || {}).sports || [])[0] || {}).leagues || []).forEach(l => (l.teams || []).forEach(x => {
      const t = x.team || x; if (t && t.id) teams[String(t.id)] = t.displayName || t.name || "";
    }));
  } catch (e) { /* من غير أسامي الفرق، بنسيب t فاضي */ }
  const out = [];
  for (const L of cat.leaders.slice(0, 12)) {
    const aid = String(((L.athlete || {}).$ref) || "").split("/athletes/")[1];
    const tid = String(((L.team || {}).$ref) || "").split("/teams/")[1];
    const id = aid ? aid.split("?")[0] : "";
    const tm = tid ? tid.split("?")[0] : "";
    if (!id) continue;
    let nm = "";
    try {
      const a = await getJSON(`https://sports.core.api.espn.com/v2/sports/soccer/leagues/${comp.espn}/seasons/${SEASON}/athletes/${id}`);
      nm = a.displayName || a.fullName || "";
    } catch (e) { nm = ""; }
    await sleep(120);
    if (nm) out.push({ n: nm, t: teams[tm] || "", g: Number(L.value) || 0 });
  }
  return out.length ? out : null;
}

/* مباراة واحدة لكل ماتش حقيقي: بالـ eid لو موجود، وإلا بالاسمين + اليوم. بيشتغل جوه البطولة وبين البطولات. */
function dedupeCompetitions(comps) {
  const seen = new Map(), dropped = {};
  const nm = v => String(v || "").trim().toLowerCase()
    .replace(/[\u064B-\u065F]/g, "").replace(/[أإآ]/g, "ا").replace(/\s+/g, " ");
  for (const k of Object.keys(comps)) {
    const keep = [];
    for (const m of comps[k]) {
      const crest = (m.homeLogo && m.awayLogo) ? (String(m.homeLogo).trim() + "|" + String(m.awayLogo).trim()) : "";
      const key = m.eid ? ("id:" + m.eid) : (crest ? ("c:" + crest + "|" + String(m.time || "").slice(0, 10)) : ("n:" + nm(m.home) + "|" + nm(m.away) + "|" + String(m.time || "").slice(0, 10)));
      const prev = seen.get(key);
      if (prev) {
        dropped[k] = (dropped[k] || 0) + 1;
        /* نحتفظ بالنسخة اللي فيها نتيجة */
        if (m.ended && !prev.ended) { prev.ended = true; prev.scoreHome = m.scoreHome; prev.scoreAway = m.scoreAway; if (!prev.eid && m.eid) { prev.eid = m.eid; prev.eslug = m.eslug; } }
        continue;
      }
      seen.set(key, m);
      keep.push(m);
    }
    comps[k] = keep;
  }
  return dropped;
}

async function main() {
  const now = Date.now();
  const fromDay = cairoDay(now - DAYS_BACK * 864e5);
  const toDay = cairoDay(now + DAYS_AHEAD * 864e5);

  const days = [];
  for (let i = -DAYS_BACK; i <= DAYS_AHEAD; i++) {
    const day = cairoDay(now + i * 864e5);
    days.push({ local: day, ymd: day.replace(/-/g, "") });
  }

  const prev = await previous();
  const competitions = {};
  const tables = [];
  const failedFixtures = [];
  const failedStandings = [];
  const carried = [];

  console.log(`النافذة: ${fromDay} → ${toDay} (توقيت القاهرة)، ${days.length} يوم\n`);

  for (const comp of COMPETITIONS) {
    let res;
    try { res = await fixturesFor(comp, days, fromDay, toDay); }
    catch (e) { res = { rows: [], errors: [(e && e.message) || String(e)], ok: 0, via: "-" }; }

    let rows = res.rows, kept = false;
    if (!rows.length && res.ok === 0) {
      const old = prev.schedule[comp.ar];
      if (Array.isArray(old) && old.length) { rows = old; kept = true; carried.push(comp.ar); }
      failedFixtures.push(comp.ar + " (" + (res.errors[0] || "فشل") + ")");
    }

    competitions[comp.ar] = rows;
    console.log(
      `• ${comp.ar}: ${rows.length} مباراة  [${res.via}]` +
      (kept ? " (محفوظة من التشغيل اللي فات — المصدر وقع)" : "") +
      (res.errors.length && !kept ? `  [تحذير: ${res.errors[0]}]` : "")
    );
    await sleep(PAUSE);
  }

  console.log("");

  for (const comp of COMPETITIONS) {
    let res;
    try { res = await standingsFor(comp); }
    catch (e) { res = { skip: null, error: (e && e.message) || String(e) }; }

    if (res.table) {
      tables.push(res.table);
      console.log(`• ترتيب ${comp.ar}: ${res.table.r.length} فريق`);
    } else if (res.error) {
      const old = prev.standings.find(t => t && t.n === comp.ar);
      if (old && Array.isArray(old.r) && old.r.length) {
        tables.push(old);
        carried.push("ترتيب " + comp.ar);
        console.log(`• ترتيب ${comp.ar}: محفوظ من التشغيل اللي فات (${res.error})`);
      } else {
        failedStandings.push(comp.ar + " (" + res.error + ")");
        console.log(`• ترتيب ${comp.ar}: فشل — ${res.error}`);
      }
    } else {
      console.log(`• ترتيب ${comp.ar}: ${res.skip}`);
    }
    await sleep(PAUSE);
  }

  const droppedDup = dedupeCompetitions(competitions);
  const dupTotal = Object.values(droppedDup).reduce((n, x) => n + x, 0);
  console.log(`\nتكرار اتشال: ${dupTotal}` + (dupTotal ? " — " + Object.keys(droppedDup).map(k => k + ": " + droppedDup[k]).join("، ") : ""));

  // هدافين كل بطولة (لملف البيانات، مش للصفحة الرئيسية)
  const scorers = {};
  for (const comp of COMPETITIONS) {
    let list = null;
    try { list = await scorersFor(comp); } catch (e) { list = null; }
    scorers[comp.ar] = list;
    if (list) console.log(`• هدافين ${comp.ar}: ${list.length}`);
    await sleep(PAUSE);
  }

  await runNews(now);

  await mkdir(DATA_DIR, { recursive: true });
  const now2 = new Date().toISOString();

  const schedBody = formatSchedule("__UPDATED__", competitions, scorers);
  const standBody = formatStandings("__UPDATED__", tables);

  const schedUnchanged = sameExceptUpdated(prev.rawSchedule, schedBody);
  const standUnchanged = sameExceptUpdated(prev.rawStandings, standBody);

  await writeFile(SCHEDULE_FILE, schedUnchanged ? prev.rawSchedule : stamp(schedBody, now2), "utf8");
  await writeFile(STANDINGS_FILE, standUnchanged ? prev.rawStandings : stamp(standBody, now2), "utf8");

  const totalMatches = Object.values(competitions).reduce((n, a) => n + a.length, 0);
  console.log(`\n✓ ${SCHEDULE_FILE}${schedUnchanged ? "  (مفيش تغيير)" : ""}`);
  console.log(`  ${totalMatches} مباراة في ${Object.keys(competitions).length} بطولة`);
  console.log(`✓ ${STANDINGS_FILE}${standUnchanged ? "  (مفيش تغيير)" : ""}`);
  console.log(`  ${tables.length} جدول`);
  if (carried.length) console.log(`\nمحفوظة من التشغيل اللي فات: ${carried.join("، ")}`);
  if (failedFixtures.length) console.log(`\nمباريات ما اتجابتش: ${failedFixtures.join("، ")}`);
  if (failedStandings.length) console.log(`\nترتيب ما اتجابش: ${failedStandings.join("، ")}`);

  // مفيش أي بيانات خالص؟ ده فشل حقيقي، والأحسن إن الـ Action يبان أحمر
  if (!totalMatches && !tables.length) process.exitCode = 1;
}

if (process.argv.includes("--news-only")) {
  runNews(Date.now()).catch(e => {
    console.error("فشل تحديث الأخبار:", (e && e.stack) || e);
    process.exitCode = 1;
  });
} else {
  main().catch(e => {
    console.error("فشل التشغيل:", (e && e.stack) || e);
    process.exitCode = 1;
  });
}
