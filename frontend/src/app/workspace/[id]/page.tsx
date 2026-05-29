"use client";

import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useRef, useEffect, useCallback } from "react";
import { Plus, Send, Trash2, ChevronLeft, ChevronRight, FileText, Upload, MessageSquare, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Workspace, Document, Conversation, Message, Citation } from "@/types";
import { AppSidebar } from "@/components/layout/sidebar";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { formatFileSize, cn } from "@/lib/utils";

const CITATION_COLORS = [
  "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
  "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  "bg-pink-100 text-pink-800 dark:bg-pink-900/30 dark:text-pink-300",
];

function docColorIndex(docId: string) {
  let hash = 0;
  for (const c of docId) hash = (hash * 31 + c.charCodeAt(0)) & 0xffffffff;
  return Math.abs(hash) % CITATION_COLORS.length;
}

export default function WorkspacePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams();
  const workspaceId = params.id as string;
  const qc = useQueryClient();

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamedMessages, setStreamedMessages] = useState<Message[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  if (status === "unauthenticated") { router.push("/login"); return null; }

  const { data: workspace } = useQuery<Workspace>({
    queryKey: ["workspace", workspaceId],
    queryFn: () => api.get(`/api/workspaces/${workspaceId}`),
    enabled: !!session,
  });

  const { data: documents = [], refetch: refetchDocs } = useQuery<Document[]>({
    queryKey: ["documents", workspaceId],
    queryFn: () => api.get(`/api/workspaces/${workspaceId}/documents`),
    enabled: !!session,
    refetchInterval: (query: { state: { data: unknown } }) => {
      const data = query.state.data as Document[] | undefined;
      return data?.some((d) => d.status === "processing" || d.status === "uploading") ? 3000 : false;
    },
  });

  const { data: conversations = [] } = useQuery<Conversation[]>({
    queryKey: ["conversations", workspaceId],
    queryFn: () => api.get(`/api/workspaces/${workspaceId}/conversations`),
    enabled: !!session,
  });

  const { data: activeConv } = useQuery<Conversation & { messages: Message[] }>({
    queryKey: ["conversation", activeConvId],
    queryFn: () => api.get(`/api/workspaces/${workspaceId}/conversations/${activeConvId}`),
    enabled: !!activeConvId,
  });

  const { data: suggestions = [] } = useQuery<string[]>({
    queryKey: ["suggestions", workspaceId],
    queryFn: async () => {
      const r = await api.get<{ suggestions: string[] }>(`/api/workspaces/${workspaceId}/suggestions`);
      return r.suggestions;
    },
    enabled: !!session && documents.some((d) => d.status === "ready"),
  });

  const newConvMutation = useMutation({
    mutationFn: () => api.post<Conversation>(`/api/workspaces/${workspaceId}/conversations`, {}),
    onSuccess: (conv) => {
      qc.invalidateQueries({ queryKey: ["conversations", workspaceId] });
      setActiveConvId(conv.id);
      setStreamedMessages([]);
    },
  });

  const deleteConvMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/workspaces/${workspaceId}/conversations/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["conversations", workspaceId] });
      if (activeConvId) setActiveConvId(null);
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/workspaces/${workspaceId}/documents/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents", workspaceId] });
      qc.invalidateQueries({ queryKey: ["workspace", workspaceId] });
      toast.success("Document deleted");
    },
  });

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => { scrollToBottom(); }, [streamedMessages, activeConv?.messages]);

  const messages = activeConvId ? (activeConv?.messages || streamedMessages) : [];

  const sendMessage = async (content: string) => {
    if (!content.trim() || streaming) return;

    let convId = activeConvId;
    if (!convId) {
      const conv = await newConvMutation.mutateAsync();
      convId = conv.id;
    }

    const userMsg: Message = {
      id: Date.now().toString(),
      conversation_id: convId,
      role: "user",
      content,
      citations: null,
      tokens_input: null,
      tokens_output: null,
      created_at: new Date().toISOString(),
    };
    setStreamedMessages((prev) => [...prev, userMsg]);
    setInput("");
    setStreaming(true);

    const assistantMsg: Message = {
      id: Date.now().toString() + "-a",
      conversation_id: convId,
      role: "assistant",
      content: "",
      citations: null,
      tokens_input: null,
      tokens_output: null,
      created_at: new Date().toISOString(),
    };
    setStreamedMessages((prev) => [...prev, assistantMsg]);

    try {
      const stream = await api.streamChat(
        `/api/workspaces/${workspaceId}/conversations/${convId}/messages`,
        content
      );
      const reader = stream.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.content !== undefined) {
                setStreamedMessages((prev) =>
                  prev.map((m) => m.id === assistantMsg.id ? { ...m, content: m.content + data.content } : m)
                );
              }
              if (data.citations) {
                setStreamedMessages((prev) =>
                  prev.map((m) => m.id === assistantMsg.id ? { ...m, citations: data.citations } : m)
                );
              }
            } catch {}
          }
        }
      }
      qc.invalidateQueries({ queryKey: ["conversations", workspaceId] });
      qc.invalidateQueries({ queryKey: ["conversation", convId] });
    } catch (e: any) {
      toast.error(e.message || "Failed to send message");
    } finally {
      setStreaming(false);
    }
  };

  const hasProcessing = documents.some((d) => d.status === "processing" || d.status === "uploading");
  const hasReady = documents.some((d) => d.status === "ready");

  return (
    <AppSidebar>
      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar — conversations */}
        <div className={cn("flex flex-col border-r bg-background transition-all duration-200", leftOpen ? "w-64" : "w-0 overflow-hidden")}>
          <div className="flex items-center justify-between px-4 h-14 border-b shrink-0">
            <span className="font-semibold text-sm">Conversations</span>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => newConvMutation.mutate()}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <ScrollArea className="flex-1">
            {conversations.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">No conversations yet. Ask a question to get started!</p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => { setActiveConvId(conv.id); setStreamedMessages([]); }}
                  className={cn("flex items-start justify-between px-3 py-2 cursor-pointer group hover:bg-accent", activeConvId === conv.id && "bg-accent")}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm truncate">{conv.title}</p>
                    <p className="text-xs text-muted-foreground">{new Date(conv.updated_at).toLocaleDateString()}</p>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteConvMutation.mutate(conv.id); }}
                    className="opacity-0 group-hover:opacity-100 ml-1 p-1 hover:text-destructive shrink-0"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </ScrollArea>
        </div>

        {/* Toggle left */}
        <button
          className="absolute left-64 top-1/2 z-10 w-5 h-10 bg-background border border-l-0 rounded-r flex items-center justify-center hover:bg-accent transition-all"
          style={{ left: leftOpen ? undefined : 0 }}
          onClick={() => setLeftOpen(!leftOpen)}
        >
          {leftOpen ? <ChevronLeft className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>

        {/* Center — chat */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="h-14 border-b px-4 flex items-center shrink-0">
            <span className="text-sm text-muted-foreground">{workspace?.name}</span>
            {activeConvId && <><span className="mx-2 text-muted-foreground">›</span><span className="text-sm font-medium truncate">{activeConv?.title || "Conversation"}</span></>}
          </div>

          <ScrollArea className="flex-1 px-4 py-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-16 text-center">
                {!hasReady ? (
                  <>
                    <MessageSquare className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="font-semibold mb-2">{documents.length === 0 ? "Upload some documents to start chatting" : "Processing your documents..."}</h3>
                    {documents.length === 0 && (
                      <Button onClick={() => setUploadOpen(true)} className="mt-4 gap-2">
                        <Upload className="h-4 w-4" /> Upload Documents
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="font-semibold mb-2">Your documents are ready! Ask me anything.</h3>
                    <p className="text-sm text-muted-foreground mb-6">Try asking a specific question. I&apos;ll cite my sources.</p>
                    {suggestions.length > 0 && (
                      <div className="flex flex-wrap gap-2 justify-center max-w-lg">
                        {suggestions.map((s, i) => (
                          <button key={i} onClick={() => sendMessage(s)} className="px-3 py-1.5 border rounded-full text-sm hover:bg-accent transition-colors">
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-4 max-w-3xl mx-auto">
                {messages.map((msg, i) => (
                  <ChatMessage key={i} message={msg} isStreaming={streaming && i === messages.length - 1 && msg.role === "assistant"} />
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </ScrollArea>

          {/* Input */}
          <div className="border-t p-4">
            <div className="max-w-3xl mx-auto flex gap-2">
              <div className="flex-1 relative">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
                  placeholder={hasProcessing ? "Processing documents..." : "Ask a question..."}
                  disabled={streaming || hasProcessing}
                  rows={1}
                  className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring pr-10 disabled:opacity-50"
                  style={{ minHeight: "40px", maxHeight: "120px" }}
                />
              </div>
              <Button size="icon" onClick={() => sendMessage(input)} disabled={!input.trim() || streaming || hasProcessing}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Toggle right */}
        <button
          className="absolute right-64 top-1/2 z-10 w-5 h-10 bg-background border border-r-0 rounded-l flex items-center justify-center hover:bg-accent"
          onClick={() => setRightOpen(!rightOpen)}
        >
          {rightOpen ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
        </button>

        {/* Right sidebar — documents */}
        <div className={cn("flex flex-col border-l bg-background transition-all duration-200", rightOpen ? "w-72" : "w-0 overflow-hidden")}>
          <div className="flex items-center justify-between px-4 h-14 border-b shrink-0">
            <span className="font-semibold text-sm">Documents</span>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setUploadOpen(true)}>
              <Upload className="h-4 w-4" />
            </Button>
          </div>
          <ScrollArea className="flex-1">
            {documents.length === 0 ? (
              <div className="p-4 text-center">
                <p className="text-xs text-muted-foreground mb-3">No documents in this workspace.</p>
                <Button size="sm" variant="outline" onClick={() => setUploadOpen(true)} className="gap-1">
                  <Upload className="h-3 w-3" /> Upload files
                </Button>
              </div>
            ) : (
              documents.map((doc) => (
                <div key={doc.id} className="flex items-start gap-2 px-3 py-2 hover:bg-accent group">
                  <FileTypeIcon type={doc.file_type} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{doc.filename}</p>
                    <p className="text-xs text-muted-foreground">{formatFileSize(doc.file_size)}</p>
                    <StatusBadge status={doc.status} error={doc.processing_error} />
                  </div>
                  <button
                    onClick={() => deleteDocMutation.mutate(doc.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:text-destructive shrink-0"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </ScrollArea>
        </div>
      </div>

      {uploadOpen && (
        <UploadModal
          workspaceId={workspaceId}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => { refetchDocs(); qc.invalidateQueries({ queryKey: ["workspace", workspaceId] }); }}
        />
      )}
    </AppSidebar>
  );
}

function ChatMessage({ message, isStreaming }: { message: Message; isStreaming: boolean }) {
  const isUser = message.role === "user";
  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[80%] rounded-2xl px-4 py-3 text-sm", isUser ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-muted rounded-bl-sm")}>
        <p className="whitespace-pre-wrap">{message.content}
          {isStreaming && message.content === "" && <span className="inline-block w-2 h-4 bg-current animate-pulse ml-1" />}
          {isStreaming && message.content !== "" && <span className="inline-block w-0.5 h-4 bg-current animate-pulse ml-0.5" />}
        </p>
        {message.citations && message.citations.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {message.citations.map((c, i) => (
              <span key={i} className={cn("text-xs px-2 py-0.5 rounded-full", CITATION_COLORS[docColorIndex(c.document_id)])}>
                {c.document_name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function FileTypeIcon({ type }: { type: string }) {
  const colors: Record<string, string> = { pdf: "text-red-500", docx: "text-blue-500", csv: "text-green-500", txt: "text-gray-500" };
  return <FileText className={cn("h-4 w-4 shrink-0 mt-0.5", colors[type] || "text-gray-500")} />;
}

function StatusBadge({ status, error }: { status: string; error?: string | null }) {
  if (status === "ready") return <span className="text-xs text-green-600">Ready</span>;
  if (status === "processing" || status === "uploading") return <span className="text-xs text-yellow-600 flex items-center gap-1"><span className="animate-spin">⟳</span> Processing</span>;
  if (status === "failed") return <span className="text-xs text-red-600" title={error || ""}>Failed</span>;
  return null;
}

function UploadModal({ workspaceId, onClose, onUploaded }: { workspaceId: string; onClose: () => void; onUploaded: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  const upload = async () => {
    if (!files.length) return;
    setUploading(true);
    try {
      await api.uploadFiles(`/api/workspaces/${workspaceId}/documents`, files);
      toast.success(`${files.length} document(s) uploaded`);
      onUploaded();
      onClose();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 bg-background border rounded-2xl shadow-xl w-full max-w-md p-6 mx-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Upload Documents</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">✕</button>
        </div>
        <div
          className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary transition-colors"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); setFiles((p) => [...p, ...Array.from(e.dataTransfer.files)]); }}
          onClick={() => document.getElementById("modal-file-input")?.click()}
        >
          <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm">Drag files here or click to browse</p>
          <p className="text-xs text-muted-foreground mt-1">PDF, DOCX, TXT, CSV — up to 25MB each</p>
          <input id="modal-file-input" type="file" multiple accept=".pdf,.docx,.txt,.md,.csv" className="hidden"
            onChange={(e) => setFiles((p) => [...p, ...Array.from(e.target.files || [])])} />
        </div>
        {files.length > 0 && (
          <ul className="space-y-1 max-h-40 overflow-y-auto">
            {files.map((f, i) => (
              <li key={i} className="flex items-center justify-between text-sm p-2 bg-muted rounded">
                <span className="truncate">{f.name} <span className="text-muted-foreground">({formatFileSize(f.size)})</span></span>
                <button onClick={() => setFiles((p) => p.filter((_, j) => j !== i))} className="ml-2 hover:text-destructive">✕</button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button className="flex-1" onClick={upload} disabled={!files.length || uploading}>
            {uploading ? "Uploading..." : `Upload ${files.length || ""} file${files.length !== 1 ? "s" : ""}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
