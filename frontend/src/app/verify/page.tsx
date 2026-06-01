"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

function VerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [state, setState] = useState<"loading" | "success" | "error" | "resent">("loading");
  const [resending, setResending] = useState(false);
  const [resendEmail, setResendEmail] = useState("");
  const [showResendForm, setShowResendForm] = useState(false);

  useEffect(() => {
    if (!token) {
      setState("error");
      return;
    }

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    fetch(`${apiUrl}/api/auth/verify?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (res.ok) {
          setState("success");
          setTimeout(() => router.push("/login?verified=true"), 2000);
        } else {
          setState("error");
        }
      })
      .catch(() => setState("error"));
  }, [token, router]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail) return;
    setResending(true);
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    await fetch(`${apiUrl}/api/auth/resend-verification`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: resendEmail }),
    });
    setResending(false);
    setState("resent");
  };

  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div
        className="hidden lg:flex lg:w-1/2 items-center justify-center relative overflow-hidden"
        style={{
          background: "linear-gradient(135deg, #1C1917 0%, #292524 35%, #44403C 65%, #1C1917 100%)",
        }}
      >
        <span
          className="text-stone-50 font-light select-none"
          style={{ fontSize: "4rem", letterSpacing: "0.2em" }}
        >
          Lexio
        </span>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <div className="w-full max-w-md text-center space-y-6">

          {state === "loading" && (
            <>
              <div className="w-12 h-12 mx-auto rounded-full border-2 border-border border-t-primary animate-spin" />
              <p className="text-muted-foreground text-sm">Verifying your email…</p>
            </>
          )}

          {state === "success" && (
            <>
              <div className="w-14 h-14 mx-auto rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center">
                <svg className="w-7 h-7 text-green-600 dark:text-green-400" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <h1 className="text-xl font-semibold text-foreground">Email verified!</h1>
                <p className="text-muted-foreground text-sm mt-1">Redirecting you to sign in…</p>
              </div>
              <Link
                href="/login?verified=true"
                className="inline-flex items-center px-5 py-2.5 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:opacity-90 transition-opacity"
              >
                Go to Sign In
              </Link>
            </>
          )}

          {state === "error" && (
            <>
              <div className="w-14 h-14 mx-auto rounded-full bg-destructive/10 flex items-center justify-center">
                <svg className="w-7 h-7 text-destructive" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <h1 className="text-xl font-semibold text-foreground">Link invalid or expired</h1>
                <p className="text-muted-foreground text-sm mt-1">
                  This verification link is no longer valid. Request a new one below.
                </p>
              </div>

              {!showResendForm ? (
                <div className="flex flex-col gap-3 items-center">
                  <button
                    type="button"
                    onClick={() => setShowResendForm(true)}
                    className="px-5 py-2.5 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:opacity-90 transition-opacity"
                  >
                    Resend verification email
                  </button>
                  <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                    Back to Sign In
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleResend} className="space-y-3 text-left">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">Email address</label>
                    <input
                      type="email"
                      required
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2.5 rounded-md border border-input bg-background text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={resending}
                    className="w-full py-2.5 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {resending ? "Sending…" : "Send verification email"}
                  </button>
                </form>
              )}
            </>
          )}

          {state === "resent" && (
            <>
              <div className="w-14 h-14 mx-auto rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center">
                <svg className="w-7 h-7 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <h1 className="text-xl font-semibold text-foreground">Check your inbox</h1>
                <p className="text-muted-foreground text-sm mt-1">
                  If an unverified account exists with that email, we've sent a new verification link.
                </p>
              </div>
              <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors underline underline-offset-4">
                Back to Sign In
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyContent />
    </Suspense>
  );
}
