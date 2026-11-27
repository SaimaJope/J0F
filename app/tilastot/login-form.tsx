"use client";

import { useActionState } from "react";
import { buttonOnInk } from "../../lib/styles";
import { login, type LoginState } from "./actions";

// The contact form's field on ink: a tonal plate with an edge along the bottom.
const fieldClass =
  "block min-h-[52px] w-full border-0 border-b border-rule-field bg-ink-800 px-4 py-3 text-[1.0625rem] leading-[1.6] text-white transition-colors duration-200 hover:border-mist focus:border-brand-light focus-visible:outline-offset-0 aria-[invalid=true]:border-danger-light";

const initial: LoginState = { error: null };

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);

  return (
    <form action={action} className="mt-10" noValidate>
      <label htmlFor="password" className="block text-small font-medium text-mist">
        Salasana
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "login-error" : undefined}
        className={`${fieldClass} mt-2.5`}
      />

      <p id="login-error" role="alert" className="mt-4 min-h-[1.55em] text-small text-danger-light">
        {state.error}
      </p>

      <button
        type="submit"
        aria-disabled={pending || undefined}
        className={`${buttonOnInk} mt-4 w-full`}
      >
        {pending ? "Kirjaudutaan…" : "Kirjaudu"}
      </button>
    </form>
  );
}
