/*
 * Day-guide wording shared by the app and the admin panel (special-day notifications):
 * titles, importance, practices, offerings and things to avoid, in English, Telugu and Hindi,
 * plus the guide profile of every calculated calendar festival.
 */
(function (root) {
  'use strict';
  const fill = (text, values) => Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, value), text);
  const weekdayOf = iso => new Date(`${iso}T12:00:00Z`).getUTCDay();
  // The words themselves are strict JSON between the markers, so the server can read them too
  // (automatic evening notifications). Keep them valid JSON: double quotes, no trailing commas.
  const DATA = /*SPECIAL-DATA*/{
   "SPECIAL_COPY": {
    "en": {
     "homeTitle": "Today’s spiritual significance",
     "read": "See what to do ›",
     "what": "What you can do today",
     "timing": "Suggested traditional time",
     "optional": "These are optional traditional practices, not guaranteed outcomes.",
     "specialChoice": "Today’s special day",
     "dateTitle": "Spiritual significance · {date}",
     "whatOn": "What you can do on this day",
     "today": "Today",
     "prevDay": "Previous day",
     "nextDay": "Next day",
     "pickDate": "Choose a date",
     "loading": "Loading this day…",
     "unavailable": "Could not load this day. Check your connection and try again.",
     "chantOnDay": "You can chant this mantra on that day. The counter is for today’s chanting.",
     "titles": {
      "karthika_last_monday_masik_shivaratri": "Karthika’s last Monday + Masik Shivaratri 🔱",
      "masik_shivaratri": "Masik Shivaratri 🔱",
      "pradosham": "Pradosham 🪔",
      "ekadashi": "Ekadashi 🙏",
      "purnima": "Purnima 🌕",
      "amavasya": "Amavasya 🌑",
      "monday_shiva": "Monday · Shiva",
      "tuesday_hanuman": "Tuesday · Hanuman",
      "wednesday_ganesha": "Wednesday · Ganesha",
      "thursday_vishnu": "Thursday · Vishnu",
      "friday_lakshmi": "Friday · Lakshmi",
      "saturday_shani": "Saturday · Shani",
      "sunday_surya": "Sunday · Surya",
      "vaikunta_ekadashi": "Vaikunta (Mukkoti) Ekadashi 🙏",
      "kshirabdhi_dwadashi": "Kshirabdhi Dwadashi 🪔",
      "kalabhairava_jayanti": "Kalabhairava Jayanti 🔱",
      "datta_jayanti": "Datta Jayanti 🙏",
      "subrahmanya_shashthi": "Subrahmanya Shashthi 🦚",
      "naga_chaturthi": "Naga Chaturthi 🐍",
      "sankashti_chaturthi": "Sankashti Chaturthi 🌙",
      "kalashtami": "Kalashtami 🔱",
      "karthika_monday": "Karthika Somavaram 🔱"
     },
     "importance": {
      "karthika_last_monday_masik_shivaratri": "The final Monday of Karthika and the monthly Shiva night occur together. Tradition considers this combination especially suitable for Shiva worship, a calm fast and night meditation.",
      "masik_shivaratri": "Krishna Paksha Chaturdashi is traditionally observed as the monthly night of Shiva, with prayer and meditation around Nishita time.",
      "pradosham": "Trayodashi around sunset is traditionally associated with Shiva worship and quiet reflection.",
      "ekadashi": "Ekadashi is traditionally dedicated to Vishnu, restraint and a sattvic routine.",
      "purnima": "The full-moon day is traditionally used for prayer, gratitude and charity.",
      "amavasya": "The new-moon day is traditionally used for remembrance, prayer and a quiet lamp at home.",
      "monday_shiva": "Monday is traditionally associated with Shiva and the Moon.",
      "tuesday_hanuman": "Tuesday is traditionally associated with Hanuman and Mars.",
      "wednesday_ganesha": "Wednesday is traditionally associated with Ganesha and Mercury.",
      "thursday_vishnu": "Thursday is traditionally associated with Vishnu and Jupiter.",
      "friday_lakshmi": "Friday is traditionally associated with Lakshmi and Venus.",
      "saturday_shani": "Saturday is traditionally associated with Shani and service.",
      "sunday_surya": "Sunday is traditionally associated with Surya.",
      "vaikunta_ekadashi": "The Ekadashi in Dhanurmasa is celebrated as Vaikunta Ekadashi. Tradition says the gates of Vaikuntha open today, and temples open the northern (Uttara) door for darshan.",
      "kshirabdhi_dwadashi": "Karthika Shukla Dwadashi is the day Vishnu is said to return with Lakshmi from the ocean of milk. Tulsi and amla are worshipped together in the evening with lamps.",
      "kalabhairava_jayanti": "Tradition marks this Krishna Ashtami of Karthika as the appearance of Kalabhairava, Shiva’s fierce protector form and guardian of time.",
      "datta_jayanti": "Margashirsha Purnima is observed as the birth of Lord Dattatreya, the combined form of Brahma, Vishnu and Shiva, and the first guru.",
      "subrahmanya_shashthi": "Margashirsha Shukla Shashthi is dedicated to Lord Subrahmanya (Kartikeya). Many keep a fast and visit his temple.",
      "naga_chaturthi": "Karthika Shukla Chaturthi is Naga Chaturthi in Telugu tradition. Families pray to the serpent deities for the wellbeing of children.",
      "sankashti_chaturthi": "Krishna Chaturthi is Sankashti, dedicated to Ganesha as remover of obstacles. The fast is traditionally ended after seeing the Moon.",
      "kalashtami": "Every Krishna Ashtami is Kalashtami, traditionally dedicated to Kalabhairava; prayer at night is common.",
      "karthika_monday": "Mondays in the Karthika month are considered especially sacred for Shiva. Lamps, abhishekam and a light fast are traditional."
     },
     "actions": {
      "water_abhishekam": "Offer a simple water abhishekam to Shiva.",
      "light_lamp": "Light one lamp safely at home or in a temple.",
      "chant_108": "Chant the shown mantra up to 108 times at your own pace.",
      "sattvic_or_fast": "If suitable for your health, choose sattvic food or an optional fast.",
      "night_meditation": "Spend a few quiet minutes in Shiva meditation at night.",
      "quiet_prayer": "Keep a few minutes for quiet prayer.",
      "charity": "Offer food or a small act of charity.",
      "kind_action": "Do one kind or helpful action today.",
      "vishnu_sahasranama": "Read or listen to the Vishnu Sahasranama.",
      "uttara_dwara": "If you can, take Uttara Dwara (northern door) darshan at a Vishnu temple.",
      "tulsi_amla_puja": "In the evening, worship the Tulsi plant with an amla branch and light lamps around it.",
      "feed_dogs": "Feed a dog or a hungry animal; dogs are traditionally linked with Bhairava.",
      "anthill_milk": "Following family custom, pray at an anthill (putta) or offer milk at a Naga shrine, without harming any snake.",
      "satyanarayana": "If your family follows it, Satyanarayana vratam or katha is traditional on Purnima.",
      "ancestors_tarpana": "Remember your ancestors; offer tarpana or food in their name if your family follows it.",
      "moon_darshan": "Pray to Ganesha after moonrise and see the Moon before ending the fast.",
      "deepam_365": "Light a lamp with 365 wicks (or as many as you can) for the whole year’s lamps.",
      "yama_deepam": "Light a lamp facing south outside the home in the evening (Yama Deepam)."
     },
     "timingNames": {
      "nishita_muhurta": "Nishita",
      "sayahna_sandhya": "Evening Sandhya",
      "brahma_muhurta": "Brahma Muhurta",
      "madhyahna": "Midday",
      "aparahna": "Afternoon",
      "sunrise": "Around sunrise"
     },
     "offerTitle": "What to offer",
     "avoidTitle": "Better to avoid today",
     "avoidTitleOn": "Better to avoid on this day",
     "alsoTitle": "Also today",
     "alsoTitleOn": "Also on this day",
     "ekadashiTitle": "{name} Ekadashi 🙏",
     "ekadashiNames": {
      "kamada": "Kamada",
      "mohini": "Mohini",
      "nirjala": "Nirjala",
      "devshayani": "Devshayani (Tholi)",
      "shravana_putrada": "Shravana Putrada",
      "parivartini": "Parivartini",
      "papankusha": "Papankusha",
      "prabodhini": "Prabodhini (Uttana)",
      "mokshada": "Mokshada",
      "pausha_putrada": "Pausha Putrada",
      "jaya": "Jaya (Bhishma)",
      "amalaki": "Amalaki",
      "varuthini": "Varuthini",
      "apara": "Apara",
      "yogini": "Yogini",
      "kamika": "Kamika",
      "aja": "Aja",
      "indira": "Indira",
      "rama": "Rama",
      "utpanna": "Utpanna",
      "saphala": "Saphala",
      "shattila": "Shattila",
      "vijaya": "Vijaya",
      "papamochani": "Papamochani"
     },
     "ekadashiNotes": {
      "utpanna": "Tradition says Ekadashi Devi appeared on this day, so many people begin their Ekadashi vrata from Utpanna Ekadashi.",
      "mokshada": "This day is also celebrated as Gita Jayanti, when Krishna taught the Bhagavad Gita; reading a few verses is a simple observance.",
      "nirjala": "Some keep this fast even without water; do so only if it is safe for your health.",
      "devshayani": "Tradition says Vishnu begins his four-month yoga nidra today, which starts Chaturmasya.",
      "prabodhini": "Tradition says Vishnu wakes from his yoga nidra today, ending Chaturmasya; Tulsi puja is common.",
      "jaya": "In Telugu tradition this is Bhishma Ekadashi, linked with the Vishnu Sahasranama taught by Bhishma.",
      "amalaki": "The amla (gooseberry) tree is traditionally worshipped on this Ekadashi.",
      "shattila": "Sesame is traditionally used in bathing, offering and charity on this Ekadashi."
     },
     "offers": {
      "bilva": "Bilva (bel) leaves",
      "milk_water": "Water or milk for abhishekam",
      "tulsi": "Tulsi leaves",
      "fruits": "Fruits and flowers",
      "amla_lamp": "A lamp placed on an amla",
      "mustard_lamp": "A mustard-oil or sesame-oil lamp",
      "sesame": "Black sesame and water",
      "durva": "Durva grass",
      "modak": "Modak or laddu",
      "surya_arghya": "Water (arghya) to the rising Sun",
      "ghee_lamp": "A ghee lamp"
     },
     "avoids": {
      "avoid_nonveg": "Non-vegetarian food and alcohol",
      "avoid_quarrel": "Quarrels and harsh words",
      "avoid_tulsi_shiva": "Offering Tulsi to Shiva (Bilva is used instead)",
      "avoid_rice": "Eating rice and grains if you keep the vrata",
      "avoid_day_sleep": "Sleeping during the day",
      "avoid_harm_animals": "Harming or chasing away animals",
      "avoid_digging": "Digging the soil or ploughing",
      "avoid_new_start": "Starting a new venture today",
      "avoid_tulsi_ganesha": "Offering Tulsi to Ganesha",
      "avoid_cut_hair": "Cutting hair or nails today"
     }
    },
    "te": {
     "homeTitle": "ఈరోజు ప్రత్యేకత",
     "read": "ఏం చేయాలో చూడండి ›",
     "what": "ఈరోజు ఏం చేయవచ్చు?",
     "timing": "సంప్రదాయంగా సూచించే సమయం",
     "optional": "ఇవి ఐచ్ఛిక సంప్రదాయ ఆచారాలు మాత్రమే; ఫలితాలకు హామీ కాదు.",
     "specialChoice": "ఈరోజు ప్రత్యేకత ప్రకారం",
     "dateTitle": "{date} ప్రత్యేకత",
     "whatOn": "ఆ రోజు ఏం చేయవచ్చు?",
     "today": "ఈరోజు",
     "prevDay": "ముందటి రోజు",
     "nextDay": "తర్వాతి రోజు",
     "pickDate": "తేదీ ఎంచుకోండి",
     "loading": "ఆ రోజు వివరాలు వస్తున్నాయి…",
     "unavailable": "ఆ రోజు వివరాలు రాలేదు. ఇంటర్నెట్ చూసి మళ్లీ ప్రయత్నించండి.",
     "chantOnDay": "ఈ మంత్రాన్ని ఆ రోజు జపించవచ్చు. లెక్కింపు ఈరోజు జపానికి మాత్రమే.",
     "titles": {
      "karthika_last_monday_masik_shivaratri": "కార్తీక చివరి సోమవారం + మాస శివరాత్రి 🔱",
      "masik_shivaratri": "మాస శివరాత్రి 🔱",
      "pradosham": "ప్రదోషం 🪔",
      "ekadashi": "ఏకాదశి 🙏",
      "purnima": "పౌర్ణమి 🌕",
      "amavasya": "అమావాస్య 🌑",
      "monday_shiva": "సోమవారం · శివారాధన",
      "tuesday_hanuman": "మంగళవారం · హనుమంతుడు",
      "wednesday_ganesha": "బుధవారం · గణేశుడు",
      "thursday_vishnu": "గురువారం · విష్ణువు",
      "friday_lakshmi": "శుక్రవారం · లక్ష్మీదేవి",
      "saturday_shani": "శనివారం · శని దేవుడు",
      "sunday_surya": "ఆదివారం · సూర్యుడు",
      "vaikunta_ekadashi": "వైకుంఠ (ముక్కోటి) ఏకాదశి 🙏",
      "kshirabdhi_dwadashi": "క్షీరాబ్ధి ద్వాదశి 🪔",
      "kalabhairava_jayanti": "కాలభైరవ జయంతి 🔱",
      "datta_jayanti": "దత్త జయంతి 🙏",
      "subrahmanya_shashthi": "సుబ్రహ్మణ్య షష్ఠి 🦚",
      "naga_chaturthi": "నాగుల చవితి 🐍",
      "sankashti_chaturthi": "సంకష్టహర చతుర్థి 🌙",
      "kalashtami": "కాలాష్టమి 🔱",
      "karthika_monday": "కార్తీక సోమవారం 🔱"
     },
     "importance": {
      "karthika_last_monday_masik_shivaratri": "కార్తీక మాసపు చివరి సోమవారం, మాస శివరాత్రి ఒకే రోజు వచ్చాయి. శివారాధన, నియమం, రాత్రి ధ్యానానికి ఈ కలయికను సంప్రదాయంగా విశేషంగా భావిస్తారు.",
      "masik_shivaratri": "కృష్ణ పక్ష చతుర్దశిని మాస శివరాత్రిగా ఆచరిస్తారు. నిశీథ సమయంలో శివారాధన, ధ్యానం చేయడం సంప్రదాయం.",
      "pradosham": "సాయంత్రం త్రయోదశి సమయంలో శివారాధన, ప్రశాంత ధ్యానం చేయడం సంప్రదాయం.",
      "ekadashi": "ఏకాదశి విష్ణు ఆరాధన, నియమం, సాత్విక జీవనానికి సంబంధించిన పవిత్ర తిథి.",
      "purnima": "పౌర్ణమి రోజున ప్రార్థన, కృతజ్ఞత, దానం చేయడం సంప్రదాయం.",
      "amavasya": "అమావాస్య రోజున స్మరణ, ప్రార్థన, ఇంట్లో దీపారాధన చేయడం సంప్రదాయం.",
      "monday_shiva": "సోమవారం శివుడు, చంద్రుడికి సంబంధించిన రోజుగా భావిస్తారు.",
      "tuesday_hanuman": "మంగళవారం హనుమంతుడు, కుజుడికి సంబంధించిన రోజు.",
      "wednesday_ganesha": "బుధవారం గణేశుడు, బుధుడికి సంబంధించిన రోజు.",
      "thursday_vishnu": "గురువారం విష్ణువు, గురుడికి సంబంధించిన రోజు.",
      "friday_lakshmi": "శుక్రవారం లక్ష్మీదేవి, శుక్రుడికి సంబంధించిన రోజు.",
      "saturday_shani": "శనివారం శని దేవుని ఆరాధన, సేవకు సంబంధించిన రోజు.",
      "sunday_surya": "ఆదివారం సూర్యారాధనకు సంబంధించిన రోజు.",
      "vaikunta_ekadashi": "ధనుర్మాసంలో వచ్చే ఏకాదశిని వైకుంఠ ఏకాదశిగా జరుపుకుంటారు. ఈరోజు వైకుంఠ ద్వారాలు తెరుచుకుంటాయని సంప్రదాయం; ఆలయాల్లో ఉత్తర ద్వార దర్శనం ఉంటుంది.",
      "kshirabdhi_dwadashi": "కార్తీక శుద్ధ ద్వాదశి రోజున శ్రీమహావిష్ణువు లక్ష్మీదేవితో క్షీరసాగరం నుంచి వస్తారని సంప్రదాయం. సాయంత్రం తులసి, ఉసిరి కలిపి పూజించి దీపాలు వెలిగిస్తారు.",
      "kalabhairava_jayanti": "కార్తీక కృష్ణ అష్టమిని శివుని ఉగ్ర రక్షక రూపమైన, కాలానికి అధిపతి అయిన కాలభైరవుడి ఆవిర్భావ దినంగా జరుపుకుంటారు.",
      "datta_jayanti": "మార్గశిర పౌర్ణమి బ్రహ్మ, విష్ణు, మహేశ్వరుల ఏకరూపమైన, ఆదిగురువు దత్తాత్రేయుని జయంతి.",
      "subrahmanya_shashthi": "మార్గశిర శుద్ధ షష్ఠి సుబ్రహ్మణ్య స్వామికి అంకితం. చాలామంది ఉపవాసం ఉండి స్వామి ఆలయాన్ని దర్శిస్తారు.",
      "naga_chaturthi": "కార్తీక శుద్ధ చవితి తెలుగు సంప్రదాయంలో నాగుల చవితి. పిల్లల క్షేమం కోసం నాగదేవతలను ప్రార్థిస్తారు.",
      "sankashti_chaturthi": "కృష్ణ పక్ష చవితి సంకష్టహర చతుర్థి; విఘ్నాలను తొలగించే గణపతికి అంకితం. చంద్రదర్శనం తర్వాత ఉపవాసం విరమించడం సంప్రదాయం.",
      "kalashtami": "ప్రతి కృష్ణ అష్టమి కాలాష్టమి; కాలభైరవుడికి అంకితం. రాత్రి ప్రార్థన చేయడం సంప్రదాయం.",
      "karthika_monday": "కార్తీక మాసంలోని సోమవారాలు శివారాధనకు అత్యంత పవిత్రమైనవిగా భావిస్తారు. దీపారాధన, అభిషేకం, నియమంగా ఉపవాసం సంప్రదాయం."
     },
     "actions": {
      "water_abhishekam": "శివునికి సాధారణంగా నీటితో అభిషేకం చేయండి.",
      "light_lamp": "ఇంట్లో లేదా ఆలయంలో సురక్షితంగా ఒక దీపం వెలిగించండి.",
      "chant_108": "చూపించిన మంత్రాన్ని మీకు వీలైనంత వరకు 108 సార్లు జపించండి.",
      "sattvic_or_fast": "మీ ఆరోగ్యానికి అనుకూలమైతే సాత్విక ఆహారం లేదా ఐచ్ఛిక ఉపవాసం పాటించండి.",
      "night_meditation": "రాత్రి కొన్ని నిమిషాలు ప్రశాంతంగా శివధ్యానం చేయండి.",
      "quiet_prayer": "కొన్ని నిమిషాలు ప్రశాంతంగా ప్రార్థించండి.",
      "charity": "అన్నదానం లేదా మీకు సాధ్యమైన చిన్న దానం చేయండి.",
      "kind_action": "ఈరోజు ఒక మంచి పని లేదా సహాయం చేయండి.",
      "vishnu_sahasranama": "విష్ణు సహస్రనామం చదవండి లేదా వినండి.",
      "uttara_dwara": "వీలైతే విష్ణు ఆలయంలో ఉత్తర ద్వార దర్శనం చేసుకోండి.",
      "tulsi_amla_puja": "సాయంత్రం తులసి మొక్క దగ్గర ఉసిరి కొమ్మ ఉంచి పూజించి, చుట్టూ దీపాలు వెలిగించండి.",
      "feed_dogs": "కుక్కకు లేదా ఆకలితో ఉన్న జంతువుకు ఆహారం పెట్టండి; కుక్కను భైరవుని వాహనంగా భావిస్తారు.",
      "anthill_milk": "మీ కుటుంబ ఆచారం ప్రకారం పుట్ట దగ్గర లేదా నాగ ప్రతిమ వద్ద ప్రార్థించండి; ఏ పామునూ హాని చేయకండి.",
      "satyanarayana": "మీ ఇంట్లో ఆచారం ఉంటే పౌర్ణమి రోజున సత్యనారాయణ వ్రతం లేదా కథ చేసుకోవచ్చు.",
      "ancestors_tarpana": "మీ పెద్దలను స్మరించండి; ఆచారం ఉంటే వారి పేరిట తర్పణం లేదా అన్నదానం చేయండి.",
      "moon_darshan": "చంద్రోదయం తర్వాత గణపతిని పూజించి, చంద్రుని చూసి ఉపవాసం విరమించండి.",
      "deepam_365": "365 వత్తులతో (లేదా వీలైనన్ని వత్తులతో) దీపం వెలిగించండి — ఏడాది పొడవునా దీపారాధనకు సమానంగా భావిస్తారు.",
      "yama_deepam": "సాయంత్రం ఇంటి బయట దక్షిణ దిక్కుగా ఒక దీపం (యమ దీపం) వెలిగించండి."
     },
     "timingNames": {
      "nishita_muhurta": "నిశీథ కాలం",
      "sayahna_sandhya": "సాయంసంధ్య",
      "brahma_muhurta": "బ్రహ్మ ముహూర్తం",
      "madhyahna": "మధ్యాహ్నం",
      "aparahna": "అపరాహ్నం",
      "sunrise": "సూర్యోదయ సమయం"
     },
     "offerTitle": "ఏమి సమర్పించాలి",
     "avoidTitle": "ఈరోజు చేయకూడనివి",
     "avoidTitleOn": "ఆ రోజు చేయకూడనివి",
     "alsoTitle": "ఈరోజు ఇవి కూడా",
     "alsoTitleOn": "ఆ రోజు ఇవి కూడా",
     "ekadashiTitle": "{name} ఏకాదశి 🙏",
     "ekadashiNames": {
      "kamada": "కామద",
      "mohini": "మోహిని",
      "nirjala": "నిర్జల",
      "devshayani": "తొలి (దేవశయని)",
      "shravana_putrada": "శ్రావణ పుత్రద",
      "parivartini": "పరివర్తిని",
      "papankusha": "పాపాంకుశ",
      "prabodhini": "ఉత్థాన (ప్రబోధిని)",
      "mokshada": "మోక్షద",
      "pausha_putrada": "పుష్య పుత్రద",
      "jaya": "భీష్మ (జయ)",
      "amalaki": "ఆమలకి",
      "varuthini": "వరూథిని",
      "apara": "అపర",
      "yogini": "యోగిని",
      "kamika": "కామిక",
      "aja": "అజ",
      "indira": "ఇందిర",
      "rama": "రమ",
      "utpanna": "ఉత్పన్న",
      "saphala": "సఫల",
      "shattila": "షట్తిల",
      "vijaya": "విజయ",
      "papamochani": "పాపమోచని"
     },
     "ekadashiNotes": {
      "utpanna": "ఏకాదశి దేవి ఈరోజే ఉద్భవించిందని సంప్రదాయం. అందుకే చాలామంది ఏకాదశి వ్రతాన్ని ఉత్పన్న ఏకాదశి నుంచే ప్రారంభిస్తారు.",
      "mokshada": "ఈరోజు గీతా జయంతి కూడా. శ్రీకృష్ణుడు భగవద్గీతను ఉపదేశించిన రోజు; కొన్ని శ్లోకాలు చదవడం మంచి ఆచారం.",
      "nirjala": "కొందరు నీరు కూడా తాగకుండా ఉపవాసం చేస్తారు; మీ ఆరోగ్యానికి సురక్షితమైతేనే అలా చేయండి.",
      "devshayani": "ఈరోజు నుంచి శ్రీమహావిష్ణువు నాలుగు నెలల యోగనిద్రలోకి వెళ్తారని, చాతుర్మాస్యం మొదలవుతుందని సంప్రదాయం.",
      "prabodhini": "ఈరోజు శ్రీమహావిష్ణువు యోగనిద్ర నుంచి మేల్కొంటారని, చాతుర్మాస్యం ముగుస్తుందని సంప్రదాయం; తులసి పూజ చేస్తారు.",
      "jaya": "తెలుగు సంప్రదాయంలో ఇది భీష్మ ఏకాదశి. భీష్ముడు విష్ణు సహస్రనామాన్ని ఉపదేశించిన రోజుగా భావిస్తారు.",
      "amalaki": "ఈ ఏకాదశి రోజున ఉసిరి చెట్టును పూజించడం సంప్రదాయం.",
      "shattila": "ఈ ఏకాదశి రోజున స్నానం, నైవేద్యం, దానంలో నువ్వులను ఉపయోగించడం సంప్రదాయం."
     },
     "offers": {
      "bilva": "మారేడు (బిల్వ) దళాలు",
      "milk_water": "అభిషేకానికి నీరు లేదా పాలు",
      "tulsi": "తులసి దళాలు",
      "fruits": "పండ్లు, పూలు",
      "amla_lamp": "ఉసిరికాయపై ఉంచిన దీపం",
      "mustard_lamp": "ఆవ నూనె లేదా నువ్వుల నూనె దీపం",
      "sesame": "నల్ల నువ్వులు, నీరు",
      "durva": "గరిక (దూర్వ)",
      "modak": "ఉండ్రాళ్ళు లేదా లడ్డూ",
      "surya_arghya": "ఉదయించే సూర్యునికి అర్ఘ్యం (నీరు)",
      "ghee_lamp": "నెయ్యి దీపం"
     },
     "avoids": {
      "avoid_nonveg": "మాంసాహారం, మద్యం",
      "avoid_quarrel": "గొడవలు, కఠినమైన మాటలు",
      "avoid_tulsi_shiva": "శివునికి తులసి సమర్పించడం (బిల్వం వాడతారు)",
      "avoid_rice": "వ్రతం చేస్తే అన్నం, ధాన్యాలు తినడం",
      "avoid_day_sleep": "పగటి నిద్ర",
      "avoid_harm_animals": "జంతువులను బాధించడం లేదా తరిమేయడం",
      "avoid_digging": "మట్టి తవ్వడం, దున్నడం",
      "avoid_new_start": "ఈరోజు కొత్త పని మొదలుపెట్టడం",
      "avoid_tulsi_ganesha": "గణపతికి తులసి సమర్పించడం",
      "avoid_cut_hair": "జుట్టు, గోళ్లు కత్తిరించడం"
     }
    },
    "hi": {
     "homeTitle": "आज का आध्यात्मिक महत्व",
     "read": "क्या करें देखें ›",
     "what": "आज क्या कर सकते हैं?",
     "timing": "पारंपरिक रूप से सुझाया समय",
     "optional": "ये वैकल्पिक पारंपरिक अभ्यास हैं; परिणाम की गारंटी नहीं है।",
     "specialChoice": "आज के विशेष दिन से",
     "dateTitle": "{date} का आध्यात्मिक महत्व",
     "whatOn": "उस दिन क्या कर सकते हैं?",
     "today": "आज",
     "prevDay": "पिछला दिन",
     "nextDay": "अगला दिन",
     "pickDate": "तारीख चुनें",
     "loading": "उस दिन का विवरण आ रहा है…",
     "unavailable": "उस दिन का विवरण नहीं आया। इंटरनेट जाँचकर फिर कोशिश करें।",
     "chantOnDay": "यह मंत्र उस दिन जप सकते हैं। गिनती केवल आज के जप के लिए है।",
     "titles": {
      "karthika_last_monday_masik_shivaratri": "कार्तिक का अंतिम सोमवार + मासिक शिवरात्रि 🔱",
      "masik_shivaratri": "मासिक शिवरात्रि 🔱",
      "pradosham": "प्रदोष 🪔",
      "ekadashi": "एकादशी 🙏",
      "purnima": "पूर्णिमा 🌕",
      "amavasya": "अमावस्या 🌑",
      "monday_shiva": "सोमवार · शिव",
      "tuesday_hanuman": "मंगलवार · हनुमान",
      "wednesday_ganesha": "बुधवार · गणेश",
      "thursday_vishnu": "गुरुवार · विष्णु",
      "friday_lakshmi": "शुक्रवार · लक्ष्मी",
      "saturday_shani": "शनिवार · शनि",
      "sunday_surya": "रविवार · सूर्य",
      "vaikunta_ekadashi": "वैकुंठ एकादशी 🙏",
      "kshirabdhi_dwadashi": "क्षीराब्धि द्वादशी 🪔",
      "kalabhairava_jayanti": "काल भैरव जयंती 🔱",
      "datta_jayanti": "दत्त जयंती 🙏",
      "subrahmanya_shashthi": "सुब्रह्मण्य षष्ठी 🦚",
      "naga_chaturthi": "नाग चतुर्थी 🐍",
      "sankashti_chaturthi": "संकष्टी चतुर्थी 🌙",
      "kalashtami": "कालाष्टमी 🔱",
      "karthika_monday": "कार्तिक सोमवार 🔱"
     },
     "importance": {
      "karthika_last_monday_masik_shivaratri": "कार्तिक का अंतिम सोमवार और मासिक शिवरात्रि एक साथ हैं। परंपरा में यह शिव पूजा, संयम और रात्रि ध्यान के लिए विशेष माना जाता है।",
      "masik_shivaratri": "कृष्ण पक्ष चतुर्दशी को मासिक शिवरात्रि माना जाता है; निशिता समय शिव पूजा और ध्यान की परंपरा है।",
      "pradosham": "संध्या की त्रयोदशी शिव पूजा और शांत चिंतन से जुड़ी है।",
      "ekadashi": "एकादशी विष्णु पूजा, संयम और सात्त्विक दिनचर्या से जुड़ी है।",
      "purnima": "पूर्णिमा प्रार्थना, कृतज्ञता और दान से जुड़ी है।",
      "amavasya": "अमावस्या स्मरण, प्रार्थना और दीप से जुड़ी है।",
      "monday_shiva": "सोमवार का संबंध शिव और चंद्र से माना जाता है।",
      "tuesday_hanuman": "मंगलवार का संबंध हनुमान और मंगल से माना जाता है।",
      "wednesday_ganesha": "बुधवार का संबंध गणेश और बुध से माना जाता है।",
      "thursday_vishnu": "गुरुवार का संबंध विष्णु और गुरु से माना जाता है।",
      "friday_lakshmi": "शुक्रवार का संबंध लक्ष्मी और शुक्र से माना जाता है।",
      "saturday_shani": "शनिवार का संबंध शनि और सेवा से माना जाता है।",
      "sunday_surya": "रविवार का संबंध सूर्य से माना जाता है।",
      "vaikunta_ekadashi": "धनुर्मास की एकादशी वैकुंठ एकादशी के रूप में मनाई जाती है। परंपरा के अनुसार आज वैकुंठ के द्वार खुलते हैं और मंदिरों में उत्तर द्वार दर्शन होता है।",
      "kshirabdhi_dwadashi": "कार्तिक शुक्ल द्वादशी को भगवान विष्णु लक्ष्मी के साथ क्षीरसागर से लौटते हैं, ऐसी मान्यता है। शाम को तुलसी और आंवले की साथ पूजा कर दीप जलाए जाते हैं।",
      "kalabhairava_jayanti": "कार्तिक कृष्ण अष्टमी को शिव के उग्र रक्षक रूप, काल के स्वामी काल भैरव का प्राकट्य दिवस माना जाता है।",
      "datta_jayanti": "मार्गशीर्ष पूर्णिमा को ब्रह्मा, विष्णु और महेश के संयुक्त रूप, आदिगुरु भगवान दत्तात्रेय की जयंती मनाई जाती है।",
      "subrahmanya_shashthi": "मार्गशीर्ष शुक्ल षष्ठी भगवान सुब्रह्मण्य (कार्तिकेय) को समर्पित है। कई लोग व्रत रखकर उनके मंदिर जाते हैं।",
      "naga_chaturthi": "तेलुगु परंपरा में कार्तिक शुक्ल चतुर्थी नाग चतुर्थी है। बच्चों के कल्याण के लिए नाग देवताओं से प्रार्थना की जाती है।",
      "sankashti_chaturthi": "कृष्ण चतुर्थी संकष्टी है, विघ्नहर्ता गणेश को समर्पित। चंद्र दर्शन के बाद व्रत खोलने की परंपरा है।",
      "kalashtami": "हर कृष्ण अष्टमी कालाष्टमी है, जो काल भैरव को समर्पित है; रात में प्रार्थना की परंपरा है।",
      "karthika_monday": "कार्तिक मास के सोमवार शिव पूजा के लिए विशेष पवित्र माने जाते हैं। दीप, अभिषेक और हल्का व्रत पारंपरिक है।"
     },
     "actions": {
      "water_abhishekam": "शिव को साधारण जल अभिषेक अर्पित करें।",
      "light_lamp": "घर या मंदिर में सुरक्षित रूप से एक दीप जलाएँ।",
      "chant_108": "दिखाए गए मंत्र का अपनी गति से 108 बार तक जप करें।",
      "sattvic_or_fast": "स्वास्थ्य अनुकूल हो तो सात्त्विक भोजन या वैकल्पिक उपवास रखें।",
      "night_meditation": "रात में कुछ मिनट शांत शिव ध्यान करें।",
      "quiet_prayer": "कुछ मिनट शांत प्रार्थना करें।",
      "charity": "भोजन या छोटा दान दें।",
      "kind_action": "आज एक दयालु या सहायक काम करें।",
      "vishnu_sahasranama": "विष्णु सहस्रनाम पढ़ें या सुनें।",
      "uttara_dwara": "हो सके तो विष्णु मंदिर में उत्तर द्वार दर्शन करें।",
      "tulsi_amla_puja": "शाम को तुलसी के पास आंवले की टहनी रखकर पूजा करें और चारों ओर दीप जलाएँ।",
      "feed_dogs": "किसी कुत्ते या भूखे जानवर को भोजन दें; कुत्ते को भैरव का वाहन माना जाता है।",
      "anthill_milk": "पारिवारिक परंपरा के अनुसार बांबी या नाग प्रतिमा के पास प्रार्थना करें; किसी साँप को नुकसान न पहुँचाएँ।",
      "satyanarayana": "यदि परिवार में परंपरा हो तो पूर्णिमा पर सत्यनारायण व्रत या कथा कर सकते हैं।",
      "ancestors_tarpana": "अपने पूर्वजों को याद करें; परंपरा हो तो उनके नाम से तर्पण या अन्नदान करें।",
      "moon_darshan": "चंद्रोदय के बाद गणेश पूजा करें और चंद्र दर्शन के बाद व्रत खोलें।",
      "deepam_365": "365 बत्तियों (या जितनी हो सकें) वाला दीप जलाएँ — इसे पूरे वर्ष के दीपदान के समान माना जाता है।",
      "yama_deepam": "शाम को घर के बाहर दक्षिण दिशा की ओर एक दीप (यम दीप) जलाएँ।"
     },
     "timingNames": {
      "nishita_muhurta": "निशिता काल",
      "sayahna_sandhya": "सायं संध्या",
      "brahma_muhurta": "ब्रह्म मुहूर्त",
      "madhyahna": "मध्याह्न",
      "aparahna": "अपराह्न",
      "sunrise": "सूर्योदय के आसपास"
     },
     "offerTitle": "क्या अर्पित करें",
     "avoidTitle": "आज किन बातों से बचें",
     "avoidTitleOn": "उस दिन किन बातों से बचें",
     "alsoTitle": "आज यह भी",
     "alsoTitleOn": "उस दिन यह भी",
     "ekadashiTitle": "{name} एकादशी 🙏",
     "ekadashiNames": {
      "kamada": "कामदा",
      "mohini": "मोहिनी",
      "nirjala": "निर्जला",
      "devshayani": "देवशयनी",
      "shravana_putrada": "श्रावण पुत्रदा",
      "parivartini": "परिवर्तिनी",
      "papankusha": "पापांकुशा",
      "prabodhini": "प्रबोधिनी (देवउठनी)",
      "mokshada": "मोक्षदा",
      "pausha_putrada": "पौष पुत्रदा",
      "jaya": "जया",
      "amalaki": "आमलकी",
      "varuthini": "वरूथिनी",
      "apara": "अपरा",
      "yogini": "योगिनी",
      "kamika": "कामिका",
      "aja": "अजा",
      "indira": "इंदिरा",
      "rama": "रमा",
      "utpanna": "उत्पन्ना",
      "saphala": "सफला",
      "shattila": "षटतिला",
      "vijaya": "विजया",
      "papamochani": "पापमोचनी"
     },
     "ekadashiNotes": {
      "utpanna": "परंपरा के अनुसार इसी दिन एकादशी देवी प्रकट हुई थीं, इसलिए कई लोग एकादशी व्रत उत्पन्ना एकादशी से शुरू करते हैं।",
      "mokshada": "यह दिन गीता जयंती भी है, जब श्रीकृष्ण ने भगवद्गीता का उपदेश दिया; कुछ श्लोक पढ़ना सरल पालन है।",
      "nirjala": "कुछ लोग बिना जल के व्रत रखते हैं; ऐसा तभी करें जब यह आपके स्वास्थ्य के लिए सुरक्षित हो।",
      "devshayani": "परंपरा के अनुसार आज से भगवान विष्णु चार महीने की योगनिद्रा में जाते हैं और चातुर्मास शुरू होता है।",
      "prabodhini": "परंपरा के अनुसार आज भगवान विष्णु योगनिद्रा से जागते हैं और चातुर्मास समाप्त होता है; तुलसी पूजा की जाती है।",
      "jaya": "तेलुगु परंपरा में इसे भीष्म एकादशी भी कहते हैं, जो भीष्म द्वारा बताए विष्णु सहस्रनाम से जुड़ी है।",
      "amalaki": "इस एकादशी पर आंवले के पेड़ की पूजा की परंपरा है।",
      "shattila": "इस एकादशी पर स्नान, अर्पण और दान में तिल का उपयोग पारंपरिक है।"
     },
     "offers": {
      "bilva": "बेलपत्र",
      "milk_water": "अभिषेक के लिए जल या दूध",
      "tulsi": "तुलसी दल",
      "fruits": "फल और फूल",
      "amla_lamp": "आंवले पर रखा दीप",
      "mustard_lamp": "सरसों या तिल के तेल का दीप",
      "sesame": "काले तिल और जल",
      "durva": "दूर्वा घास",
      "modak": "मोदक या लड्डू",
      "surya_arghya": "उगते सूर्य को अर्घ्य (जल)",
      "ghee_lamp": "घी का दीप"
     },
     "avoids": {
      "avoid_nonveg": "मांसाहार और शराब",
      "avoid_quarrel": "झगड़ा और कठोर शब्द",
      "avoid_tulsi_shiva": "शिव को तुलसी चढ़ाना (बेलपत्र चढ़ाते हैं)",
      "avoid_rice": "व्रत रखें तो चावल और अनाज खाना",
      "avoid_day_sleep": "दिन में सोना",
      "avoid_harm_animals": "जानवरों को चोट पहुँचाना या भगाना",
      "avoid_digging": "मिट्टी खोदना या हल चलाना",
      "avoid_new_start": "आज नया काम शुरू करना",
      "avoid_tulsi_ganesha": "गणेश को तुलसी चढ़ाना",
      "avoid_cut_hair": "बाल या नाखून काटना"
     }
    }
   },
   "FESTIVAL_SPECIALS": {
    "ugadi": [
     "new_year",
     3,
     [
      "light_lamp",
      "quiet_prayer",
      "kind_action"
     ]
    ],
    "ram_navami": [
     "vishnu",
     4,
     [
      "light_lamp",
      "chant_108",
      "charity"
     ]
    ],
    "mahavir_jayanti": [
     "compassion",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "hanuman_jayanti": [
     "hanuman",
     2,
     [
      "light_lamp",
      "chant_108",
      "charity"
     ]
    ],
    "akshaya_tritiya": [
     "prosperity",
     5,
     [
      "light_lamp",
      "charity",
      "kind_action"
     ]
    ],
    "buddha_purnima": [
     "compassion",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "rath_yatra": [
     "vishnu",
     4,
     [
      "light_lamp",
      "chant_108",
      "charity"
     ]
    ],
    "guru_purnima": [
     "guru",
     4,
     [
      "quiet_prayer",
      "chant_108",
      "kind_action"
     ]
    ],
    "nag_panchami": [
     "nature",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "raksha_bandhan": [
     "family",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "janmashtami": [
     "vishnu",
     4,
     [
      "light_lamp",
      "chant_108",
      "sattvic_or_fast"
     ]
    ],
    "ganesh_chaturthi": [
     "ganesha",
     3,
     [
      "light_lamp",
      "chant_108",
      "charity"
     ]
    ],
    "anant_chaturdashi": [
     "vishnu",
     4,
     [
      "light_lamp",
      "chant_108",
      "charity"
     ]
    ],
    "navaratri": [
     "devi",
     5,
     [
      "light_lamp",
      "chant_108",
      "sattvic_or_fast"
     ]
    ],
    "durga_ashtami": [
     "devi",
     5,
     [
      "light_lamp",
      "chant_108",
      "charity"
     ]
    ],
    "maha_navami": [
     "devi",
     5,
     [
      "light_lamp",
      "chant_108",
      "charity"
     ]
    ],
    "vijayadashami": [
     "devi",
     5,
     [
      "light_lamp",
      "quiet_prayer",
      "kind_action"
     ]
    ],
    "sharad_purnima": [
     "prosperity",
     5,
     [
      "light_lamp",
      "quiet_prayer",
      "charity"
     ]
    ],
    "dhanteras": [
     "prosperity",
     5,
     [
      "light_lamp",
      "quiet_prayer",
      "charity"
     ]
    ],
    "naraka_chaturdashi": [
     "devi",
     5,
     [
      "light_lamp",
      "quiet_prayer",
      "kind_action"
     ]
    ],
    "diwali": [
     "prosperity",
     5,
     [
      "light_lamp",
      "quiet_prayer",
      "charity"
     ]
    ],
    "govardhan_puja": [
     "vishnu",
     4,
     [
      "light_lamp",
      "chant_108",
      "charity"
     ]
    ],
    "bhai_dooj": [
     "family",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "chhath": [
     "surya",
     0,
     [
      "quiet_prayer",
      "chant_108",
      "charity"
     ]
    ],
    "karthika_purnima": [
     "shiva",
     1,
     [
      "water_abhishekam",
      "light_lamp",
      "chant_108"
     ]
    ],
    "vasant_panchami": [
     "learning",
     null,
     [
      "light_lamp",
      "quiet_prayer",
      "kind_action"
     ]
    ],
    "ratha_saptami": [
     "surya",
     0,
     [
      "quiet_prayer",
      "chant_108",
      "charity"
     ]
    ],
    "maha_shivaratri": [
     "shiva",
     1,
     [
      "water_abhishekam",
      "light_lamp",
      "chant_108",
      "sattvic_or_fast",
      "night_meditation"
     ]
    ],
    "holika_dahan": [
     "celebration",
     null,
     [
      "quiet_prayer",
      "kind_action"
     ]
    ],
    "holi": [
     "celebration",
     null,
     [
      "charity",
      "kind_action"
     ]
    ],
    "makar_sankranti": [
     "surya",
     0,
     [
      "quiet_prayer",
      "chant_108",
      "charity"
     ]
    ],
    "mesha_sankranti": [
     "surya",
     0,
     [
      "quiet_prayer",
      "chant_108",
      "charity"
     ]
    ],
    "onam": [
     "vishnu",
     4,
     [
      "light_lamp",
      "quiet_prayer",
      "charity"
     ]
    ],
    "good_friday": [
     "compassion",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "easter": [
     "compassion",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "christmas": [
     "compassion",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "republic_day": [
     "national",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "independence_day": [
     "national",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ],
    "gandhi_jayanti": [
     "national",
     null,
     [
      "quiet_prayer",
      "charity",
      "kind_action"
     ]
    ]
   },
   "FESTIVAL_TIMINGS": {
    "ram_navami": "madhyahna",
    "nag_panchami": "madhyahna",
    "ganesh_chaturthi": "madhyahna",
    "raksha_bandhan": "aparahna",
    "vijayadashami": "aparahna",
    "bhai_dooj": "aparahna",
    "janmashtami": "nishita_muhurta",
    "maha_shivaratri": "nishita_muhurta",
    "sharad_purnima": "sayahna_sandhya",
    "dhanteras": "sayahna_sandhya",
    "diwali": "sayahna_sandhya",
    "chhath": "sayahna_sandhya",
    "holika_dahan": "sayahna_sandhya"
   },
   "FESTIVAL_IMPORTANCE": {
    "en": {
     "new_year": "{name} marks a traditional new beginning, suited to prayer, gratitude and a clear intention for the year.",
     "vishnu": "{name} is traditionally observed with devotion to Vishnu or one of his forms.",
     "compassion": "{name} is a day for prayer, compassion, restraint and service.",
     "hanuman": "{name} is traditionally dedicated to Hanuman, courage, discipline and service.",
     "prosperity": "{name} is traditionally associated with gratitude, prosperity and generous action.",
     "guru": "{name} honours teachers and the wisdom received from them.",
     "nature": "{name} honours nature and the living world in traditional practice.",
     "family": "{name} celebrates family bonds, protection and mutual care.",
     "ganesha": "{name} is traditionally dedicated to Ganesha and a prayerful beginning.",
     "devi": "{name} is traditionally dedicated to the Divine Mother, courage and protection.",
     "surya": "{name} is traditionally associated with Surya, gratitude and disciplined practice.",
     "shiva": "{name} is traditionally dedicated to Shiva, prayer and inward reflection.",
     "learning": "{name} is traditionally associated with learning, arts and a fresh start in study.",
     "celebration": "{name} marks renewal, gratitude and the victory of what is constructive over what is harmful.",
     "national": "{name} remembers the country’s shared history and the responsibility to serve others with integrity."
    },
    "te": {
     "new_year": "{name} సంప్రదాయ నూతన ఆరంభాన్ని సూచిస్తుంది. ప్రార్థన, కృతజ్ఞత, మంచి సంకల్పానికి అనుకూలమైన రోజు.",
     "vishnu": "{name} రోజున విష్ణువు లేదా ఆయన అవతారాలను భక్తితో ఆరాధించడం సంప్రదాయం.",
     "compassion": "{name} ప్రార్థన, కరుణ, నియమం, సేవకు సంబంధించిన రోజు.",
     "hanuman": "{name} హనుమంతుని ఆరాధన, ధైర్యం, నియమం, సేవకు సంబంధించిన పవిత్ర రోజు.",
     "prosperity": "{name} కృతజ్ఞత, శ్రేయస్సు, దానానికి సంబంధించిన శుభదినంగా భావిస్తారు.",
     "guru": "{name} గురువులను, వారి ద్వారా పొందిన జ్ఞానాన్ని గౌరవించే రోజు.",
     "nature": "{name} ప్రకృతిని, జీవరాశులను గౌరవించే సంప్రదాయ దినం.",
     "family": "{name} కుటుంబ బంధం, రక్షణ, పరస్పర శ్రద్ధను గుర్తుచేసే రోజు.",
     "ganesha": "{name} గణేశుని ఆరాధించి శుభారంభం కోరుకునే పవిత్ర రోజు.",
     "devi": "{name} అమ్మవారి ఆరాధన, ధైర్యం, రక్షణకు సంబంధించిన పవిత్ర రోజు.",
     "surya": "{name} సూర్యారాధన, కృతజ్ఞత, నియమానికి సంబంధించిన రోజు.",
     "shiva": "{name} శివారాధన, ప్రార్థన, అంతర్ముఖ ధ్యానానికి సంబంధించిన పవిత్ర రోజు.",
     "learning": "{name} విద్య, కళలు, కొత్త అధ్యయన ఆరంభానికి సంబంధించిన పవిత్ర రోజు.",
     "celebration": "{name} పునరుద్ధరణ, కృతజ్ఞత, చెడుపై మంచి విజయాన్ని గుర్తుచేసే పండుగ.",
     "national": "{name} మన దేశ చరిత్రను, బాధ్యతతో ఇతరులకు సేవ చేయాల్సిన విలువను గుర్తుచేసే రోజు."
    },
    "hi": {
     "new_year": "{name} पारंपरिक नई शुरुआत, प्रार्थना, कृतज्ञता और अच्छे संकल्प का दिन है।",
     "vishnu": "{name} पर विष्णु या उनके किसी रूप की भक्ति की परंपरा है।",
     "compassion": "{name} प्रार्थना, करुणा, संयम और सेवा का दिन है।",
     "hanuman": "{name} हनुमान भक्ति, साहस, अनुशासन और सेवा से जुड़ा है।",
     "prosperity": "{name} कृतज्ञता, समृद्धि और दान से जुड़ा शुभ दिन माना जाता है।",
     "guru": "{name} गुरु और उनसे मिले ज्ञान का सम्मान करने का दिन है।",
     "nature": "{name} प्रकृति और जीव-जगत के सम्मान से जुड़ा पारंपरिक दिन है।",
     "family": "{name} परिवार, रक्षा और परस्पर देखभाल के बंधन का उत्सव है।",
     "ganesha": "{name} गणेश पूजा और शुभ शुरुआत से जुड़ा है।",
     "devi": "{name} देवी पूजा, साहस और रक्षा से जुड़ा पवित्र दिन है।",
     "surya": "{name} सूर्य पूजा, कृतज्ञता और अनुशासन से जुड़ा है।",
     "shiva": "{name} शिव पूजा, प्रार्थना और आत्मचिंतन से जुड़ा पवित्र दिन है।",
     "learning": "{name} विद्या, कला और अध्ययन की नई शुरुआत से जुड़ा है।",
     "celebration": "{name} नवीकरण, कृतज्ञता और बुराई पर अच्छाई की विजय का उत्सव है।",
     "national": "{name} देश के साझा इतिहास और ईमानदारी से सेवा करने की जिम्मेदारी का स्मरण कराता है।"
    }
   },
   "FESTIVAL_KIND_EXTRAS": {
    "shiva": [
     [
      "bilva",
      "milk_water"
     ],
     [
      "avoid_nonveg",
      "avoid_quarrel",
      "avoid_tulsi_shiva"
     ]
    ],
    "vishnu": [
     [
      "tulsi",
      "fruits"
     ],
     [
      "avoid_nonveg",
      "avoid_quarrel"
     ]
    ],
    "devi": [
     [
      "fruits",
      "ghee_lamp"
     ],
     [
      "avoid_nonveg",
      "avoid_quarrel"
     ]
    ],
    "hanuman": [
     [
      "fruits"
     ],
     [
      "avoid_nonveg",
      "avoid_quarrel"
     ]
    ],
    "ganesha": [
     [
      "durva",
      "modak"
     ],
     [
      "avoid_tulsi_ganesha",
      "avoid_quarrel"
     ]
    ],
    "surya": [
     [
      "surya_arghya"
     ],
     [
      "avoid_nonveg",
      "avoid_quarrel"
     ]
    ],
    "prosperity": [
     [
      "ghee_lamp",
      "fruits"
     ],
     [
      "avoid_quarrel"
     ]
    ],
    "new_year": [
     [
      "fruits"
     ],
     [
      "avoid_quarrel"
     ]
    ],
    "guru": [
     [
      "fruits"
     ],
     [
      "avoid_quarrel"
     ]
    ],
    "nature": [
     [
      "milk_water"
     ],
     [
      "avoid_digging",
      "avoid_harm_animals"
     ]
    ]
   },
   "FESTIVAL_ACTION_EXTRAS": {
    "karthika_purnima": [
     "deepam_365"
    ],
    "dhanteras": [
     "yama_deepam"
    ]
   }
  }/*END-SPECIAL-DATA*/;
  const { SPECIAL_COPY, FESTIVAL_SPECIALS, FESTIVAL_TIMINGS, FESTIVAL_IMPORTANCE, FESTIVAL_KIND_EXTRAS, FESTIVAL_ACTION_EXTRAS } = DATA;
  const text = language => SPECIAL_COPY[language] || SPECIAL_COPY.en;
  // The server's day classification in words.
  function translatedSpecial(raw, language) {
    if (!raw || !SPECIAL_COPY.en.titles[raw.key]) return null;
    const copy = text(language);
    const name = raw.key === 'ekadashi' && raw.name_key && ((copy.ekadashiNames || {})[raw.name_key] || SPECIAL_COPY.en.ekadashiNames[raw.name_key]);
    const note = raw.name_key && ((copy.ekadashiNotes || {})[raw.name_key] || SPECIAL_COPY.en.ekadashiNotes[raw.name_key]);
    const importance = (copy.importance && copy.importance[raw.key]) || SPECIAL_COPY.en.importance[raw.key];
    return { ...raw, title: name ? fill(copy.ekadashiTitle, { name }) : (copy.titles && copy.titles[raw.key]) || SPECIAL_COPY.en.titles[raw.key],
      importance: note ? `${importance} ${note}` : importance };
  }
  // A calculated festival on the day replaces the day's own guide (which is still named under it).
  function translatedFestivalSpecial(event, base, day, language, festivalName) {
    const profile = event && FESTIVAL_SPECIALS[event.key];
    if (!profile) return base;
    const [kind, mantraIndex, actions] = profile, name = festivalName(language, event.key);
    const importance = (FESTIVAL_IMPORTANCE[language] || FESTIVAL_IMPORTANCE.en)[kind] || FESTIVAL_IMPORTANCE.en[kind];
    const timingKey = FESTIVAL_TIMINGS[event.key] || 'brahma_muhurta';
    return { ...(base || {}), key: `festival:${event.key}`, festival_key: event.key, is_special: true,
      deity: kind, mantra_index: mantraIndex === null ? (base ? base.mantra_index : day && day.date ? weekdayOf(day.date) : new Date().getDay()) : mantraIndex,
      chant_count: 108, timing_key: timingKey, timing: day && day.timings && day.timings[timingKey] || null,
      action_keys: [...(FESTIVAL_ACTION_EXTRAS[event.key] || []), ...actions],
      offer_keys: (FESTIVAL_KIND_EXTRAS[kind] || [[]])[0], avoid_keys: (FESTIVAL_KIND_EXTRAS[kind] || [[], []])[1],
      // The day's own observance (an Ekadashi, Karthika Monday...) is still worth naming under the festival.
      also_keys: base ? [...(base.is_special && !['purnima', 'amavasya'].includes(base.key) ? [base.key] : []), ...(base.also_keys || [])] : [],
      source: 'calculated_festival_calendar', title: `${name} ✨`, importance: fill(importance, { name }) };
  }
  function specialFor(day, events, language, festivalName) {
    if (!day || !day.date) return null;
    const festival = (events || []).find(event => event && event.date === day.date && FESTIVAL_SPECIALS[event.key]);
    return translatedFestivalSpecial(festival, translatedSpecial(day.daily_special, language), day, language, festivalName);
  }
  // Ready-to-send notification words for one day: today's or tomorrow's guide.
  const NOTIFY = {
    en: { today: '🔱 Today: {title}', tomorrow: '🔱 Tomorrow: {title}', more: '👉 See what to do, what to offer and what to avoid.' },
    te: { today: '🔱 ఈరోజు: {title}', tomorrow: '🔱 రేపు: {title}', more: '👉 ఏం చేయాలి, ఏం సమర్పించాలి, ఏం చేయకూడదో చూడండి.' },
    hi: { today: '🔱 आज: {title}', tomorrow: '🔱 कल: {title}', more: '👉 क्या करें, क्या अर्पित करें और किनसे बचें, देखें।' },
  };
  function notificationFor(special, language, when, maxTitle = 65, maxBody = 240) {
    if (!special) return null;
    const words = NOTIFY[language] || NOTIFY.en;
    let title = fill(when === 'tomorrow' ? words.tomorrow : words.today, { title: special.title });
    if (title.length > maxTitle) title = `${title.slice(0, maxTitle - 1)}…`;
    const room = maxBody - words.more.length - 1;
    let lead = special.importance || '';
    if (lead.length > room) {   // whole sentences where possible
      const sentences = lead.match(/[^.!?।]+[.!?।]+/g) || [lead];
      lead = '';
      for (const sentence of sentences) { if ((lead + sentence).trim().length > room) break; lead += sentence; }
      lead = lead.trim() || `${special.importance.slice(0, room - 1)}…`;
    }
    return { title, body: `${lead}\n${words.more}` };
  }
  const api = Object.freeze({ SPECIAL_COPY, FESTIVAL_SPECIALS, FESTIVAL_TIMINGS, FESTIVAL_IMPORTANCE, FESTIVAL_KIND_EXTRAS, FESTIVAL_ACTION_EXTRAS,
    text, weekdayOf, translatedSpecial, translatedFestivalSpecial, specialFor, notificationFor });
  root.JyotishaSpecial = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
