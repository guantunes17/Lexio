"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { api } from "@/lib/api";
import { AdminMetrics, Log } from "@/types";
import { AppSidebar } from "@/components/layout/sidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Users, Database, FileText, MessageSquare, DollarSign, AlertTriangle, RefreshCw } from "lucide-react";

const LEVEL_COLORS: Record<string, string> = {
  DEBUG: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  INFO: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  WARNING: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300",
  ERROR: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  CRITICAL: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
};

export default function AdminPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  if (status === "unauthenticated") { router.push("/login"); return null; }
  if (status === "authenticated" && !(session as any).isAdmin) {
    return (
      <AppSidebar>
        <div className="flex flex-col items-center justify-center h-full text-center p-8">
          <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
          <h1 className="text-2xl font-bold">Access Denied</h1>
          <p className="text-muted-foreground mt-2">You don&apos;t have access to this page.</p>
          <Button className="mt-4" onClick={() => router.push("/dashboard")}>Back to Dashboard</Button>
        </div>
      </AppSidebar>
    );
  }

  return (
    <AppSidebar>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-7xl mx-auto space-y-8">
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <MetricsSection />
          <LogsSection />
        </div>
      </div>
    </AppSidebar>
  );
}

function MetricsSection() {
  const { data: metrics, isLoading } = useQuery<AdminMetrics>({
    queryKey: ["admin-metrics"],
    queryFn: () => api.get("/api/admin/metrics"),
    refetchInterval: 60_000,
  });

  if (isLoading) return <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[...Array(4)].map((_, i) => <Card key={i}><CardContent className="p-6"><Skeleton className="h-10 w-full" /></CardContent></Card>)}</div>;
  if (!metrics) return null;

  const overviewCards = [
    { label: "Total Users", value: metrics.overview.total_users, icon: Users },
    { label: "Workspaces", value: metrics.overview.total_workspaces, icon: Database },
    { label: "Documents", value: metrics.overview.total_documents, icon: FileText },
    { label: "Conversations", value: metrics.overview.total_conversations, icon: MessageSquare },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {overviewCards.map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="text-3xl font-bold mt-1">{value.toLocaleString()}</p>
                </div>
                <Icon className="h-8 w-8 text-muted-foreground/50" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">Today&apos;s Activity</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Chat queries</span><span className="font-medium">{metrics.usage_today.chat_queries}</span></div>
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Docs uploaded</span><span className="font-medium">{metrics.usage_today.documents_uploaded}</span></div>
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Docs processed</span><span className="font-medium">{metrics.usage_today.documents_processed}</span></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">Documents by Status</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(metrics.documents.by_status).map(([status, count]) => (
              <div key={status} className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground capitalize">{status}</span>
                <Badge variant={status === "ready" ? "default" : status === "failed" ? "destructive" : "secondary"}>{count}</Badge>
              </div>
            ))}
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Total chunks</span><span className="font-medium">{metrics.documents.total_chunks.toLocaleString()}</span></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm font-medium flex items-center gap-2"><DollarSign className="h-4 w-4" />Estimated Costs</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Embeddings</span><span className="font-medium">${((metrics.costs.estimated_embedding_tokens * 0.02) / 1_000_000).toFixed(4)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Chat (input)</span><span className="font-medium">${((metrics.costs.estimated_chat_tokens_input * 0.15) / 1_000_000).toFixed(4)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Chat (output)</span><span className="font-medium">${((metrics.costs.estimated_chat_tokens_output * 0.60) / 1_000_000).toFixed(4)}</span></div>
            <div className="flex justify-between text-sm font-semibold border-t pt-2 mt-2"><span>Total</span><span>${metrics.costs.estimated_cost_usd.toFixed(4)}</span></div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm font-medium">7-Day Activity</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={metrics.usage_7_days.chat_queries_by_day.map((d, i) => ({
              date: d.date,
              queries: d.count,
              documents: metrics.usage_7_days.documents_by_day[i]?.count ?? 0,
            }))}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="queries" name="Chat queries" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="documents" name="Documents" stroke="hsl(var(--chart-2))" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {metrics.errors.recent_errors.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium flex items-center gap-2 text-destructive"><AlertTriangle className="h-4 w-4" />Recent Errors (24h: {metrics.errors.last_24h}, 7d: {metrics.errors.last_7_days})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {metrics.errors.recent_errors.map((e, i) => (
              <div key={i} className="text-sm p-2 bg-destructive/5 rounded border border-destructive/10">
                <div className="flex justify-between mb-1">
                  <span className="font-medium text-destructive">{e.module}</span>
                  <span className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString()}</span>
                </div>
                <p className="text-muted-foreground truncate">{e.message}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function LogsSection() {
  const [level, setLevel] = useState("");
  const [module, setModule] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const params = new URLSearchParams();
  if (level) params.set("level", level);
  if (module) params.set("module", module);
  if (debouncedSearch) params.set("search", debouncedSearch);
  params.set("page", String(page));
  params.set("per_page", "50");

  const { data, isLoading, refetch } = useQuery<{ items: Log[]; total: number; total_pages: number }>({
    queryKey: ["admin-logs", level, module, debouncedSearch, page],
    queryFn: () => api.get(`/api/admin/logs?${params}`),
    refetchInterval: autoRefresh ? 10_000 : false,
  });

  const clearFilters = () => { setLevel(""); setModule(""); setSearch(""); setPage(1); };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">System Logs</h2>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} className="rounded" />
            Auto-refresh (10s)
          </label>
          <Button size="sm" variant="outline" onClick={() => refetch()} className="gap-1">
            <RefreshCw className="h-3 w-3" /> Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <select
          value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All Levels</option>
          {["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"].map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <select
          value={module} onChange={(e) => { setModule(e.target.value); setPage(1); }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All Modules</option>
          {["auth", "upload", "processing", "rag", "chat", "admin"].map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <Input
          placeholder="Search messages..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-48 h-9"
        />
        {(level || module || search) && (
          <Button size="sm" variant="ghost" onClick={clearFilters}>Clear filters</Button>
        )}
        {data && <span className="text-sm text-muted-foreground ml-auto">{data.total.toLocaleString()} entries</span>}
      </div>

      <div className="border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                <th className="text-left px-4 py-3 font-medium">Level</th>
                <th className="text-left px-4 py-3 font-medium">Module</th>
                <th className="text-left px-4 py-3 font-medium">Message</th>
                <th className="text-left px-4 py-3 font-medium">User</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i} className="border-t">
                    {[...Array(5)].map((_, j) => <td key={j} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td>)}
                  </tr>
                ))
              ) : data?.items.map((log) => (
                <>
                  <tr key={log.id} className="border-t hover:bg-muted/30 cursor-pointer" onClick={() => setExpandedRow(expandedRow === log.id ? null : log.id)}>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3"><span className={cn("px-2 py-0.5 rounded text-xs font-medium", LEVEL_COLORS[log.level] || "bg-gray-100")}>{log.level}</span></td>
                    <td className="px-4 py-3 text-xs font-mono">{log.module}</td>
                    <td className="px-4 py-3 max-w-xs truncate">{log.message}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{log.user_email || "-"}</td>
                  </tr>
                  {expandedRow === log.id && (
                    <tr key={log.id + "-expanded"} className="bg-muted/20">
                      <td colSpan={5} className="px-4 py-3">
                        <p className="text-sm mb-2 font-medium">{log.message}</p>
                        {log.metadata && (
                          <pre className="text-xs bg-background border rounded p-3 overflow-x-auto">{JSON.stringify(log.metadata, null, 2)}</pre>
                        )}
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>

        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t">
            <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-sm text-muted-foreground">Page {page} of {data.total_pages}</span>
            <Button size="sm" variant="outline" disabled={page === data.total_pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        )}
      </div>
    </div>
  );
}
