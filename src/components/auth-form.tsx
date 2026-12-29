"use client";

import { useState } from "react";
import { signIn, signUp } from "@/app/login/actions";

interface AuthFormProps {
  initialMode: "signin" | "signup";
  nextPath: string;
  disabled?: boolean;
}

export function AuthForm({ initialMode, nextPath, disabled }: AuthFormProps) {
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);

  return (
    <div>
      <div className="mb-6 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm font-medium">
        <button
          type="button"
          onClick={() => setMode("signin")}
          className={`rounded-md py-2 transition ${
            mode === "signin"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => setMode("signup")}
          className={`rounded-md py-2 transition ${
            mode === "signup"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Create Account
        </button>
      </div>

      <form
        action={mode === "signin" ? signIn : signUp}
        className="space-y-4"
      >
        <input type="hidden" name="next" value={nextPath} />

        {mode === "signup" && (
          <div>
            <label
              htmlFor="businessName"
              className="block text-sm font-medium text-slate-700"
            >
              Business or freelancer name (optional)
            </label>
            <input
              id="businessName"
              name="businessName"
              type="text"
              placeholder="Studio North"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-slate-700"
          >
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-sm font-medium text-slate-700"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={
              mode === "signin" ? "current-password" : "new-password"
            }
            placeholder="••••••••"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
          />
        </div>

        <button
          type="submit"
          disabled={disabled}
          className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {mode === "signin" ? "Sign in to DueDesk" : "Create DueDesk account"}
        </button>
      </form>
    </div>
  );
}
