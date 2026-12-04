import { CalendarDays, ChevronRight } from "lucide-react";
import Link from "next/link";
import { createGroup, joinGroup } from "@/app/actions/groups";
import { AppShell, cardClass, inputClass } from "@/components/app-shell";
import { CheckInButtons } from "@/components/check-in-buttons";
import { DeviceSetup } from "@/components/device-setup";
import { GroupWeek } from "@/components/group-week";
import { InviteLink } from "@/components/invite-link";
import { SignalButton, SosButton } from "@/components/support-buttons";
import { db } from "@/db/client";
import { requireUserId } from "@/lib/auth-user";
import { Sunrise } from "@/components/sunrise";
import { calendarStatus, cleanStreak, type DayStatus, groupStreak, joinNames, longestStreak, statusOf } from "@/lib/check-ins";
import { cn } from "@/lib/cn";
import { addDays, checkInDay, daysEndingOn, formatDay, type DayKey } from "@/lib/days";
import { getAppTimeZone, getVapidPublicKey } from "@/lib/env";
import { getMembership, isNightlyPromptSent, isYesterdayOpen, loadGroupHome } from "@/lib/queries";
import { rateOf, summary } from "@/lib/stats";

const HISTORY_DAYS = 7;

export default async function HomePage() {
  const userId = await requireUserId();
  const [membership, me] = await Promise.all([getMembership(userId), db.user.findUnique({ where: { id: userId }, select: { why: true } })]);

  if (!membership) {
    return (
      <AppShell>
        <section className={cardClass}>
          <h2 className="font-display text-2xl">Empieza con tu gente</h2>
          <p className="mt-2 text-muted-foreground">
            Cada noche respondes con honestidad. Cada mañana tu grupo sabe cómo vas, y tú sabes cómo van ellos.
          </p>
          <form action={createGroup} className="mt-5 grid gap-3">
            <label className="text-sm text-muted-foreground" htmlFor="group-name">
              Nombre del grupo
            </label>
            <input className={inputClass} defaultValue="Los de siempre" id="group-name" maxLength={40} name="name" required />
            <button className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-primary-foreground transition hover:brightness-110" type="submit">
              Crear grupo
            </button>
          </form>
        </section>

        <section className={cn(cardClass, "mt-4")}>
          <h2 className="font-medium">¿Te invitaron?</h2>
          <p className="mt-1 text-sm text-muted-foreground">Abre el enlace que te mandaron, o escribe el código.</p>
          <form action={joinGroup} className="mt-4 flex gap-2">
            <input aria-label="Código de invitación" autoCapitalize="characters" className={inputClass} name="code" placeholder="Código" required />
            <button className="min-h-12 shrink-0 rounded-xl border border-border px-4 font-medium transition hover:bg-white/5" type="submit">
              Unirme
            </button>
          </form>
        </section>
      </AppShell>
    );
  }

  const today = checkInDay(new Date(), getAppTimeZone());
  const yesterday = addDays(today, -1);
  const [{ members, myAnswers }, yesterdayOpen, askedTonight] = await Promise.all([
    loadGroupHome(userId, membership.groupId, today),
    isYesterdayOpen(today),
    isNightlyPromptSent(today),
  ]);
  const self = members.find((member) => member.isMe)!;
  const participants = members.filter((member) => !member.isSupporter);
  const supporters = members.filter((member) => member.isSupporter);
  const otherParticipants = participants.filter((member) => !member.isMe);
  const yesterdayParticipants = participants.filter((member) => member.joinedDay <= yesterday);
  const yesterdayOthers = yesterdayParticipants.filter((member) => !member.isMe);
  const together = participants.length > 1 ? groupStreak(participants, yesterday) : 0;
  // Reminders only once tonight's question has gone out; in the morning nobody is expected to have answered.
  const pendingToday = askedTonight ? otherParticipants.filter((member) => !member.answers.has(today)) : [];

  const weekCard = (
    <section className={cn(cardClass, "mt-4")}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">Esta semana</h2>
        {together > 0 ? (
          <p className="text-sm text-primary">
            🔥 {together} {together === 1 ? "día" : "días"} todos limpios
          </p>
        ) : null}
      </div>
      <div className="mt-2">
        <GroupWeek days={daysEndingOn(today, HISTORY_DAYS)} members={participants} today={today} />
      </div>
      {supporters.length > 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {self.isSupporter ? "Acompañan: " : "Te acompañan: "}
          {joinNames(supporters.map((member) => (member.isMe ? "tú" : member.name)))}
        </p>
      ) : null}
      {pendingToday.length > 0 ? (
        <ul className="mt-4 grid gap-2 border-t border-border pt-4">
          {pendingToday.map((member) => (
            <li className="flex items-center justify-between gap-3 text-sm" key={member.id}>
              <span className="truncate text-muted-foreground">{member.name} aún no responde hoy</span>
              <SignalButton kind="nudge" sent={member.nudged} toName={member.name} toUserId={member.id} />
            </li>
          ))}
        </ul>
      ) : null}
      <Link
        className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-white/5"
        href="/historial"
      >
        <CalendarDays aria-hidden size={18} /> Ver historial completo
      </Link>
      <div className="mt-3">
        <InviteLink code={membership.group.inviteCode} groupName={membership.group.name} />
      </div>
    </section>
  );

  if (self.isSupporter) {
    return (
      <AppShell groupName={membership.group.name}>
        <section className={cardClass}>
          <p className="text-sm text-primary">Acompañas a tu grupo</p>
          <h2 className="mt-1 font-display text-3xl">Así va tu gente</h2>
          {yesterdayParticipants.length > 0 ? (
            <ul className={cn(rowsClass, "mt-4")}>
              {yesterdayParticipants.map((member) => {
                // Through yesterday, so today's answers stay private until the day closes.
                const streak = cleanStreak(member.answers, yesterday);
                return (
                  <YesterdayRow day={yesterday} key={member.id} member={member} title={member.name}>
                    <p className="text-sm text-muted-foreground">{streak > 0 ? `${streak} ${streak === 1 ? "día limpio" : "días limpios"} seguidos` : "Empezando de nuevo"}</p>
                  </YesterdayRow>
                );
              })}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">Aún no hay nadie haciendo el reto. Invita a quien quieras acompañar.</p>
          )}
        </section>
        {weekCard}
        <DeviceSetup hideWhenReady vapidPublicKey={getVapidPublicKey()} />
      </AppShell>
    );
  }

  const streak = cleanStreak(myAnswers, today);
  const best = longestStreak(myAnswers);
  // Counted like the history: from the first answer (or the day the person started, if earlier), today once answered.
  const firstAnswer = [...myAnswers.keys()].sort()[0];
  const firstDay = firstAnswer && firstAnswer < self.joinedDay ? firstAnswer : self.joinedDay;
  const stats = summary(firstDay, today, (day) => calendarStatus(day, { answers: myAnswers, startDay: self.joinedDay, isMe: true }, today));
  const rate = rateOf(stats.allTime);
  const missedYesterday = yesterdayOpen && self.joinedDay <= yesterday && !myAnswers.has(yesterday);

  return (
    <AppShell groupName={membership.group.name}>
      {missedYesterday ? (
        <section className={cn(cardClass, "mb-4 border-primary/40")}>
          <p className="text-sm capitalize text-muted-foreground">{formatDay(yesterday)}</p>
          <h2 className="mt-1 font-display text-2xl">¿Y ayer, te mantuviste?</h2>
          <p className="mt-1 text-sm text-muted-foreground">Se te pasó responder. Aún puedes, hasta que salga el reporte de la mañana.</p>
          <CheckInButtons answer={undefined} changeable={false} day={yesterday} />
        </section>
      ) : null}

      <section className={cardClass}>
        <p className="text-sm capitalize text-muted-foreground">{formatDay(today)}</p>
        <h2 className="mt-1 font-display text-3xl">¿Te mantuviste hoy?</h2>
        {me?.why ? <p className="mt-2 text-sm italic text-muted-foreground">“{me.why}”</p> : null}
        <CheckInButtons answer={myAnswers.get(today)} day={today} note={self.notes.today} />
        <div className="mt-5 border-t border-border pt-4">
          <Sunrise streak={streak} />
          {rate !== null ? (
            <>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  { label: `de ${stats.allTime.days} ${stats.allTime.days === 1 ? "día limpio" : "días limpios"}`, value: stats.allTime.clean },
                  { label: "mejor racha", value: best },
                  { label: "de días limpios", value: `${Math.round(rate * 100)}%` },
                ].map((stat) => (
                  <div className="flex flex-col-reverse rounded-2xl bg-white/5 px-2 py-3" key={stat.label}>
                    <dt className="mt-0.5 text-xs leading-tight text-muted-foreground">{stat.label}</dt>
                    <dd className="font-display text-2xl">{stat.value}</dd>
                  </div>
                ))}
              </dl>
              <Link
                className="mt-2 flex min-h-11 items-center justify-between gap-3 rounded-2xl px-2 text-sm text-muted-foreground transition hover:bg-white/5 hover:text-foreground"
                href="/historial?vista=tendencia"
              >
                <span>
                  Semana <span className="text-foreground">{stats.week.clean}/{stats.week.days}</span> · Mes{" "}
                  <span className="text-foreground">
                    {stats.month.clean}/{stats.month.days}
                  </span>
                </span>
                <span className="flex items-center gap-0.5 text-primary">
                  Ver tendencia <ChevronRight aria-hidden size={16} />
                </span>
              </Link>
            </>
          ) : null}
        </div>
      </section>

      {members.length > 1 ? (
        <section className="mt-4 rounded-3xl border border-border bg-surface px-5 py-3">
          <SosButton />
        </section>
      ) : null}

      {yesterdayOthers.length > 0 ? (
        <section className={cn(cardClass, "mt-4")}>
          <h2 className="font-medium">Ayer</h2>
          <ul className={cn(rowsClass, "mt-3")}>
            {yesterdayOthers.map((member) => (
              <YesterdayRow day={yesterday} key={member.id} member={member} title={member.name} />
            ))}
          </ul>
        </section>
      ) : null}

      {weekCard}

      <DeviceSetup hideWhenReady vapidPublicKey={getVapidPublicKey()} />
    </AppShell>
  );
}

