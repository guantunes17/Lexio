"use client";

import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";

// ── Constants ─────────────────────────────────────────────────────────────────

const TITLE = "Lexio";

const ELLIPSES = [
  { w: 400, h: 250, top: 8,  left: 10, opacity: 0.06, cls: "animate-float-1" },
  { w: 300, h: 420, top: 55, left: 62, opacity: 0.04, cls: "animate-float-2" },
  { w: 480, h: 280, top: 38, left: 30, opacity: 0.03, cls: "animate-float-3" },
  { w: 220, h: 220, top: 78, left: 18, opacity: 0.05, cls: "animate-float-4" },
  { w: 340, h: 190, top: 15, left: 72, opacity: 0.04, cls: "animate-float-5" },
];

// ── Zod schemas ───────────────────────────────────────────────────────────────

const signInSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

const registerSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
  password: z
    .string()
    .min(8, "At least 8 characters")
    .regex(/[A-Z]/, "At least one uppercase letter")
    .regex(/[a-z]/, "At least one lowercase letter")
    .regex(/[0-9]/, "At least one number"),
});

type SignInValues = z.infer<typeof signInSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

// ── Helpers ───────────────────────────────────────────────────────────────────

function passwordStrength(pw: string) {
  return {
    length:    pw.length >= 8,
    uppercase: /[A-Z]/.test(pw),
    lowercase: /[a-z]/.test(pw),
    number:    /[0-9]/.test(pw),
  };
}

function oauthErrorMessage(error: string | null): string | null {
  if (!error) return null;
  if (error === "invalid_token") return "Verification link is invalid or has expired.";
  return "Authentication failed. Please try again or use a different sign-in method.";
}

// ── Shared icons ──────────────────────────────────────────────────────────────

function EyeIcon({ off }: { off?: boolean }) {
  return off ? (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
    </svg>
  ) : (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
    </svg>
  );
}

function CheckIcon({ sm }: { sm?: boolean }) {
  const cls = sm ? "w-3 h-3" : "w-4 h-4";
  return (
    <svg className={cls} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
    </svg>
  );
}

function DotIcon() {
  return (
    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="4" />
    </svg>
  );
}

// ── OAuth provider buttons ────────────────────────────────────────────────────

function OAuthDivider() {
  return (
    <div className="relative my-1">
      <div className="absolute inset-0 flex items-center">
        <div className="w-full border-t border-border" />
      </div>
      <div className="relative flex justify-center">
        <span className="bg-background px-3 text-xs text-muted-foreground">or continue with</span>
      </div>
    </div>
  );
}

function OAuthButtons({ callbackUrl }: { callbackUrl: string }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        onClick={() => signIn("google", { callbackUrl })}
        className="flex items-center justify-center gap-2 px-4 py-2.5 border border-border rounded-md text-sm font-medium text-foreground hover:bg-accent transition-colors"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
        </svg>
        Google
      </button>
      <button
        type="button"
        onClick={() => signIn("github", { callbackUrl })}
        className="flex items-center justify-center gap-2 px-4 py-2.5 border border-border rounded-md text-sm font-medium text-foreground hover:bg-accent transition-colors"
      >
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
          <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
        </svg>
        GitHub
      </button>
    </div>
  );
}

// ── Input field ───────────────────────────────────────────────────────────────

const inputCls =
  "w-full px-3 py-2.5 rounded-md border border-input bg-background text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-shadow";

