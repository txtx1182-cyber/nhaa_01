import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Pause,
  Play,
  Square,
  Send,
  Volume2,
  SkipForward,
  AlertTriangle,
  ShieldCheck,
  PhoneCall,
  CheckCircle2,
  Languages,
  Loader2,
  HandHelping,
} from 'lucide-react';
import { api, getStoredVictimToken, setStoredVictimToken } from '../services/api.js';
import { LANGUAGES } from '../utils/constants.js';
import { MicrophoneController } from '../utils/audioRecorder.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function VictimSupportPage() {
  const [guidance, setGuidance] = useState(null);
  const [selectedLang, setSelectedLang] = useState('mr-IN');
  const [consentRecord, setConsentRecord] = useState(false);
  const [consentShare, setConsentShare] = useState(false);

  const [session, setSession] = useState(null);
  const [victimToken, setVictimToken] = useState(() => getStoredVictimToken());
  const [currentStep, setCurrentStep] = useState(null);
  const [segments, setSegments] = useState([]);

  const [recordingState, setRecordingState] = useState('idle'); // idle | recording | paused | processing
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [translateToEnglish, setTranslateToEnglish] = useState(true);
  const [loading, setLoading] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoBanner, setInfoBanner] = useState('');
  const [escalationAlert, setEscalationAlert] = useState(null);

  const micRef = useRef(null);
  const timerRef = useRef(null);
  const audioPlayerRef = useRef(null);

  useEffect(() => {
    api
      .getGuidance()
      .then((res) => setGuidance(res))
      .catch((err) => setError(err.message));

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      micRef.current?.cleanup();
    };
  }, []);

  useEffect(() => {
    if (recordingState === 'recording') {
      timerRef.current = setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, [recordingState]);

  const handleStartSession = async (e) => {
    e.preventDefault();
    if (!consentRecord) {
      setError('Please provide explicit consent before starting recording or intake.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.startSupportSession({
        languageCode: selectedLang,
        consentRecord: true,
        consentShare,
      });
      setStoredVictimToken(res.sessionToken);
      setVictimToken(res.sessionToken);
      setSession(res.session);
      setCurrentStep(res.currentStep);
      const detail = await api.getSupportSession(res.session.id, res.sessionToken);
      setSegments(detail.segments || []);
    } catch (err) {
      setError(err.message || 'Unable to start support session.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartMic = async () => {
    setError('');
    setInfoBanner('');
    try {
      const controller = new MicrophoneController();
      await controller.start();
      micRef.current = controller;
      setRecordingSeconds(0);
      setRecordingState('recording');
    } catch (err) {
      setError(err.message || 'Could not access microphone. You may type your message instead.');
    }
  };

  const handlePauseMic = () => {
    micRef.current?.pause();
    setRecordingState('paused');
  };

  const handleResumeMic = () => {
    micRef.current?.resume();
    setRecordingState('recording');
  };

  const handleStopAndSendMic = async () => {
    if (!micRef.current || !session) return;
    setError('');
    setRecordingState('processing');
    try {
      const result = await micRef.current.stop();
      micRef.current = null;
      if (!result) {
        setRecordingState('idle');
        setError('No audio was captured. Please try speaking again or use text input.');
        return;
      }

      const formData = new FormData();
      formData.append('audio', result.blob, result.filename);
      formData.append('languageCode', session.languageCode || selectedLang);
      formData.append('translateToEnglish', String(translateToEnglish));

      const res = await api.sendAudioTurn(session.id, formData, victimToken);
      setSegments((prev) => [...prev, res.victimSegment, res.systemSegment]);
      setCurrentStep(res.currentStep);
      setSession((prev) => ({ ...prev, status: res.sessionStatus }));

      if (res.escalation?.level && res.escalation.level !== 'none') {
        setEscalationAlert(res.escalation);
      }
      if (res.sarvam?.isDemoFallback) {
        setInfoBanner(
          'Demo Fallback Active: Live Sarvam AI key is not set in backend/.env, so a synthetic demonstration transcription was generated.'
        );
      }
    } catch (err) {
      setError(err.message || 'Speech processing failed. You may retry or type your message below.');
    } finally {
      setRecordingState('idle');
      setRecordingSeconds(0);
    }
  };

  const handleSendText = async (e) => {
    e.preventDefault();
    if (!textInput.trim() || !session) return;
    setError('');
    setLoading(true);
    try {
      const res = await api.sendTextTurn(
        session.id,
        {
          text: textInput.trim(),
          languageCode: session.languageCode || selectedLang,
          translateToEnglish,
        },
        victimToken
      );
      setTextInput('');
      setSegments((prev) => [...prev, res.victimSegment, res.systemSegment]);
      setCurrentStep(res.currentStep);
      setSession((prev) => ({ ...prev, status: res.sessionStatus }));
      if (res.escalation?.level && res.escalation.level !== 'none') {
        setEscalationAlert(res.escalation);
      }
    } catch (err) {
      setError(err.message || 'Failed to record text message.');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipStep = async () => {
    if (!session) return;
    setError('');
    setLoading(true);
    try {
      const res = await api.skipStep(session.id, victimToken);
      setSegments((prev) => [...prev, res.systemSegment]);
      setCurrentStep(res.currentStep);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSessionStatus = async (status, reason = undefined) => {
    if (!session) return;
    setError('');
    setLoading(true);
    try {
      const res = await api.updateSessionStatus(session.id, { status, reason }, victimToken);
      setSession((prev) => ({ ...prev, status: res.status }));
      if (status === 'escalated') {
        setEscalationAlert({
          level: 'urgent',
          reason: 'You requested direct support from authorized human helpline personnel.',
        });
      }
      if (status === 'completed') {
        setInfoBanner(
          'Your session has been safely completed and saved for review by an authorized NHAA therapist.'
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleShareConsent = async (checked) => {
    if (!session) return;
    try {
      await api.updateShareConsent(session.id, checked, victimToken);
      setSession((prev) => ({ ...prev, consentShare: checked }));
    } catch (err) {
      setError(err.message);
    }
  };

  const handlePlayPromptTts = async () => {
    if (!currentStep?.promptText) return;
    setTtsLoading(true);
    setError('');
    try {
      const tts = await api.synthesizeTts(
        {
          text: currentStep.promptText,
          languageCode: session?.languageCode || selectedLang,
        },
        victimToken
      );

      if (tts.isDemoFallback || !tts.audioBase64) {
        setInfoBanner(
          tts.message || 'Bulbul v4 audio playback requires SARVAM_API_KEY configured on the backend.'
        );
        return;
      }

      const audioSrc = `data:${tts.mimeType || 'audio/wav'};base64,${tts.audioBase64}`;
      if (audioPlayerRef.current) {
        audioPlayerRef.current.src = audioSrc;
        await audioPlayerRef.current.play();
      }
    } catch (err) {
      setError(err.message || 'Could not play voice guidance.');
    } finally {
      setTtsLoading(false);
    }
  };

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  // Pre-session Language & Informed Consent Screen
  if (!session) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#164B8C]">Victim Support Portal</h1>
          <p className="text-sm text-slate-600">
            Speak or type in your preferred language. You remain in full control and may skip, pause, or end at any time.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleStartSession} className="nhaa-card p-6 sm:p-8 space-y-6">
          {/* Language Selection */}
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-[#1E293B]">
              <Languages className="w-4 h-4 text-[#164B8C]" />
              <span>1. Choose Your Preferred Language</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {LANGUAGES.map((lang) => {
                const selected = selectedLang === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setSelectedLang(lang.code)}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'bg-[#EFF6FF] border-[#164B8C] ring-2 ring-[#164B8C]/20'
                        : 'bg-white border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="text-base font-bold text-[#164B8C]">{lang.nativeName}</div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {lang.name} ({lang.code})
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Informed Consent & AI Transparency */}
          <div className="nhaa-surface-card p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#164B8C]">
              <ShieldCheck className="w-4 h-4" />
              <span>2. Informed Consent & Confidentiality Notice</span>
            </div>
            <ul className="text-xs sm:text-sm text-slate-700 space-y-1.5 list-disc pl-5">
              <li>
                This intake uses an automated assistant following therapist-approved questions.{' '}
                <strong>It is not a human therapist</strong> and does not diagnose medical or mental health conditions.
              </li>
              <li>
                Your voice/text is transcribed and translated on our secure server using{' '}
                <strong>Sarvam AI</strong>. Your original language statement is preserved unmodified.
              </li>
              <li>
                Authorized NHAA therapists review every record. Nothing is ever forwarded automatically to police or external agencies.
              </li>
              <li>
                You can skip any question, pause recording, switch between voice and typing, or stop at any time.
              </li>
            </ul>

            <div className="space-y-3 pt-2 border-t border-blue-200">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentRecord}
                  onChange={(e) => setConsentRecord(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-[#164B8C]"
                />
                <span className="text-sm text-[#1E293B]">
                  <strong>Required:</strong> I understand this process and consent to recording and
                  processing my statements for helpline support and confidential incident documentation.
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentShare}
                  onChange={(e) => setConsentShare(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-[#164B8C]"
                />
                <span className="text-sm text-slate-700">
                  <strong>Optional:</strong> I allow an authorized NHAA therapist to prepare my
                  approved report for sharing with a support organization (only after manual confirmation).
                </span>
              </label>
            </div>
          </div>

          {guidance?.safetyNotice && (
            <p className="text-xs text-slate-500">{guidance.safetyNotice}</p>
          )}

          <button
            type="submit"
            disabled={!consentRecord || loading}
            className="w-full nhaa-btn-primary py-3 text-base"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>Begin Confidential Support Session</span>
          </button>
        </form>
      </div>
    );
  }

  const isCompleted = session.status === 'completed';
  const isPaused = session.status === 'paused';

  return (
    <div className="space-y-6">
      {/* Hidden audio element for Bulbul v4 playback */}
      <audio ref={audioPlayerRef} className="hidden" />

      {/* Session Header & Live Status */}
      <div className="nhaa-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg sm:text-xl font-bold text-[#164B8C]">
              Support Session {session.sessionCode}
            </h1>
            <StatusBadge status={session.status} />
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#164B8C] border border-blue-200 font-medium">
              {session.languageCode}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Case Reference: <span className="font-mono font-semibold">{session.caseNumber}</span> •
            Automated Guided Intake (Reviewed by Human Personnel)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCompleted && (
            <>
              {isPaused ? (
                <button
                  type="button"
                  onClick={() => handleSessionStatus('active')}
                  className="nhaa-btn-secondary text-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume Session</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSessionStatus('paused')}
                  className="nhaa-btn-outline text-xs"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause Session</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  handleSessionStatus('escalated', 'Victim requested immediate human helpline contact.')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-medium hover:bg-rose-100"
              >
                <HandHelping className="w-3.5 h-3.5" />
                <span>Request Human Help</span>
              </button>

              <button
                type="button"
                onClick={() => handleSessionStatus('completed')}
                className="nhaa-btn-primary text-xs"
              >
                <Square className="w-3.5 h-3.5" />
                <span>End & Save Session</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Escalation Banner */}
      {(escalationAlert || session.status === 'escalated') && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-700 mt-0.5 shrink-0" />
          <div className="text-sm text-rose-900 space-y-1">
            <div className="font-semibold">
              Session Escalated to Authorized Human Helpline Personnel
            </div>
            <p className="text-xs sm:text-sm">
              {escalationAlert?.reason ||
                'Your session has been flagged for priority human therapist attention.'}{' '}
              If you are in immediate physical danger, please call{' '}
              <strong>112</strong> (Emergency) or <strong>181</strong> (Helpline).
            </p>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {error}
        </div>
      )}

      {infoBanner && (
        <div className="p-3.5 rounded-lg bg-[#EFF6FF] border border-blue-200 text-[#164B8C] text-sm flex items-center gap-2">
          <PhoneCall className="w-4 h-4 shrink-0" />
          <span>{infoBanner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Guided Prompt + Voice/Text Input */}
        <div className="lg:col-span-5 space-y-5">
          {/* Current Therapist-Approved Guidance */}
          {currentStep && (
            <div className="nhaa-surface-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#164B8C]">
                  Step {currentStep.order + 1} of {currentStep.totalSteps} • {currentStep.category}
                </span>
                <button
                  type="button"
                  onClick={handlePlayPromptTts}
                  disabled={ttsLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-blue-200 text-xs font-medium text-[#164B8C] hover:bg-blue-50"
                >
                  {ttsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>Listen (Bulbul v4)</span>
                </button>
              </div>

              <p className="text-base font-medium text-[#1E293B] leading-relaxed">
                {currentStep.promptText}
              </p>

              {session.languageCode !== 'en-IN' && (
                <p className="text-xs text-slate-600 border-t border-blue-200 pt-2">
                  English reference: {currentStep.englishReference}
                </p>
              )}

              {!isCompleted && currentStep.allowSkip && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleSkipStep}
                    disabled={loading || recordingState !== 'idle'}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#164B8C] hover:underline"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Skip this question (no pressure)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Microphone Recorder Card */}
          <div className="nhaa-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1E293B]">Voice Recording (Saaras v4)</h2>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                {recordingState === 'idle'
                  ? 'Ready'
                  : recordingState === 'recording'
                  ? `Listening • ${formatTimer(recordingSeconds)}`
                  : recordingState === 'paused'
                  ? `Paused • ${formatTimer(recordingSeconds)}`
                  : 'Processing Speech...'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {recordingState === 'idle' && (
                <button
                  type="button"
                  onClick={handleStartMic}
                  disabled={isCompleted || isPaused || loading}
                  className="nhaa-btn-primary flex-1"
                >
                  <Mic className="w-4 h-4" />
                  <span>Start Microphone</span>
                </button>
              )}

              {recordingState === 'recording' && (
                <>
                  <button type="button" onClick={handlePauseMic} className="nhaa-btn-outline flex-1">
                    <Pause className="w-4 h-4" />
                    <span>Pause</span>
                  </button>
                  <button type="button" onClick={handleStopAndSendMic} className="nhaa-btn-primary flex-1">
                    <Square className="w-4 h-4" />
                    <span>Stop & Transcribe</span>
                  </button>
                </>
              )}

              {recordingState === 'paused' && (
                <>
                  <button type="button" onClick={handleResumeMic} className="nhaa-btn-secondary flex-1">
                    <Play className="w-4 h-4" />
                    <span>Resume</span>
                  </button>
                  <button type="button" onClick={handleStopAndSendMic} className="nhaa-btn-primary flex-1">
                    <Square className="w-4 h-4" />
                    <span>Stop & Transcribe</span>
                  </button>
                </>
              )}

              {recordingState === 'processing' && (
                <div className="w-full py-2.5 px-4 rounded-lg bg-[#EFF6FF] text-[#164B8C] text-sm font-medium flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Transcribing & Translating via Sarvam AI...</span>
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 pt-1">
              <input
                type="checkbox"
                checked={translateToEnglish}
                onChange={(e) => setTranslateToEnglish(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Also generate English translation for therapist review (via Sarvam Translate)</span>
            </label>
          </div>

          {/* Alternative Text Input */}
          <form onSubmit={handleSendText} className="nhaa-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#1E293B]">
              Text Alternative (If You Prefer Typing)
            </h2>
            <textarea
              rows={3}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              disabled={isCompleted || isPaused || loading}
              placeholder={`Type your message in ${session.languageCode}...`}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#164B8C]"
            />
            <button
              type="submit"
              disabled={isCompleted || isPaused || loading || !textInput.trim()}
              className="nhaa-btn-secondary w-full"
            >
              <Send className="w-4 h-4" />
              <span>Send Written Statement</span>
            </button>
          </form>

          {/* Consent Toggle */}
          <div className="nhaa-card p-4">
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(session.consentShare)}
                onChange={(e) => handleToggleShareConsent(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                <strong>External Sharing Consent:</strong> Allow therapist-approved report sharing
                with authorized support organizations (never forwarded automatically).
              </span>
            </label>
          </div>
        </div>

        {/* Right: Live Session Transcript Timeline */}
        <div className="lg:col-span-7 nhaa-card p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-[#164B8C]">
                Session Record & Live Transcript
              </h2>
              <p className="text-xs text-slate-500">
                Original statements are preserved verbatim alongside separated English translations.
              </p>
            </div>
            <span className="text-xs text-slate-500">{segments.length} entries</span>
          </div>

          <div className="mt-4 space-y-4 max-h-[600px] overflow-y-auto pr-1">
            {segments.map((seg) => {
              const isVictim = seg.speaker === 'victim';
              const isTherapist = seg.speaker === 'therapist';
              return (
                <div
                  key={seg.id}
                  className={`p-4 rounded-xl border ${
                    isVictim
                      ? 'bg-white border-blue-200'
                      : isTherapist
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-[#EFF6FF] border-blue-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-semibold text-[#164B8C]">
                      {isVictim
                        ? `Your Statement (${seg.original_language}, ${seg.input_mode})`
                        : isTherapist
                        ? 'Authorized Therapist'
                        : 'Guided Intake Assistant'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {new Date(seg.spoken_at || seg.created_at).toLocaleTimeString()}
                    </span>
                  </div>

                  <p className="text-sm text-[#1E293B] whitespace-pre-line leading-relaxed">
                    {seg.original_text}
                  </p>

                  {seg.english_translation &&
                    seg.original_language !== 'en-IN' &&
                    seg.input_mode !== 'skipped' && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">
                          English Translation (Sarvam Translate):
                        </span>{' '}
                        {seg.english_translation}
                      </div>
                    )}

                  {seg.needs_verification && (
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Marked for human verification: {seg.uncertainty_reason}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
