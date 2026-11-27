"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp, limitKey } from "../../lib/stats/limiter";
import {
  NO_TRACK_COOKIE,
  SESSION_COOKIE,
  clearFailures,
  createSession,
  endSession,
  failureBrakeMs,
  lockedFor,
  passwordMatches,
  recordFailure,
  statsPassword
} from "../../lib/stats/session";

export type LoginState = { error: string | null };

const secure = process.env.NODE_ENV === "production";

function lockMessage(ms: number) {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  if (seconds <= 120) {
    return `Liian monta väärää yritystä. Yritä uudelleen ${seconds} sekunnin kuluttua.`;
  }
  return `Liian monta väärää yritystä. Yritä uudelleen ${Math.ceil(seconds / 60)} minuutin kuluttua.`;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Next.js already refuses server actions posted from another origin; this
// says the same thing in our own words, together with SameSite=Lax cookies.
function sameOrigin(list: Headers): boolean {
  const origin = list.get("origin");
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  return [list.get("host"), list.get("x-forwarded-host")].some(
    (value) => value?.split(",")[0].trim().toLowerCase() === host
  );
}

export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const password = statsPassword();
  if (!password) return { error: "Tilastot eivät ole käytössä." };

  const list = await headers();
  if (!sameOrigin(list)) return { error: "Kirjautuminen epäonnistui. Lataa sivu uudelleen." };

  const ip = limitKey(clientIp(list));
  const locked = lockedFor(ip);
  if (locked > 0) return { error: lockMessage(locked) };

  const input = String(formData.get("password") ?? "").slice(0, 500);
  if (!input) return { error: "Kirjoita salasana." };

  const brake = failureBrakeMs();
  if (brake) await pause(brake);

  if (!passwordMatches(input, password)) {
    recordFailure(ip);
    const now = lockedFor(ip);
    return { error: now > 0 ? lockMessage(now) : "Salasana on väärä. Tarkista se ja yritä uudelleen." };
  }

  clearFailures(ip);
  let session: Awaited<ReturnType<typeof createSession>>;
  try {
    session = await createSession(password);
  } catch (error) {
    console.error("[stats] Could not start a session:", (error as Error).message);
    return { error: "Kirjautuminen ei onnistunut juuri nyt. Yritä hetken päästä uudelleen." };
  }
  const jar = await cookies();
  jar.set(SESSION_COOKIE, session.value, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/tilastot",
    expires: session.expires
  });
  // The owner's own visits stay out of the figures on this device.
  jar.set(NO_TRACK_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 400 * 86_400
  });
  redirect("/tilastot");
}

export async function logout(): Promise<void> {
  const list = await headers();
  if (sameOrigin(list)) {
    const jar = await cookies();
    const password = statsPassword();
    if (password) {
      try {
        await endSession(jar.get(SESSION_COOKIE)?.value, password);
      } catch (error) {
        console.error("[stats] Could not end the session:", (error as Error).message);
      }
    }
    jar.set(SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/tilastot",
      maxAge: 0
    });
  }
  redirect("/tilastot");
}
