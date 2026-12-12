import {
  ArrowLeft,
  ArrowUp,
  Bot,
  CheckCircle2,
  ClipboardList,
  FileText,
  HeartPulse,
  MessageSquare,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRound,
  Users,
  Activity,
  AlertTriangle,
  LoaderCircle,
  History,
  ImagePlus,
  Save,
  UsersRound,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Patient, StaffMember } from '../types/healthcare';
import { analyzeAIDoctorXrayApi, fetchAIDoctorConversationApi, fetchAIDoctorConversationsApi, fetchAIDoctorReportsApi, recommendAIDoctorStaffApi, saveAIDoctorReportApi } from '../services/apiClient';

type ChatMessage = { role: 'user' | 'assistant'; content: string };

interface AIDoctorPageProps {
  patients: Patient[];
  staff: StaffMember[];
  userName: string;
  onBack: () => void;
  onOpenTriage: () => void;
  onSendMessage: (messages: ChatMessage[], patient?: Patient, conversationId?: string) => Promise<{ reply: string; conversationId: string }>;
}

const STARTERS = [
  { icon: HeartPulse, title: 'Review symptoms', prompt: 'Help me structure a safe clinical assessment for a patient reporting fever, headache and fatigue.' },
  { icon: ClipboardList, title: 'Clinical handover', prompt: 'Give me a concise SBAR handover template for a patient who needs urgent review.' },
  { icon: ShieldCheck, title: 'Red flags', prompt: 'What red flags should a clinician check when assessing sudden shortness of breath?' },
  { icon: FileText, title: 'Patient education', prompt: 'Explain how to give a patient clear discharge instructions in simple language.' },
];

