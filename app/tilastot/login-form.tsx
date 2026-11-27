"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { buttonOnInk } from "../../lib/styles";
import { login, type LoginState } from "./actions";

// The contact form's field on ink: a tonal plate with an edge along the bottom.
const fieldClass =
  "block min-h-[52px] w-full border-0 border-b border-rule-field bg-ink-800 py-3 pl-4 pr-[5.5rem] text-[1.0625rem] leading-[1.6] text-white transition-colors duration-200 hover:border-mist focus:border-brand-light focus-visible:outline-offset-0 aria-[invalid=true]:border-danger-light";

const initial: LoginState = { error: null };

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);
  const [visible, setVisible] = useState(false);

  // Sent by hand so that a mistyped password stays in the field to correct;
  // a form action would empty it. Without JavaScript the form still posts.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form action={action} onSubmit={submit} className="mt-10" noValidate>
      {/* Lets password managers save and fill the password: they want a name to go with it. */}
      <input type="text" name="username" autoComplete="username" value="tilastot" readOnly hidden />

      <label htmlFor="password" className="block text-small font-medium text-mist">
        Salasana
      </label>
      <div className="relative mt-2.5">
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          required
          autoFocus
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "login-error" : undefined}
          className={fieldClass}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-controls="password"
          className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center px-4 text-small text-mist underline decoration-transparent decoration-1 underline-offset-[6px] transition-colors duration-200 hover:text-white hover:decoration-brand-light"
        >
          {visible ? "Piilota" : "Näytä"}
          <span className="sr-only"> salasana</span>
        </button>
      </div>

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
