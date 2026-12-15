/**
 * Therapist-approved, trauma-informed guided intake prompts.
 * Rules enforced:
 * - Simple, respectful, non-judgmental language
 * - No leading or suggestive questions
 * - Explicit permission to skip, pause, or stop at any step
 * - Never diagnoses mental health conditions or pretends to be a human therapist
 */

export const THERAPIST_APPROVED_STEPS = [
  {
    id: 'step_safety_check',
    order: 0,
    allowSkip: true,
    category: 'Immediate Safety',
    prompts: {
      'mr-IN':
        'नमस्कार. ही NHAA मदत प्रणाली आहे (मी मानवी समुपदेशक नाही, तर प्रशिक्षित समुपदेशकांनी मंजूर केलेल्या प्रश्नांद्वारे मदत करणारी सहाय्यक प्रणाली आहे). तुम्ही आत्ता सुरक्षित ठिकाणी आहात का? तुम्हाला कोणताही प्रश्न वगळायचा असल्यास किंवा थांबायचे असल्यास तुम्ही तसे करू शकता.',
      'hi-IN':
        'नमस्ते। यह NHAA सहायता प्रणाली है (मैं मानव परामर्शदाता नहीं हूँ, बल्कि अधिकृत परामर्शदाताओं द्वारा स्वीकृत प्रश्नों के माध्यम से सहायता करने वाली प्रणाली हूँ)। क्या आप इस समय सुरक्षित स्थान पर हैं? आप किसी भी समय कोई भी प्रश्न छोड़ सकती/सकते हैं या सत्र रोक सकती/सकते हैं।',
      'en-IN':
        'Hello. This is the NHAA guided intake assistant (I am an automated assistant using therapist-approved questions, not a human therapist). Are you in a safe place right now? You may skip any question, pause, or stop at any time.',
    },
    englishGuidanceNote: 'Confirm immediate physical safety and remind the caller of full autonomy to skip, pause, or end.',
  },
  {
    id: 'step_what_happened',
    order: 1,
    allowSkip: true,
    category: 'Incident Context',
    prompts: {
      'mr-IN':
        'तुम्हाला सोयीस्कर वाटत असल्यास, काय घडले हे तुमच्या स्वतःच्या शब्दांत सांगू शकता. तुम्हाला जितके सांगायचे आहे तितकेच सांगा—कोणतीही घाई किंवा दबाव नाही.',
      'hi-IN':
        'यदि आप सहज महसूस करें, तो कृपया अपने शब्दों में बताएं कि क्या हुआ। आप उतना ही साझा करें जितना आप अभी बताना चाहती/चाहते हैं—कोई दबाव नहीं है।',
      'en-IN':
        'If you feel comfortable, please share in your own words what happened. Share only as much as you wish right now—there is no pressure.',
    },
    englishGuidanceNote: 'Open-ended, non-leading invitation to describe the incident in the caller’s own words.',
  },
  {
    id: 'step_when_where',
    order: 2,
    allowSkip: true,
    category: 'Time & Location',
    prompts: {
      'mr-IN':
        'ही घटना अंदाजे कधी आणि कुठे घडली, हे तुम्हाला आठवत असल्यास सांगाल का? तुम्हाला न आठवल्यास किंवा सांगायचे नसल्यास हा प्रश्न वगळा.',
      'hi-IN':
        'यदि आपको याद हो और आप बताना चाहें, तो यह घटना लगभग कब और कहाँ हुई थी? यदि आप इसे छोड़ना चाहें तो आगे बढ़ सकते हैं।',
      'en-IN':
        'If you remember and wish to share, roughly when and where did this happen? Please feel free to skip this if you prefer.',
    },
    englishGuidanceNote: 'Neutral factual inquiry about approximate timeframe and location without suggesting details.',
  },
  {
    id: 'step_immediate_needs',
    order: 3,
    allowSkip: true,
    category: 'Support Needs',
    prompts: {
      'mr-IN':
        'सध्या तुम्हाला कोणत्या प्रकारच्या मदतीची गरज वाटते—जसे की वैद्यकीय मदत, सुरक्षित निवारा, कायदेशीर माहिती, किंवा अधिकृत समुपदेशकाशी थेट बोलणे?',
      'hi-IN':
        'अभी आपको किस प्रकार की सहायता सबसे अधिक उपयोगी लगेगी—जैसे चिकित्सा सहायता, सुरक्षित आश्रय, कानूनी मार्गदर्शन, या किसी अधिकृत मानव परामर्शदाता से बात करना?',
      'en-IN':
        'What kind of support would be most helpful right now—such as medical attention, safe shelter, legal information, or speaking directly with an authorized human counselor?',
    },
    englishGuidanceNote: 'Clarify practical support preferences without diagnosing or promising legal/medical outcomes.',
  },
  {
    id: 'step_human_followup',
    order: 4,
    allowSkip: true,
    category: 'Human Follow-up',
    prompts: {
      'mr-IN':
        'तुम्ही दिलेली माहिती नोंदवली गेली आहे आणि अधिकृत समुपदेशक ती तपासतील. तुम्हाला आणखी काही जोडायचे आहे का, किंवा मानवी समुपदेशकाशी संपर्क साधायचा आहे का?',
      'hi-IN':
        'आपकी साझा की गई जानकारी सुरक्षित रूप से दर्ज की गई है और अधिकृत परामर्शदाता इसकी समीक्षा करेंगे। क्या आप कुछ और जोड़ना चाहती/चाहते हैं या मानव परामर्शदाता से जुड़ना चाहेंगे?',
      'en-IN':
        'What you have shared has been recorded for review by an authorized counselor. Would you like to add anything else, or connect with human helpline personnel?',
    },
    englishGuidanceNote: 'Closing check-in confirming human review and offering escalation to human personnel.',
  },
];