export function AIDoctorPage({ patients, staff, userName, onBack, onOpenTriage, onSendMessage }: AIDoctorPageProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [conversationId, setConversationId] = useState('');
  const [history, setHistory] = useState<Array<{ id: string; title: string }>>([]);
  const [reports, setReports] = useState<Array<{ id: string; title: string; content: string; reportType: string }>>([]);
  const [toolResult, setToolResult] = useState('');
  const [toolBusy, setToolBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const selectedPatient = patients.find((patient) => patient.id === selectedPatientId);

  useEffect(() => {
    void Promise.all([fetchAIDoctorConversationsApi(), fetchAIDoctorReportsApi()]).then(([items, saved]) => { setHistory(items); setReports(saved); }).catch(() => undefined);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const send = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || sending) return;
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: prompt }];
    setMessages(nextMessages);
    setDraft('');
    setError('');
    setSending(true);
    try {
      const result = await onSendMessage(nextMessages.slice(-12), selectedPatient, conversationId || undefined);
      setConversationId(result.conversationId);
      setMessages([...nextMessages, { role: 'assistant', content: result.reply }]);
      setHistory(await fetchAIDoctorConversationsApi());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Doctor is temporarily unavailable. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const startNewChat = () => {
    setMessages([]);
    setConversationId('');
    setDraft('');
    setError('');
  };

  const openConversation = async (id: string) => {
    setToolBusy(true); setError('');
    try {
      const item = await fetchAIDoctorConversationApi(id);
      setConversationId(item.id);
      setMessages(item.messages.map((message) => ({ role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content })));
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to open conversation.'); }
    finally { setToolBusy(false); }
  };

  const saveReport = async () => {
    if (!messages.length || !selectedPatient) { setError('Choose a patient and complete a conversation before saving a report.'); return; }
    setToolBusy(true); setError('');
    try {
      const report = await saveAIDoctorReportApi({ patientId: selectedPatient.id, reportType: 'AI-assisted clinical note', title: 'AI Doctor consultation summary', content: messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\\n\\n') });
      setReports((current) => [report, ...current]); setToolResult('Clinical report saved to CareGrid.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save report.'); }
    finally { setToolBusy(false); }
  };

  const analyzeImage = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 7 * 1024 * 1024) { setError('Choose a JPEG, PNG or WebP image smaller than 7 MB.'); return; }
    setToolBusy(true); setError(''); setToolResult('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
      const result = await analyzeAIDoctorXrayApi({ imageBase64: dataUrl.split(',')[1] || '', mimeType: file.type, patientId: selectedPatient?.id });
      setToolResult(result.analysis); setReports((current) => [result.report, ...current]);
    } catch (err) { setError(err instanceof Error ? err.message : 'Image analysis failed.'); }
    finally { setToolBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const suggestStaff = async () => {
    if (!selectedPatient) { setError('Select a patient before requesting staff recommendations.'); return; }
    setToolBusy(true); setError(''); setToolResult('');
    try { const result = await recommendAIDoctorStaffApi(selectedPatient.id); setToolResult(result.recommendations || 'No recommendation returned.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to recommend staff.'); }
    finally { setToolBusy(false); }
  };

  return (
    <div className="ai-doctor-theme min-h-screen bg-[#f5f6fb] text-slate-800">
      <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={onBack} className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50" aria-label="Back to hospital dashboard">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Activity className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold tracking-tight text-slate-900">CareGrid <span className="text-indigo-600">AI Doctor</span></div>
            <div className="hidden text-[11px] text-slate-500 sm:block">Clinical support workspace</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Secure session
          </span>
          <button onClick={startNewChat} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> <span className="hidden sm:inline">New chat</span>
          </button>
        </div>
      </header>

      <div className="mx-auto grid min-h-[calc(100vh-68px)] max-w-[1600px] grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)_280px]">
        <aside className="hidden border-r border-slate-200/80 bg-white p-4 lg:flex lg:flex-col">
          <div className="mb-5 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 p-4 text-white">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Sparkles className="h-5 w-5" /></div>
            <p className="text-sm font-bold">AI clinical assistant</p>
            <p className="mt-1 text-[11px] leading-relaxed text-indigo-100">A focused workspace connected to your CareGrid hospital environment.</p>
          </div>
          <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Workspace</p>
          <button className="flex items-center gap-3 rounded-xl bg-indigo-50 px-3 py-3 text-left text-xs font-semibold text-indigo-700">
            <MessageSquare className="h-4 w-4" /> AI conversation
          </button>
          <button onClick={onOpenTriage} className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-medium text-slate-600 transition hover:bg-slate-50">
            <HeartPulse className="h-4 w-4" /> Symptom triage
          </button>
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="mb-3 flex items-center justify-between px-2"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Recent conversations</p><History className="h-3.5 w-3.5 text-slate-400" /></div>
            <div className="max-h-44 space-y-1 overflow-y-auto">
              {history.map((item) => <button key={item.id} disabled={toolBusy} onClick={() => void openConversation(item.id)} className="w-full truncate rounded-lg px-2 py-2 text-left text-[11px] text-slate-600 hover:bg-slate-50">{item.title}</button>)}
              {!history.length && <p className="px-2 text-[11px] text-slate-400">Your saved chats will appear here.</p>}
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Saved reports ({reports.length})</p>
              <div className="max-h-36 space-y-1 overflow-y-auto">{reports.slice(0, 8).map((report) => <button key={report.id} onClick={() => setToolResult(report.content)} className="w-full truncate rounded-lg px-2 py-2 text-left text-[11px] text-slate-600 hover:bg-slate-50">{report.title}</button>)}</div>
            </div>
          </div>
          <div className="mt-6 border-t border-slate-100 pt-5">
            <p className="mb-3 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Hospital overview</p>
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-3">
                <span className="flex items-center gap-2 text-xs text-slate-600"><Users className="h-4 w-4 text-indigo-500" /> Patients</span>
                <span className="text-sm font-bold tabular-nums text-slate-900">{patients.length}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-3">
                <span className="flex items-center gap-2 text-xs text-slate-600"><Stethoscope className="h-4 w-4 text-indigo-500" /> Staff</span>
                <span className="text-sm font-bold tabular-nums text-slate-900">{staff.length}</span>
              </div>
            </div>
          </div>
          <div className="mt-auto rounded-xl border border-slate-200 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700"><UserRound className="h-4 w-4 text-indigo-500" /> {userName || 'Clinical team'}</div>
            <p className="mt-1 text-[10px] text-slate-500">Signed in with your hospital account</p>
          </div>
        </aside>

        <main className="flex min-h-[calc(100vh-68px)] min-w-0 flex-col">
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pb-5 pt-7 sm:px-7">
            <div className="mb-6">
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700"><Sparkles className="h-3 w-3" /> AI powered clinical support</div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">{messages.length ? 'Clinical conversation' : 'How can I support your care today?'}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Ask clinical questions, organize a differential, or prepare patient-friendly explanations. Responses are support material for a qualified clinician to review.</p>
            </div>

            <div className="mb-5 flex flex-wrap gap-2">
              <button onClick={() => fileRef.current?.click()} disabled={toolBusy} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-200 hover:text-indigo-700 disabled:opacity-50"><ImagePlus className="h-4 w-4" /> Analyze X-ray</button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void analyzeImage(event.target.files?.[0])} />
              <button onClick={() => void suggestStaff()} disabled={toolBusy || !selectedPatient} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-200 hover:text-indigo-700 disabled:opacity-50"><UsersRound className="h-4 w-4" /> Suggest staff</button>
              <button onClick={() => void saveReport()} disabled={toolBusy || !messages.length || !selectedPatient} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-200 hover:text-indigo-700 disabled:opacity-50"><Save className="h-4 w-4" /> Save report</button>
            </div>
            {toolBusy && <div className="mb-3 flex items-center gap-2 text-xs text-indigo-600"><LoaderCircle className="h-4 w-4 animate-spin" /> Working…</div>}
            {toolResult && <div className="mb-5 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4"><div className="mb-2 flex items-center justify-between"><p className="text-xs font-bold text-indigo-900">AI Doctor result</p><button onClick={() => setToolResult('')} aria-label="Close result"><X className="h-4 w-4 text-indigo-500" /></button></div><p className="whitespace-pre-wrap text-xs leading-6 text-slate-700">{toolResult}</p></div>}

            {!messages.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {STARTERS.map(({ icon: Icon, title, prompt }) => (
                  <button key={title} onClick={() => void send(prompt)} className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,.03)] transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md">
                    <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-600 group-hover:text-white"><Icon className="h-4 w-4" /></span>
                    <span className="block text-sm font-semibold text-slate-800">{title}</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">{prompt}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex-1 space-y-5 pb-6">
                {messages.map((message, index) => (
                  <div key={index} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {message.role === 'assistant' && <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white"><Bot className="h-4 w-4" /></div>}
                    <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm ${message.role === 'user' ? 'rounded-br-md bg-indigo-600 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-700'}`}>
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    </div>
                    {message.role === 'user' && <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-600"><UserRound className="h-4 w-4" /></div>}
                  </div>
                ))}
                {sending && <div className="flex items-center gap-3 text-xs text-slate-500"><div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white"><Bot className="h-4 w-4" /></div><LoaderCircle className="h-4 w-4 animate-spin text-indigo-600" /> Thinking through your question…</div>}
                <div ref={endRef} />
              </div>
            )}

            {error && <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}

            <div className="mt-auto pt-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_8px_30px_rgba(15,23,42,.06)] focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-100/70">
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(draft); } }} placeholder="Ask a clinical question… (Enter to send, Shift + Enter for a new line)" rows={3} maxLength={4000} className="max-h-40 min-h-[76px] w-full resize-y border-0 bg-transparent px-1 py-1 text-sm leading-6 text-slate-700 outline-none placeholder:text-slate-400 focus:ring-0" />
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                  <span className="text-[10px] text-slate-400">Selected record context excludes direct identifiers; avoid adding extra personal details.</span>
                  <button disabled={!draft.trim() || sending} onClick={() => void send(draft)} className="inline-flex h-9 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"><ArrowUp className="h-4 w-4" /> Send</button>
                </div>
              </div>
              <div className="mt-3 flex items-start gap-2 px-1 text-[10px] leading-4 text-slate-400"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> AI-generated information can be incomplete or incorrect. It does not replace clinical judgment, local protocols, or emergency assessment.</div>
            </div>
          </div>
        </main>

        <aside className="hidden border-l border-slate-200/80 bg-white p-4 xl:block">
          <div className="mb-4">
            <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">CareGrid context</h2>
            <p className="mt-1 text-[11px] leading-5 text-slate-400">Select a patient to securely add limited clinical context, run staff matching, and save reports. Direct identifiers are excluded from AI context.</p>
          </div>
          <label className="mb-2 block text-xs font-semibold text-slate-700" htmlFor="ai-patient-context">Selected patient</label>
          <select id="ai-patient-context" value={selectedPatientId} onChange={(event) => setSelectedPatientId(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100">
            <option value="">No patient selected</option>
            {patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.fullName} · {patient.mrn}</option>)}
          </select>
          {selectedPatient && (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-sm font-semibold text-slate-900">{selectedPatient.fullName}</div>
              <div className="mt-1 text-[11px] text-slate-500">{selectedPatient.mrn} · {selectedPatient.age} yrs · {selectedPatient.sex}</div>
              <div className="mt-3 space-y-2 text-[11px]">
                <div className="flex justify-between gap-2"><span className="text-slate-500">Department</span><span className="font-semibold text-slate-700">{selectedPatient.department}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Status</span><span className="font-semibold text-slate-700">{selectedPatient.status}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Triage</span><span className="font-semibold text-slate-700">{selectedPatient.triageLevel}</span></div>
              </div>
            </div>
          )}
          <div className="mt-6 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-800"><CheckCircle2 className="h-4 w-4" /> Connected to CareGrid</div>
            <p className="mt-1.5 text-[11px] leading-5 text-indigo-700/80">Patient context is fetched server-side and scoped to your signed-in CareGrid workspace. Direct identifiers are not sent to Gemini.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
