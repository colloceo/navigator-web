import { useCallback, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Pencil, Trash2 } from "lucide-react";
import { OrderMap } from "../../components/maps/OrderMap";
import { Badge } from "../../components/ui/Badge";
import { ErrorNote } from "../../components/ui/ErrorNote";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { Sheet } from "../../components/ui/Sheet";
import { useToast } from "../../components/ui/Toast";
import { WarnNote } from "../../components/ui/WarnNote";
import { useApi } from "../../contexts/AuthContext";
import { useResource } from "../../hooks/useResource";
import type { FuelReport, Issue } from "../../types";
import { dayLabel, money } from "../../utils/format";
import {
  issueCategoryLabel,
  issueTypeLabel,
  priorityLabel,
  priorityTone,
  reportStatusLabel,
} from "../../utils/reportLabels";
import {
  FuelForm,
  IssueForm,
  reportPhotos,
  type ReportKind,
} from "./ReportForms";

export function ReportDetailPage() {
  const { kind = "", id = "" } = useParams();
  const navigate = useNavigate();
  const api = useApi();
  const valid = kind === "issue" || kind === "fuel";
  const path = kind === "issue" ? "issues" : "fuel-reports";
  const load = useCallback(
    (signal: AbortSignal) =>
      api<Issue & FuelReport>(`${path}/${id}`, { signal }),
    [api, path, id],
  );
  const {
    data: report,
    loading,
    error,
    reload,
  } = useResource(load, [load], { enabled: valid });
  const [editing, setEditing] = useState(false);
  const [formDirty, setFormDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [photos, setPhotos] = useState(() => reportPhotos(id));
  const toast = useToast();

  if (!valid) return <Navigate to="/reports" replace />;
  const back = () =>
    navigate(kind === "fuel" ? "/reports?tab=fuel" : "/reports");

  const remove = async () => {
    if (
      !window.confirm(
        `Delete this ${kind === "issue" ? "issue" : "fuel report"}? This can't be undone.`,
      )
    )
      return;
    setBusy(true);
    setActionError(null);
    try {
      await api(`${path}/${id}`, { method: "DELETE" });
      back();
    } catch (err) {
      setActionError((err as Error).message);
      setBusy(false);
    }
  };

  const coords = report?.location?.coordinates;
  const point =
    Array.isArray(coords) && (coords[0] || coords[1])
      ? { lat: Number(coords[1]), lng: Number(coords[0]) }
      : null;

  const rows: [string, string | null | undefined][] = report
    ? kind === "issue"
      ? [
          ["About", issueTypeLabel(report.type)],
          ["Problem", issueCategoryLabel(report.category)],
          ["Priority", priorityLabel(report.priority)],
          ["Status", reportStatusLabel(report.status)],
          ["Vehicle", report.vehicle_name],
          ["Reported", dayLabel(report.created_at)],
        ]
      : [
          [
            "Odometer",
            report.odometer != null && report.odometer !== ""
              ? `${report.odometer} km`
              : null,
          ],
          [
            "Fuel added",
            report.volume != null
              ? `${report.volume} ${report.metric_unit === "gal" ? "gal" : "L"}`
              : null,
          ],
          [
            "Amount paid",
            report.amount ? money(report.amount, report.currency) : null,
          ],
          ["Status", reportStatusLabel(report.status)],
          ["Vehicle", report.vehicle_name],
          ["Reported", dayLabel(report.created_at)],
        ]
    : [];

  return (
    <div className="lg:p-8">
      <div className="mx-auto max-w-3xl">
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-sheet/95 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur lg:static lg:rounded-t-2xl lg:border lg:px-3">
          <button
            type="button"
            onClick={back}
            aria-label="Back to reports"
            className="icon-btn rounded-lg text-ink2 hover:text-ink"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">
            {kind === "issue"
              ? issueCategoryLabel(report?.category) || "Issue"
              : "Fuel report"}
          </h1>
          {report && (
            <>
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label={kind === "issue" ? "Edit issue" : "Edit fuel report"}
                className="icon-btn rounded-lg text-ink2 hover:text-ink"
              >
                <Pencil className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={remove}
                disabled={busy}
                aria-label={kind === "issue" ? "Delete issue" : "Delete fuel report"}
                className="icon-btn rounded-lg text-ink2 hover:text-bad"
              >
                {busy ? (
                  <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
              </button>
            </>
          )}
        </header>

        <div className="space-y-4 p-4 lg:rounded-b-2xl lg:border lg:border-t-0 lg:border-line lg:bg-sheet lg:p-6">
          {loading && !report ? (
            <LoadingSpinner />
          ) : !report ? (
            <ErrorNote
              message={error ?? "Report not found."}
              onRetry={() => reload()}
            />
          ) : (
            <>
              {actionError && <ErrorNote message={actionError} />}
              {warning && (
                <WarnNote message={warning} onDismiss={() => setWarning(null)} />
              )}
              {kind === "issue" && report.priority && (
                <Badge tone={priorityTone(report.priority)}>
                  {priorityLabel(report.priority)} priority
                </Badge>
              )}
              <div className="grid gap-4 lg:grid-cols-2">
                <dl className="divide-y divide-line rounded-xl border border-line bg-sheet">
                  {rows
                    .filter(([, v]) => v)
                    .map(([label, value]) => (
                      <div
                        key={label}
                        className="flex justify-between gap-4 px-4 py-2.5 text-sm"
                      >
                        <dt className="text-ink2">{label}</dt>
                        <dd className="text-right font-medium text-ink">
                          {value}
                        </dd>
                      </div>
                    ))}
                </dl>
                {point && (
                  <div className="overflow-hidden rounded-xl border border-line">
                    <OrderMap
                      stops={[point]}
                      heightClass="h-52 lg:h-full lg:min-h-52"
                    />
                  </div>
                )}
              </div>
              {report.report && (
                <section>
                  <h2 className="mb-1.5 text-sm font-bold text-ink">
                    What happened
                  </h2>
                  <p className="whitespace-pre-wrap text-sm text-ink">
                    {report.report}
                  </p>
                </section>
              )}
              <section>
                <h2 className="mb-1.5 text-sm font-bold text-ink">
                  Photos
                </h2>
                {photos.length ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {photos.map((url) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="aspect-square overflow-hidden rounded-lg border border-line"
                      >
                        <img
                          src={url}
                          alt="Report photo"
                          className="h-full w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-ink2">No photos on this device.</p>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      <Sheet
        open={editing}
        title={kind === "issue" ? "Edit issue" : "Edit fuel report"}
        onClose={() => {
          setEditing(false);
          setFormDirty(false);
        }}
        confirmClose={formDirty ? 'Discard your changes?' : undefined}
      >
        {report &&
          editing &&
          ((kind as ReportKind) === "issue" ? (
            <IssueForm
              onDirtyChange={setFormDirty}
              initial={report}
              onSaved={(_id, warn) => {
                setEditing(false);
                toast.show("Changes saved.");
                setWarning(warn ?? null);
                setPhotos(reportPhotos(id));
                void reload(true);
              }}
            />
          ) : (
            <FuelForm
              onDirtyChange={setFormDirty}
              initial={report}
              onSaved={(_id, warn) => {
                setEditing(false);
                toast.show("Changes saved.");
                setWarning(warn ?? null);
                setPhotos(reportPhotos(id));
                void reload(true);
              }}
            />
          ))}
      </Sheet>
    </div>
  );
}
