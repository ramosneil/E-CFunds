// Remittances | Resolution requests side by side (Neil, 2026-11-30), used by the treasurer's Requests page and SAS
// Approvals → Recent transactions. Each box: Hide/Show (fold, remembered on the device), Remove one, Remove all,
// Show removed → Put back. Removing only takes a finished request off THAT list (migrations 53/54): nothing is deleted;
// the ledger, reports, Insights and the other side's list keep it.
import { useState } from 'react';
import { ChevronDown, FileText, Landmark, RotateCcw, Signature, Undo2, X } from 'lucide-react';
import { date, peso } from '../lib/format';
import { confirmAsk } from '../lib/confirm';
import type { Row } from '../lib/database.types';
import { Alert, Button, Card, Chip } from './ui';
import { RequestRow } from './common';

type Kind = 'remittance' | 'resolution';
type Req = Row<'fund_requests'>;
export type BoxActions = {
  hide: (ids: number[], on: boolean) => Promise<void>;
  view?: (path: string) => void; cancel?: (id: number) => void; liquidate?: (r: Req) => void; fileAgain?: (r: Req) => void;
};
const needsLiquidation = (r: Req) => r.kind === 'resolution' && r.status === 'approved' && r.liquidation_status !== 'approved';
/** Treasurer: finished = decided and, for an approved resolution, liquidated. SAS: anything it already decided. */
const isFinished = (r: Req, admin: boolean) => r.status !== 'pending' && (admin || !needsLiquidation(r));
const smallBtn = 'inline-flex items-center gap-1.5 h-11 px-4 rounded-[14px] border border-line font-semibold text-[14px] transition cursor-pointer disabled:opacity-60';
const PAGE = 10;

export function RequestBoxes({ list, a, admin = false, entityName }: { list: Req[]; a: BoxActions; admin?: boolean; entityName?: (r: Req) => string | undefined }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <KindBox kind="remittance" list={list.filter((r) => r.kind === 'remittance')} a={a} admin={admin} entityName={entityName} />
      <KindBox kind="resolution" list={list.filter((r) => r.kind !== 'remittance')} a={a} admin={admin} entityName={entityName} />
    </div>
  );
}

function useFolded(key: string): [boolean, () => void] {
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  return [folded, () => setFolded((f) => { try { localStorage.setItem(key, f ? '0' : '1'); } catch { /* private mode */ } return !f; })];
}

