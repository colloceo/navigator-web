import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Banknote,
  Check,
  ChevronRight,
  Clock,
  CloudOff,
  Coins,
  FileText,
  Loader2,
  Mail,
  MapPinned,
  MessageSquareText,
  MessagesSquare,
  Navigation,
  Package,
  Phone,
  Play,
  RefreshCw,
  StickyNote,
} from "lucide-react";
import { EntityDetails } from "../../components/EntityDetails";
import { JobDoneSheet } from "../../components/JobDoneSheet";
import { OfferExpiry, useOfferExpired } from "../../components/OfferExpiry";
import { QueuedNote } from "../../components/QueuedNote";
import { QUEUED, SAVED_NOTE, send as sendOrSave, useStatusQueue } from "../../services/statusQueue";
import { OrderMap } from "../../components/maps/OrderMap";
import { StopsRail } from "../../components/OrderCard";
import { ProofCapture } from "../../components/ProofCapture";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { ConfirmSheet } from "../../components/ui/ConfirmSheet";
import { ErrorNote } from "../../components/ui/ErrorNote";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { Sheet } from "../../components/ui/Sheet";
import { useToast } from "../../components/ui/Toast";
import { activityDone, activityLabel, type StopKind } from "../../utils/statusLabels";
import { useApi, useAuth } from "../../contexts/AuthContext";
import { useDriverLocation, useFastLocation } from "../../contexts/LocationContext";
import { useChannel } from "../../contexts/RealtimeContext";
import {
  useMarketplaceRider,
  useMp,
  type CashCollectedResult,
} from "../../experiences/marketplace/api";
import { useOfferActions } from "../../hooks/useOrderActions";
import { useOnline } from "../../hooks/useOnline";
import { useOrderRoute } from "../../hooks/useOrderRoute";
import { useResource } from "../../hooks/useResource";
import { asList } from "../../services/api";
import { customerChannelId } from "../../services/chat";
import type { Activity, Entity, Order, Place } from "../../types";
import {
  dayLabel,
  mapsDirectionsUrl,
  money,
  orderNumber,
  orderStops,
  placeLine,
  placeTitle,
} from "../../utils/format";
import { sentence } from "../../utils/reportLabels";
import {
  isDispatched,
  isFinishedOrder,
  isInProgress,
  needsResponse,
  orderPill,
} from "../../utils/orderGroups";
import { formatDistance, formatDuration } from "../../utils/route";
import { useIsDesktop } from "../../hooks/useIsDesktop";

// How the driver proves a delivery, in plain words.
const POD_METHODS: Record<string, string> = {
  signature: "Signature",
  photo: "Photo",
  scan: "Code on the parcel label",
};

// Statuses dispatch or the store sets; a driver mid-job is not offered them (same list as the app).
const STORE_ONLY = [
  "canceled",
  "order_canceled",
  "preparing",
  "accepted",
  "created",
  "dispatched",
  "pickup_ready",
];

type Step =
  | { kind: "closed" }
  | { kind: "choose"; activities: Activity[] }
  | { kind: "proof"; activity: Activity }
  | { kind: "confirm-undispatched"; action: "start" | "advance" }
  | { kind: "change-stop" }
  | { kind: "entity"; entity: Entity }
  | { kind: "destination-changed"; from: Place; to: Place }
  | { kind: "confirm-finish"; activity: Activity }
  | { kind: "confirm-decline" }
  | { kind: "cash" };

/** Steps that close the job: a mis-tap can't be undone, so the one-tap button asks first. */
function finishesJob(activity: Activity): boolean {
  return !!activity.complete || ["completed", "delivered"].includes(activity.code);
}

