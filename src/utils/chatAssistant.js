// ==========================================================================
// CLEANTRACK AI — ENVIRONMENT, RECYCLING & SUSTAINABILITY ASSISTANT
// Multi-Domain Knowledge Base, Intent Classifier & Real Data Query Engine
// ==========================================================================

import { getAllReports } from "./reportStorage";
import { generateAreaLeaderboard } from "./areaUtils";
import { getCitizenPoints, getVerifiedReportCount, getCleanPointsLeaderboard } from "./pointsSystem";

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
        title: "🌱 CleanTrack AI",
        subtitle: "Your Environmental Assistant",
        online: "Online",
        placeholder: "Ask about recycling, e-waste, composting, or reports...",
        send: "Send",
        clear: "Clear Chat",
        minimize: "Minimize",
        welcome: "Hello! I'm CleanTrack AI, your environmental & recycling assistant. Ask me anything about nature, waste segregation, composting, e-waste, or your reports!",
        suggestedTitle: "🌱 Environment & Recycling Questions:",
        suggested: [
            "How can I reduce plastic waste?",
            "What can I recycle?",
            "How should I segregate waste?",
            "What is composting?",
            "How should I dispose of e-waste?",
        ],
        noReports: "You have not submitted any waste reports yet. Click 'Report Waste' above to submit a report!",
        myReportsTitle: "📋 Here is your current report status:",
        cleanestAreaTitle: "🏆 Cleanliness Leaderboard Spotlight:",
        privacyWarning: "🔒 For privacy and security reasons, I can only display your own personal report details and public area cleanliness scores.",
        fallbackMsg: "I'm your environmental assistant! You can ask me about recycling, waste segregation, composting, plastic pollution, e-waste disposal, or check your report status.",
    },
    hi: {
        title: "🌱 CleanTrack AI",
        subtitle: "आपका पर्यावरण सहायक",
        online: "ऑनलाइन",
        placeholder: "रीसाइक्लिंग, ई-कचरा, कंपोस्टिंग या अपनी रिपोर्ट के बारे में पूछें...",
        send: "भेजें",
        clear: "चैट साफ़ करें",
        minimize: "छोटा करें",
        welcome: "नमस्ते! मैं CleanTrack AI हूँ, आपका पर्यावरण और रीसाइक्लिंग सहायक। आप मुझसे प्रकृति, कचरा पृथक्करण, कंपोस्टिंग, ई-कचरा या अपनी रिपोर्ट के बारे में कुछ भी पूछ सकते हैं!",
        suggestedTitle: "🌱 पर्यावरण और रीसाइक्लिंग प्रश्न:",
        suggested: [
            "प्लास्टिक कचरा कैसे कम करें?",
            "मैं किन चीजों को रीसायकल कर सकता हूँ?",
            "कचरे का पृथक्करण कैसे करें?",
            "कंपोस्टिंग क्या है?",
            "ई-कचरा का निपटान कैसे करें?",
        ],
        noReports: "आपने अभी तक कोई कचरा रिपोर्ट दर्ज नहीं की है। रिपोर्ट दर्ज करने के लिए ऊपर 'कचरा रिपोर्ट करें' पर क्लिक करें!",
        myReportsTitle: "📋 आपकी वर्तमान रिपोर्ट की स्थिति:",
        cleanestAreaTitle: "🏆 स्वच्छता लीडरबोर्ड हाइलाइट:",
        privacyWarning: "🔒 गोपनीयता और सुरक्षा कारणों से, मैं केवल आपकी स्वयं की रिपोर्ट विवरण और सार्वजनिक स्वच्छता स्कोर प्रदर्शित कर सकता हूँ।",
        fallbackMsg: "मैं आपका पर्यावरण सहायक हूँ! आप मुझसे रीसाइक्लिंग, कचरा पृथक्करण, कंपोस्टिंग, प्लास्टिक प्रदूषण, ई-कचरा निपटान, या अपनी रिपोर्ट की स्थिति के बारे में पूछ सकते हैं!",
    },
    gu: {
        title: "🌱 CleanTrack AI",
        subtitle: "તમારા પર્યાવરણ સહાયક",
        online: "ઓનલાઇન",
        placeholder: "રિસાયક્લિંગ, ઈ-વેસ્ટ, કંપોસ્ટિંગ અથવા રિપોર્ટ વિશે પૂછો...",
        send: "મોકલો",
        clear: "ચેટ સાફ કરો",
        minimize: "નાનું કરો",
        welcome: "નમસ્તે! હું CleanTrack AI છું. પર્યાવરણ, કચરા વર્ગીકરણ, કંપોસ્ટિંગ, ઈ-વેસ્ટ અથવા તમારી રિપોર્ટ વિશે મને કંઈપણ પૂછો!",
        suggestedTitle: "🌱 પર્યાવરણ અને રિસાયક્લિંગ પ્રશ્નો:",
        suggested: [
            "પ્લાસ્ટિક કચરો કેવી રીતે ઘટાડવો?",
            "હું શું રિસાયકલ કરી શકું?",
            "કચરાનું વર્ગીકરણ કેવી રીતે કરવું?",
            "કંપોસ્ટિંગ શું છે?",
            "ઈ-વેસ્ટનો નિકાલ કેવી રીતે કરવો?",
        ],
        noReports: "તમે હજુ સુધી કોઈ કચરા રિપોર્ટ સબમિટ કરી નથી. રિપોર્ટ કરવા ઉપર ક્લિક કરો!",
        myReportsTitle: "📋 તમારી વર્તમાન રિપોર્ટની સ્થિતિ:",
        cleanestAreaTitle: "🏆 સ્વચ્છતા લીડરબોર્ડ પરિણામ:",
        privacyWarning: "🔒 ગોપનીયતાના કારણોસર, હું ફક્ત તમારી પોતાની રિપોર્ટ વિગતો બતાવી શકું છું.",
        fallbackMsg: "હું તમારો પર્યાવરણ સહાયક છું! મને રિસાયક્લિંગ, કંપોસ્ટિંગ અથવા કચરા નિકાલ વિશે પૂછો!",
    },
    mr: {
        title: "🌱 CleanTrack AI",
        subtitle: "तुमचा पर्यावरण सहाय्यक",
        online: "ऑनलाइन",
        placeholder: "रीसायकलिंग, ई-कचरा, कंपोस्टिंग किंवा तक्रारींबद्दल विचारा...",
        send: "पाठवा",
        clear: "चॅट साफ करा",
        minimize: "कमी करा",
        welcome: "नमस्कार! मी CleanTrack AI आहे. पर्यावरण, कचरा वर्गीकरण, कंपोस्टिंग, ई-कचरा किंवा तक्रारींबद्दल मला काहीही विचारा!",
        suggestedTitle: "🌱 पर्यावरण आणि रीसायकलिंग प्रश्न:",
        suggested: [
            "प्लास्टिक कचरा कसा कमी करावा?",
            "मी काय रीसायकल करू शकतो?",
            "कचऱ्याचे वर्गीकरण कसे करावे?",
            "कंपोस्टिंग म्हणजे काय?",
            "ई-कचऱ्याची विल्हेवाट कशी लावावी?",
        ],
        noReports: "तुम्ही अद्याप कोणतीही कचरा तक्रार नोंदवलेली नाही. तक्रार नोंदवण्यासाठी वर क्लिक करा!",
        myReportsTitle: "📋 तुमच्या तक्रारीची सद्यस्थिती:",
        cleanestAreaTitle: "🏆 स्वच्छता रँकिंग निकाल:",
        privacyWarning: "🔒 गोपनीयतेच्या कारणास्तव, मी फक्त तुमच्या तक्रारी दर्शवू शकतो.",
        fallbackMsg: "मी तुमचा पर्यावरण सहाय्यक आहे! रीसायकलिंग किंवा कचरा व्यवस्थापनाबद्दल विचारा!",
    },
    bn: {
        title: "🌱 CleanTrack AI",
        subtitle: "আপনার পরিবেশ সহকারী",
        online: "অনলাইন",
        placeholder: "রিসাইক্লিং, ই-বর্জ্য, কম্পোস্টিং সম্পর্কে জিজ্ঞাসা করুন...",
        send: "পাঠান",
        clear: "চ্যাট সাফ করুন",
        minimize: "ছোট করুন",
        welcome: "নমস্কার! আমি CleanTrack AI। পরিবেশ, বর্জ্য পৃথকীকরণ, কম্পোস্টিং, ই-বর্জ্য বা আপনার রিপোর্ট সম্পর্কে আমাকে জিজ্ঞাসা করুন!",
        suggestedTitle: "🌱 পরিবেশ ও রিসাইক্লিং প্রশ্নাবলী:",
        suggested: [
            "প্লাস্টিক বর্জ্য কীভাবে কমাবেন?",
            "আমি কী কী রিসাইকেল করতে পারি?",
            "বর্জ্য কীভাবে পৃথক করবেন?",
            "কম্পোস্টিং কী?",
            "ই-বর্জ্য কীভাবে ফেলবেন?",
        ],
        noReports: "আপনি এখনও কোনো বর্জ্য রিপোর্ট জমা দেননি!",
        myReportsTitle: "📋 আপনার রিপোর্টের বর্তমান অবস্থা:",
        cleanestAreaTitle: "🏆 পরিচ্ছন্নতা লিডারবোর্ডস্থান:",
        privacyWarning: "🔒 গোপনীয়তার কারণে কেবল নিজস্ব তথ্য প্রদর্শন করা সম্ভব।",
        fallbackMsg: "আমি আপনার পরিবেশ সহকারী! পরিবেশ ও রিসাইক্লিং সম্পর্কে প্রশ্ন করুন।",
    },
    ta: {
        title: "🌱 CleanTrack AI",
        subtitle: "உங்கள் சுற்றுச்சூழல் உதவி",
        online: "ஆன்லைன்",
        placeholder: "மறுசுழற்சி, இ-கழிவு, உரம் பற்றி கேளுங்கள்...",
        send: "அனுப்பு",
        clear: "அழி",
        minimize: "சுருக்கு",
        welcome: "வணக்கம்! நான் CleanTrack AI. மறுசுழற்சி, உரம் தயாரித்தல், இ-கழிவு அல்லது அறிக்கைகள் பற்றி கேளுங்கள்!",
        suggestedTitle: "🌱 சுற்றுச்சூழல் கேள்விகள்:",
        suggested: [
            "பிளாஸ்டிக் கழிவை எவ்வாறு குறைப்பது?",
            "எதை மறுசுழற்சி செய்யலாம்?",
            "கழிவுகளை எவ்வாறு பிரிப்பது?",
            "மட்கும் உரம் என்றால் என்ன?",
            "மின்னணு கழிவுகளை எப்படி அகற்றுவது?",
        ],
        noReports: "நீங்கள் இன்னும் கழிவு அறிக்கைகளை சமர்ப்பிக்கவில்லை!",
        myReportsTitle: "📋 உங்கள் அறிக்கையின் தற்போதைய நிலை:",
        cleanestAreaTitle: "🏆 தூய்மை தரவரிசை முடிவு:",
        privacyWarning: "🔒 தனியுரிமை காரணமாக உங்கள் சொந்த அறிக்கைகள் மட்டுமே காட்டப்படும்.",
        fallbackMsg: "சுற்றுச்சூழல் மற்றும் கழிவு மேலாண்மை பற்றி கேளுங்கள்!",
    },
    te: {
        title: "🌱 CleanTrack AI",
        subtitle: "మీ పర్యావరణ సహాయకుడు",
        online: "ఆన్‌లైన్",
        placeholder: "రీసైక్లింగ్, ఈ-వేస్ట్, కంపోస్టింగ్ గురించి అడగండి...",
        send: "పంపండి",
        clear: "చాట్ అళించండి",
        minimize: "కుదించు",
        welcome: "నమస్కారం! నేను CleanTrack AI. పర్యావరణం, చెత్త వేరుచేయడం, కంపోస్టింగ్ లేదా మీ నివేదికల గురించి అడగండి!",
        suggestedTitle: "🌱 పర్యావరణం & రీసైక్లింగ్ ప్రశ్నలు:",
        suggested: [
            "ప్లాస్టిక్ చెత్తను ఎలా తగ్గించాలి?",
            "నేను దేనిని రీసైకిల్ చేయవచ్చు?",
            "చెత్తను ఎలా వేరు చేయాలి?",
            "కంపోస్టింగ్ అంటే ఏమిటి?",
            "ఈ-వేస్ట్ ని ఎలా విసిరేయాలి?",
        ],
        noReports: "మీరు ఇంకా నివేదికను సమర్పించలేదు!",
        myReportsTitle: "📋 మీ నివేదికల ప్రస్తుత స్థితి:",
        cleanestAreaTitle: "🏆 పరిశుభ్రత ర్యాంకింగ్ ఫలితాలు:",
        privacyWarning: "🔒 గోప్యతా కారణాల వల్ల మీ స్వంత నివేదికలు మాత్రమే చూపగలము.",
        fallbackMsg: "నేను మీ పర్యావరణ సహాయకుడిని! రీసైక్లింగ్ గురించి అడగండి!",
    },
    kn: {
        title: "🌱 CleanTrack AI",
        subtitle: "ನಿಮ್ಮ ಪರಿಸರ ಸಹಾಯಕ",
        online: "ಆನ್‌ಲೈನ್",
        placeholder: "ಮರುಬಳಕೆ, ಇ-ತ್ಯಾಜ್ಯ, ಕಂಪೋಸ್ಟಿಂಗ್ ಬಗ್ಗೆ ಕೇಳಿ...",
        send: "ಕಳುಹಿಸಿ",
        clear: "ಚಾಟ್ ಅಳಿಸಿ",
        minimize: "ಚಿಕ್ಕದು ಮಾಡಿ",
        welcome: "ನಮಸ್ಕಾರ! ನಾನು CleanTrack AI. ಪರಿಸರ, ಕಸ ವಿಂಗಡಣೆ, ಕಂಪೋಸ್ಟಿಂಗ್, ಇ-ತ್ಯಾಜ್ಯ ಅಥವಾ ನಿಮ್ಮ ವರದಿಗಳ ಬಗ್ಗೆ ಕೇಳಿ!",
        suggestedTitle: "🌱 ಪರಿಸರ ಮತ್ತು ಮರುಬಳಕೆ ಪ್ರಶ್ನೆಗಳು:",
        suggested: [
            "ಪ್ಲಾಸ್ಟಿಕ್ ಕಸವನ್ನು ಹೇಗೆ ಕಡಿಮೆ ಮಾಡುವುದು?",
            "ನಾನು ಏನನ್ನು ಮರುಬಳಕೆ ಮಾಡಬಹುದು?",
            "ಕಸವನ್ನು ಹೇಗೆ ವಿಂಗಡಿಸುವುದು?",
            "ಕಂಪೋಸ್ಟಿಂಗ್ ಎಂದರೇನು?",
            "ಇ-ತ್ಯಾಜ್ಯವನ್ನು ಹೇಗೆ ವಿಲೇವಾರಿ ಮಾಡುವುದು?",
        ],
        noReports: "ನೀವು ಇನ್ನೂ ವರದಿ ಸಲ್ಲಿಸಿಲ್ಲ!",
        myReportsTitle: "📋 ನಿಮ್ಮ ಪ್ರಸ್ತುತ ವರದಿ ಸ್ಥಿತಿ:",
        cleanestAreaTitle: "🏆 ಸ್ವಚ್ಛತೆ ಶ್ರೇಯಾಂಕ ಫಲಿತಾಂಶ:",
        privacyWarning: "🔒 ಗೌಪ್ಯತೆಯಿಂದ ನಿಮ್ಮ ಸ್ವಂತ ವರದಿಗಳನ್ನು ಮಾತ್ರ ತೋರಿಸಬಹುದು.",
        fallbackMsg: "ನಾನು ನಿಮ್ಮ ಪರಿಸರ ಸಹಾಯಕ! ಮರುಬಳಕೆಯ ಬಗ್ಗೆ ಕೇಳಿ!",
    },
    ml: {
        title: "🌱 CleanTrack AI",
        subtitle: "നിങ്ങളുടെ പരിസ്ഥിതി സഹായി",
        online: "ഓൺലൈൻ",
        placeholder: "റീസൈക്ലിംഗ്, ഇ-മാലിന്യം, കമ്പോസ്റ്റിംഗ് ചോദിക്കൂ...",
        send: "അയക്കുക",
        clear: "ചാറ്റ് മായ്ക്കുക",
        minimize: "ചെറുതാക്കുക",
        welcome: "നമസ്കാരം! ഞാൻ CleanTrack AI ആണ്. പരിസ്ഥിതി, മാലിന്യ തരംതിരിക്കൽ, കമ്പോസ്റ്റിംഗ് അല്ലെങ്കിൽ നിങ്ങളുടെ റിപ്പോർട്ടുകളെക്കുറിച്ച് ചോദിക്കൂ!",
        suggestedTitle: "🌱 പരിസ്ഥിതി & റീസൈക്ലിംഗ് ചോദ്യങ്ങൾ:",
        suggested: [
            "പ്ലാസ്റ്റിക് മാലിന്യം എങ്ങനെ കുറയ്ക്കാം?",
            "എന്തൊക്കെ റീസൈക്കിൾ ചെയ്യാം?",
            "മാലിന്യം എങ്ങനെ തരംതിരിക്കാം?",
            "കമ്പോസ്റ്റിംഗ് എന്നാൽ എന്താണ്?",
            "ഇ-മാലിന്യം എങ്ങനെ നീക്കം ചെയ്യാം?",
        ],
        noReports: "നിങ്ങൾ ഇതുവരെ റിപ്പോർട്ട് സമർപ്പിച്ചിട്ടില്ല!",
        myReportsTitle: "📋 നിങ്ങളുടെ റിപ്പോർട്ടിന്റെ നിലവിലെ സ്റ്റാറ്റസ്:",
        cleanestAreaTitle: "🏆 ശുചിത്വ റാങ്കിംഗ്:",
        privacyWarning: "🔒 സ്വകാര്യതാ കാരണങ്ങളാൽ സ്വന്തം വിവരങ്ങൾ മാത്രം കാണിക്കാം.",
        fallbackMsg: "ഞാൻ നിങ്ങളുടെ പരിസ്ഥിതി സഹായിയാണ്! റീസൈക്ലിംഗിനെക്കുറിച്ച് ചോദിക്കൂ!",
    },
    pa: {
        title: "🌱 CleanTrack AI",
        subtitle: "ਤੁਹਾਡਾ ਵਾਤਾਵਰਣ ਸਹਾਇਕ",
        online: "ਔਨਲਾਈਨ",
        placeholder: "ਰੀਸਾਈਕਲਿੰਗ, ਈ-ਕੂੜਾ, ਕੰਪੋਸਟਿੰਗ ਬਾਰੇ ਪੁੱਛੋ...",
        send: "ਭੇਜੋ",
        clear: "ਚੈਟ ਸਾਫ਼ ਕਰੋ",
        minimize: "ਛੋਟਾ ਕਰੋ",
        welcome: "ਸਤਿ ਸ਼੍ਰੀ ਅਕਾਲ! ਮੈਂ CleanTrack AI ਹਾਂ। ਵਾਤਾਵਰਣ, ਕੂੜਾ ਵੰਡ, ਕੰਪੋਸਟਿੰਗ, ਈ-ਕੂੜੇ ਬਾਰੇ ਪੁੱਛੋ!",
        suggestedTitle: "🌱 ਵਾਤਾਵਰਣ ਅਤੇ ਰੀਸਾਈਕਲਿੰਗ ਸਵਾਲ:",
        suggested: [
            "ਪਲਾਸਟਿਕ ਕੂੜਾ ਕਿਵੇਂ ਘਟਾਈਏ?",
            "ਮੈਂ ਕੀ ਰੀਸਾਈਕਲ ਕਰ ਸਕਦਾ ਹਾਂ?",
            "ਕੂੜਾ ਵੱਖ ਕਿਵੇਂ ਕਰੀਏ?",
            "ਕੰਪੋਸਟਿੰਗ ਕੀ ਹੈ?",
            "ਈ-ਕੂੜੇ ਦਾ ਨਿਪਟਾਰਾ ਕਿਵੇਂ ਕਰੀਏ?",
        ],
        noReports: "ਤੁਸੀਂ ਅਜੇ ਤੱਕ ਕੋਈ ਰਿਪੋਰਟ ਨਹੀਂ ਭੇਜੀ ਹੈ!",
        myReportsTitle: "📋 ਤੁਹਾਡੀ ਰਿਪੋਰਟ ਦੀ ਮੌਜੂਦਾ ਸਥਿਤੀ:",
        cleanestAreaTitle: "🏆 ਸਫ਼ਾਈ ਲੀਡਰਬੋਰਡ ਨਤੀਜਾ:",
        privacyWarning: "🔒 ਗੋਪਨੀਯਤਾ ਕਾਰਨਾਂ ਕਰਕੇ ਸਿਰਫ਼ ਆਪਣੀਆਂ ਰਿਪੋਰਟਾਂ ਹੀ ਦਿਖਾਈਆਂ ਜਾਣਗੀਆਂ।",
        fallbackMsg: "ਮੈਂ ਤੁਹਾਡਾ ਵਾਤਾਵਰਣ ਸਹਾਇਕ ਹਾਂ! ਰੀਸਾਈਕਲਿੰਗ ਬਾਰੇ ਪੁੱਛੋ!",
    },
};

