"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, FileText, MessageSquare, MoreVertical, Trash2, Edit2, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Workspace } from "@/types";
import { AppSidebar } from "@/components/layout/sidebar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeTime } from "@/lib/utils";

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const qc = useQueryClient();
  const [wizardOpen, setWizardOpen] = useState(false);

  if (status === "unauthenticated") {
    router.push("/login");
    return null;
  }

  const { data: workspaces = [], isLoading } = useQuery<Workspace[]>({
    queryKey: ["workspaces"],
    queryFn: () => api.get("/api/workspaces"),
    enabled: !!session,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/workspaces/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workspaces"] });
      toast.success("Workspace deleted");
    },
  });

  return (
    <AppSidebar>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold">Dashboard</h1>
              <p className="text-muted-foreground mt-1">Manage your document workspaces</p>
            </div>
            <Button onClick={() => setWizardOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              New Workspace
            </Button>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(3)].map((_, i) => (
                <Card key={i}><CardContent className="p-6 space-y-3">
                  <Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" />
                </CardContent></Card>
              ))}
            </div>
          ) : workspaces.length === 0 ? (
            <EmptyState onCreateClick={() => setWizardOpen(true)} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {workspaces.map((ws) => (
                <WorkspaceCard key={ws.id} workspace={ws} onDelete={() => deleteMutation.mutate(ws.id)} />
              ))}
            </div>
          )}
        </div>
      </div>

      <WorkspaceWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
    </AppSidebar>
  );
}

function EmptyState({ onCreateClick }: { onCreateClick: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-20 h-20 bg-primary/10 rounded-2xl flex items-center justify-center mb-6">
        <FolderOpen className="h-10 w-10 text-primary" />
      </div>
      <h2 className="text-2xl font-bold mb-2">Welcome to Lexio!</h2>
      <p className="text-muted-foreground mb-2 max-w-md">Create your first workspace to start chatting with your documents.</p>
      <p className="text-sm text-muted-foreground mb-8 max-w-sm">
        A workspace is a collection of documents you can ask questions about. Upload PDFs, Word docs, text files, or CSVs and Lexio will help you find answers across all of them.
      </p>
      <Button onClick={onCreateClick} size="lg" className="gap-2">
        <Plus className="h-5 w-5" />
        Create your first workspace
      </Button>
    </div>
  );
}

function WorkspaceCard({ workspace, onDelete }: { workspace: Workspace; onDelete: () => void }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <Card
      className="cursor-pointer hover:shadow-md hover:border-primary/50 transition-all group relative"
      onClick={() => router.push(`/workspace/${workspace.id}`)}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <h3 className="font-semibold text-base leading-tight pr-8">{workspace.name}</h3>
          <button
            className="opacity-0 group-hover:opacity-100 transition-opacity absolute right-3 top-3 p-1 hover:bg-accent rounded"
            onClick={(e) => { e.stopPropagation(); setMenuOpen(!menuOpen); }}
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </div>
        {workspace.description && (
          <p className="text-sm text-muted-foreground line-clamp-2">{workspace.description}</p>
        )}
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1"><FileText className="h-4 w-4" />{workspace.document_count} docs</span>
          <span className="flex items-center gap-1"><MessageSquare className="h-4 w-4" />{workspace.conversation_count} chats</span>
        </div>
        <p className="text-xs text-muted-foreground mt-2">{formatRelativeTime(workspace.updated_at)}</p>
      </CardContent>

      {menuOpen && (
        <div className="absolute right-3 top-10 z-10 bg-background border rounded-lg shadow-lg py-1 min-w-32" onClick={(e) => e.stopPropagation()}>
          <button
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
            onClick={() => { onDelete(); setMenuOpen(false); }}
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </div>
      )}
    </Card>
  );
}

function WorkspaceWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const qc = useQueryClient();
  const router = useRouter();

  const createMutation = useMutation({
    mutationFn: async () => {
      const ws = await api.post<{ id: string; name: string }>("/api/workspaces", { name, description });
      if (files.length > 0) {
        await api.uploadFiles(`/api/workspaces/${ws.id}/documents`, files);
      }
      return ws;
    },
    onSuccess: (ws) => {
      qc.invalidateQueries({ queryKey: ["workspaces"] });
      toast.success(`Workspace "${ws.name}" created!`);
      onClose();
      setStep(1); setName(""); setDescription(""); setFiles([]);
      router.push(`/workspace/${ws.id}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {step === 1 ? "Create Workspace" : step === 2 ? "Upload Documents" : "Confirm"}
          </DialogTitle>
          <div className="flex gap-2 mt-2">
            {[1, 2, 3].map((s) => (
              <div key={s} className={`h-1.5 flex-1 rounded-full ${s <= step ? "bg-primary" : "bg-muted"}`} />
            ))}
          </div>
        </DialogHeader>

        {step === 1 && (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Workspace name *</label>
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="My Research" maxLength={100} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What documents will you upload?" maxLength={500} />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 py-2">
            <div
              className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary transition-colors"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const newFiles = Array.from(e.dataTransfer.files);
                setFiles((prev) => [...prev, ...newFiles]);
              }}
              onClick={() => document.getElementById("file-input")?.click()}
            >
              <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm font-medium">Drag files here or click to browse</p>
              <p className="text-xs text-muted-foreground mt-1">PDF, DOCX, TXT, CSV — up to 25MB each</p>
              <input id="file-input" type="file" multiple accept=".pdf,.docx,.txt,.md,.csv" className="hidden"
                onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files || [])])} />
            </div>
            {files.length > 0 && (
              <ul className="space-y-1">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center justify-between text-sm p-2 bg-muted rounded">
                    <span className="truncate">{f.name}</span>
                    <button onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))} className="ml-2 text-muted-foreground hover:text-destructive">✕</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="py-4 text-center space-y-2">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
              <FolderOpen className="h-8 w-8 text-primary" />
            </div>
            <p className="font-medium">Workspace <strong>{name}</strong> will be created</p>
            {files.length > 0 && <p className="text-sm text-muted-foreground">with {files.length} document{files.length !== 1 ? "s" : ""}</p>}
          </div>
        )}

        <DialogFooter className="gap-2">
          {step > 1 && <Button variant="outline" onClick={() => setStep(step - 1)}>Back</Button>}
          {step === 2 && <Button variant="ghost" onClick={() => setStep(3)}>Skip this step</Button>}
          {step < 3 ? (
            <Button onClick={() => setStep(step + 1)} disabled={step === 1 && !name.trim()}>Next</Button>
          ) : (
            <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create Workspace"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