// ── Main content ──────────────────────────────────────────────────────────────

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const errorParam    = searchParams.get("error");
  const verifiedParam = searchParams.get("verified");
  const resetParam    = searchParams.get("reset");

  const [tab, setTab] = useState<"signin" | "register">("signin");

  // Typing animation
  const [displayTitle, setDisplayTitle] = useState("");
  const [showTagline,  setShowTagline]  = useState(false);

  // Sign-in state
  const [signInError,      setSignInError]      = useState<string | null>(null);
  const [showSignInPwd,    setShowSignInPwd]    = useState(false);
  const [isSigningIn,      setIsSigningIn]      = useState(false);

  // Register state
  const [registerError,   setRegisterError]   = useState<string | null>(null);
  const [registerSuccess, setRegisterSuccess] = useState(false);
  const [showRegPwd,      setShowRegPwd]      = useState(false);
  const [isRegistering,   setIsRegistering]   = useState(false);

  // Typing animation — runs once on mount
  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      i++;
      setDisplayTitle(TITLE.slice(0, i));
      if (i === TITLE.length) {
        clearInterval(t);
        setTimeout(() => setShowTagline(true), 400);
      }
    }, 150);
    return () => clearInterval(t);
  }, []);

  // Forms
  const signInForm = useForm<SignInValues>({ resolver: zodResolver(signInSchema) });
  const registerForm = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) });
  const watchedPwd = registerForm.watch("password", "");
  const strength = passwordStrength(watchedPwd);
  const strengthScore = Object.values(strength).filter(Boolean).length;
  const strengthColor =
    strengthScore <= 1 ? "bg-red-400"    :
    strengthScore === 2 ? "bg-orange-400" :
    strengthScore === 3 ? "bg-yellow-400" : "bg-green-500";

  // Handlers
  const onSignIn = signInForm.handleSubmit(async (data) => {
    setSignInError(null);
    setIsSigningIn(true);
    const result = await signIn("credentials", {
      email: data.email,
      password: data.password,
      redirect: false,
    });
    setIsSigningIn(false);
    if (result?.error === "EmailNotVerified") {
      setSignInError("Please verify your email before signing in. Check your inbox.");
    } else if (result?.error) {
      setSignInError("Invalid email or password.");
    } else if (result?.ok) {
      router.push(callbackUrl);
    }
  });

  const onRegister = registerForm.handleSubmit(async (data) => {
    setRegisterError(null);
    setIsRegistering(true);
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const res = await fetch(`${apiUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: data.email, name: data.name, password: data.password }),
    });
    setIsRegistering(false);
    if (res.ok) {
      setRegisterSuccess(true);
    } else {
      const body = await res.json().catch(() => ({}));
      setRegisterError((body as any).detail || "Registration failed. Please try again.");
    }
  });

  const switchTab = (t: "signin" | "register") => {
    setTab(t);
    setSignInError(null);
    setRegisterError(null);
    setRegisterSuccess(false);
  };

  const oauthError = oauthErrorMessage(errorParam);

  return (
    <div className="min-h-screen flex">

      {/* ── Left — animated branding ─────────────────────────────────────── */}
      <div
        className="hidden lg:flex lg:w-1/2 flex-col items-center justify-center relative overflow-hidden animate-gradient-pan"
        style={{
          background: "linear-gradient(135deg, #1C1917 0%, #292524 30%, #44403C 60%, #1C1917 100%)",
          backgroundSize: "300% 300%",
        }}
      >
        {/* Floating blurred ellipses */}
        {ELLIPSES.map((el, i) => (
          <div
            key={i}
            className={`absolute rounded-full ${el.cls}`}
            style={{
              width:     `${el.w}px`,
              height:    `${el.h}px`,
              top:       `${el.top}%`,
              left:      `${el.left}%`,
              opacity:   el.opacity,
              background: "white",
              filter:    "blur(48px)",
              transform: "translate(-50%, -50%)",
            }}
          />
        ))}

        {/* Subtle grain texture */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.05'/%3E%3C/svg%3E\")",
            opacity: 0.35,
          }}
        />

        {/* Centered content */}
        <div className="relative z-10 text-center select-none px-12">
          <h1
            className="font-light text-stone-50"
            style={{ fontSize: "4rem", letterSpacing: "0.2em", minHeight: "1.2em", lineHeight: 1.2 }}
          >
            {displayTitle}
            {displayTitle.length > 0 && displayTitle.length < TITLE.length && (
              <span className="cursor-blink" style={{ opacity: 0.7 }}>|</span>
            )}
          </h1>

          {showTagline && (
            <p className="animate-fade-up text-stone-400 text-sm font-light tracking-wider mt-4">
              Chat with your documents intelligently
            </p>
          )}
        </div>
      </div>

      {/* ── Right — auth form ─────────────────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 bg-background overflow-y-auto">
        <div className="w-full max-w-md py-6">

          {/* Mobile logo */}
          <div className="lg:hidden flex justify-center mb-8">
            <span
              className="text-2xl font-light text-foreground tracking-widest"
              style={{ letterSpacing: "0.2em" }}
            >
              LEXIO
            </span>
          </div>

          {/* Password reset success banner */}
          {resetParam === "true" && (
            <div className="mb-5 flex items-center gap-2 rounded-md bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-300 px-4 py-3 text-sm">
              <CheckIcon />
              Password reset successfully. You can now sign in.
            </div>
          )}

          {/* Verified success banner */}
          {verifiedParam === "true" && (
            <div className="mb-5 flex items-center gap-2 rounded-md bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-300 px-4 py-3 text-sm">
              <CheckIcon />
              Email verified! You can now sign in.
            </div>
          )}

          {/* OAuth / other error banner */}
          {oauthError && (
            <div className="mb-5 flex items-start gap-2 rounded-md bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 text-sm">
              <AlertIcon />
              {oauthError}
            </div>
          )}

          {/* Heading */}
          <div className="mb-6">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Welcome to Lexio</h2>
            <p className="text-muted-foreground text-sm mt-1">Sign in or create an account to continue.</p>
          </div>

          {/* Tab switcher */}
          <div className="flex rounded-lg border border-border p-1 mb-6 bg-secondary">
            {(["signin", "register"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => switchTab(t)}
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${
                  tab === t
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t === "signin" ? "Sign In" : "Create Account"}
              </button>
            ))}
          </div>

          {/* ── Sign In ───────────────────────────────────────────────────── */}
          {tab === "signin" && (
            <form onSubmit={onSignIn} className="space-y-4" noValidate>
              {signInError && (
                <div className="flex items-start gap-2 rounded-md bg-destructive/10 border border-destructive/20 text-destructive px-3 py-2.5 text-sm">
                  <AlertIcon />
                  {signInError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Email</label>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className={inputCls}
                  {...signInForm.register("email")}
                />
                {signInForm.formState.errors.email && (
                  <p className="mt-1 text-xs text-destructive">{signInForm.formState.errors.email.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showSignInPwd ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className={`${inputCls} pr-10`}
                    {...signInForm.register("password")}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowSignInPwd(!showSignInPwd)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={showSignInPwd ? "Hide password" : "Show password"}
                  >
                    <EyeIcon off={showSignInPwd} />
                  </button>
                </div>
                {signInForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-destructive">{signInForm.formState.errors.password.message}</p>
                )}
                <div className="flex justify-end mt-1.5">
                  <Link
                    href="/forgot-password"
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Forgot password?
                  </Link>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSigningIn}
                className="w-full py-2.5 px-4 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:opacity-90 active:opacity-80 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSigningIn ? (
                  <span className="flex items-center justify-center gap-2">
                    <SpinnerIcon /> Signing in…
                  </span>
                ) : "Sign In"}
              </button>

              <OAuthDivider />
              <OAuthButtons callbackUrl={callbackUrl} />
            </form>
          )}

          {/* ── Create Account ────────────────────────────────────────────── */}
          {tab === "register" && (
            registerSuccess ? (
              <div className="text-center py-8 space-y-4">
                <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center mx-auto">
                  <svg className="w-6 h-6 text-green-600 dark:text-green-400" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </div>
                <div>
                  <p className="font-semibold text-foreground">Account created!</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Check your email to verify your account before signing in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab("signin")}
                  className="text-sm text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <form onSubmit={onRegister} className="space-y-4" noValidate>
                {registerError && (
                  <div className="flex items-start gap-2 rounded-md bg-destructive/10 border border-destructive/20 text-destructive px-3 py-2.5 text-sm">
                    <AlertIcon />
                    {registerError}
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">Name</label>
                  <input
                    type="text"
                    autoComplete="name"
                    placeholder="Your name"
                    className={inputCls}
                    {...registerForm.register("name")}
                  />
                  {registerForm.formState.errors.name && (
                    <p className="mt-1 text-xs text-destructive">{registerForm.formState.errors.name.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">Email</label>
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className={inputCls}
                    {...registerForm.register("email")}
                  />
                  {registerForm.formState.errors.email && (
                    <p className="mt-1 text-xs text-destructive">{registerForm.formState.errors.email.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">Password</label>
                  <div className="relative">
                    <input
                      type={showRegPwd ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Create a password"
                      className={`${inputCls} pr-10`}
                      {...registerForm.register("password")}
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowRegPwd(!showRegPwd)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      aria-label={showRegPwd ? "Hide password" : "Show password"}
                    >
                      <EyeIcon off={showRegPwd} />
                    </button>
                  </div>

                  {/* Password strength indicator */}
                  {watchedPwd && (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4].map((n) => (
                          <div
                            key={n}
                            className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                              strengthScore >= n ? strengthColor : "bg-border"
                            }`}
                          />
                        ))}
                      </div>
                      <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                        {([
                          { key: "length",    label: "8+ characters"     },
                          { key: "uppercase", label: "Uppercase letter"   },
                          { key: "lowercase", label: "Lowercase letter"   },
                          { key: "number",    label: "Number"             },
                        ] as const).map(({ key, label }) => (
                          <li
                            key={key}
                            className={`flex items-center gap-1 text-xs transition-colors ${
                              strength[key] ? "text-green-600 dark:text-green-400" : "text-muted-foreground"
                            }`}
                          >
                            {strength[key] ? <CheckIcon sm /> : <DotIcon />}
                            {label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {registerForm.formState.errors.password && !watchedPwd && (
                    <p className="mt-1 text-xs text-destructive">{registerForm.formState.errors.password.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isRegistering}
                  className="w-full py-2.5 px-4 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:opacity-90 active:opacity-80 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isRegistering ? (
                    <span className="flex items-center justify-center gap-2">
                      <SpinnerIcon /> Creating account…
                    </span>
                  ) : "Create Account"}
                </button>

                <OAuthDivider />
                <OAuthButtons callbackUrl={callbackUrl} />
              </form>
            )
          )}

          <p className="text-center text-xs text-muted-foreground mt-8">
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