function KindBox({ kind, list, a, admin, entityName }: { kind: Kind; list: Req[]; a: BoxActions; admin: boolean; entityName?: (r: Req) => string | undefined }) {
  const [folded, toggle] = useFolded(`ecf:requests-folded:${admin ? 'sas-' : ''}${kind}`);
  const [showRemoved, setShowRemoved] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState(false);
  const title = kind === 'remittance' ? 'Remittances' : 'Resolution requests';
  const Icon = kind === 'remittance' ? Landmark : Signature;
  const hiddenAt = (r: Req) => (admin ? r.admin_hidden_at : r.treasurer_hidden_at);
  const waiting = admin ? [] : list.filter((r) => r.status === 'pending');
  const toLiquidate = admin ? [] : list.filter(needsLiquidation);
  const done = list.filter((r) => isFinished(r, admin) && !hiddenAt(r));
  const removed = list.filter((r) => isFinished(r, admin) && hiddenAt(r));
  const shown = waiting.length + toLiquidate.length + done.length;
  const bodyId = `requests-${admin ? 'sas-' : ''}${kind}`;
  const noun = kind === 'remittance' ? 'remittance' : 'resolution request';

  async function removeAll() {
    if (!(await confirmAsk({ title: `Remove ${done.length} ${admin ? '' : 'finished '}${noun}${done.length > 1 ? 's' : ''} from ${admin ? 'Recent transactions' : 'your list'}?`,
      body: admin ? 'They are not deleted: the treasurers, the Financial Report, Insights and the ledger keep them, and you can bring them back with “Show removed”.'
        : 'They are not deleted: SAS, the Financial Report and Insights keep them, and you can bring them back with “Show removed”.',
      confirm: 'Remove all', tone: 'bad' }))) return;
    setBusy(true); await a.hide(done.map((r) => r.id), true); setBusy(false);
  }
  const fileButton = (r: Req) => r.attachment_path && a.view && (
    <Button variant="soft" className="h-11 px-4 text-[14px]" onClick={() => a.view!(r.attachment_path!)}>
      <FileText className="size-4" aria-hidden />{r.kind === 'resolution' ? 'View resolution' : 'View proof'}
    </Button>
  );
  const sub = (t: string) => <p className="text-[12.5px] font-semibold uppercase tracking-wide text-muted pt-3 pb-1">{t}</p>;
  const row = (r: Req) => <RequestRow r={r} entityName={entityName?.(r)} />;

  return (
    <Card>
      <div className="flex items-center gap-3">
        <h3 className="font-display text-[17px] font-bold flex items-center gap-2 min-w-0 flex-1">
          <Icon className="size-5 text-muted shrink-0" aria-hidden /><span className="min-w-0">{title} <span className="whitespace-nowrap text-muted font-semibold text-[14px]">· {shown}</span></span>
        </h3>
        <button type="button" onClick={toggle} aria-expanded={!folded} aria-controls={bodyId} className={`${smallBtn} shrink-0 hover:bg-surface2`}>
          <ChevronDown className={`size-4 transition-transform ${folded ? '-rotate-90' : ''}`} aria-hidden />{folded ? 'Show' : 'Hide'}
        </button>
      </div>
      {folded ? (
        <p className="text-[13px] text-muted mt-2">{[waiting.length && `${waiting.length} waiting for SAS`, toLiquidate.length && `${toLiquidate.length} to liquidate`, done.length && `${done.length} done`].filter(Boolean).join(' · ') || 'Nothing here.'}</p>
      ) : (
        <div id={bodyId}>
          {!shown && <p className="text-[14px] text-muted py-4">{removed.length ? 'You removed everything here.' : kind === 'remittance' ? 'No remittances yet.' : 'No resolution requests yet.'}</p>}
          {toLiquidate.length > 0 && <>
            {sub(`To liquidate · ${toLiquidate.length}`)}
            <p className="text-[13px] text-muted mb-1">After the activity, attach the receipts and report and type how much was spent. Unspent cash goes back to your savings.</p>
            <div className="divide-y divide-line">
              {toLiquidate.map((r) => (
                <div key={r.id} data-focus={`req-${r.id}`}>
                  {row(r)}
                  <div className="pl-14 pb-3 space-y-2">
                    <LiquidationLine r={r} />
                    <div className="flex flex-wrap gap-2">
                      {r.liquidation_status !== 'submitted' && a.liquidate && <Button className="h-11 px-4 text-[14px]" onClick={() => a.liquidate!(r)}>
                        {r.liquidation_status === 'returned' ? 'Fix and send again' : 'Liquidate'}</Button>}
                      {fileButton(r)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>}
          {waiting.length > 0 && <>
            {sub(`Waiting for SAS · ${waiting.length}`)}
            <div className="divide-y divide-line">
              {waiting.map((r) => (
                <div key={r.id} data-focus={`req-${r.id}`}>
                  {row(r)}
                  <div className="pl-14 pb-3 flex flex-wrap gap-2">
                    {fileButton(r)}
                    {a.cancel && <button type="button" onClick={() => a.cancel!(r.id)} className={`${smallBtn} text-bad hover:bg-bad-soft`}>Cancel request</button>}
                  </div>
                </div>
              ))}
            </div>
          </>}
          {done.length > 0 && <>
            <div className="flex items-center justify-between gap-3 pt-2">
              <p className="text-[12.5px] font-semibold uppercase tracking-wide text-muted">{admin ? 'Decided' : 'Done'} · {done.length}</p>
              <button type="button" disabled={busy} onClick={removeAll} className={`${smallBtn} text-bad hover:bg-bad-soft`}>
                <X className="size-4" aria-hidden />Remove all
              </button>
            </div>
            <div className="divide-y divide-line">
              {done.slice(0, limit).map((r) => <DoneRow key={r.id} r={r} a={a} admin={admin} row={row} />)}
            </div>
            {done.length > limit && (
              <button type="button" onClick={() => setLimit((n) => n + PAGE)} className={`${smallBtn} w-full justify-center mt-2 hover:bg-surface2`}>
                Show {Math.min(PAGE, done.length - limit)} more
              </button>
            )}
          </>}
          {removed.length > 0 && (
            <div className="mt-3 pt-3 border-t border-line">
              <button type="button" onClick={() => setShowRemoved((v) => !v)} aria-expanded={showRemoved}
                className="inline-flex items-center gap-1.5 min-h-11 text-[14px] font-semibold text-muted hover:text-ink cursor-pointer">
                <ChevronDown className={`size-4 transition-transform ${showRemoved ? '' : '-rotate-90'}`} aria-hidden />
                {showRemoved ? 'Hide removed' : 'Show removed'} · {removed.length}
              </button>
              {showRemoved && <div className="divide-y divide-line opacity-80">{removed.map((r) => <DoneRow key={r.id} r={r} a={a} admin={admin} row={row} removed />)}</div>}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function DoneRow({ r, a, admin, row, removed }: { r: Req; a: BoxActions; admin: boolean; row: (r: Req) => React.ReactNode; removed?: boolean }) {
  const [busy, setBusy] = useState(false);
  async function go() { setBusy(true); await a.hide([r.id], !removed); setBusy(false); }
  return (
    <div data-focus={`req-${r.id}`}>
      {row(r)}
      {r.remarks && <p className="text-[13px] text-muted -mt-1 mb-2 pl-14">SAS: {r.remarks}</p>}
      {r.kind === 'resolution' && r.status === 'approved' && (r.liquidation_status === 'approved' || admin) && <div className="pl-14 mb-2"><LiquidationLine r={r} /></div>}
      <div className="pl-14 pb-3 flex flex-wrap gap-2">
        {!removed && !admin && r.status === 'rejected' && a.fileAgain && (
          <Button variant="soft" className="h-11 px-4 text-[14px]" onClick={() => a.fileAgain!(r)}><RotateCcw className="size-4" aria-hidden />File again</Button>
        )}
        <button type="button" disabled={busy} onClick={go} aria-label={`${removed ? 'Put back' : 'Remove'}: ${r.kind === 'remittance' ? 'remittance' : 'resolution request'} ${peso(r.amount ?? 0)}, ${date(r.filed_at)}`}
          className={`${smallBtn} ${removed ? 'hover:bg-surface2' : 'text-bad hover:bg-bad-soft'}`}>
          {removed ? <><Undo2 className="size-4" aria-hidden />Put back</> : <><X className="size-4" aria-hidden />Remove</>}
        </button>
      </div>
    </div>
  );
}

/** "Liquidation sent · spent ₱70 of ₱100" / "Returned: …" / "Liquidated · ₱30 back to savings". */
export function LiquidationLine({ r }: { r: Req }) {
  const released = Number(r.amount ?? 0), spent = Number(r.liquidation_spent ?? 0);
  if (!r.liquidation_status) return <p className="text-[13px] text-muted">Released {peso(released)} · not liquidated yet</p>;
  if (r.liquidation_status === 'submitted') return <p className="text-[13px]"><Chip tone="primary">Liquidation sent</Chip> <span className="text-muted">spent {peso(spent)} of {peso(released)} · waiting for SAS</span></p>;
  if (r.liquidation_status === 'returned') return <Alert tone="warn">SAS returned the liquidation: {r.liquidation_remarks}</Alert>;
  return <p className="text-[13px]"><Chip tone="ok">Liquidated</Chip> <span className="text-muted">spent {peso(spent)} of {peso(released)}{released > spent ? ` · ${peso(released - spent)} back to savings` : ''}{r.liquidated_at ? ` · ${date(r.liquidated_at)}` : ''}</span></p>;
}
