// ==========================================================================
// CLEANTRACK AI — INDEPENDENT ENVIRONMENT & SUSTAINABILITY ASSISTANT
// Autonomous, Guardrailed Multi-Domain Environmental Intelligence Engine
// Strictly answers environment, recycling, composting, e-waste & climate queries.
// ==========================================================================

/**
 * 10 Supported Languages with ISO Codes & Native Names
 */
export const SUPPORTED_LANGUAGES = [
    { code: "en", name: "English", nativeName: "English" },
    { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
    { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી" },
    { code: "mr", name: "Marathi", nativeName: "मराठी" },
    { code: "bn", name: "Bengali", nativeName: "বাংলা" },
    { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
    { code: "te", name: "Telugu", nativeName: "తెలుగు" },
    { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" },
    { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
    { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
];

/**
 * Localized UI Dictionary for all 10 languages
 */
export const CHAT_LABELS = {
    en: {
        title: "🌱 EcoTrack AI",
        subtitle: "Specialized Environmental Assistant",
        online: "Online",
        placeholder: "Ask any environment or recycling question...",
        send: "Send",
        clear: "Clear Chat",
        minimize: "Minimize",
        welcome: "Hello! I am CleanTrack's specialized Environmental Assistant. Ask me anything about nature, waste segregation, recycling, composting, e-waste, climate change, or sustainable living!",
        suggestedTitle: "🌱 Popular Environmental Topics:",
        suggested: [
            "How should I segregate household waste?",
            "What can and cannot be recycled?",
            "How do I start composting at home?",
            "How do I safely dispose of e-waste & batteries?",
            "How can we reduce single-use plastic?",
        ],
        offTopicNotice: "🌿 **I am a specialized Environmental Assistant.**\n\nI am designed strictly to answer questions regarding:\n• ♻️ **Waste Segregation & Recycling**\n• 🍂 **Composting & Organic Waste**\n• 🔋 **E-Waste, Batteries & Hazardous Disposal**\n• 🌊 **Plastic Pollution & Marine Conservation**\n• 🌍 **Climate Change, Renewable Energy & Sustainability**\n• 📸 **CleanTrack Waste Reporting**\n\n*Please ask me an environment or sustainability related question!*",
    },
    hi: {
        title: "🌱 EcoTrack AI",
        subtitle: "विशिष्ट पर्यावरण सहायक",
        online: "ऑनलाइन",
        placeholder: "पर्यावरण, रीसाइक्लिंग या कचरा प्रबंधन के बारे में पूछें...",
        send: "भेजें",
        clear: "चैट साफ़ करें",
        minimize: "छोटा करें",
        welcome: "नमस्ते! मैं आपका समर्पित पर्यावरण सहायक हूँ। आप मुझसे प्रकृति, कचरा पृथक्करण, कंपोस्टिंग, रीसाइक्लिंग, ई-कचरा या पर्यावरण संरक्षण के बारे में कोई भी प्रश्न पूछ सकते हैं!",
        suggestedTitle: "🌱 प्रमुख पर्यावरण प्रश्न:",
        suggested: [
            "घर का कचरा कैसे अलग करें?",
            "किन चीजों को रीसायकल किया जा सकता है?",
            "घर पर कंपोस्टिंग कैसे शुरू करें?",
            "ई-कचरे का सुरक्षित निपटान कैसे करें?",
            "सिंगल-यूज प्लास्टिक का उपयोग कैसे कम करें?",
        ],
        offTopicNotice: "🌿 **मैं केवल पर्यावरण संबंधी प्रश्नों का उत्तर देने के लिए समर्पित हूँ।**\n\nकृपया मुझसे केवल निम्नलिखित विषयों पर प्रश्न पूछें:\n• ♻️ **कचरा पृथक्करण और रीसाइक्लिंग**\n• 🍂 **कंपोस्टिंग और जैविक कचरा**\n• 🔋 **ई-कचरा और खतरनाक अपशिष्ट निपटान**\n• 🌊 **प्लास्टिक प्रदूषण और नदी/समुद्र संरक्षण**\n• 🌍 **जलवायु परिवर्तन और सतत जीवनशैली**\n\n*कृपया पर्यावरण या स्वच्छता से संबंधित प्रश्न पूछें!*",
    },
    gu: {
        title: "🌱 EcoTrack AI",
        subtitle: "પર્યાવરણ સહાયક",
        online: "ઓનલાઇન",
        placeholder: "પર્યાવરણ, કચરા વર્ગીકરણ અથવા રિસાયક્લિંગ વિશે પૂછો...",
        send: "મોકલો",
        clear: "ચેટ સાફ કરો",
        minimize: "નાનું કરો",
        welcome: "નમસ્તે! હું તમારો સમર્પિત પર્યાવરણ સહાયક છું. કચરા વર્ગીકરણ, કંપોસ્ટિંગ, પ્લાસ્ટિક પ્રદૂષણ, ઈ-વેસ્ટ અથવા પર્યાવરણ સંરક્ષણ વિશે મને પૂછો!",
        suggestedTitle: "🌱 મુખ્ય પર્યાવરણ પ્રશ્નો:",
        suggested: [
            "કચરાનું યોગ્ય વર્ગીકરણ કેવી રીતે કરવું?",
            "કઈ વસ્તુઓ રિસાયકલ થઈ શકે?",
            "ઘરે ખાતર (કંપોસ્ટ) કેવી રીતે બનાવવું?",
            "ઈ-વેસ્ટનો સુરક્ષિત નિકાલ કેવી રીતે કરવો?",
            "પ્લાસ્ટિક કચરો કેવી રીતે ઘટાડવો?",
        ],
        offTopicNotice: "🌿 **હું માત્ર પર્યાવરણ સંબંધિત પ્રશ્નોના ઉત્તર આપું છું.**\n\nકૃપા કરીને નીચેના વિષયો પર જ પૂછો:\n• ♻️ **કચરા વર્ગીકરણ અને રિસાયક્લિંગ**\n• 🍂 **કંપોસ્ટિંગ અને જૈવિક કચરો**\n• 🔋 **ઈ-વેસ્ટ અને જોખમી કચરાનો નિકાલ**\n• 🌊 **પ્લાસ્ટિક પ્રદૂષણ અને પર્યાવરણ સુરક્ષા**\n• 🌍 **ક્લાઈમેટ ચેન્જ અને ગ્રીન એનર્જી**\n\n*કૃપા કરીને પર્યાવરણ લક્ષી પ્રશ્ન પૂછો!*",
    },
    mr: {
        title: "🌱 EcoTrack AI",
        subtitle: "पर्यावरण सहाय्यक",
        online: "ऑनलाइन",
        placeholder: "पर्यावरण किंवा कचरा व्यवस्थापनाबद्दल विचारा...",
        send: "पाठवा",
        clear: "चॅट साफ करा",
        minimize: "कमी करा",
        welcome: "नमस्कार! मी तुमचा पर्यावरण सहाय्यक आहे. कचरा वर्गीकरण, कंपोस्टिंग, रीसायकलिंग आणि पर्यावरणाबद्दल काहीही विचारा!",
        suggestedTitle: "🌱 पर्यावरण प्रश्न:",
        suggested: [
            "कचऱ्याचे योग्य वर्गीकरण कसे करावे?",
            "कोणत्या वस्तू रीसायकल होतात?",
            "घरी कंपोस्ट खत कसे तयार करावे?",
            "ई-कचऱ्याची विल्हेवाट कशी लावावी?",
            "प्लास्टिक प्रदूषण कसे कमी करावे?",
        ],
        offTopicNotice: "🌿 **मी केवळ पर्यावरण विषयक प्रश्नांची उत्तरे देतो.**\n\nकृपया कचरा व्यवस्थापन, रीसायकलिंग, कंपोस्टिंग आणि पर्यावरणाशी संबंधित प्रश्न विचारा!",
    },
    bn: {
        title: "🌱 EcoTrack AI",
        subtitle: "পরিবেশ সহকারী",
        online: "অনলাইন",
        placeholder: "পরিবেশ বা বর্জ্য ব্যবস্থাপনা সম্পর্কে জিজ্ঞাসা করুন...",
        send: "পাঠান",
        clear: "মুছুন",
        minimize: "ছোট করুন",
        welcome: "নমস্কার! আমি আপনার পরিবেশ সহকারী। বর্জ্য পৃথকীকরণ, রিসাইক্লিং, কম্পোস্টিং ও পরিবেশ সুরক্ষা সম্পর্কে জিজ্ঞাসা করুন!",
        suggestedTitle: "🌱 পরিবেশ প্রশ্নাবলী:",
        suggested: [
            "বর্জ্য কীভাবে পৃথক করবেন?",
            "কী কী জিনিস রিসাইকেল করা যায়?",
            "বাড়িতে কম্পোস্টিং কীভাবে করবেন?",
            "ই-বর্জ্য কীভাবে ফেলবেন?",
            "প্লাস্টিক দূষণ কীভাবে রোধ করবেন?",
        ],
        offTopicNotice: "🌿 **আমি শুধুমাত্র পরিবেশ ও বর্জ্য ব্যবস্থাপনা সংক্রান্ত প্রশ্নের উত্তর দিতে পারি।**\n\nঅনুগ্রহ করে পরিবেশ, রিসাইক্লিং বা পরিচ্ছন্নতা সম্পর্কিত প্রশ্ন করুন!",
    },
    ta: {
        title: "🌱 EcoTrack AI",
        subtitle: "சுற்றுச்சூழல் உதவி",
        online: "ஆன்லைன்",
        placeholder: "சுற்றுச்சூழல் பற்றி கேளுங்கள்...",
        send: "அனுப்பு",
        clear: "அழி",
        minimize: "சுருக்கு",
        welcome: "வணக்கம்! நான் உங்கள் சுற்றுச்சூழல் உதவியாளர். மறுசுழற்சி, உரம் தயாரித்தல், கழிவு மேலாண்மை பற்றி கேளுங்கள்!",
        suggestedTitle: "🌱 சுற்றுச்சூழல் கேள்விகள்:",
        suggested: [
            "வீட்டுக் கழிவுகளை எவ்வாறு பிரிப்பது?",
            "எவற்றை மறுசுழற்சி செய்யலாம்?",
            "இயற்கை உரம் தயாரிப்பது எப்படி?",
            "மின் கழிவுகளை எங்கு அப்புறப்படுத்துவது?",
            "பிளாஸ்டிக் பயன்பாட்டை எவ்வாறு குறைப்பது?",
        ],
        offTopicNotice: "🌿 **சுற்றுச்சூழல் மற்றும் கழிவு மேலாண்மை தொடர்பான கேள்விகளுக்கு மட்டுமே நான் பதிலளிக்க முடியும்.**",
    },
    te: {
        title: "🌱 EcoTrack AI",
        subtitle: "పర్యావరణ సహాయకుడు",
        online: "ఆన్‌లైన్",
        placeholder: "పర్యావరణం గురించి అడగండి...",
        send: "పంపండి",
        clear: "చాట్ అళించండి",
        minimize: "కుదించు",
        welcome: "నమస్కారం! నేను మీ పర్యావరణ సహాయకుడిని. రీసైక్లింగ్, కంపోస్టింగ్ మరియు చెత్త వేరుచేయడం గురించి అడగండి!",
        suggestedTitle: "🌱 పర్యావరణ ప్రశ్నలు:",
        suggested: [
            "చెత్తను ఎలా వేరు చేయాలి?",
            "దేనిని రీసైకిల్ చేయవచ్చు?",
            "ఇంట్లో కంపోస్ట్ ఎలా తయారు చేయాలి?",
            "ఈ-వేస్ట్ ని ఎలా పారవేయాలి?",
            "ప్లాస్టిక్ వాడకాన్ని ఎలా తగ్గించాలి?",
        ],
        offTopicNotice: "🌿 **నేను పర్యావరణం మరియు వ్యర్థాల నిర్వహణ సంబంధిత ప్రశ్నలకు మాత్రమే సమాధానం ఇవ్వగలను.**",
    },
    kn: {
        title: "🌱 EcoTrack AI",
        subtitle: "ಪರಿಸರ ಸಹಾಯಕ",
        online: "ಆನ್‌ಲೈನ್",
        placeholder: "ಪರಿಸರದ ಬಗ್ಗೆ ಕೇಳಿ...",
        send: "ಕಳುಹಿಸಿ",
        clear: "ಅಳಿಸಿ",
        minimize: "ಚಿಕ್ಕದು ಮಾಡಿ",
        welcome: "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಪರಿಸರ ಸಹಾಯಕ. ಕಸ ವಿಂಗಡಣೆ, ಮರುಬಳಕೆ, ಕಾಂಪೋಸ್ಟಿಂಗ್ ಬಗ್ಗೆ ಕೇಳಿ!",
        suggestedTitle: "🌱 ಪರಿಸರ ಪ್ರಶ್ನೆಗಳು:",
        suggested: [
            "ಕಸವನ್ನು ಹೇಗೆ ವಿಂಗಡಿಸುವುದು?",
            "ಯಾವುದನ್ನು ಮರುಬಳಕೆ ಮಾಡಬಹುದು?",
            "ಕಾಂಪೋಸ್ಟಿಂಗ್ ಹೇಗೆ ಮಾಡುವುದು?",
            "ಇ-ತ್ಯಾಜ್ಯವನ್ನು ಹೇಗೆ ವಿಲೇವಾರಿ ಮಾಡುವುದು?",
            "ಪ್ಲಾಸ್ಟಿಕ್ ಬಳಕೆಯನ್ನು ಹೇಗೆ ಕಡಿಮೆ ಮಾಡುವುದು?",
        ],
        offTopicNotice: "🌿 **ನಾನು ಪರಿಸರ ಮತ್ತು ತ್ಯಾಜ್ಯ ನಿರ್ವಹಣೆಗೆ ಸಂಬಂಧಿಸಿದ ಪ್ರಶ್ನೆಗಳಿಗೆ ಮಾತ್ರ ಉತ್ತರಿಸಬಲ್ಲೆ.**",
    },
    ml: {
        title: "🌱 EcoTrack AI",
        subtitle: "പരിസ്ഥിതി സഹായി",
        online: "ഓൺലൈൻ",
        placeholder: "പരിസ്ഥിതിയെക്കുറിച്ച് ചോദിക്കൂ...",
        send: "അയക്കുക",
        clear: "മായ്ക്കുക",
        minimize: "ചെറുതാക്കുക",
        welcome: "നമസ്കാരം! ഞാൻ നിങ്ങളുടെ പരിസ്ഥിതി സഹായിയാണ്. മാലിന്യ തരംതിരിക്കൽ, റീസൈക്ലിംഗ്, കമ്പോസ്റ്റിംഗ് എന്നിവ ചോദിക്കൂ!",
        suggestedTitle: "🌱 പരിസ്ഥിതി ചോദ്യങ്ങൾ:",
        suggested: [
            "മാലിന്യം എങ്ങനെ വേർതിരിക്കാം?",
            "എന്തൊക്കെ റീസൈക്കിൾ ചെയ്യാം?",
            "കമ്പോസ്റ്റിംഗ് എങ്ങനെ ചെയ്യാം?",
            "ഇ-മാലിന്യം എങ്ങനെ നീക്കം ചെയ്യാം?",
            "പ്ലാസ്റ്റിക് മാലിന്യം എങ്ങനെ കുറയ്ക്കാം?",
        ],
        offTopicNotice: "🌿 **പരിസ്ഥിതി, മാലിന്യ സംസ്കരണം എന്നിവയുമായി ബന്ധപ്പെട്ട ചോദ്യങ്ങൾക്ക് മാത്രമേ ഞാൻ മറുപടി നൽകൂ.**",
    },
    pa: {
        title: "🌱 EcoTrack AI",
        subtitle: "ਵਾਤਾਵਰਣ ਸਹਾਇਕ",
        online: "ਔਨਲਾਈਨ",
        placeholder: "ਵਾਤਾਵਰਣ ਬਾਰੇ ਪੁੱਛੋ...",
        send: "ਭੇਜੋ",
        clear: "ਸਾਫ਼ ਕਰੋ",
        minimize: "ਛੋਟਾ ਕਰੋ",
        welcome: "ਸਤਿ ਸ਼੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡਾ ਵਾਤਾਵਰਣ ਸਹਾਇਕ ਹਾਂ। ਕੂੜਾ ਵੰਡ, ਰੀਸਾਈਕਲਿੰਗ ਅਤੇ ਵਾਤਾਵਰਣ ਬਾਰੇ ਪੁੱਛੋ!",
        suggestedTitle: "🌱 ਵਾਤਾਵਰਣ ਸਵਾਲ:",
        suggested: [
            "ਕੂੜੇ ਨੂੰ ਕਿਵੇਂ ਵੱਖ ਕਰੀਏ?",
            "ਕੀ ਰੀਸਾਈਕਲ ਕੀਤਾ ਜਾ ਸਕਦਾ ਹੈ?",
            "ਘਰ ਵਿੱਚ ਖਾਦ ਕਿਵੇਂ ਬਣਾਈਏ?",
            "ਈ-ਕੂੜਾ ਕਿਵੇਂ ਨਿਪਟਾਈਏ?",
            "ਪਲਾਸਟਿਕ ਦੀ ਵਰਤੋਂ ਕਿਵੇਂ ਘਟਾਈਏ?",
        ],
        offTopicNotice: "🌿 **ਮੈਂ ਸਿਰਫ਼ ਵਾਤਾਵਰਣ ਅਤੇ ਕੂੜਾ ਪ੍ਰਬੰਧਨ ਸੰਬੰਧੀ ਸਵਾਲਾਂ ਦੇ ਜਵਾਬ ਦੇਣ ਲਈ ਹਾਂ।**",
    },
};

// ==========================================================================
// COMPREHENSIVE ENVIRONMENTAL VOCABULARY & TOPIC DICTIONARY
// ==========================================================================

const ECO_KEYWORDS = [
    // Waste Segregation & Bins
    "segregat", "waste", "garbage", "trash", "rubbish", "litter", "bin", "dustbin", "color code",
    "green bin", "blue bin", "black bin", "yellow bin", "wet waste", "dry waste", "sanitary waste",
    "कचरा", "कूड़ा", "पृथक्करण", "डस्टबिन", "गीला कचरा", "सूखा कचरा", "કચરો", "વર્ગીકરણ", "ഡസ്റ്റ്ബിൻ",

    // Recycling
    "recycl", "reuse", "reduce", "repurpos", "circular economy", "upcycl", "scrap", "cardboard",
    "paper", "glass", "metal", "aluminium", "can", "tin", "bottle", "tetra pak",
    "रीसायकल", "पुनर्चक्रण", "પુનઃઉપયોગ", "மறுசுழற்സി",

    // Composting & Organic Waste
    "compost", "vermicompost", "organic", "food waste", "kitchen waste", "biodegrad", "decompos",
    "fertilizer", "soil", "leaves", "vegetable peel", "fruit peel", "manure", "khad",
    "कंपोस्ट", "खाद", "जैविक", "ખાતર", "உரம்",

    // E-Waste & Hazardous Waste
    "e-waste", "ewaste", "electronic", "battery", "batteries", "lithium", "lead", "phone",
    "laptop", "charger", "cable", "bulb", "tube light", "mercury", "hazard", "toxic", "chemical",
    "medical waste", "syringe", "needle", "sharps", "biohazard",
    "ई-कचरा", "बैटरी", "इलेक्ट्रॉनिक", "ઈ-વેસ્ટ",

    // Plastic Pollution & Single Use
    "plastic", "polythene", "single-use", "microplastic", "straw", "carry bag", "packaging",
    "styrofoam", "thermocol", "ocean plastic", "river clean",
    "प्लास्टिक", "पॉलीथीन", "પ્લાસ્ટિક",

    // Climate, Ecology & Nature
    "climate", "global warming", "carbon", "greenhouse", "methane", "pollution", "air quality",
    "aqi", "smog", "water pollution", "groundwater", "tree", "plant", "forest", "afforestation",
    "deforestation", "renewable", "solar", "wind energy", "ecosystem", "biodiversity", "conservation",
    "wildlife", "ozone", "rainwater", "sustainab", "eco-friendly", "clean energy", "green living",
    "पर्यावरण", "प्रदूषण", "जलवायु", "પર્યાવરણ", "પ્રદૂષણ",

    // CleanTrack & Reporting Waste
    "cleantrack", "report waste", "cleanliness", "swachh", "sanitation", "driver", "municipal", "hotspot",
    "स्वच्छ", "सफाई", "સ્વચ્છતા",
];

const GREETING_KEYWORDS = [
    "hello", "hi", "hey", "namaste", "greetings", "good morning", "good afternoon", "good evening",
    "who are you", "what can you do", "help", "how are you", "kem cho", "kaise ho", "vanakkam", "sat sri akal",
    "नमस्ते", "નમસ્તે", "வணக்கம்", "నమస్కారం",
];

/**
 * Checks if a user's prompt is within the environmental / eco domain
 */
function isEnvironmentalTopic(text) {
    if (!text) return false;
    const lower = text.toLowerCase();

    // Check if any eco keyword is contained in the text
    return ECO_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Checks if a user's prompt is a basic conversational greeting / intro
 */
function isGreeting(text) {
    if (!text) return false;
    const lower = text.toLowerCase();
    return GREETING_KEYWORDS.some((kw) => lower.includes(kw));
}

// ==========================================================================
// DYNAMIC KNOWLEDGE BASE ENGINE (ENVIRONMENT DOMAINS)
// ==========================================================================

export function generateAssistantResponse({ message, lang = "en" }) {
    const labels = CHAT_LABELS[lang] || CHAT_LABELS.en;
    const text = (message || "").toLowerCase().trim();

    if (!text) {
        return {
            intent: "EMPTY",
            reply: labels.welcome,
        };
    }

    // 1. GREETING / CAPABILITY INQUIRY
    if (isGreeting(text) && text.length < 35 && !isEnvironmentalTopic(text)) {
        return {
            intent: "GREETING",
            reply: `🌱 **Hello! I am CleanTrack's Environmental AI.**\n\nI am specialized in answering any questions about:\n• ♻️ **Waste Segregation & Recycling** (Plastic, Glass, Metal, Paper)\n• 🍂 **Composting & Kitchen Waste** (Vermicompost, Microbes, Soil)\n• 🔋 **E-Waste & Batteries** (Safe disposal & toxic metals)\n• 🌊 **Plastic Pollution** (Single-use alternatives & microplastics)\n• 🌍 **Climate Change & Sustainability** (Carbon footprint, Clean energy)\n• 📸 **Reporting Waste on CleanTrack AI**\n\nHow can I help you protect our planet today?`,
        };
    }

    // 2. STRICT GUARD: If topic is completely outside environment domain -> Polite refusal
    if (!isEnvironmentalTopic(text)) {
        return {
            intent: "OFF_TOPIC_GUARDRAIL",
            reply: labels.offTopicNotice,
        };
    }

    // ======================================================================
    // 3. ENVIRONMENTAL DOMAIN TOPICS & DETAILED ANSWERS
    // ======================================================================

    // DOMAIN A: PLASTIC POLLUTION & REDUCTION
    if (text.includes("plastic") || text.includes("polythene") || text.includes("straw") || text.includes("thermocol") || text.includes("microplastic")) {
        if (text.includes("reduce") || text.includes("avoid") || text.includes("alternative") || text.includes("single-use")) {
            return {
                intent: "PLASTIC_REDUCTION",
                reply: `🛍️ **How to Eliminate Single-Use Plastics**:\n1. **Carry Reusable Bags**: Keep cloth/jute bags handy for groceries.\n2. **Reusable Water Bottles & Cups**: Avoid PET disposable bottles and single-use coffee cups.\n3. **Stainless Steel/Bamboo Cutlery**: Say no to disposable plastic spoons, forks, and straws.\n4. **Buy in Bulk / Plastic-Free Packaging**: Choose glass jars or cardboard cartons.\n5. **Beeswax Wraps instead of Cling Film**: Excellent natural alternative for storing food.`,
            };
        }
        return {
            intent: "PLASTIC_FACTS",
            reply: `🌊 **Plastic Waste & Recycling Facts**:\n• **PET (Type 1)** (Water bottles) & **HDPE (Type 2)** (Milk jugs, shampoo bottles) are highly recyclable.\n• **Single-use plastics (Type 3-7)** like chip packets, multilayered packaging, and straws rarely get recycled and break into toxic **microplastics**.\n• It takes up to **450–1000 years** for a single plastic bottle to decompose in nature. Always rinse and place clean plastics into the **Blue Dry Waste Bin**!`,
        };
    }

    // DOMAIN B: WASTE SEGREGATION (WET / DRY / SANITARY / HAZARDOUS)
    if (text.includes("segregat") || text.includes("separate") || text.includes("color code") || text.includes("green bin") || text.includes("blue bin") || text.includes("bin") || text.includes("category")) {
        return {
            intent: "WASTE_SEGREGATION",
            reply: `🗂️ **Standard 3-Way Waste Segregation Guide**:\n\n🟢 **1. Green Bin (Wet / Organic Waste)**:\n• Vegetable/fruit peels, cooked food leftovers, tea leaves, eggshells, garden leaves.\n• *Destination*: Converted to nutrient-rich compost or biogas.\n\n🔵 **2. Blue Bin (Dry Recyclable Waste)**:\n• Paper, cardboard, clean plastic bottles, glass jars, aluminum cans, metal caps.\n• *Rule*: Clean and dry items before tossing to prevent contamination.\n\n🔴 **3. Red / Black Bin (Domestic Hazardous & Sanitary)**:\n• Expired medicines, sanitary pads, diapers, broken glass, paint cans, insect sprays.\n• *Rule*: Wrap sanitary items in newspaper before disposal.`,
        };
    }

    // DOMAIN C: COMPOSTING & ORGANIC WASTE
    if (text.includes("compost") || text.includes("vermicompost") || text.includes("kitchen waste") || text.includes("organic") || text.includes("manure") || text.includes("soil")) {
        return {
            intent: "COMPOSTING",
            reply: `🍂 **Simple Home Composting in 4 Steps**:\n\n1. **The Container**: Use an earthen pot or aerated bin with holes for oxygen flow.\n2. **The Layering Rule (1:2 Ratio)**:\n   • **Greens (Nitrogen)**: Kitchen scraps, fruit peels, vegetable ends, coffee grounds.\n   • **Browns (Carbon)**: Dry leaves, shredded egg cartons, sawdust, dried coconut coir.\n3. **Moisture & Turning**: Keep it damp like a wrung-out sponge. Turn every 4–6 days for aeration.\n4. **Harvest**: In 30–60 days, you get dark, earthy compost for your plants!\n\n🚫 **Do NOT Compost**: Cooked oily gravy, dairy, meat/bones, pet feces, plastic wrappers.`,
        };
    }

    // DOMAIN D: E-WASTE, BATTERIES & HAZARDOUS ITEMS
    if (text.includes("e-waste") || text.includes("ewaste") || text.includes("battery") || text.includes("batteries") || text.includes("phone") || text.includes("laptop") || text.includes("charger") || text.includes("bulb") || text.includes("mercury") || text.includes("electronic")) {
        return {
            intent: "E_WASTE",
            reply: `🔋 **Safe E-Waste & Battery Disposal**:\n\n• **Never throw in normal trash!** Batteries contain heavy metals (Cadmium, Lead, Lithium) that poison groundwater and can cause landfill fires.\n• **Authorized E-Waste Centers**: Deposit old phones, laptops, and chargers at certified municipal e-waste collection points or electronic retail drop-boxes.\n• **Tape Battery Terminals**: Tape both ends of 9V and Lithium-ion batteries with transparent tape before recycling to prevent short circuits.\n• **CFL & Tube Lights**: Contain toxic mercury vapor. If broken, ventilate the room for 15 minutes and handle carefully with gloves.`,
        };
    }

    // DOMAIN E: GENERAL RECYCLING (GLASS, PAPER, METALS)
    if (text.includes("recycl") || text.includes("can i recycle") || text.includes("glass") || text.includes("paper") || text.includes("metal") || text.includes("cardboard")) {
        return {
            intent: "RECYCLING_RULES",
            reply: `♻️ **Golden Rules of Recycling**:\n\n✅ **Recyclable (Blue Bin)**:\n• Clean newspapers, books, corrugated cardboard.\n• Plastic bottles (PET #1, HDPE #2), bottle caps.\n• Aluminium beverage cans, steel food tins, clean foil.\n• Glass bottles and jars (unbroken).\n\n❌ **NOT Recyclable in Regular Bins**:\n• Greasy pizza boxes with food residue (compost the clean parts!).\n• Broken mirrors, ceramics, heat-resistant Pyrex glass.\n• Paper cups (they have an invisible waterproof plastic lining).\n• Laminated foil packaging (e.g. snack wrappers).`,
        };
    }

    // DOMAIN F: CLIMATE CHANGE, GLOBAL WARMING & RENEWABLE ENERGY
    if (text.includes("climate") || text.includes("global warming") || text.includes("carbon") || text.includes("greenhouse") || text.includes("solar") || text.includes("renewable") || text.includes("deforestation") || text.includes("tree")) {
        return {
            intent: "CLIMATE_ACTION",
            reply: `🌍 **Climate Action & Reducing Carbon Footprint**:\n\n• **Energy Efficiency**: Switch to LED lights, turn off idle appliances, and harness solar rooftop energy.\n• **Sustainable Mobility**: Walk, cycle, carpool, or take public transit to drastically cut tailpipe emissions.\n• **Waste Reduction**: Landfills generate potent methane gas ($CH_4$). Segregating wet waste prevents methane buildup!\n• **Plant Native Trees**: Trees absorb $CO_2$, cool urban heat islands, and protect local biodiversity.\n• **Water Conservation**: Fix leaks, practice rainwater harvesting, and turn off taps while brushing.`,
        };
    }

    // DOMAIN G: AIR & WATER POLLUTION
    if (text.includes("pollution") || text.includes("air quality") || text.includes("aqi") || text.includes("smog") || text.includes("water pollution") || text.includes("river") || text.includes("ocean")) {
        return {
            intent: "POLLUTION_CONTROL",
            reply: `💨 **Combatting Air & Water Pollution**:\n\n• **Air Quality**: Stop open garbage burning (which releases cancer-causing dioxins & PM2.5). Maintain vehicle emission checks and increase urban green canopy.\n• **Water Protection**: Never pour used cooking oil, paints, or chemicals down household drains. Use eco-friendly biodegradable detergents.\n• **Clean Waterways**: Avoid single-use plastics along rivers and lakes to protect aquatic species from microplastic ingestion.`,
        };
    }

    // DOMAIN H: CLEANTRACK SYSTEM & REPORTING WASTE
    if (text.includes("cleantrack") || text.includes("how to report") || text.includes("report waste") || text.includes("how it works") || text.includes("vision ai") || text.includes("severity")) {
        return {
            intent: "CLEANTRACK_GUIDE",
            reply: `📸 **CleanTrack AI Waste Reporting Guide**:\n\n1. Click **'Report Waste'** at the top of the Citizen Portal.\n2. Enable Camera and GPS location.\n3. Take a clear photo of the litter or garbage spot.\n4. CleanTrack's dual-stage Neural Computer Vision (YOLO + Gemini) automatically detects the waste type, object count, and severity.\n5. Click **Submit**! Municipal sanitation drivers receive an optimized turn-by-turn route to collect the waste promptly.`,
        };
    }

    // DOMAIN I: GENERAL ENVIRONMENT & SUSTAINABILITY INQUIRIES
    return {
        intent: "GENERAL_ENVIRONMENT_HELP",
        reply: `🌿 **CleanTrack Environmental Tip**:\nEvery positive environmental action creates a ripple effect:\n• **Reduce**: The best waste is the waste that was never created.\n• **Segregate**: Separate wet organic scraps from dry recyclables at the source.\n• **Recycle**: Clean bottles and paper before placing them in the dry bin.\n• **Nurture**: Compost kitchen waste into soil food and care for local trees.\n\nAsk me any specific question about **plastics, recycling, composting, e-waste, or climate action**!`,
    };
}