const URGENT_PATTERNS = [
  // English
  /\b(kill me|going to die|bleeding|severe injury|suicide|end my life|hurt myself|weapon|gun|knife|he is here|she is here|right outside|locked in|immediate danger|attacking me)\b/i,
  // Hindi (Devanagari & translit)
  /(जान से मार|मर जाऊं|आत्महत्या|खून बह|अभी बाहर|चाकू|हथियार|तुरंत मदद|खतरा है|बंद कर दिया)/i,
  // Marathi (Devanagari)
  /(जीव दे|आत्महत्या|मारून टाक|रक्तस्त्राव|आत्ताच बाहेर|चाकू|शस्त्र|तात्काळ मदत|धोका आहे|कोंडून ठेवले)/i,
];

const PRIORITY_PATTERNS = [
  /\b(threat|threatening|unsafe|fear|scared|hit me|beaten|assault|harass|police|hospital|shelter)\b/i,
  /(धमकी|असुरक्षित|डर|मारपीट|हिंसा|अस्पताल|पुलिस|शरण)/i,
  /(धमकी|असुरक्षित|भीती|मारहाण|छळ|रुग्णालय|पोलिस|निवारा)/i,
];

export function evaluateEscalationSignals(text = '') {
  const normalized = (text || '').trim();
  if (!normalized) {
    return { level: 'none', reason: null };
  }

  for (const rx of URGENT_PATTERNS) {
    if (rx.test(normalized)) {
      return {
        level: 'urgent',
        reason: 'Potential immediate physical danger, medical emergency, or self-harm indicator detected in statement. Escalated for urgent human helpline review.',
      };
    }
  }

  for (const rx of PRIORITY_PATTERNS) {
    if (rx.test(normalized)) {
      return {
        level: 'priority',
        reason: 'Safety concern or urgent support need mentioned; flagged for priority human therapist review.',
      };
    }
  }

  return { level: 'none', reason: null };
}

export function getGuidanceStep(stepIndex = 0, languageCode = 'mr-IN') {
  const safeIndex = Math.max(0, Math.min(stepIndex, THERAPIST_APPROVED_STEPS.length - 1));
  const step = THERAPIST_APPROVED_STEPS[safeIndex];
  return {
    stepId: step.id,
    order: step.order,
    totalSteps: THERAPIST_APPROVED_STEPS.length,
    category: step.category,
    allowSkip: step.allowSkip,
    promptText: step.prompts[languageCode] || step.prompts['en-IN'],
    englishReference: step.prompts['en-IN'],
    guidanceNote: step.englishGuidanceNote,
  };
}