type RowMember = Awaited<ReturnType<typeof loadGroupHome>>["members"][number];

const rowsClass = "grid gap-3";

/** Someone else's yesterday in one row: name and status on the left, the one-tap message on the right; their note below. */
function YesterdayRow({ member, day, title, children }: { member: RowMember; day: DayKey; title: string; children?: React.ReactNode }) {
  const status = statusOf(member.answers.get(day));
  return (
    <li>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2.5">
            <p className="truncate">{title}</p>
            <StatusLabel corrected={member.corrected.has(day)} status={status} />
          </div>
          {children}
        </div>
        <SignalButton kind="cheer" sent={member.cheered} status={status} toName={member.name} toUserId={member.id} />
      </div>
      {member.notes.yesterday ? <p className="mt-1 text-sm text-muted-foreground">“{member.notes.yesterday}”</p> : null}
    </li>
  );
}

/** "● Se mantuvo" in the status color; an asterisk marks a day corrected by the group's creator. */
function StatusLabel({ status, corrected }: { status: DayStatus; corrected: boolean }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-sm whitespace-nowrap",
        status === "clean" && "text-clean",
        status === "relapsed" && "text-relapse",
        status === "silent" && "text-muted-foreground",
      )}
      title={corrected ? "Corregido por quien creó el grupo" : undefined}
    >
      <span aria-hidden className={cn("size-2 rounded-full", status === "clean" && "bg-clean", status === "relapsed" && "bg-relapse", status === "silent" && "border border-silent")} />
      {{ clean: "Se mantuvo", relapsed: "Recayó", silent: "No respondió" }[status]}
      {corrected ? "*" : null}
    </span>
  );
}