/**
 * Natural Language Query Classifier & Dynamic Response Generator
 */
export function generateAssistantResponse({ message, lang = "en", currentUser = null, reports = [], history = [] }) {
    const labels = CHAT_LABELS[lang] || CHAT_LABELS.en;
    const text = (message || "").toLowerCase().trim();

    // Check last user query in conversation history for follow-up context
    const lastAssistantMsg = [...history].reverse().find((m) => m.sender === "assistant")?.text?.toLowerCase() || "";

    // --------------------------------------------------
    // PRIVACY GUARD: Intercept unauthorized data access
    // --------------------------------------------------
    const privacyKeywords = ["other user", "someone else", "password", "admin key", "driver phone", "secret", "private data", "other person"];
    if (privacyKeywords.some((kw) => text.includes(kw))) {
        return {
            intent: "PRIVACY_GUARD",
            reply: labels.privacyWarning,
        };
    }
    // --------------------------------------------------
    // CLEANPOINTS & REWARDS QUERIES (REAL DATA)
    // --------------------------------------------------
    const pointsKeywords = [
        "points", "cleanpoints", "how many points", "my points", "reward", "rank", "verified reports",
        "अंक", "पॉइंट्स", "पॉइंट्स कितने हैं", "પોઇન્ટ્સ", "ਪੁਆਇੰਟ"
    ];

    if (pointsKeywords.some((kw) => text.includes(kw)) || text.includes("earn points") || text.includes("why didn't i get points")) {
        const citizenPoints = getCitizenPoints(currentUser?.id, reports);
        const verifiedCount = getVerifiedReportCount(currentUser?.id, reports);

        if (text.includes("how can i earn") || text.includes("earn") || text.includes("why didn't i get")) {
            return {
                intent: "POINTS_EXPLANATION",
                reply: `🏆 **CleanPoints Reward Rule**:\nPoints are awarded **ONLY** when your submitted waste report is **officially verified by municipal staff**.\n\n• Submitting a report: 0 pts\n• Driver pickup: 0 pts\n• **Municipal Verification: +10 CleanPoints** 🌟\n\nYou currently have **${citizenPoints} CleanPoints** from **${verifiedCount} verified reports**.`,
            };
        }

        return {
            intent: "MY_POINTS",
            reply: `🏆 **Your CleanPoints Balance**:\nYou currently have **${citizenPoints} CleanPoints** earned from **${verifiedCount} municipally verified waste reports**.\n\n*Rule: Each verified waste report awards +10 CleanPoints!*`,
        };
    }

    // --------------------------------------------------
    // DOMAIN 1: RECYCLING & MATERIAL GUIDANCE
    // --------------------------------------------------
    const recyclingKeywords = [
        "recycling", "recycle", "recyclable", "materials", "paper", "cardboard", "glass", "can i recycle",
        "रीसायकल", "पुनर्चक्रण", "रिमार्केटिंग", "રિસાયકલ", "રીસાયક્લિંગ", "ਰਿਸਾਈਕਲਿੰਗ"
    ];

    if (recyclingKeywords.some((kw) => text.includes(kw)) || text.includes("what is recycling") || text.includes("recycled")) {
        if (text.includes("mistake") || text.includes("error") || text.includes("wrong")) {
            return {
                intent: "RECYCLING_ERRORS",
                reply: "⚠️ Common Recycling Mistakes:\n• **Wishcycling**: Putting non-recyclable items into recycle bins hoping they get recycled.\n• **Food Contamination**: Unwashed food containers ruin paper and cardboard batches.\n• **Bagging Recyclables**: Never tie recyclables in plastic bags; leave them loose in bins.\n• **Recycling Dirty Glass/Metals**: Always rinse cans and jars before binning!",
            };
        }

        return {
            intent: "RECYCLING",
            reply: "♻️ **Understanding Recycling**:\nRecycling transforms used materials into new products, saving raw resources, energy, and landfill space.\n\n**Commonly Recyclable Items**:\n• Clean paper & cardboard boxes\n• Metal aluminum cans & tin tins\n• Glass bottles & food jars\n• PET plastic bottles (Rinse first!)\n\n*Tip: Rules vary by facility. Always rinse items to prevent batch contamination!*",
        };
    }

    // --------------------------------------------------
    // DOMAIN 2: WASTE SEGREGATION (WET / DRY / HAZARDOUS / E-WASTE)
    // --------------------------------------------------
    const segregationKeywords = [
        "segregate", "segregation", "separate", "wet waste", "dry waste", "hazardous", "waste category",
        "कचरा पृथक्करण", "गीला कचरा", "सूखा कचरा", "કચરા વર્ગીકરણ", "કચરો અલગ"
    ];

    if (segregationKeywords.some((kw) => text.includes(kw)) || text.includes("separate wet and dry")) {
        return {
            intent: "WASTE_SEGREGATION",
            reply: "🗑️ **Waste Segregation Guide**:\nProper waste segregation enables effective recycling and composting.\n\n🌱 **Green Bin (Wet Organic Waste)**:\nFood scraps, vegetable peels, fruit waste, tea leaves, flowers.\n\n🟦 **Blue Bin (Dry Recyclables)**:\nPaper, cardboard, clean plastic bottles, metal cans, glass jars.\n\n🔴 **Red/Black Bin (Hazardous & E-Waste)**:\nBatteries, electronics, paint cans, chemicals, expired medicines.\n\n*Follow your local municipal collection guidelines for specific bin colors!*",
        };
    }

    // --------------------------------------------------
    // DOMAIN 3: COMPOSTING & ORGANIC WASTE
    // --------------------------------------------------
    const compostKeywords = [
        "compost", "composting", "food scraps", "vegetable peels", "smell bad", "compost bin", "organic waste",
        "कंपोस्टिंग", "खाद", "कम्पੋਸਟ", "કંપોસ્ટિંગ"
    ];

    if (compostKeywords.some((kw) => text.includes(kw)) || lastAssistantMsg.includes("compost")) {
        if (text.includes("smell") || text.includes("odor") || text.includes("bad")) {
            return {
                intent: "COMPOST_TROUBLESHOOT",
                reply: "🌿 **Compost Odor Troubleshooting**:\nIf your compost smells bad, it usually means it has too much moisture or nitrogen (greens).\n\n**Fixes**:\n1. Add dry brown materials (dry leaves, shredded cardboard, sawdust).\n2. Aerate and mix the compost heap to introduce oxygen.\n3. Avoid adding meat, dairy, oil, or cooked oily food!",
            };
        }

        if (text.includes("put in") || text.includes("what can I put") || text.includes("allowed")) {
            return {
                intent: "COMPOST_ITEMS",
                reply: "🌱 **What Goes Into Home Compost**:\n✅ Fruit & vegetable peels\n✅ Coffee grounds & tea bags\n✅ Eggshells & crushed leaves\n✅ Shredded plain paper/cardboard\n\n❌ **DO NOT Compost**: Meat, fish bones, dairy products, pet waste, plastics, or diseased plants.",
            };
        }

        return {
            intent: "COMPOSTING",
            reply: "🌿 **What is Composting?**\nComposting turns organic kitchen and garden waste into nutrient-rich soil fertilizer through natural decomposition.\n\n**Quick Setup**:\n1. Layer green waste (fruit peels) with brown materials (dry leaves/paper).\n2. Keep moist like a damp sponge.\n3. Mix every week for airflow.\nIn 6-8 weeks, you get dark, rich soil fertilizer!",
        };
    }

    // --------------------------------------------------
    // DOMAIN 4: PLASTIC POLLUTION & REDUCTION
    // --------------------------------------------------
    const plasticKeywords = [
        "plastic", "single-use", "plastic bottle", "ocean", "microplastics", "plastic bag", "reduce plastic",
        "प्लास्टिक", "प्लास्टिक प्रदूषण", "પ્લાસ્ટિક"
    ];

    if (plasticKeywords.some((kw) => text.includes(kw))) {
        return {
            intent: "PLASTIC",
            reply: "🌊 **Plastic Waste & Reduction Habits**:\nSingle-use plastics take hundreds of years to decompose, breaking down into toxic microplastics that harm oceans and wildlife.\n\n**Practical Action Steps**:\n• Carry a reusable water bottle & cloth bag.\n• Avoid single-use plastic cutlery and straws.\n• Choose products with minimal packaging.\n• Segregate and rinse plastic bottles before recycling.\n\n*Note: Not all plastics are recyclable. Look for recycling symbols #1 (PET) and #2 (HDPE) for common recyclables.*",
        };
    }

    // --------------------------------------------------
    // DOMAIN 5: E-WASTE & BATTERIES
    // --------------------------------------------------
    const eWasteKeywords = [
        "e-waste", "ewaste", "old phone", "battery", "batteries", "laptop", "charger", "electronics", "television",
        "ई-कचरा", "बैटरी", "ਮੋਬਾਈਲ", "ਈ-ਵੇਸਟ"
    ];

    if (eWasteKeywords.some((kw) => text.includes(kw))) {
        return {
            intent: "E_WASTE",
            reply: "🔋 **Responsible E-Waste & Battery Disposal**:\nElectronics and batteries contain heavy metals (lead, lithium, mercury) that leach hazardous toxins into soil if landfilled.\n\n⚠️ **SAFETY RULE**: **NEVER throw batteries or electronics into household trash!**\n\n**Correct Disposal**:\n1. Store old phones, chargers, and batteries in a dry box.\n2. Take them to authorized e-waste collection centers or municipal e-waste drives.\n3. Many retail electronics stores offer trade-in e-waste recycling bins!",
        };
    }

    // --------------------------------------------------
    // DOMAIN 6: POLLUTION, CLIMATE & SUSTAINABILITY
    // --------------------------------------------------
    const climateKeywords = [
        "climate", "pollution", "air pollution", "water pollution", "carbon", "renewable", "biodiversity", "nature", "forest", "water",
        "प्रदूषण", "जलवायु", "पर्यावरण", "પાણી", "ਵਾਤਾਵਰਣ"
    ];

    if (climateKeywords.some((kw) => text.includes(kw))) {
        if (text.includes("water") || text.includes("save water")) {
            return {
                intent: "WATER_CONSERVATION",
                reply: "💧 **Water Conservation Tips**:\n• Turn off taps while brushing teeth.\n• Fix leaky faucets promptly (saves up to 20L/day).\n• Reuse RO water wastewater for mopping or plants.\n• Install rainwater harvesting in your community.",
            };
        }

        return {
            intent: "CLIMATE_SUSTAINABILITY",
            reply: "🌍 **Climate & Sustainable Living**:\nSmall daily actions collectively lower our global carbon footprint:\n• **Reduce & Reuse**: Buy less, reuse items, repair before replacing.\n• **Energy Efficiency**: Switch to LED bulbs & unplug idle electronics.\n• **Sustainable Mobility**: Walk, cycle, or use public transit.\n• **Waste Management**: Segregate waste to prevent landfill methane emissions.",
        };
    }

    // --------------------------------------------------
    // DOMAIN 7: CLEAN CITIES & COMMUNITY ACTION
    // --------------------------------------------------
    const cleanCityKeywords = ["clean city", "keep city clean", "community clean", "residents", "शहर स्वच्छ", "શહેર સ્વચ્છ"];
    if (cleanCityKeywords.some((kw) => text.includes(kw))) {
        return {
            intent: "CLEAN_CITY",
            reply: "🏙️ **Building a Cleaner City Together**:\n1. **Report Litter Hotspots**: Use CleanTrack AI to report uncollected waste spots.\n2. **Segregate Household Waste**: Keep wet organic waste separate from recyclables.\n3. **Avoid Littering**: Use public bins and encourage neighbors.\n4. **Participate in Civic Rankings**: Track your area's score on the Cleanliness Leaderboard!",
        };
    }

    // --------------------------------------------------
    // TYPE 2 QUERY 1: PERSONAL REPORT STATUS (REAL USER DATA)
    // --------------------------------------------------
    const statusKeywords = [
        "my report", "status", "my status", "where is my collection", "collection status", "show my reports",
        "रिपोर्ट की स्थिति", "मेरी रिपोर्ट", "રિપોર્ટની સ્થિતિ", "મારી રિપોર્ટ", "ਮੇਰੀ ਰਿਪੋਰਟ"
    ];

    if (statusKeywords.some((kw) => text.includes(kw))) {
        const userReports = reports.filter((r) => {
            if (!r) return false;
            if (currentUser && currentUser.id) {
                return r.userId === currentUser.id || r.reporterId === currentUser.id;
            }
            return true;
        });

        if (userReports.length === 0) {
            return {
                intent: "MY_REPORTS",
                reply: labels.noReports,
            };
        }

        const reportSummaries = userReports.slice(0, 3).map((r, index) => {
            const dateStr = r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "Recent";
            const statusText = r.status === "collected"
                ? (r.verificationStatus === "verified" ? "✅ Collected & Verified" : "🚚 Collected")
                : "⏳ Pending Collection";
            const areaName = r.areaName || r.category || "Waste Spot";
            return `${index + 1}. #${r.id || "REP-" + (index + 101)} (${areaName}) - ${statusText} [${r.severity || "Medium"} Severity, ${dateStr}]`;
        }).join("\n");

        return {
            intent: "MY_REPORTS",
            reply: `${labels.myReportsTitle}\n\n${reportSummaries}`,
        };
    }

    // --------------------------------------------------
    // TYPE 2 QUERY 2: CLEANEST AREA & LEADERBOARD (REAL PUBLIC DATA)
    // --------------------------------------------------
    const cleanlinessKeywords = [
        "cleanest area", "cleanest", "leaderboard", "cleanest zone", "area score",
        "सबसे साफ", "लीडरबोर्ड", "સ્વચ્છ વિસ્તાર", "ਸਭ ਤੋਂ ਸਾਫ਼"
    ];

    if (cleanlinessKeywords.some((kw) => text.includes(kw))) {
        try {
            const { leaderboard } = generateAreaLeaderboard(reports, "month");
            if (leaderboard && leaderboard.length > 0) {
                const topZone = leaderboard[0];
                const top2Zone = leaderboard[1];

                let replyText = `${labels.cleanestAreaTitle}\n\n🥇 **${topZone.name}** (${topZone.subtitle}): **${topZone.stats.score}% Clean**\n`;
                if (top2Zone) {
                    replyText += `🥈 **${top2Zone.name}**: **${top2Zone.stats.score}% Clean**\n`;
                }
                replyText += `\nCleanliness scores are calculated dynamically from verified municipal waste collections!`;

                return {
                    intent: "CLEANEST_AREA",
                    reply: replyText,
                };
            }
        } catch (e) {
            console.warn("Chat assistant leaderboard query fallback:", e);
        }
    }

    // --------------------------------------------------
    // CLEANTRACK SYSTEM HELP (HOW TO REPORT / AI / GPS / CAMERA)
    // --------------------------------------------------
    const reportGuideKeywords = ["how do i report", "how to report", "report waste", "camera", "gps permission", "रिपोर्ट कैसे करें"];
    if (reportGuideKeywords.some((kw) => text.includes(kw))) {
        return {
            intent: "REPORT_WASTE_HELP",
            reply: "📸 **How to Report Waste on CleanTrack AI**:\n1. Click '**Report Waste**' at the top of the Citizen Dashboard.\n2. Enable Camera & GPS Location permissions.\n3. Capture a clear photo of the waste.\n4. CleanTrack's YOLO AI automatically classifies waste type, object count, and severity.\n5. Click **Submit Waste Report**!",
        };
    }

    const aiInfoKeywords = ["how cleanTrack works", "yolo", "ai severity", "detection", "low severity", "high severity"];
    if (aiInfoKeywords.some((kw) => text.includes(kw))) {
        return {
            intent: "AI_INFO",
            reply: "🤖 **CleanTrack AI Intelligence**:\nCleanTrack uses a custom-trained YOLO computer vision model to analyze waste photos instantly:\n• **Category**: Identifies plastics, organic waste, cardboard, cans, e-waste.\n• **Severity**: Low (1-2 items), Medium (3-5 items), High (overflowing dumping).\nHigh severity spots receive route priority for municipal drivers!",
        };
    }

    // --------------------------------------------------
    // DEFAULT FALLBACK RESPONSE
    // --------------------------------------------------
    return {
        intent: "GENERAL_HELP",
        reply: labels.fallbackMsg,
    };
}
