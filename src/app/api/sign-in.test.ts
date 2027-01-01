import { verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import { sql } from "drizzle-orm";
import type { NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { DELETE as removePasskeyRoute } from "@/app/api/profile/passkeys/[id]/route";
import { POST as confirmRoute } from "@/app/api/profile/confirm/route";
import { DELETE as removeMemberRoute } from "@/app/api/members/[id]/route";
import { POST as newCodeRoute } from "@/app/api/profile/recovery-code/route";
import { DELETE as withdrawRoute } from "@/app/api/invitations/[id]/route";
import { DELETE as signOutOthersRoute } from "@/app/api/profile/sessions/route";
import { POST as inviteRoute } from "@/app/api/invitations/route";
import { POST as loginOptions } from "@/app/api/auth/login/options/route";
import { POST as loginVerify } from "@/app/api/auth/login/verify/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as registerOptions } from "@/app/api/auth/register/options/route";
import { POST as registerVerify } from "@/app/api/auth/register/verify/route";
import { useDatabase, withDb } from "@/server/db/client";
import { invitations, passkeys, rateLimits, sessions, users, type ConfirmedStep } from "@/server/db/schema";
import { sessionUser } from "@/server/auth/session";
import { family } from "@/server/auth/users";

// The routes with a real database. Only the cryptography is faked; e2e/sign-in.spec.ts has a browser's real passkeys.
vi.mock("@simplewebauthn/server", async (original) => ({
  ...(await original<object>()),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());

beforeEach(async () => {
  vi.useRealTimers();
  vi.stubEnv("SETUP_CODE", "made-up-setup-code");
  await local.db.execute(sql`TRUNCATE users, ceremonies, rate_limits, sessions, invitations CASCADE`);
  vi.mocked(verifyRegistrationResponse).mockImplementation(({ response }) =>
    Promise.resolve({
      verified: true,
      registrationInfo: { credential: { id: response.id, publicKey: new Uint8Array([1]), counter: 0 } },
    } as Awaited<ReturnType<typeof verifyRegistrationResponse>>),
  );
  vi.mocked(verifyAuthenticationResponse).mockResolvedValue({
    verified: true,
    authenticationInfo: { newCounter: 1 },
  } as Awaited<ReturnType<typeof verifyAuthenticationResponse>>);
});

/** A browser: keeps its cookies. */
class Browser {
  cookies = new Map<string, string>();

  request(body: unknown = {}, headers: Record<string, string> = {}) {
    return new Request("https://pica.example/api", {
      method: "POST",
      headers: {
        origin: "https://pica.example",
        cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
        ...headers,
      },
      body: JSON.stringify(body),
    });
  }

  async send(route: (request: Request) => Promise<NextResponse>, body?: unknown) {
    const response = await route(this.request(body));
    for (const { name, value } of response.cookies.getAll()) {
      this.cookies.set(name, value);
    }
    return { status: response.status, body: await response.json() };
  }

  /** Returns the recovery code, if there is one, or the status that stopped it. */
  async register(input: object, passkey: string) {
    const { status } = await this.send(registerOptions, input);
    return status === 200 ? this.send(registerVerify, { id: passkey }) : { status, body: null };
  }

  /** Answers with this passkey when asked to confirm a step. */
  async confirm(step: ConfirmedStep, passkey: string) {
    await this.send(noContext(confirmRoute), { step });
    return { id: passkey };
  }

  async addPasskey(existing: string, passkey: string) {
    return this.register({ kind: "add", confirmation: await this.confirm("add_passkey", existing) }, passkey);
  }

  async newCode(existing: string) {
    return this.send(noContext(newCodeRoute), await this.confirm("recovery_code", existing));
  }

  async removePasskey(existing: string, id: string) {
    const answer = await this.confirm("remove_passkey", existing);
    return this.send((request) => removePasskeyRoute(request, context(id)), answer);
  }

  async invite(existing: string) {
    return this.send(noContext(inviteRoute), await this.confirm("invite", existing));
  }

  async signIn(passkey: string) {
    await this.send(loginOptions);
    return (await this.send(loginVerify, { id: passkey })).status;
  }

  user = () => sessionUser(this.request());
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });
const forContext = (route: typeof withdrawRoute, id: string) => (request: Request) => route(request, context(id));
const noContext = (route: typeof inviteRoute) => (request: Request) => route(request, undefined);

async function setUp() {
  const first = new Browser();
  const { body } = await first.register({ kind: "setup", code: "made-up-setup-code", name: " Reto " }, "reto-1");
  return { first, recoveryCode: body.recoveryCode as string };
}
const invitationOf = async (owner: Browser) => (await owner.invite("reto-1")).body.token as string;
async function joined(owner: Browser, name: string, passkey: string) {
  const browser = new Browser();
  await browser.register({ kind: "join", token: await invitationOf(owner), name }, passkey);
  return browser;
}

describe("the first person", () => {
  it("signs up with the setup code and is signed in", async () => {
    const { first, recoveryCode } = await setUp();
    expect(await first.user()).toMatchObject({ name: "Reto", isOwner: true });
    expect(recoveryCode).toMatch(/^([A-Z2-9]{4}-){4}[A-Z2-9]{4}$/);
  });

  it.each(["wrong", ""])("isn't let in with %j", async (code) => {
    vi.stubEnv("SETUP_CODE", "");
    expect((await new Browser().register({ kind: "setup", code, name: "X" }, "x")).status).not.toBe(200);
    vi.stubEnv("SETUP_CODE", "made-up-setup-code");
    expect((await new Browser().register({ kind: "setup", code, name: "X" }, "x")).status).not.toBe(200);
  });

  it("is the only one the setup code works for, also when two start at once", async () => {
    const late = new Browser();
    await late.send(registerOptions, { kind: "setup", code: "made-up-setup-code", name: "Late" });
    await setUp();
    expect((await late.send(registerVerify, { id: "late" })).status).toBe(400);
    expect((await late.register({ kind: "setup", code: "made-up-setup-code", name: "Late" }, "late")).status).toBe(403);
    expect(await withDb((db) => db.$count(users))).toBe(1);
  });
});

describe("an invitation", () => {
  it("lets one person into the family, once", async () => {
    const { first } = await setUp();
    const token = await invitationOf(first);
    const anna = new Browser();
    const slow = new Browser();
    await slow.send(registerOptions, { kind: "join", token, name: "Slow" });
    expect((await anna.register({ kind: "join", token, name: "Anna" }, "anna-1")).body.recoveryCode).toBeTruthy();
    expect((await slow.send(registerVerify, { id: "slow" })).status).toBe(400);
    expect((await slow.register({ kind: "join", token, name: "Slow" }, "slow")).status).toBe(403);
    const { members, invitations: open } = await family();
    expect(members.map(({ name, isOwner }) => [name, isOwner])).toEqual([
      ["Reto", true],
      ["Anna", false],
    ]);
    expect(open).toEqual([]);
  });

  it("ends after 7 days, or when somebody withdraws it", async () => {
    const { first } = await setUp();
    const old = await invitationOf(first);
    await withDb((db) => db.update(invitations).set({ expiresAt: new Date(Date.now() - 1000) }));
    expect((await new Browser().register({ kind: "join", token: old, name: "X" }, "x")).status).toBe(403);

    const token = await invitationOf(first);
    const { invitations: open } = await family();
    expect(open).toHaveLength(1);
    await first.send(forContext(withdrawRoute, "not-an-id"));
    await first.send(forContext(withdrawRoute, open[0]?.id ?? ""));
    expect((await new Browser().register({ kind: "join", token, name: "X" }, "x")).status).toBe(403);
  });
});

describe("somebody who had the owner's browser for a moment", () => {
  it.each([
    ["signing out everywhere else", (first: Browser) => first.send(noContext(signOutOthersRoute))],
    [
      "removing a passkey",
      async (first: Browser) => {
        await first.addPasskey("reto-1", "reto-2");
        return first.removePasskey("reto-2", "reto-1");
      },
    ],
    [
      "the recovery code",
      (_first: Browser, code: string) => new Browser().register({ kind: "recover", code }, "reto-3"),
    ],
  ])("can't use an invitation made then after %s", async (_way, end) => {
    const { first, recoveryCode } = await setUp();
    const token = await invitationOf(first);
    expect((await end(first, recoveryCode)).status).toBe(200);
    expect((await family()).invitations).toEqual([]);
    expect((await new Browser().register({ kind: "join", token, name: "X" }, "x")).status).toBe(403);
  });

  it("can't join under a name that is taken, also at the last moment", async () => {
    const { first } = await setUp();
    const token = await invitationOf(first);
    const late = new Browser();
    await late.send(registerOptions, { kind: "join", token, name: "Anna" });
    expect((await new Browser().register({ kind: "join", token, name: " reTO " }, "x")).status).toBe(409);
    await joined(first, "Anna", "anna-1");
    expect((await late.send(registerVerify, { id: "late" })).status).toBe(400);
    expect((await family()).members).toHaveLength(2);
    // The invitation is still good for another name.
    expect((await new Browser().register({ kind: "join", token, name: "Beat" }, "beat-1")).status).toBe(200);
  });

  it("leaves the owner's invitations alone when another member signs out elsewhere", async () => {
    const { first } = await setUp();
    const anna = await joined(first, "Anna", "anna-1");
    await invitationOf(first);
    expect((await anna.send(noContext(signOutOthersRoute))).status).toBe(200);
    expect((await family()).invitations).toHaveLength(1);
  });
});

describe("only the owner", () => {
  it("invites people and withdraws invitations", async () => {
    const { first } = await setUp();
    const anna = await joined(first, "Anna", "anna-1");
    expect((await anna.invite("anna-1")).status).toBe(403);
    await invitationOf(first);
    const { invitations: open } = await family();
    expect((await anna.send(forContext(withdrawRoute, open[0]?.id ?? ""))).status).toBe(403);
    expect((await family()).invitations).toHaveLength(1);
  });

  it("removes people, who are then signed out and can't get back in, but never the owner", async () => {
    const { first } = await setUp();
    const anna = new Browser();
    const { body } = await anna.register({ kind: "join", token: await invitationOf(first), name: "Anna" }, "anna-1");
    const beat = await joined(first, "Beat", "beat-1");
    const idOf = async (browser: Browser) => (await browser.user())?.id ?? "";
    const [firstId, annaId] = [await idOf(first), await idOf(anna)];
    const remove = async (browser: Browser, id: string) =>
      (await browser.send(forContext(removeMemberRoute, id))).status;

    expect(await remove(beat, annaId)).toBe(403);
    expect(await remove(first, firstId)).toBe(404);
    expect(await anna.user()).not.toBeNull();
    expect(await remove(first, annaId)).toBe(200);
    expect(await remove(first, annaId)).toBe(404);
    expect(await anna.user()).toBeNull();
    expect(await new Browser().signIn("anna-1")).toBe(400);
    expect((await new Browser().register({ kind: "recover", code: body.recoveryCode }, "x")).status).toBe(403);
    expect((await family()).members.map(({ name }) => name)).toEqual(["Reto", "Beat"]);
  });
});

describe("what changes who gets in", () => {
  const all = [
    ["add_passkey", (browser: Browser, id: string) => browser.addPasskey(id, "new")],
    ["remove_passkey", (browser: Browser, id: string) => browser.removePasskey(id, "reto-spare")],
    ["recovery_code", (browser: Browser, id: string) => browser.newCode(id)],
    ["invite", (browser: Browser, id: string) => browser.invite(id)],
  ] as const;

  it.each(all)("needs one of the person's own passkeys again: %s", async (_step, change) => {
    const { first, recoveryCode } = await setUp();
    await joined(first, "Anna", "anna-1");
    await first.addPasskey("reto-1", "reto-spare");
    // Whoever has only the session, or a passkey of somebody else.
    expect((await change(first, "unknown")).status).toBe(403);
    expect((await change(first, "anna-1")).status).toBe(403);
    vi.mocked(verifyAuthenticationResponse).mockRejectedValueOnce(new Error("wrong"));
    expect((await change(first, "reto-1")).status).toBe(403);
    expect(await withDb((db) => db.$count(passkeys))).toBe(3);
    expect((await family()).invitations).toEqual([]);
    expect((await change(first, "reto-1")).status).toBe(200);
    expect(vi.mocked(verifyAuthenticationResponse).mock.lastCall?.[0]).toMatchObject({ requireUserVerification: true });
    expect(recoveryCode).toBeTruthy();
  });

  it("isn't allowed by a confirmation for something else, by signing in, or twice", async () => {
    const { first } = await setUp();
    const add = async (confirmation: object) =>
      (await first.send(registerOptions, { kind: "add", confirmation })).status;
    const newCode = async (confirmation: object) => (await first.send(noContext(newCodeRoute), confirmation)).status;

    expect(await add(await first.confirm("recovery_code", "reto-1"))).toBe(403);
    expect(await newCode(await first.confirm("add_passkey", "reto-1"))).toBe(403);
    const invite = async (confirmation: object) => (await first.send(noContext(inviteRoute), confirmation)).status;
    const remove = async (confirmation: object) =>
      (await first.send(forContext(removePasskeyRoute, "reto-1"), confirmation)).status;
    expect(await invite(await first.confirm("remove_passkey", "reto-1"))).toBe(403);
    expect(await remove(await first.confirm("invite", "reto-1"))).toBe(403);
    await first.send(loginOptions);
    expect(await newCode({ id: "reto-1" })).toBe(403);

    await first.send(noContext(confirmRoute), { step: "recovery_code" });
    const cookies = new Map(first.cookies);
    expect(await newCode({ id: "reto-1" })).toBe(200);
    first.cookies = cookies;
    expect(await newCode({ id: "reto-1" })).toBe(403);
  });

  it("can't be confirmed for signing in", async () => {
    const { first } = await setUp();
    expect((await first.send(loginVerify, await first.confirm("add_passkey", "reto-1"))).status).toBe(400);
    expect((await first.send(noContext(confirmRoute), { step: "other" })).status).toBe(400);
  });
});

describe("a recovery code", () => {
  it("gives a new passkey, ends the old ones and all sessions, and works once", async () => {
    const { first, recoveryCode } = await setUp();
    const typed = recoveryCode.toLowerCase().replaceAll("-", " ");
    const phone = new Browser();
    const { status, body } = await phone.register({ kind: "recover", code: typed }, "reto-2");
    expect(status).toBe(200);
    expect(body.recoveryCode).not.toBe(recoveryCode);
    expect((await phone.user())?.name).toBe("Reto");
    expect(await first.user()).toBeNull();
    // Whoever has the lost device doesn't get back in.
    expect(await new Browser().signIn("reto-1")).toBe(400);
    expect(await new Browser().signIn("reto-2")).toBe(200);
    expect((await new Browser().register({ kind: "recover", code: recoveryCode }, "x")).status).toBe(403);
  });

  it("ends when a new one is made", async () => {
    const { first, recoveryCode } = await setUp();
    const { body } = await first.newCode("reto-1");
    expect((await new Browser().register({ kind: "recover", code: recoveryCode }, "x")).status).toBe(403);
    expect((await new Browser().register({ kind: "recover", code: body.recoveryCode }, "x")).status).toBe(200);
  });
});

describe("passkeys", () => {
  it("sign in on another browser, until somebody signs out there", async () => {
    await setUp();
    const phone = new Browser();
    expect(await phone.signIn("reto-1")).toBe(200);
    const signedIn = phone.request();
    expect(await sessionUser(signedIn)).not.toBeNull();
    await phone.send(noContext(logout));
    expect(await sessionUser(signedIn)).toBeNull();
  });

  it("don't sign in when unknown, not verified or with a used challenge", async () => {
    await setUp();
    const phone = new Browser();
    expect(await phone.signIn("unknown")).toBe(400);
    vi.mocked(verifyAuthenticationResponse).mockRejectedValueOnce(new Error("wrong"));
    expect(await phone.signIn("reto-1")).toBe(400);
    const { value } = (await loginOptions(phone.request())).cookies.getAll()[0] ?? { value: "" };
    phone.cookies.set("__Host-passkey", value);
    expect((await phone.send(loginVerify, { id: "reto-1" })).status).toBe(200);
    phone.cookies.set("__Host-passkey", value);
    expect((await phone.send(loginVerify, { id: "reto-1" })).status).toBe(400);
  });

  it("don't sign in if they are removed while being checked", async () => {
    await setUp();
    vi.mocked(verifyAuthenticationResponse).mockImplementationOnce(async () => {
      await withDb((db) => db.delete(passkeys));
      return { verified: true, authenticationInfo: { newCounter: 1 } } as Awaited<
        ReturnType<typeof verifyAuthenticationResponse>
      >;
    });
    const lost = new Browser();
    expect(await lost.signIn("reto-1")).toBe(400);
    expect(await lost.user()).toBeNull();
  });

  it("must be checked by the device", async () => {
    const { first } = await setUp();
    await first.signIn("reto-1");
    for (const check of [verifyRegistrationResponse, verifyAuthenticationResponse]) {
      expect(vi.mocked(check).mock.lastCall?.[0]).toMatchObject({
        requireUserVerification: true,
        expectedOrigin: "https://pica.example",
        expectedRPID: "pica.example",
      });
    }
  });

  it("can be added and removed, except for the last one and other people's", async () => {
    const { first } = await setUp();
    expect((await first.removePasskey("reto-1", "reto-1")).status).toBe(409);
    expect((await first.addPasskey("reto-1", "reto-2")).body.recoveryCode).toBeUndefined();
    const anna = new Browser();
    await anna.register({ kind: "join", token: await invitationOf(first), name: "Anna" }, "anna-1");
    expect((await anna.removePasskey("anna-1", "reto-1")).status).toBe(404);
    expect((await first.removePasskey("reto-2", "reto-1")).status).toBe(200);
    expect(await new Browser().signIn("reto-1")).toBe(400);
  });

  it("sign everyone else out when one is removed: whoever has the lost device is still signed in there", async () => {
    const { first } = await setUp();
    const lost = new Browser();
    await lost.signIn("reto-1");
    const anna = new Browser();
    await anna.register({ kind: "join", token: await invitationOf(first), name: "Anna" }, "anna-1");
    await first.addPasskey("reto-1", "reto-2");
    await first.removePasskey("reto-2", "unknown");
    expect(await lost.user()).not.toBeNull();
    await first.removePasskey("reto-2", "reto-1");
    expect(await lost.user()).toBeNull();
    expect(await first.user()).not.toBeNull();
    expect(await anna.user()).not.toBeNull();
  });

  it("started while signed in only count for the same person", async () => {
    const { first } = await setUp();
    const confirmation = await first.confirm("add_passkey", "reto-1");
    expect((await first.send(registerOptions, { kind: "add", confirmation })).status).toBe(200);
    first.cookies.delete("__Host-session");
    expect((await first.send(registerVerify, { id: "reto-2" })).status).toBe(400);
  });

  it("that don't verify change nothing", async () => {
    vi.mocked(verifyRegistrationResponse).mockRejectedValueOnce(new Error("wrong"));
    const browser = new Browser();
    expect((await browser.register({ kind: "setup", code: "made-up-setup-code", name: "X" }, "x")).status).toBe(400);
    expect(await withDb((db) => db.$count(users))).toBe(0);
  });
});

describe("a session", () => {
  it("can be ended everywhere else, for oneself only", async () => {
    const { first } = await setUp();
    const phone = new Browser();
    await phone.signIn("reto-1");
    const anna = new Browser();
    await anna.register({ kind: "join", token: await invitationOf(first), name: "Anna" }, "anna-1");
    expect((await first.send(noContext(signOutOthersRoute))).status).toBe(200);
    expect(await phone.user()).toBeNull();
    expect(await first.user()).not.toBeNull();
    expect(await anna.user()).not.toBeNull();
    // Its passkey still works there.
    expect(await phone.signIn("reto-1")).toBe(200);
  });

  it("ends 7 days after its last use", async () => {
    const { first } = await setUp();
    const days = (count: number) => new Date(Date.now() + count * 86_400_000);
    // Used with 5 days left, it has 7 again.
    await withDb((db) => db.update(sessions).set({ expiresAt: days(5) }));
    expect(await first.user()).not.toBeNull();
    const [session] = await withDb((db) => db.select().from(sessions));
    expect(session?.expiresAt.getTime()).toBeGreaterThan(days(6.9).getTime());
    expect(session?.expiresAt.getTime()).toBeLessThan(days(7.1).getTime());
    await withDb((db) => db.update(sessions).set({ expiresAt: days(-1) }));
    expect(await first.user()).toBeNull();
  });

  it("ends after 90 days, however often it is used", async () => {
    const { first } = await setUp();
    const began = (daysAgo: number) =>
      withDb((db) => db.update(sessions).set({ createdAt: new Date(Date.now() - daysAgo * 86_400_000) }));
    await began(89);
    expect(await first.user()).not.toBeNull();
    await began(91);
    expect(await first.user()).toBeNull();
  });
});

describe("every request that changes something", () => {
  it("must come from Pica's own pages", async () => {
    const { first } = await setUp();
    for (const origin of ["https://evil.example", ""]) {
      const request = first.request({}, { origin });
      expect((await inviteRoute(request, undefined)).status).toBe(403);
      expect((await loginOptions(first.request({}, { origin }))).status).toBe(403);
    }
  });

  it("needs somebody signed in", async () => {
    await setUp();
    const nobody = new Browser();
    expect((await nobody.send(noContext(inviteRoute))).status).toBe(401);
    expect((await nobody.send(noContext(newCodeRoute))).status).toBe(401);
    expect((await nobody.send(noContext(signOutOthersRoute))).status).toBe(401);
    expect((await nobody.send(noContext(confirmRoute), { step: "add_passkey" })).status).toBe(401);
    expect((await nobody.register({ kind: "add", confirmation: { id: "reto-1" } }, "x")).status).toBe(403);
  });

  it("is limited to 30 a minute per address", async () => {
    const from = (ip: string) => loginOptions(new Browser().request({}, { "x-forwarded-for": `${ip}, 10.0.0.1` }));
    for (let i = 0; i < 30; i++) {
      expect((await from("192.0.2.1")).status).toBe(200);
    }
    expect((await from("192.0.2.1")).status).toBe(429);
    expect((await from("192.0.2.2")).status).toBe(200);
    await withDb((db) => db.update(rateLimits).set({ expiresAt: new Date(Date.now() - 1000) }));
    expect((await from("192.0.2.1")).status).toBe(200);
  });

  it("must be complete", async () => {
    expect((await new Browser().send(registerOptions, { kind: "setup", code: "x", name: " " })).status).toBe(400);
    const broken = new Request("https://pica.example/", {
      method: "POST",
      headers: { origin: "https://pica.example" },
      body: "{",
    });
    expect((await registerOptions(broken.clone())).status).toBe(400);
    expect((await registerVerify(broken.clone())).status).toBe(400);
    expect((await loginVerify(broken.clone())).status).toBe(400);
  });
});

it("a database error says nothing about the data", async () => {
  const insert = withDb((db) =>
    db.insert(sessions).values({ tokenHash: "secret", userId: "nobody", expiresAt: new Date() }),
  );
  await expect(insert).rejects.toThrow(/^Database query failed \(23503\)$/);
});