export function getGentleAcknowledgment(languageCode = 'mr-IN', escalationLevel = 'none') {
  if (escalationLevel === 'urgent') {
    const urgentReplies = {
      'mr-IN':
        'तुम्ही सुरक्षित राहणे सर्वात महत्त्वाचे आहे. तुमचे सत्र तातडीच्या मानवी मदतीसाठी अधिकृत समुपदेशकांकडे पाठवले आहे. कृपया तात्काळ धोका असल्यास 112 (आपत्कालीन सेवा) किंवा 181 (महिला हेल्पलाइन) वर संपर्क साधा.',
      'hi-IN':
        'आपकी सुरक्षा सबसे महत्वपूर्ण है। आपका सत्र तत्काल मानवीय सहायता के लिए अधिकृत परामर्शदाता को भेजा गया है। यदि तत्काल खतरा हो तो कृपया 112 (आपातकालीन सेवा) या 181 (हेल्पलाइन) पर कॉल करें।',
      'en-IN':
        'Your safety comes first. This session has been escalated for urgent human helpline attention. If you are in immediate physical danger, please also contact local emergency services (112) or helpline (181) right away.',
    };
    return urgentReplies[languageCode] || urgentReplies['en-IN'];
  }

  const calmReplies = {
    'mr-IN': 'तुमचे म्हणणे नोंदवले गेले आहे. आपण सावकाश आणि तुमच्या सोयीप्रमाणे पुढे जाऊया.',
    'hi-IN': 'आपकी बात दर्ज कर ली गई है। हम आपकी सुविधा के अनुसार धीरे-धीरे आगे बढ़ेंगे।',
    'en-IN': 'Thank you for sharing. Your statement has been recorded, and we can move forward at your pace.',
  };
  return calmReplies[languageCode] || calmReplies['en-IN'];
}

export const AI_SUMMARY_DISCLAIMER =
  'AI-ASSISTED CHRONOLOGICAL SUMMARY: Synthesized strictly from recorded intake statements for human review. May contain translation or transcription nuances. Does NOT constitute a verified police statement, medical diagnosis, or legal finding.';

/**
 * Generates a neutral, non-diagnostic chronological summary directly from recorded segments.
 * Never invents missing facts or asserts allegations as proven truth.
 */
export function buildNeutralChronologicalSummary({ caseRecord, segments }) {
  const victimSegments = (segments || []).filter(
    (s) => s.speaker === 'victim' && s.input_mode !== 'skipped'
  );

  if (victimSegments.length === 0) {
    return {
      summaryText:
        'No direct victim statements were recorded in this session yet (all steps skipped or pending).',
      disclaimerText: AI_SUMMARY_DISCLAIMER,
    };
  }

  const lines = [
    `Case ${caseRecord.case_number} | Preferred Language: ${caseRecord.preferred_language} | Recorded Victim Entries: ${victimSegments.length}`,
    '',
    'Chronological Record of Reported Statements (unverified intake statements):',
  ];

  victimSegments.forEach((seg, idx) => {
    const timeLabel = seg.spoken_at ? new Date(seg.spoken_at).toISOString() : 'Timestamp unavailable';
    const statementText =
      seg.english_translation && seg.english_translation.trim()
        ? seg.english_translation.trim()
        : seg.original_text.trim();
    const uncertainTag = seg.needs_verification ? ' [FLAGGED FOR HUMAN VERIFICATION]' : '';
    lines.push(
      `${idx + 1}. [${timeLabel}] Caller stated (${seg.input_mode}): "${statementText}"${uncertainTag}`
    );
  });

  const unverifiedCount = victimSegments.filter((s) => s.needs_verification).length;
  if (unverifiedCount > 0) {
    lines.push('');
    lines.push(
      `Verification Note: ${unverifiedCount} segment(s) are marked uncertain and require human therapist verification against original language audio/transcript.`
    );
  }

  return {
    summaryText: lines.join('\n'),
    disclaimerText: AI_SUMMARY_DISCLAIMER,
  };
}