export function OrderDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const api = useApi();
  const { driver, token, reloadDriver } = useAuth();
  const { position } = useDriverLocation();

  const load = useCallback(
    (signal: AbortSignal) => api<Order>(`orders/${id}`, { signal }),
    [api, id],
  );
  const {
    data: order,
    error,
    loading,
    reload,
    setData,
  } = useResource(load, [load], { pollMs: 30000 });
  // Live: reload when the server says the status moved.
  useChannel(id ? `order.${id}` : null, (event) => {
    const next = event?.data?.status;
    if (!next || next !== order?.status) void reload(true);
  });

  const route = useOrderRoute(order);
  const isDesktop = useIsDesktop();
  const inProgress = !!order && isInProgress(order) && !isFinishedOrder(order);
  useFastLocation(inProgress && !!driver?.online);
  const offer = useOfferActions(order ?? null);
  const offerExpired = useOfferExpired(order ?? null);
  const toast = useToast();
  const online = useOnline();
  // Saved changes for this order: once they reach the server, show the order as it now is.
  const queued = useStatusQueue(id);
  const waitingCount = useRef(queued.items.length);
  useEffect(() => {
    if (waitingCount.current > 0 && queued.items.length === 0) {
      void reload(true);
      if (!queued.failed.length) toast.show("Signal is back. Your saved update was sent.");
    }
    waitingCount.current = queued.items.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued.items.length, reload]);

  const [step, setStep] = useState<Step>({ kind: "closed" });
  const [proofDirty, setProofDirty] = useState(false);
  // A new proof step starts clean.
  useEffect(() => {
    if (step.kind !== "proof") setProofDirty(false);
  }, [step.kind]);
  const [mobileTab, setMobileTab] = useState<"stops" | "details" | "more">("stops");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [jobDone, setJobDone] = useState<{ order: Order; earnedBefore: unknown } | null>(null);
  const close = () => setStep({ kind: "closed" });

  // Marketplace riders confirm the cash they took at the door.
  const mp = useMp();
  const marketplaceRider = useMarketplaceRider();
  const [cashAmount, setCashAmount] = useState("");
  const [cashRecorded, setCashRecorded] = useState<CashCollectedResult | null>(
    null,
  );

  const stops = useMemo(() => (order ? orderStops(order) : []), [order]);
  const destination = stops[route.currentStop] ?? null;
  // Lets "Arrived" say where: the first stop is the pickup, the last the drop off.
  const stopKind: StopKind =
    stops.length < 2
      ? null
      : route.currentStop <= 0
        ? "pickup"
        : route.currentStop >= stops.length - 1
          ? "dropoff"
          : "stop";

  const run = async <T,>(
    label: string,
    fn: () => Promise<T>,
  ): Promise<T | undefined> => {
    setBusy(label);
    setActionError(null);
    try {
      return await fn();
    } catch (err) {
      setActionError((err as Error).message);
      return undefined;
    } finally {
      setBusy(null);
    }
  };

  const applyOrder = (next?: Order | null) => {
    if (next?.id) setData(next);
    else void reload(true);
  };

  const nextActivities = async (o: Order): Promise<Activity[]> => {
    const raw = await api(`orders/${o.id}/next-activity`, {
      query: { waypoint: stops[route.currentStop]?.id },
    });
    const list = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object" && "code" in raw
        ? [raw]
        : asList<Activity>(raw);
    return list.filter((a: Activity) => a && typeof a.code === "string");
  };

  // The next steps, fetched ahead of the tap so the button can name the step. Null when unknown
  // (not started, waiting for a response, or the request failed): the button then asks as before.
  const [ahead, setAhead] = useState<Activity[] | null>(null);
  const aheadStopId = stops[route.currentStop]?.id;
  const aheadActive = !!order && isInProgress(order) && !isFinishedOrder(order) && !needsResponse(order);
  useEffect(() => {
    if (!order || !aheadActive) {
      setAhead(null);
      return;
    }
    let alive = true;
    nextActivities(order)
      .then((list) => alive && setAhead(list))
      .catch(() => alive && setAhead(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.status, (order as { updated_at?: string } | null)?.updated_at, aheadStopId, aheadActive]);

  /** The one step the driver can take next, when there is no real choice to make. */
  const onlyStep = useMemo(() => {
    if (!ahead || ahead.some((a) => a.code === "dispatched")) return null;
    const steps = ahead.filter((a) => !STORE_ONLY.includes(a.code));
    return steps.length === 1 ? steps[0] : null;
  }, [ahead]);

  const sendActivity = async (activity: Activity, proofId?: string) => {
    const before = destination;
    const currentWaypointId = stops[route.currentStop]?.id;
    const doneKind = stopKind;
    const earnedBefore = driver?.today_earnings;
    const label = activityDone(activity, doneKind);
    const sent = await run(activity.code, () =>
      sendOrSave<Order>(api, {
        orderId: id,
        kind: "activity",
        path: `orders/${id}/update-activity`,
        body: {
          activity,
          ...(currentWaypointId ? { waypoint: currentWaypointId } : {}),
          ...(proofId ? { proof: proofId } : {}),
        },
        label,
      }),
    );
    if (sent === undefined) return;
    // No signal: the change is saved on the phone and sent when signal returns.
    if (sent === QUEUED) {
      close();
      toast.show(`${label}. ${SAVED_NOTE}.`, { tone: "info" });
      return;
    }
    const updated = sent;
    applyOrder(updated);
    reloadDriver().catch(() => undefined);
    if (updated?.status === "completed") {
      close();
      setJobDone({ order: updated, earnedBefore });
      return;
    }
    // Any step that advances to the next stop (e.g. picking up at a kitchen on a multi-kitchen order) pops the Next stop sheet.
    const after = updated?.id
      ? orderStops(updated)[
          Math.min(stopIndexOf(updated), orderStops(updated).length - 1)
        ]
      : null;
    const finishedNow = updated?.status === "completed" || activity.code === "completed";
    const done = `${activityDone(activity, doneKind)}${proofId ? ", proof saved" : ""}`;
    toast.show(
      finishedNow
        ? `${done}. Nice work.`
        : after && (!before || before.id !== after.id)
          ? `${done}. Next: ${placeTitle(after)}`
          : `${done}.`,
    );
    if (
      updated?.status !== "completed" &&
      before &&
      after &&
      before.id !== after.id
    ) {
      setStep({ kind: "destination-changed", from: before, to: after });
    } else {
      close();
    }
  };

  const chooseActivity = (activity: Activity) => {
    if (activity.require_pod) setStep({ kind: "proof", activity });
    else void sendActivity(activity);
  };

  const startOrder = async (skipDispatch = false) => {
    setBusy("start");
    setActionError(null);
    try {
      const sent = await sendOrSave<Order>(api, {
        orderId: id,
        kind: "start",
        path: `orders/${id}/start`,
        body: skipDispatch ? { skipDispatch: true } : {},
        label: "Order started",
      });
      close();
      // No signal: saved on the phone. The first step waits until the start has reached the server.
      if (sent === QUEUED) {
        toast.show(`Order started. ${SAVED_NOTE}.`, { tone: "info" });
        return;
      }
      const started = sent;
      applyOrder(started);
      // As in the app: if the first step needs no input, take it straight away.
      const next = await nextActivities(
        started?.id ? started : (order as Order),
      ).catch(() => []);
      const only = next.length === 1 ? next[0] : null;
      if (only && only.code !== "dispatched" && !only.require_pod) {
        const first = await sendOrSave<Order>(api, {
          orderId: id,
          kind: "activity",
          path: `orders/${id}/update-activity`,
          body: { activity: only },
          label: activityDone(only, "pickup"),
        });
        if (first !== QUEUED) applyOrder(first);
      }
      const first = orderStops(started?.id ? started : (order as Order))[0];
      toast.show(first ? `Order started. Head to pickup: ${placeTitle(first)}` : "Order started.");
    } catch (err) {
      const message = (err as Error).message ?? "";
      if (message.startsWith("Order has not been dispatched"))
        setStep({ kind: "confirm-undispatched", action: "start" });
      else setActionError(message);
    } finally {
      setBusy(null);
    }
  };

  const openStatusUpdate = async () => {
    if (!order) return;
    // The next step depends on the saved one reaching the server first.
    if (queued.items.length) {
      toast.show("Your last update is still waiting for signal. It sends by itself.", { tone: "info" });
      return;
    }
    const list = await run("next", () => nextActivities(order));
    if (!list) return;
    if (list.some((a) => a.code === "dispatched")) {
      setStep({ kind: "confirm-undispatched", action: "advance" });
      return;
    }
    const steps = isInProgress(order)
      ? list.filter((a) => !STORE_ONLY.includes(a.code))
      : list;
    if (!steps.length) {
      toast.show(
        "No status updates right now. Contact dispatch if something's wrong.",
        { tone: "info" },
      );
      return;
    }
    setStep({ kind: "choose", activities: steps });
  };

  const advanceUndispatched = async () => {
    const updated = await run("advance", () =>
      api<Order>(`orders/${id}/update-activity`, {
        method: "POST",
        body: { skipDispatch: true },
      }),
    );
    if (updated !== undefined) {
      applyOrder(updated);
      close();
    }
  };

  const setDestination = async (stop: Place) => {
    if (!stop.id) return;
    const updated = await run(`stop-${stop.id}`, () =>
      api<Order>(`orders/${id}/set-destination/${stop.id}`, {
        method: "POST",
        body: {},
      }),
    );
    if (updated !== undefined) {
      applyOrder(updated);
      close();
      toast.show(`Now heading to ${placeTitle(stop)}.`);
    }
  };

  const openCustomerChat = async () => {
    if (!order || !driver) return;
    const channel = await run("chat", () =>
      customerChannelId(token, order, driver),
    );
    if (channel) navigate(`/chat/${channel}`);
  };

  if (loading && !order)
    return <LoadingSpinner label="Loading order…" className="min-h-[60dvh]" />;
  if (!order) {
    return (
      <div className="space-y-4 p-4">
        <BackButton />
        <ErrorNote
          message={error ?? "Order not found."}
          onRetry={() => reload()}
        />
      </div>
    );
  }

  const pill = orderPill(order);
  const respond = needsResponse(order);
  const finished = isFinishedOrder(order);
  const notStarted = !isInProgress(order) && !finished;
  const directions = mapsDirectionsUrl(destination);
  const customer = order.customer;
  const entities = order.payload?.entities ?? [];
  const cod = order.payload?.cod_amount
    ? money(order.payload.cod_amount, order.payload.cod_currency)
    : "";
  const canChangeStop =
    (order.payload?.waypoints?.length ?? 0) > 1 &&
    (isDispatched(order) || isInProgress(order)) &&
    !finished;

  const details: [string, string | null | undefined][] = [
    ["Tracking number", order.tracking_number?.tracking_number],
    ["Type", order.type ? sentence(order.type) : null],
    [
      "Proof of delivery",
      order.pod_method
        ? (POD_METHODS[order.pod_method] ?? sentence(order.pod_method))
        : order.pod_required
          ? "Required"
          : null,
    ],
    ["Scheduled", dayLabel(order.scheduled_at)],
    ["Dispatched", dayLabel(order.dispatched_at)],
    ["Created", dayLabel(order.created_at)],
    ...Object.entries(order.custom_fields ?? {}).map(
      ([k, v]) =>
        [sentence(k), v == null ? null : String(v)] as [string, string | null],
    ),
  ];

  // Phones: header above the map. Desktop: the same header tops the floating card.
  const header = (className: string) => (
    <header className={`sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-sheet/95 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur ${className}`}>
      <BackButton />
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-sm font-semibold text-ink">
          {orderNumber(order)}
        </p>
        <p className="text-xs text-muted">
          {dayLabel(order.scheduled_at || order.created_at)}
        </p>
      </div>
      <Badge tone={pill.tone}>{pill.label}</Badge>
      <button
        type="button"
        onClick={() => reload()}
        aria-label="Refresh order"
        className="icon-btn"
      >
        <RefreshCw
          className={`h-[18px] w-[18px] ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
          aria-hidden="true"
        />
      </button>
    </header>
  );

  // Items grouped by the stop they go to, as in the app.
  const itemGroups = groupEntities(entities, stops);

  return (
    <div className="flex min-h-[100dvh] flex-col lg:relative lg:h-[100dvh] lg:min-h-0">
      {/* Desktop: the map fills the page and the order sits in a card floating top-right, as on the dashboard. */}
      <div className="lg:absolute lg:inset-0">
        {header("lg:hidden")}
        <OrderMap
          emptyNote="No map location for this order's stops yet."
          stops={route.stops}
          currentStop={route.currentStop}
          driver={route.driver}
          driverIcon={driver?.vehicle_avatar ?? (typeof driver?.vehicle === "object" ? driver?.vehicle?.avatar_url : null)}
          driverHeading={position?.heading ?? driver?.heading ?? 0}
          path={route.path}
          fitKey={`${order.id}:${route.currentStop}`}
          heightClass="h-[34dvh] min-h-[220px] lg:h-full"
          coveredRight={isDesktop ? 432 : 0}
        />
      </div>

      <div className="flex-1 px-4 pb-32 lg:absolute lg:right-4 lg:top-4 lg:flex lg:max-h-[calc(100dvh-11rem)] lg:w-[400px] lg:flex-col lg:overflow-y-auto lg:rounded-2xl lg:border lg:border-line lg:bg-sheet lg:p-0 lg:shadow-2xl lg:[&_.section-card]:rounded-none lg:[&_.section-card]:border-x-0 lg:[&_.section-card]:border-t-0 lg:[&_.section-card]:bg-transparent">
        {header("hidden lg:flex lg:rounded-t-2xl lg:px-3 lg:pt-3")}

        <div
          className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-card p-1 lg:hidden"
          role="group"
          aria-label="Order sections"
        >
          {(
            [
              ["stops", `Stops (${stops.length})`],
              ["details", "Details"],
              ["more", "More"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={mobileTab === key}
              onClick={() => setMobileTab(key)}
              className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors motion-reduce:transition-none ${
                mobileTab === key
                  ? "bg-sheet text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={mobileTab === "stops" ? "contents" : "hidden lg:contents"}>

        {!finished && destination && (
          <section className="section-card p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-ink2">
                {notStarted || respond
                  ? "Pick up at"
                  : `Stop ${route.currentStop + 1} of ${stops.length}`}
              </p>
              {canChangeStop && (
                <button
                  type="button"
                  className="-my-2 -mr-2 min-h-[44px] rounded-lg px-2 text-sm font-semibold text-accent hover:bg-accent/10"
                  onClick={() => setStep({ kind: "change-stop" })}
                >
                  Change stop
                </button>
              )}
            </div>
            <p className="mt-1 text-lg font-bold leading-snug text-ink">
              {placeTitle(destination)}
            </p>
            {placeLine(destination) && (
              <p className="text-sm text-ink2">{placeLine(destination)}</p>
            )}
            {inProgress && (
              <>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <MiniStat
                    label="Arrive in"
                    value={formatDuration(route.etaSeconds)}
                  />
                  <MiniStat
                    label="Next stop"
                    value={formatDistance(route.nextStopDistance)}
                  />
                  <MiniStat
                    label="Stops left"
                    value={String(Math.max(0, stops.length - route.currentStop))}
                  />
                </dl>
                <div
                  className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-card"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.round((route.currentStop / Math.max(stops.length, 1)) * 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-sm text-ink2">
                  {route.distanceRemaining != null ? `Whole route: ${formatDistance(route.distanceRemaining)} left` : `Stop ${route.currentStop + 1} of ${stops.length}`}
                </p>
              </>
            )}
            <div className="mt-3 flex gap-2">
              {directions && (
                <a
                  href={directions}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-quiet flex-1"
                >
                  <Navigation className="h-4 w-4" aria-hidden="true" /> Navigate
                </a>
              )}
              {destination.phone && (
                <a
                  href={`tel:${destination.phone}`}
                  className="btn-quiet flex-1"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" /> Call stop
                </a>
              )}
            </div>
          </section>
        )}

        {/* Phones: what matters at the door (instructions, cash to collect) shows with the stops,
            not only under Details. Desktop shows everything in one card already. */}
        {(cod || order.notes) && !finished && (
          <section className="section-card space-y-2 p-4 lg:hidden" aria-label="At the door">
            {cod && (
              <p className="flex items-center gap-2 rounded-lg bg-warn/10 px-3 py-2 text-sm font-semibold text-warn">
                <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
                Collect {cod} on delivery
              </p>
            )}
            {order.notes && (
              <p className="flex gap-2 text-sm text-ink">
                <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-ink2" aria-hidden="true" />
                <span className="line-clamp-4 whitespace-pre-line">{order.notes}</span>
              </p>
            )}
          </section>
        )}

        <section className="section-card p-4">
          <h2 className="mb-3 text-sm font-bold text-ink">Route</h2>
          <StopsRail
            order={order}
            current={finished ? -1 : route.currentStop}
            callable
          />
        </section>
        </div>

        <div className={mobileTab === "details" ? "contents" : "hidden lg:contents"}>

        {customer?.name && (
          <section className="section-card p-4">
            <div className="flex items-center gap-3">
              <Avatar name={customer.name} src={customer.photo_url} />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">Customer</p>
                <p className="truncate text-sm font-semibold text-ink">
                  {customer.name}
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <ContactButton
                href={customer.phone ? `tel:${customer.phone}` : undefined}
                icon={<Phone className="h-4 w-4" />}
                label="Call"
              />
              <ContactButton
                href={customer.email ? `mailto:${customer.email}` : undefined}
                icon={<Mail className="h-4 w-4" />}
                label="Email"
              />
              <button
                type="button"
                className="btn-quiet px-2"
                onClick={openCustomerChat}
                disabled={busy === "chat"}
              >
                {busy === "chat" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <MessageSquareText className="h-4 w-4" />
                )}{" "}
                Chat
              </button>
            </div>
          </section>
        )}

        {cod && (
          <section className="section-card flex items-center gap-3 p-4">
            <div className="flex-1">
              <p className="text-xs text-muted">Collect on delivery</p>
              <p className="text-sm font-bold text-ink">{cod}</p>
              {cashRecorded && (
                <p className="mt-0.5 text-xs text-ok">
                  You recorded{" "}
                  {money(cashRecorded.collected, cashRecorded.currency)}{" "}
                  collected
                </p>
              )}
            </div>
            {marketplaceRider && !notStarted && (
              <button
                type="button"
                className={cashRecorded ? "btn-quiet" : "btn-primary"}
                onClick={() => {
                  setCashAmount(
                    (
                      (cashRecorded?.collected ??
                        Number(order.payload?.cod_amount ?? 0)) / 100
                    ).toFixed(2),
                  );
                  setActionError(null);
                  setStep({ kind: "cash" });
                }}
              >
                {cashRecorded ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Banknote className="h-4 w-4" />
                )}
                {cashRecorded ? "Change" : "Cash collected"}
              </button>
            )}
          </section>
        )}

        {entities.length > 0 && (
          <section className="section-card p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-ink">
              <Package className="h-4 w-4 text-accent" /> {entities.length} item
              {entities.length === 1 ? "" : "s"}
            </h2>
            {itemGroups.map(({ stop, items }) => (
              <div key={stop?.id ?? "any"} className="mt-2">
                {itemGroups.length > 1 && (
                  <p className="mb-1 text-xs font-semibold text-muted">
                    {stop ? `To ${placeTitle(stop)}` : "Other items"}
                  </p>
                )}
                <ul className="-mx-3 divide-y divide-line lg:mx-0 lg:rounded-lg lg:border lg:border-line">
                  {items.map((e, i) => (
                    <li key={e.id ?? i}>
                      <button
                        type="button"
                        onClick={() => setStep({ kind: "entity", entity: e })}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-card"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">
                            {e.name || "Item"}
                          </p>
                          {(e.description || e.sku) && (
                            <p className="truncate text-xs text-ink2">
                              {e.description || e.sku}
                            </p>
                          )}
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {order.notes && (
          <section className="section-card flex gap-3 p-4">
            <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <p className="whitespace-pre-line text-sm text-ink">
              {order.notes}
            </p>
          </section>
        )}

        <section className="section-card">
          <h2 className="px-4 pt-4 text-sm font-bold text-ink">Details</h2>
          <dl className="divide-y divide-line px-4 pb-1 pt-2">
            {details
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-4 py-2.5 text-sm"
                >
                  <dt className="text-muted">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-ink">
                    {value}
                  </dd>
                </div>
              ))}
          </dl>
        </section>
        </div>

        <div className={mobileTab === "more" ? "contents" : "hidden lg:contents"}>
        <nav
          className="section-card divide-y divide-line"
          aria-label="More about this order"
        >
          <MoreLink
            to={`/orders/${order.id}/timeline`}
            icon={<Clock className="h-4 w-4" />}
            label="Timeline"
          />
          <MoreLink
            to={`/orders/${order.id}/documents`}
            icon={<FileText className="h-4 w-4" />}
            label="Documents & proof of delivery"
          />
          <MoreLink
            to={`/orders/${order.id}/comments`}
            icon={<MessagesSquare className="h-4 w-4" />}
            label="Comments"
          />
        </nav>
        </div>
        {!finished && (
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-sheet/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur lg:sticky lg:bottom-0 lg:mt-auto lg:rounded-b-2xl lg:border-x-0 lg:border-b-0">
            {!online && (
              <p role="status" className="mb-2 flex items-center gap-2 text-sm font-semibold text-warn">
                <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                No signal. Updates are saved and sent when it returns.
              </p>
            )}
            <QueuedNote orderId={id} className="mb-2" />
            {(actionError || offer.error) && step.kind === "closed" && (
              <div className="mb-2">
                <ErrorNote message={(actionError ?? offer.error)!} />
              </div>
            )}
            {respond ? (
              <div className="space-y-2">
                <OfferExpiry order={order} className="mb-1 justify-center" />
                {(() => {
                  const est = (order.meta as Record<string, any> | undefined)?.marketplace_estimated_pay as { amount?: number; currency?: string; is_peak?: boolean } | undefined;
                  if (!est || typeof est.amount !== "number" || est.amount <= 0) return null;
                  return (
                    <div className="flex items-center justify-between rounded-lg bg-ok/10 px-3 py-2 text-xs">
                      <span className="font-medium text-ink">Estimated rider pay{est.is_peak ? " (peak)" : ""}</span>
                      <span className="text-sm font-bold text-ok">{money(est.amount, est.currency)}</span>
                    </div>
                  );
                })()}
                <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn-quiet py-3"
                  disabled={!!offer.busy || queued.items.length > 0}
                  onClick={() => setStep({ kind: "confirm-decline" })}
                >
                  Decline
                </button>
                <button
                  type="button"
                  className="btn-primary py-3"
                  disabled={!!offer.busy || offerExpired || queued.items.length > 0}
                  onClick={async () => {
                    const res = await offer.accept();
                    if (res) {
                      if (res === "queued") {
                        toast.show(`Accepted. ${SAVED_NOTE}.`, { tone: "info" });
                      } else {
                        applyOrder(typeof res === "object" ? res : null);
                        toast.show(stops[0] ? `Accepted. Head to pickup: ${placeTitle(stops[0])}` : "Accepted.");
                      }
                    }
                  }}
                >
                  {offer.busy === "accept" && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}{" "}
                  Accept
                </button>
              </div>
              </div>
            ) : notStarted ? (
              <button
                type="button"
                className="btn-primary w-full py-3.5 text-[15px]"
                disabled={!!busy}
                onClick={() => startOrder()}
              >
                {busy === "start" ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-5 w-5" aria-hidden="true" />
                )}{" "}
                Start order
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary w-full py-3.5 text-[15px]"
                disabled={!!busy}
                onClick={
                  onlyStep && !queued.items.length
                    ? () =>
                        finishesJob(onlyStep) && !onlyStep.require_pod
                          ? setStep({ kind: "confirm-finish", activity: onlyStep })
                          : chooseActivity(onlyStep)
                    : openStatusUpdate
                }
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : onlyStep?.require_pod ? (
                  <Camera className="h-5 w-5" aria-hidden="true" />
                ) : onlyStep ? (
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                ) : null}{" "}
                {onlyStep
                  ? `${activityLabel(onlyStep, stopKind)}${onlyStep.require_pod ? ", add proof" : ""}`
                  : "Update status"}
              </button>
            )}
          </div>
        )}
      </div>

      <Sheet
        open={step.kind === "choose"}
        title="Update status"
        onClose={close}
      >
        {step.kind === "choose" && (
          <ul className="space-y-2">
            {step.activities.map((a) => (
              <li key={a.code}>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => chooseActivity(a)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line bg-raised p-4 text-left hover:border-accent"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">
                      {activityLabel(a, stopKind)}
                    </p>
                    {(a._resolved_details ?? a.details) && (
                      <p className="mt-0.5 text-sm text-ink2">
                        {a._resolved_details ?? a.details}
                      </p>
                    )}
                    {a.require_pod && (
                      <p className="mt-1 text-xs font-semibold text-accent">
                        Needs proof of delivery
                      </p>
                    )}
                  </div>
                  {busy === a.code ? (
                    <Loader2 className="h-5 w-5 animate-spin text-accent" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-muted" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {actionError && <SheetError message={actionError} />}
      </Sheet>

      <Sheet
        open={step.kind === "proof"}
        title="Proof of delivery"
        onClose={close}
        confirmClose={proofDirty ? "Discard this proof? Photos, a code or a signature you took will be lost." : undefined}
      >
        {step.kind === "proof" && (
          <>
            <ProofCapture
              orderId={order.id}
              activity={step.activity}
              onCaptured={(proofId) => sendActivity(step.activity, proofId)}
              onDirtyChange={setProofDirty}
            />
            {busy === step.activity.code && (
              <LoadingSpinner label="Updating status…" className="py-4" />
            )}
            {actionError && <SheetError message={actionError} />}
          </>
        )}
      </Sheet>

      <Sheet
        open={step.kind === "cash"}
        title="Cash collected"
        onClose={close}
      >
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const amount = Math.round(parseFloat(cashAmount) * 100);
            if (!Number.isFinite(amount) || amount < 0) {
              setActionError("Enter the amount you collected.");
              return;
            }
            const result = await run("cash", () =>
              mp<CashCollectedResult>(`orders/${order.id}/cash-collected`, {
                method: "POST",
                body: { amount },
              }),
            );
            if (!result) return;
            setCashRecorded(result);
            close();
            toast.show(
              result.mismatch
                ? `Recorded ${money(result.collected, result.currency)}. That is different from the ${money(result.due, result.currency)} due, so the office will check it.`
                : `Recorded ${money(result.collected, result.currency)}. You now hold ${money(result.cash_on_hand, result.currency)}.`,
            );
          }}
        >
          <p className="text-sm text-ink2">
            The customer should pay {cod}. Enter what you actually received.
          </p>
          <label className="label mt-4" htmlFor="cash-amount">
            Amount received
          </label>
          <input
            id="cash-amount"
            className="field"
            inputMode="decimal"
            value={cashAmount}
            onChange={(e) => setCashAmount(e.target.value)}
          />
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" className="btn-quiet" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={!!busy}>
              {busy === "cash" && <Loader2 className="h-4 w-4 animate-spin" />}{" "}
              Record cash
            </button>
          </div>
          {actionError && <SheetError message={actionError} />}
        </form>
      </Sheet>

      <Sheet
        open={step.kind === "confirm-undispatched"}
        title="Not dispatched yet"
        onClose={close}
      >
        <p className="text-sm text-ink2">
          Dispatch hasn't sent this order out yet. Only continue if dispatch
          told you to.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" className="btn-quiet" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!!busy}
            onClick={() =>
              step.kind === "confirm-undispatched" && step.action === "start"
                ? startOrder(true)
                : advanceUndispatched()
            }
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Continue
          </button>
        </div>
      </Sheet>

      <Sheet
        open={step.kind === "change-stop"}
        title="Change current stop"
        onClose={close}
      >
        <p className="mb-3 text-sm text-ink2">
          Pick the stop you're going to next.
        </p>
        <ul className="space-y-2">
          {stops.map((stop, i) => (
            <li key={stop.id ?? i}>
              <button
                type="button"
                disabled={!!busy || !stop.id || i === route.currentStop}
                onClick={() => setDestination(stop)}
                className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left ${i === route.currentStop ? "border-accent bg-accent/10" : "border-line bg-raised hover:border-accent"}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-card text-xs font-bold text-ink">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {placeTitle(stop)}
                  </p>
                  {placeLine(stop) && (
                    <p className="truncate text-xs text-ink2">
                      {placeLine(stop)}
                    </p>
                  )}
                </div>
                {busy === `stop-${stop.id}` && (
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                )}
                {i === route.currentStop && (
                  <span className="text-xs font-semibold text-accent">
                    Current
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
        {actionError && <SheetError message={actionError} />}
      </Sheet>

      <Sheet open={step.kind === "entity"} title="Item" onClose={close}>
        {step.kind === "entity" && <EntityDetails entity={step.entity} />}
      </Sheet>

      <Sheet
        open={step.kind === "destination-changed"}
        title="Next stop"
        onClose={close}
      >
        {step.kind === "destination-changed" && (
          <div>
            <MapPinned className="h-8 w-8 text-accent" aria-hidden="true" />
            <p className="mt-3 text-sm text-ink2">
              <span className="font-semibold text-ink">
                {placeTitle(step.from)}
              </span>{" "}
              is done. You're now heading to:
            </p>
            <p className="mt-2 text-lg font-bold text-ink">
              {placeTitle(step.to)}
            </p>
            {placeLine(step.to) && (
              <p className="text-sm text-ink2">{placeLine(step.to)}</p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" className="btn-quiet" onClick={close}>
                OK
              </button>
              {mapsDirectionsUrl(step.to) && (
                <a
                  href={mapsDirectionsUrl(step.to)!}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary"
                  onClick={close}
                >
                  <Navigation className="h-4 w-4" /> Navigate
                </a>
              )}
            </div>
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={step.kind === "confirm-finish"}
        title={step.kind === "confirm-finish" ? `${activityLabel(step.activity, stopKind)}?` : ""}
        body={
          <>
            {destination ? <>This marks the job at <span className="font-semibold text-ink">{placeTitle(destination)}</span> as done.</> : "This marks the job as done."}{" "}
            It can't be undone from the app.
          </>
        }
        confirmLabel={step.kind === "confirm-finish" ? activityLabel(step.activity, stopKind) : "Confirm"}
        onCancel={close}
        onConfirm={() => {
          if (step.kind !== "confirm-finish") return;
          // Close first: progress and any error then show on the action bar, where the driver looks.
          const activity = step.activity;
          close();
          void sendActivity(activity);
        }}
      />
      <ConfirmSheet
        open={step.kind === "confirm-decline"}
        title="Decline this offer?"
        body="It goes to another driver, and you can't take it back."
        confirmLabel="Decline offer"
        tone="danger"
        busy={offer.busy === "decline"}
        onCancel={close}
        onConfirm={async () => {
          const res = await offer.decline();
          close();
          if (!res) return;
          if (res === "queued") {
            toast.show(`Offer declined. ${SAVED_NOTE}.`, { tone: "info" });
            return;
          }
          toast.show("Offer declined.");
          navigate("/orders", { replace: true });
        }}
      />
      <JobDoneSheet order={jobDone?.order ?? null} earnedBefore={jobDone?.earnedBefore} onClose={() => setJobDone(null)} />
    </div>
  );
}

function stopIndexOf(order: Order): number {
  const stops = orderStops(order);
  const id = order.payload?.current_waypoint;
  const i = id ? stops.findIndex((s) => s.id === id) : -1;
  return i >= 0 ? i : stops.length - 1;
}

function groupEntities(
  entities: Entity[],
  stops: Place[],
): { stop: Place | null; items: Entity[] }[] {
  const groups = new Map<string, { stop: Place | null; items: Entity[] }>();
  for (const e of entities) {
    const stop = stops.find((s) => s.id && s.id === e.destination) ?? null;
    const key = stop?.id ?? "any";
    if (!groups.has(key)) groups.set(key, { stop, items: [] });
    groups.get(key)!.items.push(e);
  }
  return [...groups.values()];
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-card px-2 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-[17px] font-bold tabular-nums text-ink lg:text-base">{value}</dd>
    </div>
  );
}

function ContactButton({
  href,
  icon,
  label,
}: {
  href?: string;
  icon: ReactNode;
  label: string;
}) {
  if (!href)
    return (
      <span
        className="btn-quiet cursor-not-allowed px-2 opacity-40"
        aria-disabled="true"
        title={`No ${label === "Email" ? "email" : "phone number"} on file`}
      >
        {icon} {label}
        <span className="sr-only">
          {`, no ${label === "Email" ? "email" : "phone number"} on file`}
        </span>
      </span>
    );
  return (
    <a href={href} className="btn-quiet px-2">
      {icon} {label}
    </a>
  );
}

function MoreLink({
  to,
  icon,
  label,
}: {
  to: string;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 px-4 py-3.5 text-sm font-medium text-ink hover:bg-card/60"
    >
      <span className="text-accent">{icon}</span>
      <span className="flex-1">{label}</span>
      <ChevronRight className="h-4 w-4 text-muted" />
    </Link>
  );
}

function SheetError({ message }: { message: string }) {
  return (
    <div className="mt-3">
      <ErrorNote message={message} />
    </div>
  );
}

/** Back to wherever the driver came from (the dashboard, a prompt, Orders); Orders on a fresh open. */
function BackButton() {
  const navigate = useNavigate();
  const canGoBack = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
  return (
    <button
      type="button"
      onClick={() => (canGoBack ? navigate(-1) : navigate("/orders"))}
      aria-label="Back"
      className="icon-btn"
    >
      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
